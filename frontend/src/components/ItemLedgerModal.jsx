import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import { getDocumentBrandingSync, drawJsPdfHeaderBanner, applyJsPdfFooterAndTerms } from '../utils/jsPdfBranding';
import { useLedger } from '../contexts/LedgerContext';
import { X, Package, PackageOpen, PackageMinus, Activity, ArrowUpRight, ArrowDownRight, Share2, Layers, BarChart2, ArrowUpDown, Search, Filter, Building2, Tag, TrendingUp, Calendar, Download, Eye, FileText, ExternalLink, RefreshCw, Maximize2, Minimize2, BellRing, Bell, Plus, Trash2, CheckCircle2, Send, Check, Copy, Clock, ShieldCheck, Box } from 'lucide-react';

const TYPE_CONFIG = {
  OPENING_BALANCE:   { label: 'Opening Stock',     color: '#8b5cf6', bg: 'rgba(139,92,246,0.14)', icon: <Layers size={13} /> },
  SALES:             { label: 'Sales',             color: '#ef4444', bg: 'rgba(239,68,68,0.14)', icon: <PackageMinus size={13} /> },
  PURCHASE:          { label: 'Purchase',          color: '#10b981', bg: 'rgba(16,185,129,0.14)', icon: <PackageOpen size={13} /> },
  SALES_RETURN:      { label: 'Sales Return',      color: '#10b981', bg: 'rgba(16,185,129,0.14)', icon: <PackageOpen size={13} /> },
  PURCHASE_RETURN:   { label: 'Purchase Return',   color: '#ef4444', bg: 'rgba(239,68,68,0.14)', icon: <PackageMinus size={13} /> },
  STOCK_JOURNAL_IN:  { label: 'Stock Journal (In)',color: '#3b82f6', bg: 'rgba(59,130,246,0.14)', icon: <PackageOpen size={13} /> },
  STOCK_JOURNAL_OUT: { label: 'Stock Journal (Out)',color: '#f97316', bg: 'rgba(249,115,22,0.14)', icon: <PackageMinus size={13} /> },
  MATERIAL_ISSUE:    { label: 'Material Issue',    color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', icon: <PackageMinus size={13} /> },
  MATERIAL_RECEIPT:  { label: 'Material Receipt',  color: '#8b5cf6', bg: 'rgba(139,92,246,0.14)', icon: <PackageOpen size={13} /> },
};

function getTypeStyle(type) {
  if (TYPE_CONFIG[type]) return TYPE_CONFIG[type];
  if (type?.startsWith('TYPE_')) return { label: `Type ${type.replace('TYPE_', '')}`, color: '#94a3b8', bg: 'rgba(148,163,184,0.10)', icon: <Activity size={13} /> };
  return { label: type?.replace(/_/g, ' ') || type || '-', color: '#94a3b8', bg: 'rgba(148,163,184,0.10)', icon: <Activity size={13} /> };
}

const formatCaseBreakdown = (qty, caseSize) => {
  if (!caseSize || caseSize <= 0 || !qty) return null;
  const num = Number(qty) || 0;
  if (num === 0) return null;
  const abs = Math.abs(num);
  const cases = Math.floor(abs / caseSize);
  const loose = Math.round((abs % caseSize) * 100) / 100;
  const sign = num < 0 ? '-' : '';
  if (cases === 0 && loose === 0) return null;
  if (loose === 0) return `(${sign}${cases} ${cases === 1 ? 'Case' : 'Cases'})`;
  if (cases === 0) return `(${sign}${loose} Loose)`;
  return `(${sign}${cases} ${cases === 1 ? 'Case' : 'Cases'} + ${loose} Loose)`;
};

/* ─── Net Sales PDF Generator ────────────────────────────────────────────── */
const generateNetSalesPdf = ({ title, itemName, dateRange, accountGroup, rows, totals, caseSize, optField2, company }) => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const branding = getDocumentBrandingSync('item_ledger', company);
  let y = drawJsPdfHeaderBanner(doc, branding, 'STOCK & SALES REGISTER', itemName ? `Item: ${itemName}` : (title || 'Net Sales Register'));

  // 2. Document Meta Info Box (System Slate Card)
  doc.setFillColor(248, 250, 252); // #f8fafc
  doc.setDrawColor(226, 232, 240); // #e2e8f0
  doc.roundedRect(10, y, pageWidth - 20, 18, 2, 2, 'FD');

  // Accent Tag
  doc.setTextColor(6, 182, 212); // Cyan accent
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('PARTY-WISE NET SALES AUDIT REGISTER', 14, y + 5);

  // Title / Item Name
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(itemName ? `Item: ${itemName}` : (title || 'Net Sales Register'), 14, y + 11);

  // Right-aligned Meta
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Period: ${dateRange || 'All Dates'}`, pageWidth - 14, y + 5, { align: 'right' });
  const caseBadge = (caseSize || optField2) ? ` | Case Size: ${caseSize || optField2}` : '';
  doc.text(`Group: ${accountGroup || 'All'} | Parties: ${rows?.length || 0}${caseBadge}`, pageWidth - 14, y + 11, { align: 'right' });

  y += 24;

  // 3. 7 Columns Matching UI Table: Sr No, Party Name, Address, Mobile, Purchase, Return, Net Sale
  const cols = [
    { header: 'SR NO',       x: 14,  align: 'center' },
    { header: 'PARTY NAME',  x: 26,  align: 'left' },
    { header: 'ADDRESS',     x: 82,  align: 'left' },
    { header: 'MOBILE',      x: 122, align: 'left' },
    { header: 'PURCHASE',    x: 154, align: 'right' },
    { header: 'RETURN',      x: 176, align: 'right' },
    { header: 'NET SALE',    x: 198, align: 'right' }
  ];

  // Draw Table Header Row
  doc.setFillColor(15, 23, 42); // #0f172a
  doc.rect(10, y - 4, pageWidth - 20, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');

  cols.forEach(col => {
    doc.text(col.header, col.x, y, { align: col.align });
  });

  y += 6;

  // 4. Render Table Rows (Pure Quantities, NO Amount, NO 'units')
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const rowHeight = 6.5;

  (rows || []).forEach((row, index) => {
    if (y > pageHeight - 20) {
      doc.addPage();
      y = 15;

      // Header on new page
      doc.setFillColor(15, 23, 42);
      doc.rect(10, y - 4, pageWidth - 20, 7, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      cols.forEach(col => doc.text(col.header, col.x, y, { align: col.align }));
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }

    // Alternating Row Background
    if (index % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(10, y - 4, pageWidth - 20, rowHeight, 'F');
    }

    // Border line under row
    doc.setDrawColor(241, 245, 249);
    doc.line(10, y + 2.5, pageWidth - 10, y + 2.5);

    // Sr No
    doc.setTextColor(100, 116, 139);
    doc.text(String(index + 1), 14, y, { align: 'center' });
    
    // Party Name
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    const partyNameStr = (row.partyName || '—').substring(0, 28);
    doc.text(partyNameStr, 26, y);

    // Address
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const addrStr = (row.address || '—').substring(0, 22);
    doc.text(addrStr, 82, y);

    // Mobile
    doc.setTextColor(71, 85, 105);
    const mobStr = (row.mobileNo || '—').substring(0, 14);
    doc.text(mobStr, 122, y);

    // Purchase Qty
    doc.setTextColor(16, 185, 129); // Green
    doc.setFont('helvetica', 'bold');
    const saleStr = new Intl.NumberFormat('en-IN').format(row.totalSaleQty || 0);
    doc.text(saleStr, 154, y, { align: 'right' });

    // Return Qty
    doc.setTextColor(239, 68, 68); // Red
    const returnStr = new Intl.NumberFormat('en-IN').format(row.returnQty || 0);
    doc.text(returnStr, 176, y, { align: 'right' });

    // Net Sale Qty
    doc.setTextColor(6, 182, 212); // Cyan
    const netStr = new Intl.NumberFormat('en-IN').format(row.netSaleQty || 0);
    doc.text(netStr, 198, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');

    y += rowHeight;
  });

  // 5. Grand Totals Summary Footer
  if (y > pageHeight - 25) {
    doc.addPage();
    y = 20;
  }

  doc.setFillColor(241, 245, 249);
  doc.rect(10, y - 4, pageWidth - 20, 8, 'F');
  doc.setLineWidth(0.4);
  doc.setDrawColor(148, 163, 184);
  doc.line(10, y - 4, pageWidth - 10, y - 4);
  doc.line(10, y + 4, pageWidth - 10, y + 4);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`GRAND TOTAL (${rows?.length || 0} PARTIES):`, 14, y + 1);

  if (totals) {
    const totalSaleStr = new Intl.NumberFormat('en-IN').format(totals.totalSaleQty || 0);
    const totalReturnStr = new Intl.NumberFormat('en-IN').format(totals.returnQty || 0);
    const totalNetStr = new Intl.NumberFormat('en-IN').format(totals.netSaleQty || 0);

    doc.setTextColor(16, 185, 129);
    doc.text(totalSaleStr, 154, y + 1, { align: 'right' });

    doc.setTextColor(239, 68, 68);
    doc.text(totalReturnStr, 176, y + 1, { align: 'right' });

    doc.setTextColor(6, 182, 212);
    doc.setFontSize(8.5);
    doc.text(totalNetStr, 198, y + 1, { align: 'right' });
  }

  // 6. Universal PDF Footer & Terms (Applied across all pages via Report Header Designer branding)
  applyJsPdfFooterAndTerms(doc, branding, y + 4);

  const filename = `Party_Net_Sales_${(itemName || 'Register').replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
};

/* ─── Local Date Formatter (YYYY-MM-DD) ────────────────────────────────────────── */
const toLocalYmd = (d) => {
  if (!d) return '';
  const date = new Date(d);
  if (isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const ItemLedgerModal = ({ itemCode, itemName, onClose, zIndex = 10000 }) => {
  const { openVoucher = () => {}, openPartyLedger = () => {} } = useLedger() || {};
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSharing, setIsSharing] = useState(false);
  const [sortAsc, setSortAsc] = useState(false); // Default: Newest first
  
  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [visibleCount, setVisibleCount] = useState(25);
  const [netSalesVisibleCount, setNetSalesVisibleCount] = useState(25);

  // Modal Tabs State
  const [activeModalTab, setActiveModalTab] = useState('LEDGER'); // 'LEDGER' | 'NET_SALES_BY_PARTY'

  // Custom Date Range State
  const [datePreset, setDatePreset] = useState('ALL');
  const [startDate, setStartDate]   = useState('');
  const [endDate, setEndDate]       = useState('');

  // 📄 In-Modal PDF Viewer States
  const [showPdfViewer, setShowPdfViewer] = useState(false);
  const [isPdfMaximized, setIsPdfMaximized] = useState(false);
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(null);
  const [pdfRetryKey, setPdfRetryKey] = useState(0);

  // 🔔 In-Modal Auto Stock Alert States
  const [showStockAlert, setShowStockAlert] = useState(false);
  const [itemAlertInfo, setItemAlertInfo] = useState(null);
  const [itemAlertLoading, setItemAlertLoading] = useState(false);
  const [alertActiveTab, setAlertActiveTab] = useState('CREATE'); // 'RULES' | 'CREATE'
  const [testSending, setTestSending] = useState(false);
  const [ruleSubmitting, setRuleSubmitting] = useState(false);

  // Form states for stock alert rule
  const [alertRuleName, setAlertRuleName] = useState('');
  const [alertPhone, setAlertPhone] = useState('');
  const [alertCondition, setAlertCondition] = useState('MOVEMENT_ONLY'); // 'MOVEMENT_ONLY' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'ALL'
  const [alertThreshold, setAlertThreshold] = useState(10);
  const [alertInterval, setAlertInterval] = useState('INSTANT'); // 'INSTANT' | 'THROTTLED_30M' | 'THROTTLED_1H' | 'DAILY_DIGEST'
  const [alertMovementDirection, setAlertMovementDirection] = useState('OUTWARD'); // 'OUTWARD' | 'INWARD' | 'BOTH'
  const [alertMinQty, setAlertMinQty] = useState(1);
  const [alertScheduleTime, setAlertScheduleTime] = useState('20:00');
  const [alertLanguage, setAlertLanguage] = useState('MOVEMENT'); // 'MOVEMENT' | 'MARATHI' | 'HINDI' | 'ENGLISH' | 'CLEAN'
  const [alertAttachPdf, setAlertAttachPdf] = useState(true);
  const [copiedText, setCopiedText] = useState(false);

  const handleCopyPreview = (text) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedText(true);
      toast.success('WhatsApp text copied to clipboard!');
      setTimeout(() => setCopiedText(false), 2000);
    }
  };

  // Duration States: 'START_TO_TODAY' | 'CUSTOM' | 'TODAY' | 'ALL'
  const [alertDuration, setAlertDuration] = useState('START_TO_TODAY');
  const [alertDateFrom, setAlertDateFrom] = useState(() => {
    const d = new Date();
    return toLocalYmd(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [alertDateTo, setAlertDateTo] = useState(() => toLocalYmd(new Date()));

  // Sync with ledger active date filters when available
  useEffect(() => {
    if (startDate) setAlertDateFrom(startDate);
    if (endDate) setAlertDateTo(endDate);
  }, [startDate, endDate]);

  // Fetch Stock Alert configuration for this item
  const fetchItemAlertInfo = async () => {
    if (!itemCode) return;
    setItemAlertLoading(true);
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const res = await fetch(`/api/crm/stock-alerts/item/${encodeURIComponent(itemCode)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const json = await res.json();
        setItemAlertInfo(json);
        if (json.monitoredByRules && json.monitoredByRules.length > 0) {
          setAlertActiveTab('RULES');
        } else {
          setAlertActiveTab('CREATE');
        }
        // Auto-fill phone from any existing rule if available and not set yet
        const existingRule = json.monitoredByRules?.[0] || json.availableRules?.[0];
        if (existingRule?.whatsappNumber && !alertPhone) {
          setAlertPhone(existingRule.whatsappNumber);
        }
      }
    } catch (err) {
      console.debug('Failed to fetch item alert info:', err);
    } finally {
      setItemAlertLoading(false);
    }
  };

  useEffect(() => {
    if (itemCode) {
      fetchItemAlertInfo();
    }
  }, [itemCode]);

  useEffect(() => {
    if (showStockAlert && (!alertRuleName || alertRuleName.startsWith('Stock Alert:'))) {
      setAlertRuleName(`Stock Alert: ${data?.item?.name || itemName || itemCode}`);
    }
  }, [showStockAlert, data, itemName, itemCode]);

  // Handle creating a new stock alert rule
  const handleCreateStockRule = async () => {
    const cleanPhone = alertPhone.replace(/[^\d+]/g, '');
    if (!cleanPhone || cleanPhone.length < 10) {
      toast.error('Please enter a valid 10-digit WhatsApp mobile number');
      return;
    }
    const ruleName = alertRuleName.trim() || `Stock Alert: ${data?.item?.name || itemName || itemCode}`;
    
    setRuleSubmitting(true);
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const res = await fetch('/api/crm/stock-alerts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          name: ruleName,
          whatsappNumber: cleanPhone,
          interval: alertInterval,
          cooldownMinutes: alertInterval === 'THROTTLED_30M' ? 30 : (alertInterval === 'THROTTLED_1H' ? 60 : (alertInterval === 'DAILY_DIGEST' ? 1440 : 0)),
          minMovementQty: parseFloat(alertMinQty) || 1,
          movementDirection: alertMovementDirection,
          scheduleTime: alertScheduleTime,
          triggerCondition: alertCondition,
          stockThreshold: Number(alertThreshold) || 10,
          dispatchMode: 'CONSOLIDATED',
          language: alertLanguage,
          recipientRole: 'OWNER',
          includeHealthSummary: false,
          attachPdf: alertAttachPdf,
          dataDuration: alertDuration,
          dateFrom: alertDuration === 'START_TO_TODAY' || alertDuration === 'CUSTOM' ? alertDateFrom : null,
          dateTo: alertDuration === 'CUSTOM' ? alertDateTo : null,
          itemCodes: [itemCode]
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to create stock alert rule');
      }

      toast.success('Auto Stock Alert rule created successfully!');
      await fetchItemAlertInfo();
      setAlertActiveTab('RULES');
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setRuleSubmitting(false);
    }
  };

  // Handle attaching this item to an existing stock alert rule
  const handleAttachToRule = async (ruleId) => {
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const res = await fetch(`/api/crm/stock-alerts/${ruleId}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ itemCode })
      });
      if (res.ok) {
        toast.success('Item added to stock alert rule!');
        await fetchItemAlertInfo();
      } else {
        toast.error('Failed to add item to rule');
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    }
  };

  // Handle removing this item from a stock alert rule
  const handleDetachFromRule = async (ruleId) => {
    if (!window.confirm('Remove this item from the stock alert rule?')) return;
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const res = await fetch(`/api/crm/stock-alerts/${ruleId}/items/${encodeURIComponent(itemCode)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        toast.success('Item removed from stock alert rule');
        await fetchItemAlertInfo();
      } else {
        toast.error('Failed to remove item');
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    }
  };

  // Handle toggle rule active status
  const handleToggleRule = async (rule) => {
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const res = await fetch(`/api/crm/stock-alerts/${rule.id}/toggle`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ isActive: !rule.isActive })
      });
      if (res.ok) {
        toast.success(`Stock Alert ${!rule.isActive ? 'Activated' : 'Paused'}`);
        await fetchItemAlertInfo();
      }
    } catch (err) {
      toast.error(`Failed to update rule: ${err.message}`);
    }
  };

  // Handle sending a test WhatsApp stock alert
  const handleSendTestAlert = async (ruleId = null) => {
    setTestSending(true);
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      if (ruleId) {
        const res = await fetch(`/api/crm/stock-alerts/${ruleId}/send-now`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error || 'Failed to dispatch alert');
        toast.success('WhatsApp alert dispatched successfully!');
      } else {
        const cleanPhone = alertPhone.replace(/[^\d+]/g, '');
        if (!cleanPhone) {
          toast.error('Please enter a WhatsApp mobile number to receive the test');
          setTestSending(false);
          return;
        }
        const res = await fetch('/api/crm/stock-alerts/test-item-alert', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            itemCode,
            whatsappNumber: cleanPhone,
            stockThreshold: Number(alertThreshold) || 10,
            triggerCondition: alertCondition,
            movementDirection: alertMovementDirection,
            minMovementQty: parseFloat(alertMinQty) || 1,
            interval: alertInterval,
            attachPdf: alertAttachPdf,
            dataDuration: alertDuration,
            dateFrom: alertDuration === 'START_TO_TODAY' || alertDuration === 'CUSTOM' ? alertDateFrom : null,
            dateTo: alertDuration === 'CUSTOM' ? alertDateTo : null,
            language: alertLanguage
          })
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error || 'Failed to dispatch test alert');
        toast.success(`Test stock alert sent to ${cleanPhone}!`);
      }
      await fetchItemAlertInfo();
    } catch (err) {
      toast.error(`Alert failed: ${err.message}`);
    } finally {
      setTestSending(false);
    }
  };

  // Construct Item Ledger PDF URL
  const pdfParams = useMemo(() => {
    const p = new URLSearchParams();
    if (itemCode) p.append('itemCode', itemCode);
    if (startDate) p.append('startDate', startDate);
    if (endDate) p.append('endDate', endDate);
    const selectedFy = typeof window !== 'undefined' ? localStorage.getItem('selectedFyId') : null;
    if (selectedFy && selectedFy !== 'all' && selectedFy !== 'ALL') {
      p.append('fyId', selectedFy);
      p.append('financialYearId', selectedFy);
    }
    const token = typeof window !== 'undefined' ? localStorage.getItem('busysync_token') : null;
    if (token) p.append('token', token);
    return p;
  }, [itemCode, startDate, endDate]);

  const pdfUrl = `/api/dashboards/item-ledger/pdf?${pdfParams.toString()}`;
  const pdfFileName = `Item_Ledger_${(data?.item?.name || itemName || 'Item').replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;

  // Lock body scroll while ItemLedgerModal is active
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Escape key handler (capture phase): ALWAYS closes internal popup first before closing ItemLedgerModal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showStockAlert) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setShowStockAlert(false);
          return;
        }
        if (showPdfViewer) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (isPdfMaximized) setIsPdfMaximized(false);
          else setShowPdfViewer(false);
          return;
        }
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, showStockAlert, showPdfViewer, isPdfMaximized]);

  // Fetch PDF as Blob when showPdfViewer becomes true
  useEffect(() => {
    if (!showPdfViewer || !itemCode) return;
    let isCancelled = false;
    let objectUrl = null;

    setPdfLoading(true);
    setPdfError(null);

    fetch(pdfUrl)
      .then(async (res) => {
        if (!res.ok) {
          let errText = `Server error (Status ${res.status})`;
          try {
            const errJson = await res.json();
            errText = errJson.error || errJson.message || errText;
          } catch (_) {
            try { errText = await res.text(); } catch (__) {}
          }
          throw new Error(errText);
        }
        return res.blob();
      })
      .then((blob) => {
        if (isCancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(objectUrl);
        setPdfLoading(false);
      })
      .catch((err) => {
        if (isCancelled) return;
        console.error('Failed to load item ledger PDF:', err);
        setPdfError(err.message || 'Failed to generate PDF document');
        setPdfLoading(false);
      });

    return () => {
      isCancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [showPdfViewer, pdfUrl, pdfRetryKey]);

  // Fetch Item Ledger whenever itemCode, startDate, or endDate changes
  useEffect(() => {
    if (!itemCode) {
      setLoading(false);
      setData({ error: 'No Item Selected' });
      return;
    }
    setLoading(true);

    const qs = new URLSearchParams();
    qs.append('itemCode', itemCode);
    if (startDate) qs.append('startDate', startDate);
    if (endDate) qs.append('endDate', endDate);

    fetch(`/api/dashboards/item-ledger?${qs.toString()}`)
      .then(res => res.json())
      .then(json => {
        setData(json);
        setLoading(false);
      })
      .catch(err => {
        console.error("Failed to load item ledger:", err);
        setLoading(false);
      });
  }, [itemCode, startDate, endDate]);

  const handlePresetChange = (preset) => {
    setDatePreset(preset);
    const now = new Date();
    let s = '';
    let e = '';

    if (preset === 'TODAY') {
      const todayStr = toLocalYmd(now);
      s = todayStr;
      e = todayStr;
    } else if (preset === 'THIS_MONTH') {
      s = toLocalYmd(new Date(now.getFullYear(), now.getMonth(), 1));
      e = toLocalYmd(now);
    } else if (preset === 'LAST_30_DAYS') {
      const past = new Date(now);
      past.setDate(past.getDate() - 30);
      s = toLocalYmd(past);
      e = toLocalYmd(now);
    } else if (preset === 'THIS_FY') {
      const currentYear = now.getFullYear();
      const isPostMarch = now.getMonth() >= 3;
      const startYear = isPostMarch ? currentYear : currentYear - 1;
      const endYear = startYear + 1;
      s = `${startYear}-04-01`;
      e = `${endYear}-03-31`;
    } else if (preset === 'CUSTOM') {
      s = startDate || toLocalYmd(new Date(now.getFullYear(), now.getMonth(), 1));
      e = endDate || toLocalYmd(now);
    }

    setStartDate(s);
    setEndDate(e);
  };



  const handleShare = async () => {
    if (!data || !data.history || data.history.length === 0) {
      return toast.error("No ledger data available to share.");
    }
    
    let rawPhone = prompt(`Enter WhatsApp number to send ${data.item?.name || itemName || 'Item'} Ledger PDF (10 digits or with 91):`);
    if (!rawPhone) return;
    
    let targetWhatsApp = rawPhone.replace(/\D/g, '');
    if (targetWhatsApp.length === 10) targetWhatsApp = `91${targetWhatsApp}`;
    if (targetWhatsApp.length < 10) {
      return toast.error("Please enter a valid 10-digit WhatsApp number.");
    }

    setIsSharing(true);
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/dashboards/item-ledger/share`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          itemName: data.item?.name || itemName,
          itemCode: itemCode || data.item?.itemCode,
          group: data.item?.parentGrp || '',
          unit: data.item?.unit || '',
          caseSize: data.item?.caseSize || (data.item?.optField2 ? parseFloat(data.item.optField2) : null),
          optField2: data.item?.optField2 || '',
          mfgData: data.item?.mfgData || '',
          history: data.history,
          ledger: data.history,
          totals: {
            openingBalance: openingStockVal,
            totalIn: data.history.reduce((acc, row) => acc + (row.inward || 0), 0),
            totalOut: data.history.reduce((acc, row) => acc + (row.outward || 0), 0),
            closingBalance: data.closingBalance
          },
          startDate,
          endDate,
          targetWhatsApp
        })
      });
      const result = await res.json();
      if (res.ok && result.success) {
        toast.success(`Item Ledger PDF sent successfully to +${targetWhatsApp} via WhatsApp!`);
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

  const fmt = (v) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);
  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

  const effectiveCaseSize = data?.item?.caseSize || (data?.item?.optField2 ? parseFloat(data.item.optField2) : null);
  const effectiveOptField2 = data?.item?.optField2 || (effectiveCaseSize ? String(effectiveCaseSize) : '');

  // Compute separate totals
  const historyList = Array.isArray(data?.history) ? data.history : [];
  const openingRow = historyList.find(r => r && r.type === 'OPENING_BALANCE');
  const openingStockVal = data?.openingBalance !== undefined
    ? Number(data.openingBalance)
    : (openingRow?.balance !== undefined ? Number(openingRow.balance) : Number(data?.item?.openingStock || 0));
  const purchasedInwardVal = historyList.filter(r => r && r.type !== 'OPENING_BALANCE').reduce((acc, row) => acc + (Number(row.inward) || 0), 0) || 0;
  const salesOutwardVal = historyList.filter(r => r && r.type !== 'OPENING_BALANCE').reduce((acc, row) => acc + (Number(row.outward) || 0), 0) || 0;

  // Account Group State & List
  const [accountGroupFilter, setAccountGroupFilter] = useState('ALL');

  const accountGroupsList = useMemo(() => {
    if (!Array.isArray(data?.history)) return [];
    const set = new Set();
    data.history.forEach(row => {
      if (row && row.parentGrp && row.parentGrp !== '—') set.add(row.parentGrp);
    });
    return Array.from(set).sort();
  }, [data]);

  // Filtered and Sorted History
  const filteredHistory = useMemo(() => {
    if (!data || !Array.isArray(data.history)) return [];
    
    let list = data.history.filter(row => {
      if (!row) return false;
      const party = (row.partyName || '').toLowerCase();
      const vch = (row.vchNo || '').toLowerCase();
      const grp = (row.parentGrp || '').toLowerCase();
      const q = searchQuery.toLowerCase().trim();

      const matchesSearch = !q || party.includes(q) || vch.includes(q) || grp.includes(q);
      const matchesType = typeFilter === 'ALL' || row.type === typeFilter;
      const matchesGroup = accountGroupFilter === 'ALL' || row.type === 'OPENING_BALANCE' || row.parentGrp === accountGroupFilter;

      return matchesSearch && matchesType && matchesGroup;
    });

    return sortAsc ? [...list].reverse() : list;
  }, [data, searchQuery, typeFilter, accountGroupFilter, sortAsc]);

  useEffect(() => {
    setVisibleCount(25);
    setNetSalesVisibleCount(25);
  }, [itemCode, startDate, endDate, searchQuery, typeFilter, accountGroupFilter, sortAsc]);

  const displayedHistory = useMemo(() => filteredHistory.slice(0, visibleCount), [filteredHistory, visibleCount]);

  // Filtered Net Sales Rows & Totals for Item
  const filteredItemNetSalesRows = useMemo(() => {
    let rows = Array.isArray(data?.itemNetSalesByParty) ? data.itemNetSalesByParty : [];
    if (accountGroupFilter !== 'ALL') {
      rows = rows.filter(r => r && (r.parentGrp === accountGroupFilter || r.group === accountGroupFilter));
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      rows = rows.filter(r => r && ((r.partyName || '').toLowerCase().includes(q) || (r.address || '').toLowerCase().includes(q) || (r.mobileNo || '').includes(q)));
    }
    return rows;
  }, [data?.itemNetSalesByParty, accountGroupFilter, searchQuery]);

  const displayedNetSalesRows = useMemo(
    () => filteredItemNetSalesRows.slice(0, netSalesVisibleCount),
    [filteredItemNetSalesRows, netSalesVisibleCount]
  );

  const filteredItemNetSalesTotals = useMemo(() => {
    if (!Array.isArray(filteredItemNetSalesRows)) {
      return { totalSaleQty: 0, totalSaleAmt: 0, returnQty: 0, returnAmt: 0, netSaleQty: 0, netSaleAmt: 0, totalParties: 0 };
    }
    return filteredItemNetSalesRows.reduce((acc, p) => {
      if (!p) return acc;
      acc.totalSaleQty += (Number(p.totalSaleQty) || 0);
      acc.totalSaleAmt += (Number(p.totalSaleAmt) || 0);
      acc.returnQty += (Number(p.returnQty) || 0);
      acc.returnAmt += (Number(p.returnAmt) || 0);
      acc.netSaleQty += (Number(p.netSaleQty) || 0);
      acc.netSaleAmt += (Number(p.netSaleAmt) || 0);
      return acc;
    }, { totalSaleQty: 0, totalSaleAmt: 0, returnQty: 0, returnAmt: 0, netSaleQty: 0, netSaleAmt: 0, totalParties: filteredItemNetSalesRows.length });
  }, [filteredItemNetSalesRows]);

  return (
    <div
      style={{ position: 'fixed', inset: 0, backgroundColor: 'var(--modal-overlay)', backdropFilter: 'blur(6px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex }}
      onClick={onClose}
    >
      <div
        style={{
          width: '96%',
          maxWidth: isPdfMaximized ? '98vw' : '1240px',
          height: showPdfViewer ? (isPdfMaximized ? '96vh' : '90vh') : undefined,
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          boxShadow: '0 30px 80px rgba(0,0,0,0.7)',
          overflow: 'hidden',
          position: 'relative',
          transition: 'max-width 0.2s ease, height 0.2s ease'
        }}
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
          {/* Left: Item Information */}
          <div style={{ minWidth: 0, flex: '1 1 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
              <div style={{ padding: '0.38rem', borderRadius: '0.55rem', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', flexShrink: 0 }}>
                <Package size={20} color="#10b981" />
              </div>
              <h2
                title={loading && !data ? 'Loading…' : (itemName || data?.item?.name || 'Item Ledger')}
                style={{
                  margin: 0,
                  fontSize: '1.15rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  minWidth: 0
                }}
              >
                {loading && !data ? 'Loading…' : (itemName || data?.item?.name || 'Item Ledger')}
              </h2>
            </div>
            {data && !data.error && (
              <div style={{ display: 'flex', gap: '0.45rem', color: 'var(--text-secondary)', fontSize: '0.74rem', marginTop: '0.2rem', alignItems: 'center', flexWrap: 'nowrap', overflow: 'hidden' }}>
                {data.item?.parentGrp && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.1rem 0.45rem', borderRadius: '0.3rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', color: 'var(--text-secondary)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    <Tag size={11} style={{ color: 'var(--accent-info)' }} /> {data.item.parentGrp}
                  </span>
                )}
                {data.item?.mfgData && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.1rem 0.45rem', borderRadius: '0.3rem', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)', color: 'var(--accent-primary)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    <Building2 size={11} /> {data.item.mfgData}
                  </span>
                )}
                {(data.item?.caseSize || data.item?.optField2) && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.1rem 0.45rem', borderRadius: '0.3rem', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)', color: '#10b981', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}>
                    <Box size={11} /> Case Size: {data.item.caseSize || data.item.optField2}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right: Actions in a SINGLE ROW, NEVER WRAPPING, with Close Button at the last */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0, flexWrap: 'nowrap' }}>
            {data && !data.error && (
              <>
                {/* 1. Item Analytics */}
                <button
                  onClick={() => {
                    onClose?.();
                    window.location.href = `/item-analytics?itemCode=${encodeURIComponent(itemCode)}`;
                  }}
                  style={{
                    background: 'rgba(59,130,246,0.15)',
                    border: '1px solid rgba(59,130,246,0.3)',
                    borderRadius: '0.55rem',
                    padding: '0.42rem 0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    color: '#60a5fa',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    transition: 'all 0.2s ease',
                    flexShrink: 0
                  }}
                  title="Open Item Analytics Dashboard"
                >
                  <BarChart2 size={13} />
                  <span>Item Analytics</span>
                </button>

                {/* 2. Newest First / Oldest First */}
                <button
                  onClick={() => setSortAsc(!sortAsc)}
                  style={{
                    background: 'var(--glass-bg-subtle)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.55rem',
                    padding: '0.42rem 0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    transition: 'all 0.2s ease',
                    flexShrink: 0
                  }}
                  title="Toggle Date Ordering"
                >
                  <ArrowUpDown size={13} />
                  <span>{sortAsc ? 'Oldest First' : 'Newest First'}</span>
                </button>

                {/* 3. Auto Stock Alert */}
                <button
                  onClick={() => setShowStockAlert(true)}
                  title="Manage Automated WhatsApp Stock Alerts for this Item"
                  style={{
                    background: itemAlertInfo?.monitoredByRules?.length > 0
                      ? 'linear-gradient(135deg, rgba(245,158,11,0.2) 0%, rgba(217,119,6,0.2) 100%)'
                      : 'var(--glass-bg-subtle)',
                    border: itemAlertInfo?.monitoredByRules?.length > 0
                      ? '1px solid rgba(245,158,11,0.5)'
                      : '1px solid var(--glass-border)',
                    borderRadius: '0.55rem',
                    padding: '0.42rem 0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    color: itemAlertInfo?.monitoredByRules?.length > 0 ? '#fbbf24' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    boxShadow: itemAlertInfo?.monitoredByRules?.length > 0 ? '0 0 10px rgba(245, 158, 11, 0.25)' : 'none',
                    transition: 'all 0.2s ease',
                    flexShrink: 0
                  }}
                >
                  <BellRing size={13} color={itemAlertInfo?.monitoredByRules?.length > 0 ? '#fbbf24' : 'currentColor'} />
                  <span>{itemAlertInfo?.monitoredByRules?.length > 0 ? `Stock Alert (${itemAlertInfo.monitoredByRules.length})` : 'Auto Stock Alert'}</span>
                </button>

                {/* 4. View PDF */}
                <button
                  onClick={() => setShowPdfViewer(true)}
                  title="View Item Ledger Official PDF Document"
                  style={{
                    background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                    border: 'none',
                    borderRadius: '0.55rem',
                    padding: '0.42rem 0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    color: '#ffffff',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    boxShadow: '0 4px 12px rgba(37,99,235,0.35)',
                    transition: 'all 0.2s ease',
                    flexShrink: 0
                  }}
                >
                  <Eye size={13} />
                  <span>View PDF</span>
                </button>

                {/* 5. Share PDF */}
                <button
                  onClick={handleShare}
                  disabled={isSharing}
                  title="Share Item Ledger PDF via WhatsApp"
                  style={{
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    border: 'none',
                    borderRadius: '0.55rem',
                    padding: '0.42rem 0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    color: '#ffffff',
                    cursor: isSharing ? 'wait' : 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    boxShadow: '0 4px 12px rgba(16,185,129,0.3)',
                    transition: 'all 0.2s ease',
                    flexShrink: 0
                  }}
                >
                  <Share2 size={13} />
                  <span>{isSharing ? 'Sending...' : 'Share PDF'}</span>
                </button>
              </>
            )}

            {/* 6. Close Button (At the Last) */}
            <button
              onClick={onClose}
              title="Close Item Ledger (Esc)"
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '0.55rem',
                padding: '0.42rem 0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: '#ef4444',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                transition: 'all 0.2s ease',
                flexShrink: 0
              }}
            >
              <X size={14} />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* ── Body ── */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-secondary)' }}>
              <div className="loader" style={{ margin: '0 auto 1rem auto', width: 30, height: 30 }} />
              <span>Loading item ledger history…</span>
            </div>
          ) : data?.error ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#ef4444' }}>Failed to load item ledger. Please try again.</div>
          ) : (
            <>
              {/* ── Top Navigation Tabs ── */}
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setActiveModalTab('LEDGER')}
                  style={{
                    padding: '0.45rem 0.95rem',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    borderRadius: '0.45rem',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    background: activeModalTab === 'LEDGER' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                    color: activeModalTab === 'LEDGER' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <Package size={14} /> Item Ledger History
                </button>

                <button
                  onClick={() => setActiveModalTab('NET_SALES_BY_PARTY')}
                  style={{
                    padding: '0.45rem 0.95rem',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    borderRadius: '0.45rem',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    background: activeModalTab === 'NET_SALES_BY_PARTY' ? 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)' : 'var(--bg-secondary)',
                    color: activeModalTab === 'NET_SALES_BY_PARTY' ? '#ffffff' : 'var(--text-secondary)',
                    boxShadow: activeModalTab === 'NET_SALES_BY_PARTY' ? '0 4px 12px rgba(6, 182, 212, 0.35)' : 'none'
                  }}
                >
                  <TrendingUp size={14} /> 📊 Party-Wise Net Sales for This Item
                </button>
              </div>

              {/* 4-Card Summary Matrix */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                <KpiCard
                  label="Opening Stock"
                  value={`${fmt(openingStockVal)} ${data.item?.unit || ''}`.trim()}
                  subValue={formatCaseBreakdown(openingStockVal, effectiveCaseSize)}
                  color="#8b5cf6"
                  icon={<Layers size={18} color="#8b5cf6" />}
                  borderTop="#8b5cf6"
                />
                <KpiCard
                  label="Total Inward"
                  value={fmt(purchasedInwardVal)}
                  subValue={formatCaseBreakdown(purchasedInwardVal, effectiveCaseSize)}
                  color="#10b981"
                  icon={<ArrowDownRight size={18} color="#10b981" />}
                  borderTop="#10b981"
                />
                <KpiCard
                  label="Total Outward"
                  value={fmt(salesOutwardVal)}
                  subValue={formatCaseBreakdown(salesOutwardVal, effectiveCaseSize)}
                  color="#ef4444"
                  icon={<ArrowUpRight size={18} color="#ef4444" />}
                  borderTop="#ef4444"
                />
                <KpiCard
                  label="Closing Stock Balance"
                  value={`${fmt(data.closingBalance)} ${data.item?.unit || ''}`.trim()}
                  subValue={formatCaseBreakdown(data.closingBalance, effectiveCaseSize)}
                  color="#3b82f6"
                  icon={<Package size={18} color="#3b82f6" />}
                  borderTop="#3b82f6"
                />
              </div>

              {activeModalTab === 'LEDGER' && (
                <>
                  {/* Filter Toolbar */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', padding: '0.65rem 0.9rem', borderRadius: '0.75rem' }}>
                    {/* Search Box */}
                    <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
                      <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                      <input
                        type="text"
                        placeholder="Search party or voucher no…"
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

                    {/* Ultra-Sleek Date Range Filter Bar */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', padding: '0 0.4rem 0 0.5rem', color: 'var(--accent-primary)' }}>
                          <Calendar size={14} />
                        </div>
                        {[
                          { id: 'ALL', label: 'All Dates' },
                          { id: 'TODAY', label: 'Today' },
                          { id: 'THIS_MONTH', label: 'This Month' },
                          { id: 'LAST_30_DAYS', label: '30 Days' },
                          { id: 'THIS_FY', label: 'This FY' },
                          { id: 'CUSTOM', label: 'Custom' },
                        ].map(p => (
                          <button
                            key={p.id}
                            onClick={() => handlePresetChange(p.id)}
                            style={{
                              padding: '0.25rem 0.55rem',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              borderRadius: '0.35rem',
                              border: 'none',
                              cursor: 'pointer',
                              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                              background: datePreset === p.id ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)' : 'transparent',
                              color: datePreset === p.id ? '#ffffff' : 'var(--text-secondary)',
                              boxShadow: datePreset === p.id ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none'
                            }}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      {datePreset === 'CUSTOM' && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', padding: '0.2rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--accent-primary)', boxShadow: '0 0 12px rgba(59, 130, 246, 0.2)' }}>
                          <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            style={{
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--glass-border)',
                              borderRadius: '0.35rem',
                              color: 'var(--text-primary)',
                              fontSize: '0.76rem',
                              fontWeight: 600,
                              padding: '0.2rem 0.45rem',
                              outline: 'none',
                              cursor: 'pointer',
                              fontFamily: 'inherit'
                            }}
                          />
                          <span style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', fontWeight: 700 }}>→</span>
                          <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            style={{
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--glass-border)',
                              borderRadius: '0.35rem',
                              color: 'var(--text-primary)',
                              fontSize: '0.76rem',
                              fontWeight: 600,
                              padding: '0.2rem 0.45rem',
                              outline: 'none',
                              cursor: 'pointer',
                              fontFamily: 'inherit'
                            }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Account Group Filter Dropdown */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.45rem', padding: '0.25rem 0.6rem' }}>
                      <Building2 size={13} style={{ color: 'var(--accent-primary)' }} />
                      <select
                        value={accountGroupFilter}
                        onChange={(e) => setAccountGroupFilter(e.target.value)}
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none', cursor: 'pointer', fontWeight: 600 }}
                      >
                        <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Account Groups</option>
                        {accountGroupsList.map(grp => (
                          <option key={grp} value={grp} style={{ background: 'var(--bg-primary)' }}>{grp}</option>
                        ))}
                      </select>
                    </div>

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
                        <option value="PURCHASE" style={{ background: 'var(--bg-primary)' }}>Purchase</option>
                        <option value="SALES_RETURN" style={{ background: 'var(--bg-primary)' }}>Sales Return</option>
                        <option value="PURCHASE_RETURN" style={{ background: 'var(--bg-primary)' }}>Purchase Return</option>
                      </select>
                    </div>
                  </div>

                  {/* Ledger Table */}
                  <div style={{ borderRadius: '0.85rem', border: '1px solid var(--glass-border)', overflowX: 'auto', width: '100%' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem', minWidth: '700px' }}>
                      <thead style={{ background: 'var(--bg-secondary)', position: 'sticky', top: 0, zIndex: 1 }}>
                        <tr style={{ color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.72rem' }}>
                          <th style={th}>Date</th>
                          <th style={th}>Vch No</th>
                          <th style={th}>Type</th>
                          <th style={th}>Party / Reference</th>
                          <th style={{ ...th, textAlign: 'right' }}>Inward Qty</th>
                          <th style={{ ...th, textAlign: 'right' }}>Outward Qty</th>
                          <th style={{ ...th, textAlign: 'right' }}>Running Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(!filteredHistory || filteredHistory.length === 0) && (
                          <tr>
                            <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                              No transactions found for current filter.
                            </td>
                          </tr>
                        )}
                        {displayedHistory?.map((row, idx) => {
                          const ts = getTypeStyle(row.type);
                          return (
                            <tr
                              key={idx}
                              style={{ borderBottom: '1px solid var(--glass-border-subtle)', transition: 'background 0.15s ease' }}
                              className="hover-row"
                            >
                              <td style={td}>{fmtDate(row.date)}</td>
                              <td style={{ ...td, fontWeight: 600, color: 'var(--text-primary)' }}>
                                {row.type === 'OPENING_BALANCE' ? (
                                  <span style={{ color: '#a78bfa', fontWeight: 600 }}>Opening Stock</span>
                                ) : (
                                  <span className="ledger-link" onClick={() => openVoucher(row.voucherId)}>{row.vchNo || '-'}</span>
                                )}
                              </td>
                              <td style={td}>
                                <span style={{ padding: '0.2rem 0.6rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 700, background: ts.bg, color: ts.color, border: `1px solid ${ts.color}33`, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                  {ts.icon}{ts.label}
                                </span>
                              </td>
                              <td style={{ ...td, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                                {row.accountCode ? (
                                  <span className="ledger-link" onClick={() => openPartyLedger(row.accountCode, row.partyName)}>
                                    {row.partyName}
                                  </span>
                                ) : (
                                  <span>{row.partyName || '-'}</span>
                                )}
                              </td>
                              <td style={{ ...td, textAlign: 'right', fontWeight: row.inward > 0 ? 700 : 400, color: row.inward > 0 ? '#10b981' : 'var(--text-tertiary)' }}>
                                {row.inward > 0 ? `+${fmt(row.inward)}` : '-'}
                                {row.inward > 0 && effectiveCaseSize > 0 && (
                                  <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 500, marginTop: '1px' }}>
                                    {formatCaseBreakdown(row.inward, effectiveCaseSize)}
                                  </div>
                                )}
                              </td>
                              <td style={{ ...td, textAlign: 'right', fontWeight: row.outward > 0 ? 700 : 400, color: row.outward > 0 ? '#ef4444' : 'var(--text-tertiary)' }}>
                                {row.outward > 0 ? `-${fmt(row.outward)}` : '-'}
                                {row.outward > 0 && effectiveCaseSize > 0 && (
                                  <div style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 500, marginTop: '1px' }}>
                                    {formatCaseBreakdown(row.outward, effectiveCaseSize)}
                                  </div>
                                )}
                              </td>
                              <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: '#3b82f6' }}>
                                {fmt(row.balance)}
                                {effectiveCaseSize > 0 && (
                                  <div style={{ fontSize: '0.7rem', color: '#60a5fa', fontWeight: 500, marginTop: '1px' }}>
                                    {formatCaseBreakdown(row.balance, effectiveCaseSize)}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    <span>
                      Showing {displayedHistory.length} of {filteredHistory.length} transaction entries
                      {filteredHistory.length !== (data.history?.length || 0) ? ` (filtered from ${data.history?.length || 0})` : ''}
                    </span>
                    {filteredHistory.length > 25 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        {visibleCount < filteredHistory.length && (
                          <>
                            <button
                              type="button"
                              onClick={() => setVisibleCount(v => Math.min(filteredHistory.length, v + 25))}
                              style={{ padding: '0.3rem 0.7rem', borderRadius: '0.45rem', border: '1px solid rgba(59,130,246,0.35)', background: 'rgba(59,130,246,0.12)', color: '#60a5fa', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              Show 25 More ({Math.min(25, filteredHistory.length - visibleCount)})
                            </button>
                            <button
                              type="button"
                              onClick={() => setVisibleCount(filteredHistory.length)}
                              style={{ padding: '0.3rem 0.7rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              Show All ({filteredHistory.length})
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
                </>
              )}

              {/* ── Net Sales By Party Table for THIS Item ── */}
              {activeModalTab === 'NET_SALES_BY_PARTY' && (
                <div style={{ borderRadius: '0.85rem', border: '1px solid var(--glass-border)', overflow: 'hidden', background: 'var(--bg-secondary)' }}>
                  <div style={{ padding: '0.9rem 1.25rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <TrendingUp size={16} color="#06b6d4" /> Party-Wise Net Sales Breakdown for {data?.item?.name || itemName}
                    </h3>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                      {/* Ultra-Sleek Date Range Filter Bar */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', padding: '0 0.4rem 0 0.5rem', color: 'var(--accent-primary)' }}>
                            <Calendar size={13} />
                          </div>
                          {[
                            { id: 'ALL', label: 'All Dates' },
                            { id: 'TODAY', label: 'Today' },
                            { id: 'THIS_MONTH', label: 'This Month' },
                            { id: 'LAST_30_DAYS', label: '30 Days' },
                            { id: 'THIS_FY', label: 'This FY' },
                            { id: 'CUSTOM', label: 'Custom' },
                          ].map(p => (
                            <button
                              key={p.id}
                              onClick={() => handlePresetChange(p.id)}
                              style={{
                                padding: '0.2rem 0.5rem',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                borderRadius: '0.35rem',
                                border: 'none',
                                cursor: 'pointer',
                                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                                background: datePreset === p.id ? 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)' : 'transparent',
                                color: datePreset === p.id ? '#ffffff' : 'var(--text-secondary)',
                                boxShadow: datePreset === p.id ? '0 2px 8px rgba(6, 182, 212, 0.35)' : 'none'
                              }}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        {datePreset === 'CUSTOM' && (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-primary)', padding: '0.15rem 0.45rem', borderRadius: '0.5rem', border: '1px solid #06b6d4', boxShadow: '0 0 10px rgba(6, 182, 212, 0.2)' }}>
                            <input
                              type="date"
                              value={startDate}
                              onChange={(e) => setStartDate(e.target.value)}
                              style={{
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--glass-border)',
                                borderRadius: '0.35rem',
                                color: 'var(--text-primary)',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                padding: '0.2rem 0.4rem',
                                outline: 'none',
                                cursor: 'pointer',
                                fontFamily: 'inherit'
                              }}
                            />
                            <span style={{ fontSize: '0.74rem', color: '#06b6d4', fontWeight: 700 }}>→</span>
                            <input
                              type="date"
                              value={endDate}
                              onChange={(e) => setEndDate(e.target.value)}
                              style={{
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--glass-border)',
                                borderRadius: '0.35rem',
                                color: 'var(--text-primary)',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                padding: '0.2rem 0.4rem',
                                outline: 'none',
                                cursor: 'pointer',
                                fontFamily: 'inherit'
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {/* Account Group Filter Dropdown */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.45rem', padding: '0.25rem 0.6rem' }}>
                        <Building2 size={13} style={{ color: 'var(--accent-primary)' }} />
                        <select
                          value={accountGroupFilter}
                          onChange={(e) => setAccountGroupFilter(e.target.value)}
                          style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.78rem', outline: 'none', cursor: 'pointer', fontWeight: 600 }}
                        >
                          <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Account Groups</option>
                          {accountGroupsList.map(grp => (
                            <option key={grp} value={grp} style={{ background: 'var(--bg-primary)' }}>{grp}</option>
                          ))}
                        </select>
                      </div>

                      {/* PDF Download Button */}
                      <button
                        onClick={() => generateNetSalesPdf({
                          title: `PARTY-WISE NET SALES REGISTER (${data?.item?.name || itemName})`,
                          itemName: data?.item?.name || itemName,
                          dateRange: datePreset === 'ALL' ? 'All Dates' : `${startDate || 'Start'} to ${endDate || 'End'}`,
                          accountGroup: accountGroupFilter,
                          rows: filteredItemNetSalesRows,
                          totals: filteredItemNetSalesTotals,
                          caseSize: effectiveCaseSize,
                          optField2: effectiveOptField2
                        })}
                        style={{
                          padding: '0.35rem 0.75rem',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          borderRadius: '0.4rem',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                          color: '#ffffff',
                          boxShadow: '0 3px 10px rgba(16, 185, 129, 0.3)'
                        }}
                      >
                        <Download size={13} /> Net Sales PDF
                      </button>
                    </div>
                  </div>

                  <div style={{ borderRadius: '0.85rem', border: '1px solid var(--glass-border)', overflowX: 'auto', width: '100%' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem', minWidth: '700px' }}>
                    <thead style={{ background: 'var(--bg-primary)', position: 'sticky', top: 0, zIndex: 1 }}>
                      <tr style={{ color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.72rem' }}>
                        <th style={{ ...th, width: 50, textAlign: 'center' }}>Sr No</th>
                        <th style={th}>Party Name</th>
                        <th style={th}>Address</th>
                        <th style={th}>Mobile</th>
                        <th style={{ ...th, textAlign: 'right' }}>Purchase</th>
                        <th style={{ ...th, textAlign: 'right' }}>Return</th>
                        <th style={{ ...th, textAlign: 'right' }}>Net Sale</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!filteredItemNetSalesRows || filteredItemNetSalesRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                            No party sales records found matching criteria.
                          </td>
                        </tr>
                      ) : (
                        displayedNetSalesRows.map((row, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--glass-border-subtle)' }} className="hover-row">
                            <td style={{ ...td, textAlign: 'center', fontWeight: 700, color: 'var(--text-tertiary)' }}>{idx + 1}</td>
                            <td style={{ ...td, fontWeight: 600, color: 'var(--text-primary)' }}>
                              <span className="ledger-link" onClick={() => openPartyLedger(row.accountCode, row.partyName)}>
                                {row.partyName}
                              </span>
                            </td>
                            <td style={{ ...td, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{row.address || '—'}</td>
                            <td style={{ ...td, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{row.mobileNo || '—'}</td>
                            <td style={{ ...td, textAlign: 'right', color: '#10b981', fontWeight: 600 }}>
                              {fmt(row.totalSaleQty)}
                            </td>
                            <td style={{ ...td, textAlign: 'right', color: '#ef4444', fontWeight: 600 }}>
                              {fmt(row.returnQty)}
                            </td>
                            <td style={{ ...td, textAlign: 'right', color: '#06b6d4', fontWeight: 700, fontSize: '0.9rem' }}>
                              {fmt(row.netSaleQty)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {filteredItemNetSalesTotals && (
                      <tfoot>
                        <tr style={{ background: 'var(--bg-primary)', fontWeight: 700, fontSize: '0.85rem' }}>
                          <td colSpan={4} style={{ textAlign: 'right', padding: '0.75rem 1rem', color: 'var(--text-primary)' }}>
                            Total for {data?.item?.name || itemName} ({filteredItemNetSalesTotals.totalParties} Parties):
                          </td>
                          <td style={{ textAlign: 'right', padding: '0.75rem 1rem', color: '#10b981' }}>
                            {fmt(filteredItemNetSalesTotals.totalSaleQty)}
                          </td>
                          <td style={{ textAlign: 'right', padding: '0.75rem 1rem', color: '#ef4444' }}>
                            {fmt(filteredItemNetSalesTotals.returnQty)}
                          </td>
                          <td style={{ textAlign: 'right', padding: '0.75rem 1rem', color: '#06b6d4', fontSize: '0.95rem' }}>
                            {fmt(filteredItemNetSalesTotals.netSaleQty)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                  </div>
                  {filteredItemNetSalesRows.length > 25 && (
                    <div style={{ padding: '0.65rem 1.25rem', borderTop: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                      <span>Showing {displayedNetSalesRows.length} of {filteredItemNetSalesRows.length} parties</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        {netSalesVisibleCount < filteredItemNetSalesRows.length && (
                          <>
                            <button
                              type="button"
                              onClick={() => setNetSalesVisibleCount(v => Math.min(filteredItemNetSalesRows.length, v + 25))}
                              style={{ padding: '0.3rem 0.7rem', borderRadius: '0.45rem', border: '1px solid rgba(6,182,212,0.35)', background: 'rgba(6,182,212,0.12)', color: '#22d3ee', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              Show 25 More ({Math.min(25, filteredItemNetSalesRows.length - netSalesVisibleCount)})
                            </button>
                            <button
                              type="button"
                              onClick={() => setNetSalesVisibleCount(filteredItemNetSalesRows.length)}
                              style={{ padding: '0.3rem 0.7rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)', background: 'var(--bg-primary)', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              Show All ({filteredItemNetSalesRows.length})
                            </button>
                          </>
                        )}
                        {netSalesVisibleCount > 25 && (
                          <button
                            type="button"
                            onClick={() => setNetSalesVisibleCount(25)}
                            style={{ padding: '0.3rem 0.65rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)', background: 'transparent', color: 'var(--text-tertiary)', fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
                          >
                            Show First 25
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/* 📄 IN-MODAL ITEM LEDGER OFFICIAL PDF VIEWER PANEL          */}
        {/* ═══════════════════════════════════════════════════════════ */}
        {showPdfViewer && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 20,
              background: '#0f172a',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '1.25rem',
              overflow: 'hidden',
              animation: 'slideInPdfPanel 0.22s cubic-bezier(0.34, 1.2, 0.64, 1)'
            }}
          >
            <style>{`
              @keyframes slideInPdfPanel {
                from { transform: translateY(6%); opacity: 0.5; }
                to   { transform: translateY(0);  opacity: 1; }
              }
            `}</style>

            {/* Top Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.8rem 1.25rem',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-secondary)',
                flexShrink: 0,
                gap: '0.75rem',
                flexWrap: 'wrap'
              }}
            >
              {/* Left: Icon + Title + Item Details */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '8px',
                    background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: '0 2px 8px rgba(37,99,235,0.35)'
                  }}
                >
                  <FileText size={18} color="#fff" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    Item Ledger Statement PDF
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {data?.item?.name || itemName || 'Item'} {data?.item?.unit ? `(${data.item.unit})` : ''}
                  </div>
                </div>
              </div>

              {/* Right: Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                {/* Fullscreen / Maximize */}
                <button
                  onClick={() => setIsPdfMaximized(!isPdfMaximized)}
                  title={isPdfMaximized ? 'Exit fullscreen' : 'Maximize viewer'}
                  style={{
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                    borderRadius: '6px',
                    padding: '0.35rem 0.55rem',
                    fontSize: '0.76rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  {isPdfMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>

                {/* Download */}
                <a
                  href={pdfBlobUrl || pdfUrl}
                  download={pdfFileName}
                  target="_blank"
                  rel="noreferrer"
                  title="Download Item Ledger PDF"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: 'rgba(59,130,246,0.12)',
                    border: '1px solid rgba(59,130,246,0.3)',
                    borderRadius: '6px',
                    padding: '0.4rem 0.75rem',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: '#3b82f6',
                    textDecoration: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <Download size={13} />
                  Download
                </a>

                {/* Open in new tab */}
                <a
                  href={pdfBlobUrl || pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open PDF in new browser tab"
                  style={{
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                    borderRadius: '6px',
                    padding: '0.38rem 0.55rem',
                    fontSize: '0.76rem',
                    display: 'flex',
                    alignItems: 'center',
                    textDecoration: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <ExternalLink size={13} />
                </a>

                {/* Close PDF viewer */}
                <button
                  onClick={() => setShowPdfViewer(false)}
                  title="Close PDF viewer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--glass-bg-hover)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '50%',
                    width: 32,
                    height: 32,
                    cursor: 'pointer',
                    color: 'var(--text-primary)'
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Viewer Body: Loader vs Error vs Iframe */}
            <div style={{ flex: 1, position: 'relative', background: '#0f172a', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {pdfLoading && (
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 3,
                  background: 'rgba(15, 23, 42, 0.94)',
                  backdropFilter: 'blur(5px)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '1rem',
                  color: '#fff'
                }}>
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    border: '3px solid rgba(59, 130, 246, 0.2)',
                    borderTopColor: '#3b82f6',
                    animation: 'spin 0.75s linear infinite'
                  }} />
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.94rem', fontWeight: 700, color: '#f8fafc' }}>
                      Generating Official Item Ledger PDF...
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '0.3rem' }}>
                      Rendering balance sheet & stock history via Singleton Browser Pool
                    </div>
                  </div>
                </div>
              )}

              {pdfError ? (
                <div style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '3rem 2rem',
                  textAlign: 'center',
                  color: '#fff',
                  background: '#0f172a'
                }}>
                  <div style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '50%',
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ef4444',
                    marginBottom: '1rem'
                  }}>
                    <FileText size={28} />
                  </div>
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem', fontWeight: 800, color: '#f8fafc' }}>
                    Unable to Generate Item Ledger PDF
                  </h4>
                  <p style={{ maxWidth: '440px', fontSize: '0.84rem', color: '#94a3b8', lineHeight: 1.5, marginBottom: '1.5rem' }}>
                    {pdfError}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button
                      onClick={() => setPdfRetryKey(k => k + 1)}
                      style={{
                        background: '#3b82f6',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '0.6rem 1.25rem',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem'
                      }}
                    >
                      <RefreshCw size={14} /> Retry Generation
                    </button>
                    <button
                      onClick={() => setShowPdfViewer(false)}
                      style={{
                        background: 'rgba(255, 255, 255, 0.08)',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        color: '#e2e8f0',
                        borderRadius: '6px',
                        padding: '0.6rem 1.25rem',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem'
                      }}
                    >
                      ✕ Close Viewer
                    </button>
                  </div>
                </div>
              ) : pdfBlobUrl ? (
                <iframe
                  src={`${pdfBlobUrl}#toolbar=1`}
                  title="Item Ledger Official PDF Document"
                  style={{ width: '100%', height: '100%', border: 'none', background: '#1e293b' }}
                  allow="fullscreen"
                />
              ) : (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  Preparing document...
                </div>
              )}
            </div>

            {/* Bottom Bar */}
            <div
              style={{
                padding: '0.45rem 1.25rem',
                background: 'var(--bg-secondary)',
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0
              }}
            >
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                💡 Scroll to navigate · Use browser controls to zoom · Shows all inward/outward batches & running stock
              </span>
              <button
                onClick={() => setShowPdfViewer(false)}
                style={{
                  background: 'var(--glass-bg-hover)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.45rem',
                  padding: '0.3rem 0.85rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer'
                }}
              >
                ✕ Close Viewer
              </button>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════ */}
        {/* 🔔 IN-MODAL AUTO STOCK ALERT MANAGER DIALOG                */}
        {/* ═══════════════════════════════════════════════════════════ */}
        {showStockAlert && (
          <div
            data-nested-modal="true"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 10050,
              backgroundColor: 'rgba(15, 23, 42, 0.75)',
              backdropFilter: 'blur(10px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              animation: 'fadeInAlert 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
            onClick={() => setShowStockAlert(false)}
          >
            <style>{`
              @keyframes fadeInAlert {
                from { opacity: 0; transform: scale(0.97); }
                to { opacity: 1; transform: scale(1); }
              }
            `}</style>
            <div
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--glass-border)',
                borderRadius: '1.25rem',
                width: '100%',
                maxWidth: '740px',
                maxHeight: '92vh',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.65)',
                overflow: 'hidden'
              }}
              onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div
                style={{
                  padding: '1.15rem 1.4rem',
                  borderBottom: '1px solid var(--glass-border)',
                  background: 'linear-gradient(180deg, var(--glass-bg-hover) 0%, var(--glass-bg-subtle) 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  flexShrink: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: '0.85rem',
                      background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.3) 100%)',
                      border: '1px solid rgba(16, 185, 129, 0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      boxShadow: '0 0 15px rgba(16, 185, 129, 0.2)'
                    }}
                  >
                    <BellRing size={20} color="#10b981" />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
                        Auto Stock Movement & Alert Rule
                      </h3>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          padding: '0.15rem 0.55rem',
                          borderRadius: '0.35rem',
                          background: 'var(--badge-blue-bg)',
                          color: 'var(--badge-blue-text)',
                          border: '1px solid var(--glass-border)',
                          fontWeight: 600,
                          maxWidth: '220px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                        title={data?.item?.name || itemName || 'Item'}
                      >
                        📦 {data?.item?.name || itemName || 'Item'}
                      </span>
                    </div>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      Auto-dispatches WhatsApp alert with attached PDF report whenever item moves or changes
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowStockAlert(false)}
                  style={{
                    background: 'var(--glass-bg-hover)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem',
                    padding: '0.35rem 0.65rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    fontSize: '0.76rem',
                    transition: 'all 0.15s ease'
                  }}
                  title="Close popup (Esc)"
                >
                  <X size={15} />
                  <kbd style={{ fontSize: '0.65rem', padding: '0.08rem 0.35rem', borderRadius: '0.25rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', color: 'var(--text-tertiary)', fontWeight: 600 }}>ESC</kbd>
                </button>
              </div>

              {/* Item Snapshot Context Bar */}
              <div
                style={{
                  padding: '0.75rem 1.4rem',
                  background: 'var(--glass-bg-subtle)',
                  borderBottom: '1px solid var(--glass-border)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                  gap: '0.75rem',
                  fontSize: '0.8rem',
                  flexShrink: 0
                }}
              >
                <div style={{ background: 'var(--bg-secondary)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Current Balance</div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: (data?.closingBalance || 0) <= 0 ? 'var(--accent-danger)' : ((data?.closingBalance || 0) <= alertThreshold ? 'var(--accent-warning)' : 'var(--accent-success)') }}>
                    {fmt(data?.closingBalance || 0)} <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>{data?.item?.unit || 'PCS'}</span>
                  </div>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Total Sale / Outward</div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {fmt(salesOutwardVal || 0)} <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>{data?.item?.unit || 'PCS'}</span>
                  </div>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Total Opening</div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {fmt(openingStockVal || 0)} <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>{data?.item?.unit || 'PCS'}</span>
                  </div>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Item Group</div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    🏷️ {data?.item?.parentGrp || 'General'}
                  </div>
                </div>
              </div>

              {/* Sub-Tabs: Active Rules vs Create Rule */}
              <div
                style={{
                  display: 'flex',
                  gap: '0.5rem',
                  padding: '0.65rem 1.4rem',
                  borderBottom: '1px solid var(--glass-border)',
                  background: 'var(--glass-bg-subtle)',
                  flexShrink: 0
                }}
              >
                <button
                  type="button"
                  onClick={() => setAlertActiveTab('CREATE')}
                  style={{
                    padding: '0.45rem 0.95rem',
                    borderRadius: '0.5rem',
                    border: alertActiveTab === 'CREATE' ? 'none' : '1px solid var(--border-subtle)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: alertActiveTab === 'CREATE' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'var(--bg-secondary)',
                    color: alertActiveTab === 'CREATE' ? '#ffffff' : 'var(--text-secondary)',
                    boxShadow: alertActiveTab === 'CREATE' ? '0 2px 8px rgba(16, 185, 129, 0.28)' : 'none'
                  }}
                >
                  <Plus size={14} /> Configure Stock Alert Rule
                </button>

                <button
                  type="button"
                  onClick={() => setAlertActiveTab('RULES')}
                  style={{
                    padding: '0.45rem 0.95rem',
                    borderRadius: '0.5rem',
                    border: alertActiveTab === 'RULES' ? 'none' : '1px solid var(--border-subtle)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: alertActiveTab === 'RULES' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                    color: alertActiveTab === 'RULES' ? '#ffffff' : 'var(--text-secondary)',
                    boxShadow: alertActiveTab === 'RULES' ? '0 2px 8px rgba(37, 99, 235, 0.25)' : 'none'
                  }}
                >
                  <Bell size={14} /> Active Rules ({itemAlertInfo?.monitoredByRules?.length || 0})
                </button>
              </div>

              {/* Modal Body */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.4rem' }}>
                {alertActiveTab === 'RULES' ? (
                  /* Active Rules List */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {itemAlertLoading ? (
                      <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                        <RefreshCw size={20} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                        <div>Loading alert rules…</div>
                      </div>
                    ) : itemAlertInfo?.monitoredByRules && itemAlertInfo.monitoredByRules.length > 0 ? (
                      itemAlertInfo.monitoredByRules.map(rule => (
                        <div
                          key={rule.id}
                          style={{
                            background: 'var(--glass-bg-hover)',
                            border: `1px solid ${rule.isActive ? 'rgba(16, 185, 129, 0.35)' : 'var(--glass-border)'}`,
                            borderRadius: '0.75rem',
                            padding: '1rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.65rem'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>{rule.name}</strong>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  padding: '0.1rem 0.45rem',
                                  borderRadius: '0.25rem',
                                  background: rule.isActive ? 'var(--badge-green-bg)' : 'var(--glass-bg-hover)',
                                  color: rule.isActive ? 'var(--badge-green-text)' : 'var(--text-tertiary)',
                                  border: '1px solid var(--glass-border)',
                                  fontWeight: 700
                                }}
                              >
                                {rule.isActive ? '● ACTIVE' : '○ PAUSED'}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleSendTestAlert(rule.id)}
                                disabled={testSending}
                                style={{
                                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                  color: '#fff',
                                  border: 'none',
                                  borderRadius: '0.4rem',
                                  padding: '0.3rem 0.65rem',
                                  fontSize: '0.74rem',
                                  fontWeight: 600,
                                  cursor: testSending ? 'wait' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  boxShadow: '0 2px 6px rgba(16, 185, 129, 0.25)'
                                }}
                                title="Send WhatsApp alert now to test"
                              >
                                <Send size={12} /> {testSending ? 'Sending…' : 'Test Send'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleRule(rule)}
                                style={{
                                  background: 'var(--glass-bg-subtle)',
                                  border: '1px solid var(--glass-border)',
                                  color: 'var(--text-secondary)',
                                  borderRadius: '0.4rem',
                                  padding: '0.3rem 0.6rem',
                                  fontSize: '0.74rem',
                                  cursor: 'pointer'
                                }}
                              >
                                {rule.isActive ? 'Pause' : 'Activate'}
                              </button>
                              {rule.isExplicit && (
                                <button
                                  type="button"
                                  onClick={() => handleDetachFromRule(rule.id)}
                                  style={{
                                    background: 'var(--badge-red-bg)',
                                    border: '1px solid var(--badge-red-bg)',
                                    color: 'var(--badge-red-text)',
                                    borderRadius: '0.4rem',
                                    padding: '0.3rem 0.55rem',
                                    fontSize: '0.74rem',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem'
                                  }}
                                  title="Remove item from this rule"
                                >
                                  <Trash2 size={12} /> Detach
                                </button>
                              )}
                            </div>
                          </div>

                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.45rem' }}>
                            <div>📱 WhatsApp: <strong style={{ color: 'var(--text-primary)' }}>{rule.whatsappNumber}</strong></div>
                            <div>
                              🎯 Trigger: <strong style={{ color: 'var(--text-primary)' }}>
                                {rule.triggerCondition === 'MOVEMENT_ONLY' 
                                  ? `📦 Movement (${rule.movementDirection === 'OUTWARD' ? '📤 Sales' : (rule.movementDirection === 'INWARD' ? '📥 Purchase' : '🔄 Both')}, ≥ ${rule.minMovementQty || 1} ${data?.item?.unit || 'PCS'})`
                                  : `${rule.triggerCondition} (≤ ${rule.stockThreshold})`}
                              </strong>
                            </div>
                            <div>
                              ⏱️ Frequency: <strong style={{ color: '#10b981' }}>
                                {rule.interval === 'INSTANT' 
                                  ? '⚡ Instant (Every Bill)' 
                                  : (rule.interval === 'THROTTLED_30M' || rule.cooldownMinutes === 30 
                                      ? '⏱️ Max 1 per 30 mins' 
                                      : (rule.interval === 'THROTTLED_1H' || rule.cooldownMinutes === 60 
                                          ? '⏳ Max 1 per hour' 
                                          : `🌙 Daily Digest at ${rule.scheduleTime || '20:00'}`))}
                              </strong>
                            </div>
                            <div>📅 Duration: <strong style={{ color: 'var(--text-primary)' }}>{rule.dataDuration === 'START_TO_TODAY' ? 'Start Date to Today' : (rule.dataDuration || 'ALL')}</strong></div>
                            <div>📎 PDF Report: <strong style={{ color: rule.attachPdf ? '#10b981' : 'var(--text-tertiary)' }}>{rule.attachPdf ? 'Item Ledger PDF Attached ✅' : 'Text Only (No PDF)'}</strong></div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div style={{ textAlign: 'center', padding: '2rem', background: 'var(--glass-bg-subtle)', borderRadius: '0.75rem', border: '1px dashed var(--glass-border-strong)' }}>
                        <div style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>🔕</div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>No Active Alert Rules Monitoring This Item</div>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0 0 1rem' }}>
                          Create an automated alert rule to receive WhatsApp notifications with PDF attached whenever movement occurs or stock is low.
                        </p>
                        <button
                          type="button"
                          onClick={() => setAlertActiveTab('CREATE')}
                          style={{
                            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '0.5rem',
                            padding: '0.45rem 1rem',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
                          }}
                        >
                          <Plus size={14} /> Configure Alert Rule Now
                        </button>
                      </div>
                    )}

                    {/* Available Rules to attach */}
                    {itemAlertInfo?.availableRules && itemAlertInfo.availableRules.length > 0 && (
                      <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--glass-border)' }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                          ➕ Or add this item to an existing stock alert rule:
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          {itemAlertInfo.availableRules.map(availRule => (
                            <div
                              key={availRule.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '0.55rem 0.85rem',
                                background: 'var(--glass-bg-hover)',
                                borderRadius: '0.5rem',
                                border: '1px solid var(--glass-border)',
                                fontSize: '0.8rem'
                              }}
                            >
                              <div>
                                <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{availRule.name}</span>
                                <span style={{ color: 'var(--text-tertiary)', marginLeft: '0.5rem' }}>({availRule.whatsappNumber})</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAttachToRule(availRule.id)}
                                style={{
                                  background: 'var(--badge-blue-bg)',
                                  border: '1px solid var(--glass-border)',
                                  color: 'var(--badge-blue-text)',
                                  borderRadius: '0.35rem',
                                  padding: '0.25rem 0.6rem',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  cursor: 'pointer'
                                }}
                              >
                                + Add Item
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Create Rule Form */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
                    {/* Quick Presets */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                        ⚡ Quick Presets
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.5rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setAlertCondition('MOVEMENT_ONLY');
                            setAlertDuration('START_TO_TODAY');
                            setAlertLanguage('MOVEMENT');
                            setAlertAttachPdf(true);
                            setAlertRuleName(`Stock Movement Alert: ${data?.item?.name || itemName || itemCode}`);
                          }}
                          style={{
                            padding: '0.65rem 0.75rem',
                            borderRadius: '0.65rem',
                            border: alertCondition === 'MOVEMENT_ONLY' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                            background: alertCondition === 'MOVEMENT_ONLY' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-secondary)',
                            color: alertCondition === 'MOVEMENT_ONLY' ? '#10b981' : 'var(--text-secondary)',
                            textAlign: 'left',
                            cursor: 'pointer',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            boxShadow: alertCondition === 'MOVEMENT_ONLY' ? '0 2px 10px rgba(16, 185, 129, 0.2)' : 'none',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div>📦 Movement Alert</div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 500, color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>Auto send on Sale/Inward + PDF</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAlertCondition('LOW_STOCK');
                            setAlertThreshold(10);
                            setAlertRuleName(`Low Stock Alert: ${data?.item?.name || itemName || itemCode}`);
                          }}
                          style={{
                            padding: '0.65rem 0.75rem',
                            borderRadius: '0.65rem',
                            border: alertCondition === 'LOW_STOCK' ? '1.5px solid var(--badge-amber-text)' : '1px solid var(--border-subtle)',
                            background: alertCondition === 'LOW_STOCK' ? 'var(--badge-amber-bg)' : 'var(--bg-secondary)',
                            color: alertCondition === 'LOW_STOCK' ? 'var(--badge-amber-text)' : 'var(--text-secondary)',
                            textAlign: 'left',
                            cursor: 'pointer',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div>⚠️ Low Stock (≤ 10)</div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 500, color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>Alert when stock is low</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAlertCondition('OUT_OF_STOCK');
                            setAlertThreshold(0);
                            setAlertRuleName(`Out of Stock Alert: ${data?.item?.name || itemName || itemCode}`);
                          }}
                          style={{
                            padding: '0.65rem 0.75rem',
                            borderRadius: '0.65rem',
                            border: alertCondition === 'OUT_OF_STOCK' ? '1.5px solid var(--badge-red-text)' : '1px solid var(--border-subtle)',
                            background: alertCondition === 'OUT_OF_STOCK' ? 'var(--badge-red-bg)' : 'var(--bg-secondary)',
                            color: alertCondition === 'OUT_OF_STOCK' ? 'var(--badge-red-text)' : 'var(--text-secondary)',
                            textAlign: 'left',
                            cursor: 'pointer',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div>🚨 Out of Stock (0)</div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 500, color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>Immediate zero alert</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAlertCondition('ALL');
                            setAlertRuleName(`Daily Stock: ${data?.item?.name || itemName || itemCode}`);
                          }}
                          style={{
                            padding: '0.65rem 0.75rem',
                            borderRadius: '0.65rem',
                            border: alertCondition === 'ALL' ? '1.5px solid var(--badge-blue-text)' : '1px solid var(--border-subtle)',
                            background: alertCondition === 'ALL' ? 'var(--badge-blue-bg)' : 'var(--bg-secondary)',
                            color: alertCondition === 'ALL' ? 'var(--badge-blue-text)' : 'var(--text-secondary)',
                            textAlign: 'left',
                            cursor: 'pointer',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div>📊 Daily Digest</div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 500, color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>Scheduled daily recap</div>
                        </button>
                      </div>
                    </div>

                    {/* Date Duration & Report Period Selector */}
                    <div style={{ background: 'var(--glass-bg-hover)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '0.9rem' }}>
                      <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Calendar size={13} color="var(--accent-primary)" /> Movement & Report Duration Period *
                      </label>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.45rem', marginBottom: '0.75rem' }}>
                        {[
                          { id: 'START_TO_TODAY', label: '📅 Start Date to Today' },
                          { id: 'CUSTOM', label: '📆 Custom Range' },
                          { id: 'TODAY', label: '⚡ Today Only' },
                          { id: 'ALL', label: '🌐 All Time' }
                        ].map(dur => (
                          <button
                            key={dur.id}
                            type="button"
                            onClick={() => setAlertDuration(dur.id)}
                            style={{
                              padding: '0.5rem 0.6rem',
                              borderRadius: '0.5rem',
                              border: alertDuration === dur.id ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                              background: alertDuration === dur.id ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-secondary)',
                              color: alertDuration === dur.id ? '#10b981' : 'var(--text-secondary)',
                              textAlign: 'center',
                              cursor: 'pointer',
                              fontSize: '0.76rem',
                              fontWeight: alertDuration === dur.id ? 700 : 500,
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {dur.label}
                          </button>
                        ))}
                      </div>

                      {alertDuration === 'START_TO_TODAY' && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', alignItems: 'center' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: '0.25rem' }}>
                              Start Date (Opening Calculated From)
                            </label>
                            <input
                              type="date"
                              value={alertDateFrom}
                              onChange={e => setAlertDateFrom(e.target.value)}
                              style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '0.5rem',
                                padding: '0.5rem 0.75rem',
                                color: 'var(--text-primary)',
                                fontSize: '0.82rem'
                              }}
                            />
                          </div>
                          <div style={{ background: 'var(--bg-secondary)', padding: '0.65rem 0.85rem', borderRadius: '0.5rem', border: '1px dashed var(--glass-border-strong)' }}>
                            <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 700, textTransform: 'uppercase' }}>
                              → End Date: Today ({new Date().toLocaleDateString('en-IN')})
                            </div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                              Calculates Total Opening from {alertDateFrom || 'Start'} and tracks movements up to Today.
                            </div>
                          </div>
                        </div>
                      )}

                      {alertDuration === 'CUSTOM' && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: '0.25rem' }}>
                              Start Date *
                            </label>
                            <input
                              type="date"
                              value={alertDateFrom}
                              onChange={e => setAlertDateFrom(e.target.value)}
                              style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '0.5rem',
                                padding: '0.5rem 0.75rem',
                                color: 'var(--text-primary)',
                                fontSize: '0.82rem'
                              }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: '0.25rem' }}>
                              End Date *
                            </label>
                            <input
                              type="date"
                              value={alertDateTo}
                              onChange={e => setAlertDateTo(e.target.value)}
                              style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '0.5rem',
                                padding: '0.5rem 0.75rem',
                                color: 'var(--text-primary)',
                                fontSize: '0.82rem'
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {alertDuration === 'TODAY' && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '0.55rem 0.85rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                          ⚡ Evaluating stock movement and sales recorded exclusively for Today ({new Date().toLocaleDateString('en-IN')}).
                        </div>
                      )}
                    </div>

                    {/* Rule Name & Mobile */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                          Alert Rule Name *
                        </label>
                        <input
                          type="text"
                          value={alertRuleName}
                          onChange={e => setAlertRuleName(e.target.value)}
                          placeholder={`Stock Movement Alert: ${itemName || 'Item'}`}
                          style={{
                            width: '100%',
                            boxSizing: 'border-box',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '0.5rem',
                            padding: '0.55rem 0.75rem',
                            color: 'var(--text-primary)',
                            fontSize: '0.84rem'
                          }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                          WhatsApp Mobile Number *
                        </label>
                        <input
                          type="tel"
                          value={alertPhone}
                          onChange={e => setAlertPhone(e.target.value)}
                          placeholder="e.g. 9876543210 or 919876543210"
                          style={{
                            width: '100%',
                            boxSizing: 'border-box',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '0.5rem',
                            padding: '0.55rem 0.75rem',
                            color: 'var(--text-primary)',
                            fontSize: '0.84rem'
                          }}
                        />
                      </div>
                    </div>

                    {/* Trigger Condition, Direction & Anti-Spam Throttling Card */}
                    <div style={{ background: 'var(--glass-bg-hover)', border: '1px solid var(--glass-border)', borderRadius: '0.85rem', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', alignItems: 'center' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                            Trigger Mode
                          </label>
                          <select
                            value={alertCondition}
                            onChange={e => setAlertCondition(e.target.value)}
                            style={{
                              width: '100%',
                              boxSizing: 'border-box',
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '0.5rem',
                              padding: '0.55rem 0.75rem',
                              color: 'var(--text-primary)',
                              fontSize: '0.84rem',
                              fontWeight: 600
                            }}
                          >
                            <option value="MOVEMENT_ONLY">📦 Movement in Item (Sales / Purchase / Inward)</option>
                            <option value="LOW_STOCK">⚠️ Low Stock (≤ Reorder Threshold)</option>
                            <option value="OUT_OF_STOCK">🚨 Out of Stock (Stock reaches 0)</option>
                            <option value="ALL">📋 All / Scheduled Inventory Digest</option>
                          </select>
                        </div>

                        {alertCondition === 'LOW_STOCK' && (
                          <div>
                            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                              Stock Threshold ({data?.item?.unit || 'PCS'})
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={alertThreshold}
                              onChange={e => setAlertThreshold(e.target.value)}
                              style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '0.5rem',
                                padding: '0.55rem 0.75rem',
                                color: 'var(--text-primary)',
                                fontSize: '0.84rem'
                              }}
                            />
                          </div>
                        )}

                        {alertInterval === 'DAILY_DIGEST' && (
                          <div>
                            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                              EOD Digest Delivery Time
                            </label>
                            <input
                              type="time"
                              value={alertScheduleTime}
                              onChange={e => setAlertScheduleTime(e.target.value)}
                              style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '0.5rem',
                                padding: '0.55rem 0.75rem',
                                color: 'var(--text-primary)',
                                fontSize: '0.84rem'
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {/* ── Movement Direction Selector (When Movement Alert is active) ── */}
                      {alertCondition === 'MOVEMENT_ONLY' && (
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                            📤 Movement Direction Filter
                          </label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.45rem' }}>
                            {[
                              { id: 'OUTWARD', label: '📤 Sales / Outward Only', desc: 'Most common (dispatches on bill sales)' },
                              { id: 'INWARD', label: '📥 Purchase / Inward Only', desc: 'Dispatches when new stock arrives' },
                              { id: 'BOTH', label: '🔄 Both Inward & Outward', desc: 'Dispatches on any inventory change' }
                            ].map(dir => (
                              <button
                                key={dir.id}
                                type="button"
                                onClick={() => setAlertMovementDirection(dir.id)}
                                style={{
                                  padding: '0.55rem 0.7rem',
                                  borderRadius: '0.55rem',
                                  border: alertMovementDirection === dir.id ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                  background: alertMovementDirection === dir.id ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-secondary)',
                                  color: alertMovementDirection === dir.id ? '#10b981' : 'var(--text-secondary)',
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  fontSize: '0.78rem',
                                  fontWeight: alertMovementDirection === dir.id ? 700 : 500,
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <div>{dir.label}</div>
                                <div style={{ fontSize: '0.67rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>{dir.desc}</div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* ── Minimum Movement Threshold ── */}
                      {alertCondition === 'MOVEMENT_ONLY' && (
                        <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem 0.9rem', borderRadius: '0.6rem', border: '1px solid var(--glass-border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.35rem' }}>
                            <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                              🎯 Minimum Movement Quantity Threshold
                            </label>
                            <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                              {[1, 5, 10, 25, 50].map(q => (
                                <button
                                  key={q}
                                  type="button"
                                  onClick={() => setAlertMinQty(q)}
                                  style={{
                                    padding: '0.18rem 0.45rem',
                                    borderRadius: '0.3rem',
                                    border: Number(alertMinQty) === q ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                                    background: Number(alertMinQty) === q ? 'rgba(16, 185, 129, 0.22)' : 'var(--glass-bg-subtle)',
                                    color: Number(alertMinQty) === q ? '#10b981' : 'var(--text-secondary)',
                                    fontSize: '0.7rem',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                  }}
                                >
                                  ≥ {q}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.65rem', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Only alert if moved qty ≥</span>
                              <input
                                type="number"
                                min="0.01"
                                step="any"
                                value={alertMinQty}
                                onChange={e => setAlertMinQty(e.target.value)}
                                style={{
                                  width: '90px',
                                  background: 'var(--bg-elevated)',
                                  border: '1px solid var(--border-subtle)',
                                  borderRadius: '0.45rem',
                                  padding: '0.4rem 0.6rem',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.84rem',
                                  fontWeight: 700,
                                  textAlign: 'center'
                                }}
                              />
                              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>{data?.item?.unit || 'PCS'}</span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                              🛡️ Ignores minor sample issuances or single retail scans to avoid WhatsApp flood.
                            </div>
                          </div>
                        </div>
                      )}

                      {/* ── Smart Anti-Spam & Frequency Cooldown Controller ── */}
                      <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                          <Clock size={13} color="#10b981" /> Smart Frequency & Anti-Spam Cooldown *
                        </label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.45rem' }}>
                          {[
                            { id: 'INSTANT', label: '⚡ Instant', desc: 'Dispatches on every bill' },
                            { id: 'THROTTLED_30M', label: '⏱️ 30 Mins', desc: 'Max 1 message per 30 mins' },
                            { id: 'THROTTLED_1H', label: '⏳ 1 Hour', desc: 'Max 1 message per hour' },
                            { id: 'DAILY_DIGEST', label: '🌙 Daily 8:00 PM', desc: 'Silent; sends 1 EOD recap' }
                          ].map(freq => (
                            <button
                              key={freq.id}
                              type="button"
                              onClick={() => {
                                setAlertInterval(freq.id);
                                if (freq.id === 'DAILY_DIGEST') setAlertScheduleTime('20:00');
                              }}
                              style={{
                                padding: '0.55rem 0.65rem',
                                borderRadius: '0.55rem',
                                border: alertInterval === freq.id ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                background: alertInterval === freq.id ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-secondary)',
                                color: alertInterval === freq.id ? '#10b981' : 'var(--text-secondary)',
                                textAlign: 'left',
                                cursor: 'pointer',
                                fontSize: '0.78rem',
                                fontWeight: alertInterval === freq.id ? 700 : 500,
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <div>{freq.label}</div>
                              <div style={{ fontSize: '0.67rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>{freq.desc}</div>
                            </button>
                          ))}
                        </div>

                        {/* Frequency Helper Explanation */}
                        <div style={{ marginTop: '0.5rem', background: 'var(--bg-secondary)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.73rem', color: 'var(--text-secondary)', border: '1px dashed var(--glass-border-strong)' }}>
                          {alertInterval === 'INSTANT' && (
                            <span>⚡ <strong>Instant Mode:</strong> Dispatches WhatsApp alert and attaches freshly generated PDF immediately after each bill is entered and synced from Busy.</span>
                          )}
                          {alertInterval === 'THROTTLED_30M' && (
                            <span>⏱️ <strong>30-Minute Cooldown:</strong> If 15 bills are entered within 30 minutes, only 1 consolidated alert is sent. Next alert waits at least 30 minutes.</span>
                          )}
                          {alertInterval === 'THROTTLED_1H' && (
                            <span>⏳ <strong>1-Hour Cooldown:</strong> Ideal for high-turnover items. Limits alerts to at most 1 per hour, updating latest running balance and PDF.</span>
                          )}
                          {alertInterval === 'DAILY_DIGEST' && (
                            <span>🌙 <strong>End of Day Digest:</strong> Completely silent during peak working hours. At {alertScheduleTime || '20:00'} (8:00 PM), sends a single complete movement summary with full item ledger PDF.</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* PDF Attachment Toggle */}
                    <div
                      style={{
                        background: 'var(--glass-bg-hover)',
                        border: alertAttachPdf ? '1.5px solid rgba(16, 185, 129, 0.4)' : '1px solid var(--glass-border)',
                        borderRadius: '0.75rem',
                        padding: '0.85rem 1rem',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={alertAttachPdf}
                          onChange={e => setAlertAttachPdf(e.target.checked)}
                          style={{ width: 18, height: 18, accentColor: '#10b981', cursor: 'pointer' }}
                        />
                        <div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            📎 Attach Official Item Ledger PDF Report
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                            Generates complete high-resolution item ledger PDF with period opening, all movement transactions, and closing balance.
                          </div>
                        </div>
                      </label>
                    </div>

                    {/* WhatsApp Format & Authentic Live Chat Preview */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                          WhatsApp Message Format & Live Preview
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => {
                              const repTitle = alertDuration === 'CUSTOM' && alertDateFrom && alertDateTo
                                ? `REPORT (${new Date(alertDateFrom).toLocaleDateString('en-IN')} - ${new Date(alertDateTo).toLocaleDateString('en-IN')})`
                                : 'TODAY REPORT';
                              const unitStr = data?.item?.unit || 'PCS';
                              let lines = [
                                `ITEM NAME : ${data?.item?.name || itemName || 'Item'}`,
                                `${repTitle}`,
                                `TOTAL OPENING : ${fmt(openingStockVal || 0)} ${unitStr}`
                              ];
                              if (alertMovementDirection === 'OUTWARD') {
                                lines.push(`TODAY SALE : ${fmt(salesOutwardVal || 0)} ${unitStr}`);
                              } else if (alertMovementDirection === 'INWARD') {
                                lines.push(`TODAY PURCHASE : ${fmt(purchasedInwardVal || 0)} ${unitStr}`);
                              } else {
                                lines.push(`TODAY SALE : ${fmt(salesOutwardVal || 0)} ${unitStr}`);
                                lines.push(`TODAY PURCHASE : ${fmt(purchasedInwardVal || 0)} ${unitStr}`);
                              }
                              const caseStr = formatCaseBreakdown(data?.closingBalance, effectiveCaseSize);
                              lines.push(`TODAY BALANCE : ${fmt(data?.closingBalance || 0)} ${unitStr}${caseStr ? ` ${caseStr}` : ''}`);
                              if (effectiveCaseSize > 0) lines.push(`CASE SIZE : ${effectiveCaseSize}`);
                              if (alertAttachPdf) lines.push('\n📎 Item Ledger PDF report attached.');
                              handleCopyPreview(lines.join('\n'));
                            }}
                            style={{
                              background: 'var(--glass-bg-subtle)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-secondary)',
                              borderRadius: '0.4rem',
                              padding: '0.25rem 0.55rem',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem'
                            }}
                            title="Copy formatted WhatsApp text to clipboard"
                          >
                            {copiedText ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                            {copiedText ? 'Copied!' : 'Copy Text'}
                          </button>
                          <select
                            value={alertLanguage}
                            onChange={e => setAlertLanguage(e.target.value)}
                            style={{
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '0.45rem',
                              padding: '0.3rem 0.6rem',
                              color: 'var(--text-primary)',
                              fontSize: '0.76rem',
                              fontWeight: 600
                            }}
                          >
                            <option value="MOVEMENT">📦 Today Movement Format (User Format)</option>
                            <option value="MARATHI">मराठी (दैनिक अहवाल)</option>
                            <option value="HINDI">हिंदी (दैनिक अलर्ट)</option>
                            <option value="ENGLISH">English (Daily Digest)</option>
                            <option value="CLEAN">Clean Format (Item = Stock)</option>
                          </select>
                        </div>
                      </div>

                      {/* WhatsApp Authentic Chat Bubble */}
                      <div
                        style={{
                          background: 'linear-gradient(180deg, #0b141a 0%, #111b21 100%)',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                          borderRadius: '0.85rem',
                          padding: '1rem',
                          boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.4)'
                        }}
                      >
                        <div style={{ fontSize: '0.7rem', color: '#25d366', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#25d366', boxShadow: '0 0 6px #25d366' }} />
                            WhatsApp Preview • {alertPhone || 'Recipient Phone'}
                          </div>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.65rem', padding: '0.08rem 0.4rem', borderRadius: '0.25rem', background: 'rgba(37, 211, 102, 0.15)', color: '#25d366', border: '1px solid rgba(37, 211, 102, 0.3)' }}>
                              {alertMovementDirection === 'OUTWARD' ? '📤 Sales Only' : (alertMovementDirection === 'INWARD' ? '📥 Purchase Only' : '🔄 In/Out')}
                            </span>
                            <span style={{ fontSize: '0.65rem', padding: '0.08rem 0.4rem', borderRadius: '0.25rem', background: 'rgba(255, 255, 255, 0.1)', color: '#e9edef' }}>
                              ≥ {alertMinQty} {data?.item?.unit || 'PCS'}
                            </span>
                            <span style={{ fontSize: '0.65rem', padding: '0.08rem 0.4rem', borderRadius: '0.25rem', background: 'rgba(255, 255, 255, 0.1)', color: '#e9edef' }}>
                              {alertInterval === 'INSTANT' ? '⚡ Instant' : (alertInterval === 'THROTTLED_30M' ? '⏱️ 30m Throttle' : (alertInterval === 'THROTTLED_1H' ? '⏳ 1h Throttle' : '🌙 Daily 8 PM'))}
                            </span>
                          </div>
                        </div>

                        {/* WhatsApp Message Bubble */}
                        <div
                          style={{
                            background: '#005c4b',
                            color: '#e9edef',
                            borderRadius: '0.65rem',
                            borderTopLeftRadius: '0.15rem',
                            padding: '0.75rem 0.85rem',
                            fontSize: '0.82rem',
                            lineHeight: '1.45',
                            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                            maxWidth: '460px',
                            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.3)'
                          }}
                        >
                          {alertLanguage === 'MOVEMENT' ? (
                            <div style={{ whiteSpace: 'pre-wrap' }}>
                              <strong style={{ color: '#ffffff' }}>ITEM NAME : {data?.item?.name || itemName || 'Item'}</strong>{'\n'}
                              {alertDuration === 'CUSTOM' && alertDateFrom && alertDateTo
                                ? `REPORT (${new Date(alertDateFrom).toLocaleDateString('en-IN')} - ${new Date(alertDateTo).toLocaleDateString('en-IN')})`
                                : 'TODAY REPORT'}{'\n'}
                              TOTAL OPENING : {fmt(openingStockVal || 0)} {data?.item?.unit || 'PCS'}{'\n'}
                              {alertMovementDirection === 'OUTWARD' && (
                                <>TODAY SALE : {fmt(salesOutwardVal || 0)} {data?.item?.unit || 'PCS'}{'\n'}</>
                              )}
                              {alertMovementDirection === 'INWARD' && (
                                <>TODAY PURCHASE : {fmt(purchasedInwardVal || 0)} {data?.item?.unit || 'PCS'}{'\n'}</>
                              )}
                              {alertMovementDirection === 'BOTH' && (
                                <>
                                  TODAY SALE : {fmt(salesOutwardVal || 0)} {data?.item?.unit || 'PCS'}{'\n'}
                                  TODAY PURCHASE : {fmt(purchasedInwardVal || 0)} {data?.item?.unit || 'PCS'}{'\n'}
                                </>
                              )}
                              TODAY BALANCE : {fmt(data?.closingBalance || 0)} {data?.item?.unit || 'PCS'}
                              {effectiveCaseSize > 0 && `\nCASE SIZE : ${effectiveCaseSize} ${formatCaseBreakdown(data?.closingBalance, effectiveCaseSize) || ''}`}
                            </div>
                          ) : alertLanguage === 'CLEAN' ? (
                            <div style={{ whiteSpace: 'pre-wrap' }}>
                              {alertRuleName || 'Stock Alert'} :{'\n\n'}
                              {data?.item?.name || itemName || 'Item'} ={'\n'}
                              {fmt(data?.closingBalance || 0)} {data?.item?.unit || 'PCS'}
                            </div>
                          ) : alertLanguage === 'HINDI' ? (
                            <div style={{ whiteSpace: 'pre-wrap' }}>
                              📢 *दैनिक स्टॉक अलर्ट: {alertRuleName || 'Stock Alert'}*{'\n'}
                              📅 दिनांक: {new Date().toLocaleDateString('en-IN')}{'\n\n'}
                              📦 *उत्पाद:* {data?.item?.name || itemName || 'Item'}{'\n'}
                              📊 *कुल स्टॉक:* {fmt(data?.closingBalance || 0)} {data?.item?.unit || 'PCS'}{'\n'}
                              🎯 *अलर्ट सीमा:* ≤ {alertThreshold} {data?.item?.unit || 'PCS'}{'\n'}
                              {(data?.closingBalance || 0) <= alertThreshold ? '⚠️ *कम स्टॉक चेतावनी!*' : '✅ *स्टॉक सुरक्षित है*'}{'\n\n'}
                              _BusySync द्वारा स्वचालित भेजा गया._
                            </div>
                          ) : alertLanguage === 'ENGLISH' ? (
                            <div style={{ whiteSpace: 'pre-wrap' }}>
                              📢 *Stock Alert: ${alertRuleName || 'Stock Alert'}*{'\n'}
                              📅 Date: {new Date().toLocaleDateString('en-IN')}{'\n\n'}
                              📦 *Item:* {data?.item?.name || itemName || 'Item'}{'\n'}
                              📊 *Current Balance:* {fmt(data?.closingBalance || 0)} {data?.item?.unit || 'PCS'}{'\n'}
                              🎯 *Threshold:* ≤ {alertThreshold} {data?.item?.unit || 'PCS'}{'\n'}
                              {(data?.closingBalance || 0) <= alertThreshold ? '⚠️ *Low Stock Warning!*' : '✅ *Stock is Healthy*'}{'\n\n'}
                              _Automated stock alert via BusySync._
                            </div>
                          ) : (
                            <div style={{ whiteSpace: 'pre-wrap' }}>
                              📢 *दैनिक स्टॉक अहवाल: {alertRuleName || 'Stock Alert'}*{'\n'}
                              📅 तारीख: {new Date().toLocaleDateString('en-IN')}{'\n\n'}
                              📦 *उत्पादन:* {data?.item?.name || itemName || 'Item'}{'\n'}
                              📊 *शिल्लक साठा:* {fmt(data?.closingBalance || 0)} {data?.item?.unit || 'PCS'}{'\n'}
                              🎯 *अलर्ट मर्यादा:* ≤ {alertThreshold} {data?.item?.unit || 'PCS'}{'\n'}
                              {(data?.closingBalance || 0) <= alertThreshold ? '⚠️ *कमी साठा चेतावणी!*' : '✅ *साठा सुरक्षित आहे*'}{'\n\n'}
                              _BusySync द्वारे स्वयंचलित पाठवले._
                            </div>
                          )}

                          {/* PDF Attachment preview inside bubble */}
                          {alertAttachPdf && (
                            <div
                              style={{
                                marginTop: '0.65rem',
                                paddingTop: '0.55rem',
                                borderTop: '1px solid rgba(255, 255, 255, 0.15)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.55rem',
                                background: 'rgba(0, 0, 0, 0.18)',
                                padding: '0.45rem 0.65rem',
                                borderRadius: '0.45rem'
                              }}
                            >
                              <div style={{ width: 28, height: 28, borderRadius: '0.35rem', background: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.65rem', fontWeight: 800 }}>
                                PDF
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  Item_Ledger_{(data?.item?.name || itemName || 'Item').replace(/[^a-zA-Z0-9]/g, '_')}.pdf
                                </div>
                                <div style={{ fontSize: '0.65rem', color: '#8696a0' }}>
                                  PDF Document • Clickable Contacts • Attached
                                </div>
                              </div>
                            </div>
                          )}

                          <div style={{ textAlign: 'right', fontSize: '0.65rem', color: '#8696a0', marginTop: '0.35rem', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.25rem' }}>
                            <span>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                            <span style={{ color: '#53bdeb' }}>✓✓</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Dialog Footer Actions */}
              <div
                style={{
                  padding: '0.85rem 1.4rem',
                  borderTop: '1px solid var(--glass-border)',
                  background: 'linear-gradient(180deg, var(--glass-bg-subtle) 0%, var(--glass-bg-hover) 100%)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  flexShrink: 0,
                  flexWrap: 'wrap'
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowStockAlert(false)}
                  style={{
                    background: 'var(--glass-bg-hover)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem',
                    padding: '0.5rem 0.95rem',
                    fontSize: '0.82rem',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  <X size={14} /> Close <kbd style={{ fontSize: '0.65rem', padding: '0.08rem 0.35rem', borderRadius: '0.25rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', color: 'var(--text-tertiary)', fontWeight: 600 }}>ESC</kbd>
                </button>

                {alertActiveTab === 'CREATE' && (
                  <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => handleSendTestAlert(null)}
                      disabled={testSending}
                      style={{
                        background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                        border: 'none',
                        borderRadius: '0.5rem',
                        padding: '0.55rem 1rem',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        color: '#ffffff',
                        cursor: testSending ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                        transition: 'all 0.15s ease'
                      }}
                      title="Send test WhatsApp alert now"
                    >
                      <Send size={14} /> {testSending ? 'Sending…' : 'Send Test Alert'}
                    </button>

                    <button
                      type="button"
                      onClick={handleCreateStockRule}
                      disabled={ruleSubmitting}
                      style={{
                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        border: 'none',
                        borderRadius: '0.5rem',
                        padding: '0.55rem 1.25rem',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        color: '#ffffff',
                        cursor: ruleSubmitting ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        boxShadow: '0 4px 12px rgba(16, 185, 129, 0.28)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <CheckCircle2 size={15} /> {ruleSubmitting ? 'Saving…' : 'Save & Enable Alert'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

function KpiCard({ label, value, subValue, color, icon, borderTop }) {
  return (
    <div style={{ background: 'var(--glass-bg-hover)', border: '1px solid var(--glass-border)', borderTop: borderTop ? `3px solid ${borderTop}` : '1px solid var(--glass-border)', borderRadius: '0.85rem', padding: '1rem 1.15rem' }}>
      <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>{label}</div>
      <div style={{ fontSize: '1.25rem', fontWeight: 700, color: color || 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
        {icon}{value}
      </div>
      {subValue && (
        <div style={{ fontSize: '0.74rem', color: color || 'var(--text-secondary)', marginTop: '0.3rem', fontWeight: 600 }}>
          {subValue}
        </div>
      )}
    </div>
  );
}

const th = { padding: '0.75rem 0.9rem', fontWeight: 600, fontSize: '0.74rem' };
const td = { padding: '0.65rem 0.9rem', color: 'var(--text-secondary)', fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' };

export default ItemLedgerModal;

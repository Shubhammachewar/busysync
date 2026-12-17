import React, { useState, useEffect, useMemo, useCallback } from 'react';
import jsPDF from 'jspdf';
import { getDocumentBrandingSync, drawJsPdfHeaderBanner, applyJsPdfFooterAndTerms } from '../utils/jsPdfBranding';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell
} from 'recharts';
import {
  Package, Clock, AlertTriangle, AlertCircle, Search, Filter,
  FileText, Download, RotateCcw, BarChart2, Activity, RefreshCw,
  
} from 'lucide-react';
import ItemLedgerModal from '../components/ItemLedgerModal';
import ProgressiveRowsFooter from '../components/ProgressiveRowsFooter';
import { useAuth } from '../contexts/AuthContext';

/* ─── System Formatters ──────────────────────────────────────────────────────── */
const fmtQty  = v => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);
const fmtCurr = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
const _fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/* ─── Movement Status Badging Configuration ───────────────────────────────────── */
const STATUS_CONFIG = {
  FAST_MOVING:   { label: 'Fast Moving',   icon: '🚀', color: '#34d399', bg: 'rgba(16, 185, 129, 0.15)',  border: 'rgba(16, 185, 129, 0.3)' },
  MEDIUM_MOVING: { label: 'Medium Moving', icon: '⚡', color: '#60a5fa', bg: 'rgba(59, 130, 246, 0.15)',  border: 'rgba(59, 130, 246, 0.3)' },
  SLOW_MOVING:   { label: 'Slow Moving',   icon: '🐢', color: '#fbbf24', bg: 'rgba(245, 158, 11, 0.15)',  border: 'rgba(245, 158, 11, 0.3)' },
  DEAD_STOCK:    { label: 'Dead Stock',    icon: '⚠️', color: '#f87171', bg: 'rgba(239, 68, 68, 0.15)',   border: 'rgba(239, 68, 68, 0.3)'  },
};

const getStatusBadge = (status) => STATUS_CONFIG[status] || {
  label: status || 'Unknown', icon: '📦', color: 'var(--text-secondary)', bg: 'var(--glass-bg-subtle)', border: 'var(--glass-border)'
};

const AGE_COLORS = {
  b0_30:    '#10b981', // green
  b31_60:   '#3b82f6', // blue
  b61_90:   '#8b5cf6', // purple
  b91_180:  '#f59e0b', // amber
  b181_365: '#f97316', // orange
  bOver365: '#ef4444'  // red
};

/* ─── Stock Aging PDF Audit Report Generator ────────────────────────────────── */
const generateStockAgingPdf = ({ companyName, kpis, bucketTotals, items }) => {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const branding = getDocumentBrandingSync('analytics_report', companyName ? { name: companyName } : null);
  let y = drawJsPdfHeaderBanner(doc, branding, 'STOCK AGING & HOLDING PERIOD AUDIT REPORT', `Official Audit Statement | Date: ${new Date().toLocaleDateString('en-IN')}`);

  // KPI Summary Bar
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(10, y, pageWidth - 20, 18, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Total Stock Value: ${fmtCurr(kpis?.totalStockValue)}`, 14, y + 6);
  doc.text(`Total Items: ${kpis?.totalItemsCount || 0}`, 95, y + 6);
  doc.text(`Avg Inventory Age: ${kpis?.overallAvgAgeDays || 0} Days`, 150, y + 6);
  doc.text(`Aged Stock (>90d): ${fmtCurr(kpis?.agedStockValue)}`, 220, y + 6);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Dead Stock Value (>180d): ${fmtCurr(kpis?.deadStockValue)} (${kpis?.deadStockCount || 0} items)`, 14, y + 13);
  doc.text(`0-30d: ${fmtCurr(bucketTotals?.b0_30)} | 31-60d: ${fmtCurr(bucketTotals?.b31_60)} | 61-90d: ${fmtCurr(bucketTotals?.b61_90)} | 91-180d: ${fmtCurr(bucketTotals?.b91_180)} | >180d: ${fmtCurr((bucketTotals?.b181_365 || 0) + (bucketTotals?.bOver365 || 0))}`, 130, y + 13);

  y += 24;

  // Table Headers
  const cols = [
    { header: 'SR NO',       x: 14,  align: 'center' },
    { header: 'ITEM NAME',   x: 26,  align: 'left' },
    { header: 'GROUP',       x: 90,  align: 'left' },
    { header: 'MANUFACTURER',x: 130, align: 'left' },
    { header: 'STOCK QTY',   x: 165, align: 'right' },
    { header: 'STOCK VALUE', x: 195, align: 'right' },
    { header: '0-60 DAYS',   x: 222, align: 'right' },
    { header: '61-180 DAYS', x: 247, align: 'right' },
    { header: '>180 DAYS',   x: 270, align: 'right' },
    { header: 'STATUS',      x: 288, align: 'right' }
  ];

  doc.setFillColor(15, 23, 42);
  doc.rect(10, y - 4, pageWidth - 20, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  cols.forEach(col => doc.text(col.header, col.x, y, { align: col.align }));

  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const rowHeight = 6;

  (items || []).forEach((row, index) => {
    if (y > pageHeight - 15) {
      doc.addPage('l', 'a4');
      y = 15;
      doc.setFillColor(15, 23, 42);
      doc.rect(10, y - 4, pageWidth - 20, 7, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      cols.forEach(col => doc.text(col.header, col.x, y, { align: col.align }));
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
    }

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(10, y - 4, pageWidth - 20, rowHeight, 'F');
    }

    doc.setTextColor(15, 23, 42);
    doc.text(String(index + 1), 14, y, { align: 'center' });

    const itemNameStr = (row.name || '').length > 32 ? (row.name.substring(0, 30) + '…') : row.name;
    const groupStr    = (row.group || '').length > 18 ? (row.group.substring(0, 16) + '…') : row.group;
    const mfgStr      = (row.manufacturer || '').length > 16 ? (row.manufacturer.substring(0, 14) + '…') : row.manufacturer;

    doc.text(itemNameStr, 26, y, { align: 'left' });
    doc.text(groupStr, 90, y, { align: 'left' });
    doc.text(mfgStr, 130, y, { align: 'left' });

    doc.text(fmtQty(row.currentStock), 165, y, { align: 'right' });
    doc.text(fmtCurr(row.stockValue), 195, y, { align: 'right' });

    const val0_60 = (row.buckets?.b0_30?.value || 0) + (row.buckets?.b31_60?.value || 0);
    const val61_180 = (row.buckets?.b61_90?.value || 0) + (row.buckets?.b91_180?.value || 0);
    const valOver180 = (row.buckets?.b181_365?.value || 0) + (row.buckets?.bOver365?.value || 0);

    doc.text(fmtCurr(val0_60), 222, y, { align: 'right' });
    doc.text(fmtCurr(val61_180), 247, y, { align: 'right' });

    if (valOver180 > 0) doc.setTextColor(220, 38, 38);
    doc.text(fmtCurr(valOver180), 270, y, { align: 'right' });

    doc.setTextColor(15, 23, 42);
    const stBadge = getStatusBadge(row.movementStatus);
    doc.text(stBadge.label, 288, y, { align: 'right' });

    y += rowHeight;
  });

  applyJsPdfFooterAndTerms(doc, branding, y + 2);
  doc.save(`Stock_Aging_Audit_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
};

export default function StockAgingDashboard() {
  const { selectedCompany } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  // Filter States - hideNoOpeningNoTxn defaults to TRUE
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [selectedMfg, setSelectedMfg] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedAgeBracket, setSelectedAgeBracket] = useState('ALL');
  const [hideNoOpeningNoTxn, setHideNoOpeningNoTxn] = useState(true);
  const [sortField, setSortField] = useState('stockValue');
  const [sortDir, setSortDir] = useState('desc');

  // Modal State
  const [selectedItemForModal, setSelectedItemForModal] = useState(null);
  const [rowLimit, setRowLimit] = useState(50);

  useEffect(() => {
    setRowLimit(50);
  }, [search, selectedGroup, selectedMfg, selectedStatus, selectedAgeBracket, hideNoOpeningNoTxn, sortField, sortDir]);

  // Fetch Data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const fyId = localStorage.getItem('selectedFyId');
      const companyId = localStorage.getItem('selectedCompanyId');

      const params = new URLSearchParams();
      if (companyId) params.set('companyId', companyId);
      if (fyId && fyId !== 'all' && fyId !== 'ALL') params.set('financialYearId', fyId);

      const res = await fetch(`/api/dashboards/stock-aging?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch stock aging data');
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error(err);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filtered & Sorted items
  const processedItems = useMemo(() => {
    if (!data?.items) return [];
    let list = [...data.items];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(i =>
        (i.name && i.name.toLowerCase().includes(q)) ||
        (i.itemCode && String(i.itemCode).toLowerCase().includes(q)) ||
        (i.group && i.group.toLowerCase().includes(q)) ||
        (i.manufacturer && i.manufacturer.toLowerCase().includes(q))
      );
    }
    if (selectedGroup !== 'ALL') {
      list = list.filter(i => i.group === selectedGroup);
    }
    if (selectedMfg !== 'ALL') {
      list = list.filter(i => i.manufacturer === selectedMfg);
    }
    if (selectedStatus !== 'ALL') {
      list = list.filter(i => i.movementStatus === selectedStatus);
    }
    if (selectedAgeBracket !== 'ALL') {
      if (selectedAgeBracket === 'b0_30') list = list.filter(i => (i.buckets?.b0_30?.qty || 0) > 0);
      else if (selectedAgeBracket === 'b31_60') list = list.filter(i => (i.buckets?.b31_60?.qty || 0) > 0);
      else if (selectedAgeBracket === 'b61_90') list = list.filter(i => (i.buckets?.b61_90?.qty || 0) > 0);
      else if (selectedAgeBracket === 'b91_180') list = list.filter(i => (i.buckets?.b91_180?.qty || 0) > 0);
      else if (selectedAgeBracket === 'b181_365') list = list.filter(i => (i.buckets?.b181_365?.qty || 0) > 0);
      else if (selectedAgeBracket === 'bOver365') list = list.filter(i => (i.buckets?.bOver365?.qty || 0) > 0);
    }

    if (hideNoOpeningNoTxn) {
      list = list.filter(i => {
        const hasOpening = (i.openingStock || 0) > 0;
        const hasTxn = i.lastPurchaseDate !== null || i.lastSaleDate !== null || (i.totalQtyIn || 0) > (i.openingStock || 0) || (i.totalQtyOut || 0) > 0 || (i.currentStock || 0) > 0;
        return hasOpening || hasTxn;
      });
    }

    list.sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      if (typeof valA === 'string') {
        valA = valA.toLowerCase();
        valB = (valB || '').toLowerCase();
      }
      if (valA < valB) return sortDir === 'asc' ? -1 : 1;
      if (valA > valB) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }, [data, search, selectedGroup, selectedMfg, selectedStatus, selectedAgeBracket, hideNoOpeningNoTxn, sortField, sortDir]);

  // Dynamic KPI Metrics computed directly from processedItems
  const dynamicKpis = useMemo(() => {
    if (!processedItems.length) {
      return { totalStockValue: 0, totalItemsCount: 0, overallAvgAgeDays: 0, agedStockValue: 0, agedItemsCount: 0, deadStockValue: 0, deadStockCount: 0 };
    }
    let totalStockValue = 0;
    let agedStockValue = 0;
    let agedItemsCount = 0;
    let deadStockValue = 0;
    let deadStockCount = 0;
    let totalAgeDaysWeightedSum = 0;
    let totalStockQtySum = 0;

    processedItems.forEach(i => {
      const val = i.stockValue || 0;
      const stockQty = i.currentStock || 0;
      totalStockValue += val;
      totalStockQtySum += stockQty;
      totalAgeDaysWeightedSum += stockQty * (i.avgAgeDays || 0);

      if (i.avgAgeDays > 90) {
        agedStockValue += val;
        agedItemsCount++;
      }
      if (i.movementStatus === 'DEAD_STOCK') {
        deadStockValue += val;
        deadStockCount++;
      }
    });

    const overallAvgAgeDays = totalStockQtySum > 0 ? Math.round(totalAgeDaysWeightedSum / totalStockQtySum) : 0;

    return {
      totalStockValue,
      totalItemsCount: processedItems.length,
      overallAvgAgeDays,
      agedStockValue,
      agedItemsCount,
      deadStockValue,
      deadStockCount
    };
  }, [processedItems]);

  // Dynamic Bucket Totals computed directly from processedItems
  const dynamicBucketTotals = useMemo(() => {
    let b0_30 = 0, b31_60 = 0, b61_90 = 0, b91_180 = 0, b181_365 = 0, bOver365 = 0;
    processedItems.forEach(i => {
      b0_30 += i.buckets?.b0_30?.value || 0;
      b31_60 += i.buckets?.b31_60?.value || 0;
      b61_90 += i.buckets?.b61_90?.value || 0;
      b91_180 += i.buckets?.b91_180?.value || 0;
      b181_365 += i.buckets?.b181_365?.value || 0;
      bOver365 += i.buckets?.bOver365?.value || 0;
    });
    return { b0_30, b31_60, b61_90, b91_180, b181_365, bOver365 };
  }, [processedItems]);

  // Recharts Data Prep computed dynamically from processedItems
  const ageDistributionChartData = useMemo(() => {
    const b = dynamicBucketTotals;
    return [
      { name: '0-30 Days',   value: b.b0_30,   color: AGE_COLORS.b0_30 },
      { name: '31-60 Days',  value: b.b31_60,  color: AGE_COLORS.b31_60 },
      { name: '61-90 Days',  value: b.b61_90,  color: AGE_COLORS.b61_90 },
      { name: '91-180 Days', value: b.b91_180, color: AGE_COLORS.b91_180 },
      { name: '181-365 Days',value: b.b181_365,color: AGE_COLORS.b181_365 },
      { name: '>365 Days',   value: b.bOver365,color: AGE_COLORS.bOver365 }
    ];
  }, [dynamicBucketTotals]);

  const topAgedItemsChartData = useMemo(() => {
    if (!processedItems.length) return [];
    return [...processedItems]
      .filter(i => i.avgAgeDays > 60)
      .sort((a, b) => b.stockValue - a.stockValue)
      .slice(0, 5)
      .map(i => ({
        name: i.name.length > 18 ? i.name.substring(0, 16) + '…' : i.name,
        stockValue: i.stockValue,
        avgAgeDays: i.avgAgeDays
      }));
  }, [processedItems]);

  const statusDistributionData = useMemo(() => {
    if (!processedItems.length) return [];
    const counts = { FAST_MOVING: 0, MEDIUM_MOVING: 0, SLOW_MOVING: 0, DEAD_STOCK: 0 };
    processedItems.forEach(i => {
      if (counts[i.movementStatus] !== undefined) counts[i.movementStatus]++;
    });
    return Object.entries(counts).map(([key, val]) => ({
      name: STATUS_CONFIG[key]?.label || key,
      value: val,
      color: STATUS_CONFIG[key]?.color || '#94a3b8'
    }));
  }, [processedItems]);

  // Handle Sort Toggle
  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  // CSV Export
  const handleExportCsv = () => {
    if (!processedItems.length) return;
    const headers = [
      'Item Name', 'Group', 'Manufacturer', 'Current Stock', 'Valuation Cost', 'Stock Value',
      '0-30 Days Qty', '0-30 Days Value', '31-60 Days Qty', '31-60 Days Value', '61-90 Days Qty', '61-90 Days Value',
      '91-180 Days Qty', '91-180 Days Value', '181-365 Days Qty', '181-365 Days Value', '>365 Days Qty', '>365 Days Value',
      'Avg Holding Age (Days)', 'Last Purchase Date', 'Last Sale Date', 'Movement Status'
    ];

    const csvRows = processedItems.map(i => [
      `"${(i.name || '').replace(/"/g, '""')}"`,
      `"${(i.group || '').replace(/"/g, '""')}"`,
      `"${(i.manufacturer || '').replace(/"/g, '""')}"`,
      i.currentStock,
      i.valuationRate,
      i.stockValue,
      i.buckets.b0_30.qty, i.buckets.b0_30.value,
      i.buckets.b31_60.qty, i.buckets.b31_60.value,
      i.buckets.b61_90.qty, i.buckets.b61_90.value,
      i.buckets.b91_180.qty, i.buckets.b91_180.value,
      i.buckets.b181_365.qty, i.buckets.b181_365.value,
      i.buckets.bOver365.qty, i.buckets.bOver365.value,
      i.avgAgeDays,
      i.lastPurchaseDate ? new Date(i.lastPurchaseDate).toISOString().slice(0, 10) : '',
      i.lastSaleDate ? new Date(i.lastSaleDate).toISOString().slice(0, 10) : '',
      i.movementStatus
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...csvRows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Stock_Aging_Export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading && !data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
        <div className="loader" style={{ width: 34, height: 34 }} />
      </div>
    </div>
  );

  if (!data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ padding: '1rem 1.25rem', borderRadius: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: 'var(--accent-danger)', margin: '2rem' }}>
        Failed to load stock aging data.
      </div>
    </div>
  );

  const hasActiveFilters = search || selectedGroup !== 'ALL' || selectedMfg !== 'ALL' || selectedStatus !== 'ALL' || selectedAgeBracket !== 'ALL' || !hideNoOpeningNoTxn;

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* ─── Page Header ─── */}
      <div className="page-header" style={{ marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Clock size={26} color="var(--accent-primary)" />
            Stock Aging & Holding Analysis
          </h1>
          <p className="page-subtitle">Inventory holding period breakdown, aged stock risk assessment, & dead stock tracking.</p>
        </div>

        {/* Action Buttons */}
        <div className="page-header-right" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <button
            onClick={fetchData}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <RefreshCw size={14} className={loading ? 'spinning' : ''} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleExportCsv}
            disabled={!processedItems.length}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: processedItems.length ? 'pointer' : 'not-allowed',
              opacity: processedItems.length ? 1 : 0.5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
            title="Download CSV"
          >
            <Download size={14} /> <span>Export CSV</span>
          </button>

          <button
            onClick={() => generateStockAgingPdf({ companyName: selectedCompany?.name || 'Stock Aging Register', kpis: dynamicKpis, bucketTotals: dynamicBucketTotals, items: processedItems })}
            disabled={!processedItems.length}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: 'none',
              background: 'var(--accent-primary)',
              color: '#ffffff',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: processedItems.length ? 'pointer' : 'not-allowed',
              opacity: processedItems.length ? 1 : 0.5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
            title="Share PDF Audit"
          >
            <FileText size={14} /> <span>PDF Audit Report</span>
          </button>
        </div>
      </div>

      {/* ─── 4-Card Executive Overview KPI Grid (Equal Height & Identical Sizing) ─── */}
      <div className="page-grid" style={{ marginBottom: '1.5rem', alignItems: 'stretch' }}>
        
        {/* Card 1: Total Stock Value */}
        <div className="pg-3" style={{ display: 'flex' }}>
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)', width: '100%', minHeight: '115px', height: '100%', display: 'flex', alignItems: 'center', padding: '1.1rem 1.25rem', boxSizing: 'border-box' }}>
            <div className="stat-icon blue" style={{ width: '46px', height: '46px', minWidth: '46px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={22} />
            </div>
            <div className="stat-body" style={{ marginLeft: '1rem', flex: 1, minWidth: 0 }}>
              <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem', display: 'block' }}>Total Stock Value</span>
              <span className="stat-value" style={{ fontSize: '1.4rem', fontWeight: 700, lineHeight: 1.2, display: 'block', color: 'var(--text-primary)' }}>{fmtCurr(dynamicKpis.totalStockValue)}</span>
              <span className="stat-meta" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block', color: 'var(--text-tertiary)' }}>
                Across <strong>{dynamicKpis.totalItemsCount}</strong> items
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Average Holding Age */}
        <div className="pg-3" style={{ display: 'flex' }}>
          <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6', width: '100%', minHeight: '115px', height: '100%', display: 'flex', alignItems: 'center', padding: '1.1rem 1.25rem', boxSizing: 'border-box' }}>
            <div className="stat-icon purple" style={{ width: '46px', height: '46px', minWidth: '46px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Clock size={22} />
            </div>
            <div className="stat-body" style={{ marginLeft: '1rem', flex: 1, minWidth: 0 }}>
              <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem', display: 'block' }}>Avg Holding Age</span>
              <span className="stat-value" style={{ fontSize: '1.4rem', fontWeight: 700, lineHeight: 1.2, display: 'block', color: '#a78bfa' }}>{dynamicKpis.overallAvgAgeDays} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>Days</span></span>
              <span className="stat-meta" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block', color: 'var(--text-tertiary)' }}>
                Weighted receipt age
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Aged Stock (>90 Days) */}
        <div className="pg-3" style={{ display: 'flex' }}>
          <div className="stat-card" style={{ borderLeft: '4px solid #f59e0b', width: '100%', minHeight: '115px', height: '100%', display: 'flex', alignItems: 'center', padding: '1.1rem 1.25rem', boxSizing: 'border-box' }}>
            <div className="stat-icon amber" style={{ width: '46px', height: '46px', minWidth: '46px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AlertCircle size={22} />
            </div>
            <div className="stat-body" style={{ marginLeft: '1rem', flex: 1, minWidth: 0 }}>
              <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem', display: 'block' }}>Aged Stock (&gt;90d)</span>
              <span className="stat-value" style={{ fontSize: '1.4rem', fontWeight: 700, lineHeight: 1.2, display: 'block', color: '#fbbf24' }}>{fmtCurr(dynamicKpis.agedStockValue)}</span>
              <span className="stat-meta warning" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block', color: '#fbbf24' }}>
                <strong>{dynamicKpis.agedItemsCount}</strong> items &gt; 90 days
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Dead Stock Value (>180 Days) */}
        <div className="pg-3" style={{ display: 'flex' }}>
          <div className="stat-card" style={{ borderLeft: '4px solid #ef4444', width: '100%', minHeight: '115px', height: '100%', display: 'flex', alignItems: 'center', padding: '1.1rem 1.25rem', boxSizing: 'border-box' }}>
            <div className="stat-icon red" style={{ width: '46px', height: '46px', minWidth: '46px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AlertTriangle size={22} />
            </div>
            <div className="stat-body" style={{ marginLeft: '1rem', flex: 1, minWidth: 0 }}>
              <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem', display: 'block' }}>Dead Stock (&gt;180d)</span>
              <span className="stat-value" style={{ fontSize: '1.4rem', fontWeight: 700, lineHeight: 1.2, display: 'block', color: '#f87171' }}>{fmtCurr(dynamicKpis.deadStockValue)}</span>
              <span className="stat-meta negative" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block', color: '#f87171' }}>
                <strong>{dynamicKpis.deadStockCount}</strong> items &gt; 180 days
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* ─── Visual Charts Section (System Grid) ─── */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Chart 1: Stock Value by Age Bracket */}
        <div className="pg-4">
          <div className="content-card">
            <div className="content-card-header">
              <h3 className="content-card-title">
                <BarChart2 size={16} color="var(--accent-primary)" />
                Stock Value by Age Bracket
              </h3>
            </div>
            <div style={{ padding: '1.25rem', width: '100%', height: '220px' }}>
              <ResponsiveContainer>
                <BarChart data={ageDistributionChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="name" stroke="var(--text-tertiary)" tick={{ fontSize: 11 }} />
                  <YAxis stroke="var(--text-tertiary)" tick={{ fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-tertiary)', border: 'var(--border-strong)', borderRadius: 'var(--radius-md)', color: '#fff', fontSize: '0.8rem' }}
                    formatter={(val) => [fmtCurr(val), 'Stock Value']}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {ageDistributionChartData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Chart 2: Top Aged Stock Items (>60 Days) */}
        <div className="pg-4">
          <div className="content-card">
            <div className="content-card-header">
              <h3 className="content-card-title">
                <AlertTriangle size={16} color="#fbbf24" />
                Top Aged Items (&gt;60d Old)
              </h3>
            </div>
            <div style={{ padding: '1.25rem', width: '100%', height: '220px' }}>
              <ResponsiveContainer>
                <BarChart data={topAgedItemsChartData} layout="vertical" margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis type="number" stroke="var(--text-tertiary)" tick={{ fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="name" stroke="var(--text-secondary)" tick={{ fontSize: 11 }} width={110} />
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-tertiary)', border: 'var(--border-strong)', borderRadius: 'var(--radius-md)', color: '#fff', fontSize: '0.8rem' }}
                    formatter={(val, name, item) => [fmtCurr(val), `Value (Avg Age: ${item.payload.avgAgeDays}d)`]}
                  />
                  <Bar dataKey="stockValue" fill="#fbbf24" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Chart 3: Movement Status Distribution */}
        <div className="pg-4">
          <div className="content-card">
            <div className="content-card-header">
              <h3 className="content-card-title">
                <Activity size={16} color="#a78bfa" />
                Movement Velocity Profile
              </h3>
            </div>
            <div style={{ padding: '1.25rem', width: '100%', height: '220px', display: 'flex', alignItems: 'center' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={statusDistributionData}
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {statusDistributionData.map((entry, idx) => (
                      <Cell key={`pie-cell-${idx}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-tertiary)', border: 'var(--border-strong)', borderRadius: 'var(--radius-md)', color: '#fff', fontSize: '0.8rem' }}
                    formatter={(val, name) => [`${val} Items`, name]}
                  />
                  <Legend
                    verticalAlign="middle"
                    align="right"
                    layout="vertical"
                    iconSize={10}
                    formatter={(value, entry) => (
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', fontWeight: 500 }}>
                        {value}: <strong style={{ color: 'var(--text-primary)' }}>{entry.payload.value}</strong>
                      </span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

      </div>

      {/* ─── Aging Table & Filters ─── */}
      <div className="content-card" style={{ marginBottom: '2rem' }}>
        
        {/* Table Banner */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--glass-border)',
          background: 'linear-gradient(90deg, rgba(59, 130, 246, 0.08), transparent)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem'
        }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Package size={20} color="var(--accent-primary)" />
              Stock Aging & Inventory Register
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
              Detailed stock analysis showing item-level age distribution, holding values, and movement status.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <div style={{ 
              padding: '0.4rem 0.85rem', 
              borderRadius: '0.5rem', 
              background: 'rgba(59, 130, 246, 0.12)', 
              border: '1px solid rgba(59, 130, 246, 0.25)', 
              color: 'var(--accent-primary)',
              fontSize: '0.82rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}>
              Aged Stock (&gt;90d): {fmtCurr(data?.kpis?.agedStockValue)}
            </div>
          </div>
        </div>

        {/* Search Toolbar */}
        <div style={{ padding: '0.9rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
          
          {/* Search Box */}
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              placeholder="Search item name, group or manufacturer..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 0.75rem 0.45rem 2.25rem',
                fontSize: '0.8rem',
                background: 'var(--bg-primary)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-primary)',
                outline: 'none'
              }}
            />
          </div>

          {/* Group Filter Dropdown */}
          <div style={{ minWidth: '160px' }}>
            <select
              value={selectedGroup}
              onChange={e => setSelectedGroup(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 0.65rem',
                fontSize: '0.775rem',
                background: 'var(--bg-primary)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-primary)',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL" style={{ background: 'var(--bg-secondary)' }}>All Groups</option>
              {data?.groups?.map(g => (
                <option key={g} value={g} style={{ background: 'var(--bg-secondary)' }}>{g}</option>
              ))}
            </select>
          </div>

          {/* Manufacturer Dropdown */}
          <div style={{ minWidth: '160px' }}>
            <select
              value={selectedMfg}
              onChange={e => setSelectedMfg(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 0.65rem',
                fontSize: '0.775rem',
                background: 'var(--bg-primary)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-primary)',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL" style={{ background: 'var(--bg-secondary)' }}>All Manufacturers</option>
              {data?.manufacturers?.map(m => (
                <option key={m} value={m} style={{ background: 'var(--bg-secondary)' }}>{m}</option>
              ))}
            </select>
          </div>

          {/* Movement Status Dropdown */}
          <div style={{ minWidth: '160px' }}>
            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 0.65rem',
                fontSize: '0.775rem',
                background: 'var(--bg-primary)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-primary)',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL" style={{ background: 'var(--bg-secondary)' }}>All Movement Statuses</option>
              <option value="FAST_MOVING" style={{ background: 'var(--bg-secondary)' }}>🚀 Fast Moving (≤60d)</option>
              <option value="MEDIUM_MOVING" style={{ background: 'var(--bg-secondary)' }}>⚡ Medium Moving</option>
              <option value="SLOW_MOVING" style={{ background: 'var(--bg-secondary)' }}>🐢 Slow Moving (&gt;120d)</option>
              <option value="DEAD_STOCK" style={{ background: 'var(--bg-secondary)' }}>⚠️ Dead Stock (&gt;180d)</option>
            </select>
          </div>

          {/* Age Bracket Dropdown */}
          <div style={{ minWidth: '160px' }}>
            <select
              value={selectedAgeBracket}
              onChange={e => setSelectedAgeBracket(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 0.65rem',
                fontSize: '0.775rem',
                background: 'var(--bg-primary)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-primary)',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL" style={{ background: 'var(--bg-secondary)' }}>All Age Brackets</option>
              <option value="b0_30" style={{ background: 'var(--bg-secondary)' }}>0 - 30 Days Old</option>
              <option value="b31_60" style={{ background: 'var(--bg-secondary)' }}>31 - 60 Days Old</option>
              <option value="b61_90" style={{ background: 'var(--bg-secondary)' }}>61 - 90 Days Old</option>
              <option value="b91_180" style={{ background: 'var(--bg-secondary)' }}>91 - 180 Days Old</option>
              <option value="b181_365" style={{ background: 'var(--bg-secondary)' }}>181 - 365 Days Old</option>
              <option value="bOver365" style={{ background: 'var(--bg-secondary)' }}>&gt;365 Days Old (1 Yr+)</option>
            </select>
          </div>

          {/* System Toggle Switch Pill: Hide items without Opening Balance & current FY transactions (Default TRUE) */}
          <label style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.55rem',
            fontSize: '0.775rem',
            fontWeight: 600,
            color: hideNoOpeningNoTxn ? 'var(--accent-primary)' : 'var(--text-secondary)',
            cursor: 'pointer',
            padding: '0.45rem 0.85rem',
            background: hideNoOpeningNoTxn ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
            border: hideNoOpeningNoTxn ? '1px solid rgba(59, 130, 246, 0.35)' : 'var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            userSelect: 'none',
            transition: 'all 0.2s ease',
            boxShadow: hideNoOpeningNoTxn ? '0 2px 8px rgba(59, 130, 246, 0.15)' : 'none'
          }}>
            <input
              type="checkbox"
              checked={hideNoOpeningNoTxn}
              onChange={e => setHideNoOpeningNoTxn(e.target.checked)}
              style={{ width: '15px', height: '15px', cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
            />
            <span>Hide Inactive (No Opening & No Txn)</span>
          </label>

          {/* Clear / Reset Filters Button */}
          {hasActiveFilters && (
            <button
              onClick={() => {
                setSearch('');
                setSelectedGroup('ALL');
                setSelectedMfg('ALL');
                setSelectedStatus('ALL');
                setSelectedAgeBracket('ALL');
                setHideNoOpeningNoTxn(true);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--accent-primary)',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.45rem'
              }}
            >
              <RotateCcw size={13} />
              Reset Filters
            </button>
          )}
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
            <thead>
              <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer', minWidth: '160px' }} onClick={() => handleSort('name')}>
                  Item Name {sortField === 'name' && (sortDir === 'asc' ? '↑' : '↓')}
                </th>
                <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }} onClick={() => handleSort('group')}>
                  Group {sortField === 'group' && (sortDir === 'asc' ? '↑' : '↓')}
                </th>
                <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }} onClick={() => handleSort('manufacturer')}>
                  Manufacturer {sortField === 'manufacturer' && (sortDir === 'asc' ? '↑' : '↓')}
                </th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)', cursor: 'pointer' }} onClick={() => handleSort('currentStock')}>
                  Current Stock {sortField === 'currentStock' && (sortDir === 'asc' ? '↑' : '↓')}
                </th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)', cursor: 'pointer' }} onClick={() => handleSort('valuationRate')}>
                  Valuation Rate {sortField === 'valuationRate' && (sortDir === 'asc' ? '↑' : '↓')}
                </th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)', cursor: 'pointer' }} onClick={() => handleSort('stockValue')}>
                  Stock Value {sortField === 'stockValue' && (sortDir === 'asc' ? '↑' : '↓')}
                </th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>0 - 30 Days</th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>31 - 60 Days</th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>61 - 90 Days</th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>91 - 180 Days</th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>181 - 365 Days</th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>&gt;365 Days</th>
                <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }} onClick={() => handleSort('avgAgeDays')}>
                  Avg Age {sortField === 'avgAgeDays' && (sortDir === 'asc' ? '↑' : '↓')}
                </th>
                <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Movement Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={14} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                    Loading stock aging data…
                  </td>
                </tr>
              ) : processedItems.length === 0 ? (
                <tr>
                  <td colSpan={14} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                    No inventory items match the selected aging criteria.
                  </td>
                </tr>
              ) : (
                processedItems.slice(0, rowLimit).map((item, idx) => {
                  const badge = getStatusBadge(item.movementStatus);
                  return (
                    <tr
                      key={item.itemCode || idx}
                      onClick={() => setSelectedItemForModal(item)}
                      className="table-row-hover"
                      style={{ borderBottom: '1px solid var(--glass-border)', cursor: 'pointer' }}
                    >
                      <td style={{ padding: '0.65rem 0.75rem', fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                        {item.name}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {item.group || 'General'}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {item.manufacturer || '—'}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontWeight: 600, fontSize: '0.84rem', color: 'var(--accent-success)' }}>
                        {fmtQty(item.currentStock)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmtCurr(item.valuationRate)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                        {fmtCurr(item.stockValue)}
                      </td>

                      {/* Age Bucket Value cells */}
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: item.buckets.b0_30.value > 0 ? AGE_COLORS.b0_30 : 'var(--text-tertiary)' }}>
                        {item.buckets.b0_30.value > 0 ? fmtCurr(item.buckets.b0_30.value) : '—'}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: item.buckets.b31_60.value > 0 ? AGE_COLORS.b31_60 : 'var(--text-tertiary)' }}>
                        {item.buckets.b31_60.value > 0 ? fmtCurr(item.buckets.b31_60.value) : '—'}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: item.buckets.b61_90.value > 0 ? AGE_COLORS.b61_90 : 'var(--text-tertiary)' }}>
                        {item.buckets.b61_90.value > 0 ? fmtCurr(item.buckets.b61_90.value) : '—'}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: item.buckets.b91_180.value > 0 ? AGE_COLORS.b91_180 : 'var(--text-tertiary)' }}>
                        {item.buckets.b91_180.value > 0 ? fmtCurr(item.buckets.b91_180.value) : '—'}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: item.buckets.b181_365.value > 0 ? AGE_COLORS.b181_365 : 'var(--text-tertiary)' }}>
                        {item.buckets.b181_365.value > 0 ? fmtCurr(item.buckets.b181_365.value) : '—'}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', fontWeight: item.buckets.bOver365.value > 0 ? 700 : 400, color: item.buckets.bOver365.value > 0 ? AGE_COLORS.bOver365 : 'var(--text-tertiary)' }}>
                        {item.buckets.bOver365.value > 0 ? fmtCurr(item.buckets.bOver365.value) : '—'}
                      </td>

                      {/* Avg Age Days */}
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <span style={{
                          padding: '0.2rem 0.5rem',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: '0.725rem',
                          fontWeight: 700,
                          background: item.avgAgeDays > 180 ? 'rgba(239, 68, 68, 0.15)' : (item.avgAgeDays > 90 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(255, 255, 255, 0.05)'),
                          color: item.avgAgeDays > 180 ? '#f87171' : (item.avgAgeDays > 90 ? '#fbbf24' : 'var(--text-secondary)')
                        }}>
                          {item.avgAgeDays}d
                        </span>
                      </td>

                      {/* Movement Status Badge */}
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.25rem 0.6rem',
                          borderRadius: '9999px',
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`
                        }}>
                          <span>{badge.icon}</span>
                          <span>{badge.label}</span>
                        </span>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <ProgressiveRowsFooter
          shownCount={Math.min(rowLimit, processedItems.length)}
          totalCount={processedItems.length}
          onShowMore={() => setRowLimit(prev => prev + 100)}
          onShowAll={() => setRowLimit(processedItems.length)}
        />
      </div>

      {/* ─── Item Ledger Modal Integration ─── */}
      {selectedItemForModal && (
        <ItemLedgerModal
          itemCode={selectedItemForModal.itemCode}
          itemName={selectedItemForModal.name}
          financialYearId={localStorage.getItem('selectedFyId')}
          onClose={() => setSelectedItemForModal(null)}
        />
      )}

    </div>
  );
}

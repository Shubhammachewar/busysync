/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import jsPDF from 'jspdf';
import { getDocumentBrandingSync, drawJsPdfHeaderBanner, applyJsPdfFooterAndTerms } from '../utils/jsPdfBranding';
import { useLedger } from '../contexts/LedgerContext';
import { useAuth } from '../contexts/AuthContext';
import { getSelectedFyId } from '../utils/fyHelper';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { 
  Package, AlertTriangle, IndianRupee, Layers, TrendingUp, Search, Filter, RotateCcw, Building2, 
  X, SlidersHorizontal, Tag, BarChart2, Clock, ShieldAlert, Download, RefreshCw,
  ExternalLink, ChevronRight, Warehouse, Store, FileText, ArrowUpDown, Send
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import ProgressiveRowsFooter from '../components/ProgressiveRowsFooter';

const downloadCsvFile = (filename, headers, rows) => {
  const esc = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csvBody = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const fmtCurrency = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
const fmtNumber = v => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);
const fmtShortDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const generateInventoryAuditPdf = ({ companyName, kpis, items }) => {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const branding = getDocumentBrandingSync('analytics_report', companyName ? { name: companyName } : null);
  let y = drawJsPdfHeaderBanner(doc, branding, 'STOCK VALUE & AGING AUDIT REPORT', `Valuation & Stuck Capital Summary | Date: ${new Date().toLocaleDateString('en-IN')}`);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(10, y, pageWidth - 20, 18, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Purchase Value: ${fmtCurrency(kpis?.totalCostValuation)}`, 14, y + 6.5);
  doc.text(`Selling Value: ${fmtCurrency(kpis?.totalSellingValuation)}`, 92, y + 6.5);
  doc.text(`Expected Profit: ${fmtCurrency(kpis?.totalUnrealizedMargin)}`, 170, y + 6.5);
  doc.text(`Old Stuck Stock: ${fmtCurrency(kpis?.deadCapitalValue)}`, 235, y + 6.5);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Products Shown: ${kpis?.totalItems || items.length} | Avg Holding Age: ${kpis?.overallAvgHoldingDays || 0} Days | Profit Margin: ${kpis?.unrealizedMarginPct || 0}%`, 14, y + 13.5);

  y += 24;

  const cols = [
    { header: '#', x: 14, align: 'center' },
    { header: 'PRODUCT NAME', x: 24, align: 'left' },
    { header: 'CATEGORY', x: 96, align: 'left' },
    { header: 'BRAND', x: 132, align: 'left' },
    { header: 'QTY', x: 168, align: 'right' },
    { header: 'COST RATE', x: 193, align: 'right' },
    { header: 'PURCHASE VAL', x: 222, align: 'right' },
    { header: 'SELLING VAL', x: 251, align: 'right' },
    { header: 'EXP. PROFIT', x: 277, align: 'right' },
    { header: 'AGE', x: 288, align: 'right' }
  ];

  const drawTableHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(10, y - 4, pageWidth - 20, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    cols.forEach(c => doc.text(c.header, c.x, y, { align: c.align }));
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
  };

  drawTableHeader();
  const rowHeight = 6;
  (items || []).slice(0, 1000).forEach((row, index) => {
    if (y > pageHeight - 16) {
      doc.addPage('l', 'a4');
      y = 15;
      drawTableHeader();
    }
    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(10, y - 4, pageWidth - 20, rowHeight, 'F');
    }
    doc.setTextColor(15, 23, 42);
    doc.text(String(index + 1), 14, y, { align: 'center' });
    const nameStr = (row.name || '').length > 34 ? row.name.slice(0, 32) + '...' : (row.name || '');
    const grpStr = (row.group || '').length > 16 ? row.group.slice(0, 14) + '...' : (row.group || '');
    const mfgStr = (row.manufacturer || '—').length > 15 ? row.manufacturer.slice(0, 13) + '...' : (row.manufacturer || '—');
    doc.text(nameStr, 24, y, { align: 'left' });
    doc.text(grpStr, 96, y, { align: 'left' });
    doc.text(mfgStr, 132, y, { align: 'left' });
    doc.text(fmtNumber(row.currentQty), 168, y, { align: 'right' });
    doc.text(fmtCurrency(row.costPrice), 193, y, { align: 'right' });
    doc.text(fmtCurrency(row.stockValueAtCost), 222, y, { align: 'right' });
    doc.text(fmtCurrency(row.stockValueAtSelling), 251, y, { align: 'right' });
    doc.text(fmtCurrency(row.unrealizedMargin), 277, y, { align: 'right' });
    doc.text(`${row.avgAgeDays || 0}d`, 288, y, { align: 'right' });
    y += rowHeight;
  });

  applyJsPdfFooterAndTerms(doc, branding, y + 2);
  doc.save(`Stock_Value_Aging_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
};

const InventoryDashboard = ({ defaultTab = 'valuation' }) => {
  const navigate = useNavigate();
  const { openItemLedger } = useLedger();

  const [activeTab, setActiveTab] = useState(defaultTab); // 'valuation' | 'dead_capital' | 'itemwise' | 'categorywise' | 'brandwise' | 'material_centre'
  const [valuationMode, setValuationMode] = useState('MARGIN'); // 'COST' | 'SELLING' | 'MARGIN'

  // Table Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAging, setSelectedAging] = useState('ALL'); // 'ALL' | 'b0_30' | 'b31_60' | 'b61_90' | 'b91_180' | 'b180_plus'
  const [selectedMfg, setSelectedMfg] = useState('ALL');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [selectedStockLevel, setSelectedStockLevel] = useState('ALL');
  const [selectedMaterialCenter, setSelectedMaterialCenter] = useState('ALL');
  const [sortField, setSortField] = useState('stockValueAtCost');
  const [sortDir, setSortDir] = useState('desc');
  const [rowLimit, setRowLimit] = useState(50);

  useEffect(() => {
    setRowLimit(50);
  }, [activeTab, valuationMode, searchTerm, selectedAging, selectedMfg, selectedGroup, selectedStockLevel, selectedMaterialCenter, sortField, sortDir]);

  const { selectedCompany } = useAuth();
  const selectedFyId = getSelectedFyId();
  const selectedCompanyId = selectedCompany?.id || selectedCompany?.companyCode || (typeof window !== 'undefined' ? localStorage.getItem('selectedCompanyId') : null);

  const { data, isLoading: loading, isFetching, refetch } = useQuery({
    queryKey: ['dashboards', 'inventory', selectedCompanyId, selectedFyId, selectedMaterialCenter],
    queryFn: async () => {
      let url = `/api/dashboards/inventory?`;
      if (selectedCompanyId) url += `&companyId=${encodeURIComponent(selectedCompanyId)}`;
      if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
        url += `&financialYearId=${encodeURIComponent(selectedFyId)}`;
      }
      if (selectedMaterialCenter && selectedMaterialCenter !== 'ALL') {
        url += `&materialCenterCode=${encodeURIComponent(selectedMaterialCenter)}`;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch inventory data');
      return res.json();
    },
    refetchInterval: 60000,
  });

  // Extract Material Centres List
  const materialCentersList = useMemo(() => data?.materialCenters || [], [data]);
  const hasMaterialCenters = materialCentersList.length > 0;

  const fmt = fmtCurrency;
  const fmtN = fmtNumber;

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const renderSortIcon = (field) => (
    <span style={{ opacity: sortField === field ? 1 : 0.35, marginLeft: '0.2rem', fontSize: '0.68rem', verticalAlign: 'middle' }}>
      {sortField === field ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
    </span>
  );

  // Extract unique sorted Manufacturers
  const manufacturers = useMemo(() => {
    if (!data || !Array.isArray(data.stockStatus)) return [];
    const set = new Set();
    data.stockStatus.forEach(item => {
      const mfg = (item.manufacturer || item.mfgData || '').trim();
      if (mfg) set.add(mfg);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data]);

  // Extract unique sorted Groups
  const groups = useMemo(() => {
    if (!data || !Array.isArray(data.stockStatus)) return [];
    const set = new Set();
    data.stockStatus.forEach(item => {
      const grp = (item.group || item.parentGrp || '').trim();
      if (grp) set.add(grp);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data]);

  // Aging status badge configuration
  const getAgingBadge = (category, avgAgeDays) => {
    switch (category) {
      case 'FRESH':
        return { label: `Fresh (${avgAgeDays || 0}d)`, color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.25)' };
      case 'ACTIVE':
        return { label: `Active (${avgAgeDays || 0}d)`, color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)', border: 'rgba(59, 130, 246, 0.25)' };
      case 'SLOW':
        return { label: `Slow (${avgAgeDays || 0}d)`, color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)', border: 'rgba(139, 92, 246, 0.25)' };
      case 'AT_RISK':
        return { label: `At Risk (${avgAgeDays || 0}d)`, color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.25)' };
      case 'DEAD_CAPITAL':
      default:
        return { label: `Old Stock (${avgAgeDays || 0}d)`, color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.3)' };
    }
  };

  // Filtered & Sorted Stock Status Items
  const filteredStockStatus = useMemo(() => {
    if (!data || !Array.isArray(data.stockStatus)) return [];

    const matched = data.stockStatus.filter(item => {
      const name = (item.name || '').toLowerCase();
      const mfg = (item.manufacturer || item.mfgData || '').trim();
      const grp = (item.group || item.parentGrp || 'General').trim();
      const search = searchTerm.toLowerCase().trim();

      const matchesSearch = !search || name.includes(search) || mfg.toLowerCase().includes(search) || grp.toLowerCase().includes(search) || String(item.itemCode || '').toLowerCase().includes(search);

      // Strict aging category filter so totals stay consistent with age distribution chips
      let matchesAging = true;
      if (selectedAging !== 'ALL') {
        if (selectedAging === 'b0_30') matchesAging = item.agingCategory === 'FRESH';
        else if (selectedAging === 'b31_60') matchesAging = item.agingCategory === 'ACTIVE';
        else if (selectedAging === 'b61_90') matchesAging = item.agingCategory === 'SLOW';
        else if (selectedAging === 'b91_180') matchesAging = item.agingCategory === 'AT_RISK';
        else if (selectedAging === 'b180_plus') matchesAging = item.agingCategory === 'DEAD_CAPITAL' || item.isDeadStock;
      }

      let matchesMfg = true;
      if (selectedMfg === 'UNASSIGNED') {
        matchesMfg = !mfg;
      } else if (selectedMfg !== 'ALL') {
        matchesMfg = mfg === selectedMfg;
      }

      let matchesGroup = true;
      if (selectedGroup === 'UNASSIGNED') {
        matchesGroup = !grp || grp === 'General';
      } else if (selectedGroup !== 'ALL') {
        matchesGroup = grp === selectedGroup;
      }

      let matchesStockLevel = true;
      if (selectedStockLevel === 'IN_STOCK') {
        matchesStockLevel = item.currentQty > 0;
      } else if (selectedStockLevel === 'LOW_STOCK') {
        matchesStockLevel = item.currentQty > 0 && item.currentQty <= 10;
      } else if (selectedStockLevel === 'OUT_OF_STOCK') {
        matchesStockLevel = item.currentQty === 0;
      } else if (selectedStockLevel === 'NEGATIVE') {
        matchesStockLevel = item.currentQty < 0;
      } else if (selectedStockLevel === 'EXPIRING') {
        matchesStockLevel = (item.expiredQty || 0) > 0 || (item.expiringSoonQty || 0) > 0;
      }

      const matchesMcFocus = (activeTab !== 'material_centre' || selectedMaterialCenter === 'ALL' || selectedStockLevel !== 'ALL')
        ? true
        : Math.abs(item[`mc_${selectedMaterialCenter}_qty`] ?? item.currentQty ?? 0) > 0;

      return matchesSearch && matchesAging && matchesMfg && matchesGroup && matchesStockLevel && matchesMcFocus;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    matched.sort((a, b) => {
      let va = a[sortField];
      let vb = b[sortField];
      if (sortField === 'name' || sortField === 'group' || sortField === 'manufacturer') {
        return String(va || '').localeCompare(String(vb || '')) * dir;
      }
      va = Number(va ?? -Infinity);
      vb = Number(vb ?? -Infinity);
      if (va === vb) return 0;
      return va > vb ? dir : -dir;
    });

    return matched;
  }, [data, activeTab, selectedMaterialCenter, searchTerm, selectedAging, selectedMfg, selectedGroup, selectedStockLevel, sortField, sortDir]);

  // Dynamic Stock Level Counts for Quick Filtering
  const stockCounts = useMemo(() => {
    if (!data || !Array.isArray(data.stockStatus)) return { all: 0, inStock: 0, lowStock: 0, outOfStock: 0, negative: 0, expiring: 0 };
    return data.stockStatus.reduce((acc, it) => {
      acc.all++;
      if (it.currentQty > 10) acc.inStock++;
      else if (it.currentQty > 0 && it.currentQty <= 10) acc.lowStock++;
      else if (it.currentQty === 0) acc.outOfStock++;
      else if (it.currentQty < 0) acc.negative++;
      if ((it.expiredQty || 0) > 0 || (it.expiringSoonQty || 0) > 0) acc.expiring++;
      return acc;
    }, { all: 0, inStock: 0, lowStock: 0, outOfStock: 0, negative: 0, expiring: 0 });
  }, [data]);

  // Dead Capital Filtered Items (respects active Search, Brand, Category, Sort)
  const deadCapitalItems = useMemo(() => {
    return filteredStockStatus.filter(i => (i.isDeadStock || i.agingCategory === 'DEAD_CAPITAL') && i.currentQty > 0);
  }, [filteredStockStatus]);

  // Shared helper to group items by Category OR Brand/Manufacturer
  const buildGroupedRegister = (list, keySelector, fallbackLabel) => {
    if (!Array.isArray(list)) return [];
    const map = {};
    list.forEach(item => {
      const grpName = (keySelector(item) || '').trim() || fallbackLabel;
      if (!map[grpName]) {
        map[grpName] = {
          categoryName: grpName,
          totalItemsCount: 0,
          totalOpeningQty: 0,
          totalInwardQty: 0,
          totalOutwardQty: 0,
          totalClosingQty: 0,
          totalCostValuation: 0,
          totalSellingValuation: 0,
          totalUnrealizedMargin: 0,
          totalDeadCapital: 0,
          totalExpiringValue: 0
        };
      }
      const g = map[grpName];
      g.totalItemsCount += 1;
      g.totalOpeningQty += (item.openingStock || 0);
      g.totalInwardQty += (item.purchasedQtyIn ?? 0);
      g.totalOutwardQty += (item.qtyOut || 0);
      g.totalClosingQty += (item.currentQty || 0);
      g.totalCostValuation += (item.stockValueAtCost || item.stockValue || 0);
      g.totalSellingValuation += (item.stockValueAtSelling || 0);
      g.totalUnrealizedMargin += (item.unrealizedMargin || 0);
      g.totalExpiringValue += ((item.expiredValue || 0) + (item.expiringSoonValue || 0));
      if (item.isDeadStock || item.agingCategory === 'DEAD_CAPITAL') {
        g.totalDeadCapital += (item.stockValueAtCost || 0);
      }
    });
    return Object.values(map).sort((a, b) => b.totalCostValuation - a.totalCostValuation);
  };

  const sumGroupedRegister = (list) => list.reduce((acc, cat) => {
    acc.totalItems += cat.totalItemsCount;
    acc.opening += cat.totalOpeningQty;
    acc.inward += cat.totalInwardQty;
    acc.outward += cat.totalOutwardQty;
    acc.closing += cat.totalClosingQty;
    acc.costValuation += cat.totalCostValuation;
    acc.sellingValuation += cat.totalSellingValuation;
    acc.unrealizedMargin += cat.totalUnrealizedMargin;
    acc.deadCapital += cat.totalDeadCapital;
    acc.expiringValue += cat.totalExpiringValue;
    return acc;
  }, { totalItems: 0, opening: 0, inward: 0, outward: 0, closing: 0, costValuation: 0, sellingValuation: 0, unrealizedMargin: 0, deadCapital: 0, expiringValue: 0 });

  // Categorywise Aggregation
  const categorywiseRegister = useMemo(
    () => buildGroupedRegister(filteredStockStatus, it => it.group || it.parentGrp, 'General'),
    [filteredStockStatus]
  );
  const categoryTotals = useMemo(() => sumGroupedRegister(categorywiseRegister), [categorywiseRegister]);

  // Brand / Manufacturerwise Aggregation
  const brandwiseRegister = useMemo(
    () => buildGroupedRegister(filteredStockStatus, it => it.manufacturer || it.mfgData, 'Unassigned Brand'),
    [filteredStockStatus]
  );
  const brandTotals = useMemo(() => sumGroupedRegister(brandwiseRegister), [brandwiseRegister]);

  // Filtered Summary Totals (strictly Opening + purchasedQtyIn - qtyOut = currentQty)
  const filteredTotals = useMemo(() => {
    return filteredStockStatus.reduce((acc, item) => {
      acc.openingStock += item.openingStock || 0;
      acc.qtyIn += (item.purchasedQtyIn ?? 0);
      acc.qtyOut += item.qtyOut || 0;
      acc.currentQty += item.currentQty || 0;
      acc.costValuation += (item.stockValueAtCost || item.stockValue || 0);
      acc.sellingValuation += (item.stockValueAtSelling || 0);
      acc.unrealizedMargin += (item.unrealizedMargin || 0);
      return acc;
    }, { openingStock: 0, qtyIn: 0, qtyOut: 0, currentQty: 0, costValuation: 0, sellingValuation: 0, unrealizedMargin: 0 });
  }, [filteredStockStatus]);

  // Dynamic Filtered KPIs for top cards so totals accurately reflect active Brand / Category / Search filters
  const displayKpis = useMemo(() => {
    const hasFilter = searchTerm !== '' || selectedAging !== 'ALL' || selectedMfg !== 'ALL' || selectedGroup !== 'ALL' || selectedStockLevel !== 'ALL' || selectedMaterialCenter !== 'ALL';
    const base = data?.kpis || {};
    if (!hasFilter) return base;

    let totalCost = 0, totalSell = 0, deadVal = 0, deadCnt = 0, weightedDays = 0, totalPosQty = 0, expSoonVal = 0, expSoonCnt = 0, lowCnt = 0;
    filteredStockStatus.forEach(it => {
      const q = it.currentQty || 0;
      if (q > 0) {
        totalCost += it.stockValueAtCost || 0;
        totalSell += it.stockValueAtSelling || 0;
        totalPosQty += q;
        weightedDays += q * (it.avgAgeDays || 0);
        if (q <= 10) lowCnt++;
        if (it.isDeadStock || it.agingCategory === 'DEAD_CAPITAL') {
          deadVal += it.stockValueAtCost || 0;
          deadCnt++;
        }
        if ((it.expiredQty || 0) > 0 || (it.expiringSoonQty || 0) > 0) {
          expSoonVal += (it.expiredValue || 0) + (it.expiringSoonValue || 0);
          expSoonCnt++;
        }
      }
    });
    const margin = Math.max(0, totalSell - totalCost);
    return {
      ...base,
      totalItems: filteredStockStatus.length,
      totalCostValuation: totalCost,
      totalSellingValuation: totalSell,
      totalUnrealizedMargin: margin,
      unrealizedMarginPct: totalSell > 0 ? Math.round((margin / totalSell) * 1000) / 10 : 0,
      deadCapitalValue: deadVal,
      deadCapitalCount: deadCnt,
      deadCapitalPct: totalCost > 0 ? Math.round((deadVal / totalCost) * 1000) / 10 : 0,
      overallAvgHoldingDays: totalPosQty > 0 ? Math.round(weightedDays / totalPosQty) : 0,
      lowStockItemsCount: lowCnt,
      expiringSoonValue: expSoonVal,
      expiringSoonCount: expSoonCnt
    };
  }, [data, filteredStockStatus, searchTerm, selectedAging, selectedMfg, selectedGroup, selectedStockLevel, selectedMaterialCenter]);

  const hasActiveFilters = searchTerm !== '' || selectedAging !== 'ALL' || selectedMfg !== 'ALL' || selectedGroup !== 'ALL' || selectedStockLevel !== 'ALL' || selectedMaterialCenter !== 'ALL';

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedAging('ALL');
    setSelectedMfg('ALL');
    setSelectedGroup('ALL');
    setSelectedStockLevel('ALL');
    setSelectedMaterialCenter('ALL');
  };

  // Filtered Summary Totals (already above) -> Material Centre Matrix Totals below
  const mcTotals = useMemo(() => {
    const list = materialCentersList;
    const totals = {
      totalQty: 0,
      costValuation: 0,
      sellingValuation: 0,
      unrealizedMargin: 0,
      byMc: {}
    };
    list.forEach(mc => {
      totals.byMc[mc.code] = { qty: 0, val: 0 };
    });

    filteredStockStatus.forEach(item => {
      totals.totalQty += (item.currentQty || 0);
      totals.costValuation += (item.stockValueAtCost || item.stockValue || 0);
      totals.sellingValuation += (item.stockValueAtSelling || 0);
      totals.unrealizedMargin += (item.unrealizedMargin || 0);

      list.forEach(mc => {
        const q = item[`mc_${mc.code}_qty`] || 0;
        const v = item[`mc_${mc.code}_val`] || 0;
        totals.byMc[mc.code].qty += q;
        totals.byMc[mc.code].val += v;
      });
    });

    return totals;
  }, [filteredStockStatus, materialCentersList]);

  // CSV Export Handlers (Blob-safe for UTF-8 agro names & 2,000+ rows)
  const exportItemsCsv = () => {
    const sourceList = activeTab === 'dead_capital' ? deadCapitalItems : filteredStockStatus;
    if (!sourceList || sourceList.length === 0) return;
    const headers = [
      'Sr No', 'Product Name', 'Category', 'Brand / Manufacturer', 'Case Size',
      'Opening Qty', 'Purchase Inward Qty', 'Outward Qty', 'Closing Stock',
      'Cost Price (INR)', 'Rate Source', 'Selling Price (INR)',
      'Purchase Value (INR)', 'Selling Value (INR)', 'Expected Profit (INR)', 'Profit %',
      'Avg Holding Days', 'Days Since Last Sale', 'Stock Cover Days',
      'Last Supplier', 'Last Purchase Bill', 'Nearest Expiry', 'Aging Status'
    ];
    const rows = sourceList.map((it, idx) => [
      idx + 1,
      it.name || '',
      it.group || '',
      it.manufacturer || '',
      it.caseSize ?? '',
      it.openingStock || 0,
      it.purchasedQtyIn ?? 0,
      it.qtyOut || 0,
      it.currentQty || 0,
      it.costPrice || 0,
      it.costSource || '',
      it.sellingPrice || 0,
      it.stockValueAtCost || 0,
      it.stockValueAtSelling || 0,
      it.unrealizedMargin || 0,
      it.unrealizedMarginPct || 0,
      it.avgAgeDays || 0,
      it.daysSinceLastSale ?? '',
      it.stockCoverDays ?? '',
      it.lastPurchaseParty || '',
      it.lastPurchaseBillNo || '',
      it.earliestExpiryDate ? new Date(it.earliestExpiryDate).toISOString().slice(0, 10) : '',
      it.agingCategory || ''
    ]);
    downloadCsvFile(
      `${activeTab === 'dead_capital' ? 'dead_stock_return_list' : 'stock_value_aging_register'}_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  const exportGroupedCsv = (registerList, colTitle, filePrefix) => {
    if (!registerList || registerList.length === 0) return;
    const headers = ['Sr No', colTitle, 'Total Products', 'Opening Qty', 'Purchase Inward Qty', 'Outward Qty', 'Closing Qty', 'Purchase Value (INR)', 'Selling Value (INR)', 'Expected Profit (INR)', 'Old Stuck Stock (INR)', 'Near-Expiry Value (INR)'];
    const rows = registerList.map((cat, idx) => [
      idx + 1,
      cat.categoryName || '',
      cat.totalItemsCount || 0,
      cat.totalOpeningQty || 0,
      cat.totalInwardQty || 0,
      cat.totalOutwardQty || 0,
      cat.totalClosingQty || 0,
      cat.totalCostValuation || 0,
      cat.totalSellingValuation || 0,
      cat.totalUnrealizedMargin || 0,
      cat.totalDeadCapital || 0,
      cat.totalExpiringValue || 0
    ]);
    downloadCsvFile(`${filePrefix}_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const exportMaterialCentersCsv = () => {
    if (!filteredStockStatus || filteredStockStatus.length === 0) return;
    const activeMcObj = selectedMaterialCenter !== 'ALL'
      ? materialCentersList.find(m => m.code === selectedMaterialCenter)
      : null;
    const mcHeaders = materialCentersList.map(mc => `${mc.name} (Qty)`);
    const mcValHeaders = materialCentersList.map(mc => `${mc.name} (Val INR)`);
    const headers = [
      'Sr No', 'Product Name', 'Category', 'Brand / Manufacturer',
      ...mcHeaders,
      ...mcValHeaders,
      activeMcObj ? `${activeMcObj.name} Closing Qty` : 'Total Closing Qty', 'Cost Price (INR)', 'Selling Price (INR)',
      'Purchase Value (INR)', 'Selling Value (INR)', 'Expected Profit (INR)', 'Aging Status'
    ];
    const rows = filteredStockStatus.map((it, idx) => {
      const mcQtys = materialCentersList.map(mc => it[`mc_${mc.code}_qty`] || 0);
      const mcVals = materialCentersList.map(mc => it[`mc_${mc.code}_val`] || 0);
      return [
        idx + 1,
        it.name || '',
        it.group || '',
        it.manufacturer || '',
        ...mcQtys,
        ...mcVals,
        it.currentQty || 0,
        it.costPrice || 0,
        it.sellingPrice || 0,
        it.stockValueAtCost || 0,
        it.stockValueAtSelling || 0,
        it.unrealizedMargin || 0,
        it.agingCategory || ''
      ];
    });
    downloadCsvFile(`material_centre_stock_matrix_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  if (loading && !data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'center', padding: '5rem 0' }}>
        <div className="loader" style={{ width: 36, height: 36 }} />
      </div>
    </div>
  );
  
  if (!data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ padding: '1.25rem 1.5rem', borderRadius: '0.6rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: 'var(--accent-danger)', margin: '2rem 0' }}>
        Failed to load inventory analytics data. Please ensure the backend server is reachable.
      </div>
    </div>
  );

  const kpis = displayKpis || {};
  const agingBuckets = data.agingBuckets || {};
  const topDeadStockItems = data.topDeadStockItems || [];

  const renderGroupedRegisterTab = ({
    title,
    subtitle,
    badgeLabel,
    searchPlaceholder,
    countLabel,
    colHeader,
    emptyText,
    totalLabel,
    registerList,
    totals,
    onRowClick
  }) => (
    <div className="content-card">
      <div style={{
        padding: '1.25rem 1.5rem',
        borderBottom: '1px solid var(--glass-border)',
        background: 'linear-gradient(90deg, rgba(139, 92, 246, 0.08), transparent)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem'
      }}>
        <div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Tag size={20} color="#a78bfa" />
            {title}
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
            {subtitle}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{
            padding: '0.4rem 0.85rem',
            borderRadius: '0.5rem',
            background: 'rgba(139, 92, 246, 0.12)',
            border: '1px solid rgba(139, 92, 246, 0.25)',
            color: '#a78bfa',
            fontSize: '0.82rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem'
          }}>
            <Tag size={14} /> {badgeLabel}: {registerList.length}
          </div>
        </div>
      </div>

      <div style={{ padding: '0.9rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 300px', maxWidth: '450px' }}>
          <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
          <input
            type="text"
            placeholder={searchPlaceholder}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '0.45rem 2rem 0.45rem 2.25rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.5rem',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              outline: 'none'
            }}
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
          Showing <strong>{registerList.length}</strong> {countLabel} (click any row to inspect items)
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
          <thead>
            <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
              <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
              <th style={{ padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>{colHeader}</th>
              <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Products</th>
              <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#a78bfa' }}>Opening</th>
              <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)' }}>Purchase Inward</th>
              <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-info)' }}>Outward</th>
              <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-warning)' }}>Closing</th>
              <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Purchase Value</th>
              <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)' }}>Selling Value</th>
              <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#10b981' }}>Expected Profit</th>
              <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-danger)' }}>Old Stuck / Expiry</th>
            </tr>
          </thead>
          <tbody>
            {registerList.length === 0 ? (
              <tr>
                <td colSpan="11" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                  {emptyText}
                </td>
              </tr>
            ) : (
              registerList.slice(0, rowLimit).map((cat, idx) => (
                <tr
                  key={cat.categoryName || idx}
                  className="table-row-hover"
                  onClick={() => onRowClick && onRowClick(cat)}
                  style={{ borderBottom: '1px solid var(--glass-border)', cursor: onRowClick ? 'pointer' : 'default' }}
                  title="Click to filter item list"
                >
                  <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>{idx + 1}</td>
                  <td style={{ padding: '0.65rem 0.85rem' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Tag size={13} style={{ color: '#a78bfa' }} /> {cat.categoryName}
                    </span>
                  </td>
                  <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                    <span style={{ fontSize: '0.74rem', padding: '0.15rem 0.55rem', borderRadius: '0.35rem', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-primary)', fontWeight: 600 }}>
                      {cat.totalItemsCount} Products
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', color: '#a78bfa', fontSize: '0.84rem' }}>{fmtN(cat.totalOpeningQty)}</td>
                  <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', color: 'var(--accent-success)', fontSize: '0.84rem' }}>{fmtN(cat.totalInwardQty)}</td>
                  <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', color: 'var(--accent-info)', fontSize: '0.84rem' }}>{fmtN(cat.totalOutwardQty)}</td>
                  <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontWeight: 700, fontSize: '0.88rem', color: cat.totalClosingQty <= 0 ? 'var(--accent-danger)' : 'var(--text-primary)' }}>{fmtN(cat.totalClosingQty)}</td>
                  <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>{fmt(cat.totalCostValuation)}</td>
                  <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-success)', fontSize: '0.88rem' }}>{fmt(cat.totalSellingValuation)}</td>
                  <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: '#10b981', fontSize: '0.88rem' }}>{fmt(cat.totalUnrealizedMargin)}</td>
                  <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: cat.totalDeadCapital > 0 ? 'var(--accent-danger)' : 'var(--text-tertiary)', fontSize: '0.86rem' }}>
                    <div>{cat.totalDeadCapital > 0 ? fmt(cat.totalDeadCapital) : '—'}</div>
                    {cat.totalExpiringValue > 0 && (
                      <div style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: 600 }}>Exp: {fmt(cat.totalExpiringValue)}</div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {registerList.length > 0 && (
            <tfoot>
              <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                <td colSpan="2" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                  {totalLabel} ({registerList.length} {countLabel})
                </td>
                <td style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--accent-primary)', fontSize: '0.85rem' }}>{totals.totalItems} Products</td>
                <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: '#a78bfa', fontSize: '0.86rem' }}>{fmtN(totals.opening)}</td>
                <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--accent-success)', fontSize: '0.86rem' }}>{fmtN(totals.inward)}</td>
                <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--accent-info)', fontSize: '0.86rem' }}>{fmtN(totals.outward)}</td>
                <td style={{ textAlign: 'right', padding: '0.85rem 0.75rem', color: 'var(--accent-warning)', fontSize: '0.9rem' }}>{fmtN(totals.closing)}</td>
                <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: 'var(--accent-primary)', fontSize: '0.92rem' }}>{fmt(totals.costValuation)}</td>
                <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: 'var(--accent-success)', fontSize: '0.92rem' }}>{fmt(totals.sellingValuation)}</td>
                <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: '#10b981', fontSize: '0.92rem' }}>{fmt(totals.unrealizedMargin)}</td>
                <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: 'var(--accent-danger)', fontSize: '0.92rem' }}>{fmt(totals.deadCapital)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <ProgressiveRowsFooter
        shownCount={Math.min(rowLimit, registerList.length)}
        totalCount={registerList.length}
        onShowMore={() => setRowLimit(prev => prev + 100)}
        onShowAll={() => setRowLimit(registerList.length)}
      />
    </div>
  );

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* ─── PAGE HEADER ────────────────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom: '1.25rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Package size={26} color="var(--accent-primary)" />
            Stock Value &amp; Aging Report
          </h1>
          <p className="page-subtitle">Live stock value at purchase rate, selling value, expected profit, expiry risk &amp; money stuck in old stock.</p>
        </div>

        {/* Action Controls & Navigation Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem' }}>
          
          {/* Main Tab Switcher */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '0.6rem',
            padding: '0.25rem',
            gap: '0.25rem'
          }}>
            <button
              onClick={() => setActiveTab('valuation')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'valuation' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'valuation' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <BarChart2 size={14} /> Valuation &amp; Aging
            </button>

            <button
              onClick={() => setActiveTab('dead_capital')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'dead_capital' ? 'linear-gradient(135deg, #ef4444, #b91c1c)' : 'transparent',
                color: activeTab === 'dead_capital' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <ShieldAlert size={14} /> Old Stuck Stock ({kpis.deadCapitalCount || 0})
            </button>

            <button
              onClick={() => setActiveTab('itemwise')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'itemwise' ? 'linear-gradient(135deg, #10b981, #059669)' : 'transparent',
                color: activeTab === 'itemwise' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <Layers size={14} /> Itemwise
            </button>

            <button
              onClick={() => setActiveTab('categorywise')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'categorywise' ? 'linear-gradient(135deg, #8b5cf6, #7c3aed)' : 'transparent',
                color: activeTab === 'categorywise' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <Tag size={14} /> Categorywise
            </button>

            <button
              onClick={() => setActiveTab('brandwise')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'brandwise' ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'transparent',
                color: activeTab === 'brandwise' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <Package size={14} /> Brandwise ({brandwiseRegister.length})
            </button>

            {hasMaterialCenters && (
              <button
                onClick={() => setActiveTab('material_centre')}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '0.45rem',
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: activeTab === 'material_centre' ? 'linear-gradient(135deg, #0284c7, #0369a1)' : 'transparent',
                  color: activeTab === 'material_centre' ? '#ffffff' : 'var(--text-secondary)',
                  transition: 'all 0.15s ease'
                }}
              >
                <Building2 size={14} /> Material Centre ({materialCentersList.length})
              </button>
            )}
          </div>

          <button
            onClick={() => refetch()}
            style={{
              padding: '0.45rem 0.8rem',
              borderRadius: '0.5rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}
            title="Refresh live stock calculations"
          >
            <RefreshCw size={14} className={isFetching ? 'spinning' : ''} /> Refresh
          </button>

          {/* Export CSV Button */}
          <button
            onClick={() => {
              if (activeTab === 'categorywise') exportGroupedCsv(categorywiseRegister, 'Category Name', 'category_stock_valuation');
              else if (activeTab === 'brandwise') exportGroupedCsv(brandwiseRegister, 'Brand / Manufacturer', 'brand_stock_valuation');
              else if (activeTab === 'material_centre') exportMaterialCentersCsv();
              else exportItemsCsv();
            }}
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
            title="Download formatted CSV spreadsheet"
          >
            <Download size={14} /> Export CSV
          </button>

          <button
            onClick={() => generateInventoryAuditPdf({ companyName: selectedCompany?.name || 'Stock Value & Aging Report', kpis, items: activeTab === 'dead_capital' ? deadCapitalItems : filteredStockStatus })}
            disabled={!filteredStockStatus.length}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: 'none',
              background: 'var(--accent-primary)',
              color: '#ffffff',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: filteredStockStatus.length ? 'pointer' : 'not-allowed',
              opacity: filteredStockStatus.length ? 1 : 0.5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
            title="Download branded PDF Stock Audit Report"
          >
            <FileText size={14} /> PDF Report
          </button>

        </div>
      </div>

      {/* ─── 4-CARD EXECUTIVE VALUATION & PROFITABILITY KPI STRIP ─────────────── */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Card 1: Stock Valuation at Landed Cost */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)', position: 'relative' }}>
            <div className="stat-icon blue"><IndianRupee size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                Total Stock Value (Purchase)
                {hasActiveFilters && (
                  <span style={{ fontSize: '0.62rem', padding: '0.08rem 0.35rem', borderRadius: '0.25rem', background: 'rgba(59,130,246,0.16)', color: 'var(--accent-primary)', fontWeight: 700 }}>FILTERED</span>
                )}
              </span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{fmt(kpis.totalCostValuation)}</span>
              <span className="stat-meta" title="Expected selling value at current selling rates">
                Selling Value: <strong style={{ color: 'var(--text-primary)' }}>{fmt(kpis.totalSellingValuation)}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Expected Profit on Stock */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><TrendingUp size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Expected Profit on Stock</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmt(kpis.totalUnrealizedMargin)}</span>
              <span className="stat-meta positive">
                {kpis.unrealizedMarginPct || 0}% Expected Profit Margin
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Money Stuck in Old Stock & Expiry Risk */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
            <div className="stat-icon red"><AlertTriangle size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Money Stuck in Old Stock</span>
              <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>{fmt(kpis.deadCapitalValue)}</span>
              <span className="stat-meta warning" title="Unsold stock with no sales in past 90–180 days">
                {kpis.deadCapitalCount || 0} Products • {kpis.deadCapitalPct || 0}% of Stock
              </span>
              {(kpis.expiringSoonCount || 0) > 0 && (
                <span className="stat-meta" style={{ color: '#f59e0b', fontSize: '0.72rem', marginTop: '0.15rem' }}>
                  Expiry Alert (&le;60d): {kpis.expiringSoonCount} items ({fmt(kpis.expiringSoonValue)})
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card 4: Catalog Tracked & Stock Health */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid #a78bfa' }}>
            <div className="stat-icon purple"><Clock size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Avg Holding Period</span>
              <span className="stat-value" style={{ color: '#a78bfa' }}>{kpis.overallAvgHoldingDays || 0} Days</span>
              <span className="stat-meta">
                {kpis.totalItems || 0} Products • {kpis.lowStockItemsCount || 0} Low Stock (&lt;10)
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* ─── STOCK AGING & TRAPPED CAPITAL MULTI-SEGMENT DISTRIBUTION TRACK ──── */}
      <div className="content-card" style={{ marginBottom: '1.5rem', padding: '1.25rem 1.5rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.85rem' }}>
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Clock size={18} color="var(--accent-primary)" />
              Stock Holding Age & Trapped Working Capital Distribution
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Capital allocation across aging brackets. Click on any bracket to filter items instantly.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Show Value By:</span>
            <div style={{ display: 'flex', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.45rem', padding: '0.15rem' }}>
              <button
                onClick={() => setValuationMode('COST')}
                style={{
                  padding: '0.25rem 0.6rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  border: 'none',
                  borderRadius: '0.35rem',
                  cursor: 'pointer',
                  background: valuationMode === 'COST' ? 'var(--accent-primary)' : 'transparent',
                  color: valuationMode === 'COST' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                Purchase Rate
              </button>
              <button
                onClick={() => setValuationMode('SELLING')}
                style={{
                  padding: '0.25rem 0.6rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  border: 'none',
                  borderRadius: '0.35rem',
                  cursor: 'pointer',
                  background: valuationMode === 'SELLING' ? 'var(--accent-success)' : 'transparent',
                  color: valuationMode === 'SELLING' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                Selling Rate
              </button>
              <button
                onClick={() => setValuationMode('MARGIN')}
                style={{
                  padding: '0.25rem 0.6rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  border: 'none',
                  borderRadius: '0.35rem',
                  cursor: 'pointer',
                  background: valuationMode === 'MARGIN' ? '#8b5cf6' : 'transparent',
                  color: valuationMode === 'MARGIN' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                Expected Profit
              </button>
            </div>
          </div>
        </div>

        {/* Multi-Segment Interactive Progress Bar */}
        {(() => {
          const bKeys = ['b0_30', 'b31_60', 'b61_90', 'b91_180', 'b180_plus'];
          const getModeVal = (b) => valuationMode === 'SELLING' ? (b?.sellingValue || 0) : valuationMode === 'MARGIN' ? (b?.marginValue || 0) : (b?.costValue || 0);
          const totalModeVal = bKeys.reduce((s, k) => s + getModeVal(agingBuckets[k]), 0);
          const getModePct = (b) => valuationMode === 'COST' ? (b?.pct || 0) : (totalModeVal > 0 ? Math.round((getModeVal(b) / totalModeVal) * 1000) / 10 : 0);

          return (
            <>
              <div style={{
                display: 'flex',
                height: '14px',
                borderRadius: '7px',
                overflow: 'hidden',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                marginBottom: '1rem'
              }}>
                {bKeys.map(bKey => {
                  const b = agingBuckets[bKey] || {};
                  const pct = getModePct(b);
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={bKey}
                      onClick={() => setSelectedAging(selectedAging === bKey ? 'ALL' : bKey)}
                      title={`${b.label}: ${fmt(getModeVal(b))} (${pct}%)`}
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: b.color || '#3b82f6',
                        cursor: 'pointer',
                        transition: 'opacity 0.2s',
                        opacity: selectedAging === 'ALL' || selectedAging === bKey ? 1 : 0.35
                      }}
                    />
                  );
                })}
              </div>

              {/* 5 Bracket Info Chips */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                {[
                  { key: 'b0_30', label: '0–30 Days (Fresh)', color: '#10b981', bg: 'rgba(16, 185, 129, 0.08)' },
                  { key: 'b31_60', label: '31–60 Days (Active)', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.08)' },
                  { key: 'b61_90', label: '61–90 Days (Slow)', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.08)' },
                  { key: 'b91_180', label: '91–180 Days (At Risk)', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.08)' },
                  { key: 'b180_plus', label: '180+ Days (Old Stock)', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.08)' }
                ].map(bucket => {
                  const b = agingBuckets[bucket.key] || {};
                  const isSelected = selectedAging === bucket.key;
                  const displayVal = getModeVal(b);
                  const displayPct = getModePct(b);
                  return (
                    <div
                      key={bucket.key}
                      onClick={() => setSelectedAging(isSelected ? 'ALL' : bucket.key)}
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: '0.5rem',
                        background: isSelected ? 'var(--bg-secondary)' : bucket.bg,
                        border: `1.5px solid ${isSelected ? bucket.color : 'transparent'}`,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: bucket.color, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: bucket.color }} />
                          {bucket.label}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>{displayPct}%</span>
                      </div>
                      <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {fmt(displayVal)}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                        Qty: {fmtN(b.qty)} units
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}
      </div>

      {/* ─── TAB: OLD STUCK STOCK ACTION LIST ────────────────────────────────── */}
      {activeTab === 'dead_capital' && (
        <div className="content-card" style={{ marginBottom: '1.5rem' }}>
          <div style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'linear-gradient(90deg, rgba(239, 68, 68, 0.08), transparent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--accent-danger)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <ShieldAlert size={20} />
                Old Stuck Stock Action List ({deadCapitalItems.length} Products)
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Products sitting unsold for over 180 days (or no sales in 90–180 days). Plan supplier returns or clearance offers.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{
                padding: '0.4rem 0.85rem',
                borderRadius: '0.5rem',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                color: 'var(--accent-danger)',
                fontSize: '0.82rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}>
                <AlertTriangle size={14} /> Money Stuck: {fmt(deadCapitalItems.reduce((s, i) => s + (i.stockValueAtCost || 0), 0))}
              </div>
            </div>
          </div>

          {/* Dead Capital Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th onClick={() => handleSort('name')} style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Product / Supplier {renderSortIcon('name')}</th>
                  <th onClick={() => handleSort('group')} style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Category {renderSortIcon('group')}</th>
                  <th onClick={() => handleSort('manufacturer')} style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Brand {renderSortIcon('manufacturer')}</th>
                  <th onClick={() => handleSort('currentQty')} style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Stock Qty {renderSortIcon('currentQty')}</th>
                  <th onClick={() => handleSort('costPrice')} style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Cost Rate {renderSortIcon('costPrice')}</th>
                  <th onClick={() => handleSort('stockValueAtCost')} style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-danger)', cursor: 'pointer' }}>Stuck Value {renderSortIcon('stockValueAtCost')}</th>
                  <th onClick={() => handleSort('avgAgeDays')} style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Avg Age {renderSortIcon('avgAgeDays')}</th>
                  <th onClick={() => handleSort('daysSinceLastSale')} style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>No Sale Since {renderSortIcon('daysSinceLastSale')}</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {deadCapitalItems.length === 0 ? (
                  <tr>
                    <td colSpan="10" style={{ textAlign: 'center', padding: '3rem', color: 'var(--accent-success)' }}>
                      No old stuck stock products matched current filters.
                    </td>
                  </tr>
                ) : (
                  deadCapitalItems.slice(0, rowLimit).map((item, idx) => (
                    <tr key={item.itemCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                          {item.name}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.2rem', fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                          {item.lastPurchaseParty && (
                            <span>Supplier: <strong style={{ color: 'var(--text-secondary)' }}>{item.lastPurchaseParty}</strong></span>
                          )}
                          {(item.expiredQty > 0 || item.expiringSoonQty > 0) && (
                            <span style={{ color: item.expiredQty > 0 ? '#ef4444' : '#f59e0b', fontWeight: 600 }}>
                              {item.expiredQty > 0 ? `• Expired: ${fmtN(item.expiredQty)}` : `• Exp: ${fmtShortDate(item.earliestExpiryDate)}`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {item.group}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {item.manufacturer || '—'}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontWeight: 600, fontSize: '0.84rem' }}>
                        {fmtN(item.currentQty)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmt(item.costPrice)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-danger)', fontSize: '0.88rem' }}>
                        {fmt(item.stockValueAtCost)}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <span style={{ fontSize: '0.74rem', padding: '0.15rem 0.45rem', borderRadius: '0.35rem', background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', fontWeight: 600 }}>
                          {item.avgAgeDays} Days
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {item.daysSinceLastSale !== null ? `${item.daysSinceLastSale} Days` : 'Never Sold'}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.75rem', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          <button
                            onClick={() => openItemLedger && openItemLedger(item.itemCode, item.name)}
                            style={{
                              background: 'rgba(59, 130, 246, 0.1)',
                              border: '1px solid rgba(59, 130, 246, 0.25)',
                              color: 'var(--accent-primary)',
                              borderRadius: '0.35rem',
                              padding: '0.25rem 0.5rem',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}
                          >
                            <ExternalLink size={12} /> Ledger
                          </button>
                          <button
                            onClick={() => navigate('/whatsapp-suite')}
                            title="Open WhatsApp Campaign to clear this stock"
                            style={{
                              background: 'rgba(16, 185, 129, 0.1)',
                              border: '1px solid rgba(16, 185, 129, 0.25)',
                              color: '#10b981',
                              borderRadius: '0.35rem',
                              padding: '0.25rem 0.5rem',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}
                          >
                            <Send size={12} /> Promo
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <ProgressiveRowsFooter
            shownCount={Math.min(rowLimit, deadCapitalItems.length)}
            totalCount={deadCapitalItems.length}
            onShowMore={() => setRowLimit(prev => prev + 100)}
            onShowAll={() => setRowLimit(deadCapitalItems.length)}
          />
        </div>
      )}

      {/* ─── TAB: ITEMWISE STOCK REGISTER ───────────────────────── */}
      {activeTab === 'itemwise' && (
        <div className="content-card">
          <div style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'linear-gradient(90deg, rgba(16, 185, 129, 0.08), transparent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <Layers size={20} color="var(--accent-success)" />
                Itemwise Stock Register &amp; Expected Profit
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Product-wise movement register: Opening + Purchase Inward - Outward = Closing Balance, Cost Rate, Selling Rate &amp; Expected Profit.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <div style={{ 
                padding: '0.4rem 0.85rem', 
                borderRadius: '0.5rem', 
                background: 'rgba(16, 185, 129, 0.12)', 
                border: '1px solid rgba(16, 185, 129, 0.25)', 
                color: 'var(--accent-success)',
                fontSize: '0.82rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}>
                <IndianRupee size={14} /> Purchase Value: {fmt(filteredTotals.costValuation)} | Selling Value: {fmt(filteredTotals.sellingValuation)}
              </div>
            </div>
          </div>

          {/* Search Bar & Stock Level Filters for Itemwise Register */}
          <div style={{ padding: '0.85rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
            {/* Stock Level Quick Filter Chips */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: 'All', count: stockCounts.all },
                { id: 'IN_STOCK', label: 'In Stock', count: stockCounts.inStock },
                { id: 'LOW_STOCK', label: 'Low Stock (≤10)', count: stockCounts.lowStock },
                { id: 'OUT_OF_STOCK', label: 'Out of Stock', count: stockCounts.outOfStock },
                ...(stockCounts.negative > 0 ? [{ id: 'NEGATIVE', label: 'Negative Stock', count: stockCounts.negative, isAlert: true }] : []),
                ...(stockCounts.expiring > 0 ? [{ id: 'EXPIRING', label: 'Near Expiry / Expired', count: stockCounts.expiring, isAlert: true }] : [])
              ].map(f => {
                const isActive = selectedStockLevel === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setSelectedStockLevel(f.id)}
                    style={{
                      padding: '0.25rem 0.6rem',
                      borderRadius: '9999px',
                      fontSize: '0.73rem',
                      fontWeight: isActive ? 700 : 500,
                      border: f.isAlert 
                        ? (isActive ? '1px solid #ef4444' : '1px solid rgba(239, 68, 68, 0.4)') 
                        : (isActive ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)'),
                      background: f.isAlert
                        ? (isActive ? '#ef4444' : 'rgba(239, 68, 68, 0.12)')
                        : (isActive ? 'var(--accent-primary)' : 'var(--bg-secondary)'),
                      color: f.isAlert
                        ? (isActive ? '#fff' : '#ef4444')
                        : (isActive ? '#fff' : 'var(--text-secondary)'),
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>{f.label}</span>
                    <span style={{
                      fontSize: '0.65rem',
                      padding: '0.05rem 0.35rem',
                      borderRadius: '9999px',
                      background: isActive ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
                      color: isActive ? '#fff' : 'var(--text-tertiary)'
                    }}>
                      {f.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ position: 'relative', minWidth: '220px', flex: '1 1 240px', maxWidth: '380px' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input 
                type="text" 
                placeholder="Search item name, category or brand…" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.4rem 2rem 0.4rem 2.2rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.5rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  outline: 'none'
                }}
              />
              {searchTerm && (
                <button 
                  onClick={() => setSearchTerm('')}
                  style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Register Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th onClick={() => handleSort('name')} style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '180px', cursor: 'pointer' }}>Product Description {renderSortIcon('name')}</th>
                  <th onClick={() => handleSort('group')} style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Category {renderSortIcon('group')}</th>
                  <th onClick={() => handleSort('openingStock')} style={{ textAlign: 'right', padding: '0.7rem 0.5rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#a78bfa', cursor: 'pointer' }}>Opening {renderSortIcon('openingStock')}</th>
                  <th onClick={() => handleSort('purchasedQtyIn')} style={{ textAlign: 'right', padding: '0.7rem 0.5rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)', cursor: 'pointer' }}>Purchase In {renderSortIcon('purchasedQtyIn')}</th>
                  <th onClick={() => handleSort('qtyOut')} style={{ textAlign: 'right', padding: '0.7rem 0.5rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-info)', cursor: 'pointer' }}>Outward {renderSortIcon('qtyOut')}</th>
                  <th onClick={() => handleSort('currentQty')} style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-warning)', cursor: 'pointer' }}>Closing {renderSortIcon('currentQty')}</th>
                  <th onClick={() => handleSort('costPrice')} style={{ textAlign: 'right', padding: '0.7rem 0.55rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)', cursor: 'pointer' }}>Cost Rate {renderSortIcon('costPrice')}</th>
                  <th onClick={() => handleSort('sellingPrice')} style={{ textAlign: 'right', padding: '0.7rem 0.55rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)', cursor: 'pointer' }}>Selling Rate {renderSortIcon('sellingPrice')}</th>
                  <th onClick={() => handleSort('stockValueAtCost')} style={{ textAlign: 'right', padding: '0.7rem 0.65rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)', cursor: 'pointer' }}>Purchase Value {renderSortIcon('stockValueAtCost')}</th>
                  <th onClick={() => handleSort('stockValueAtSelling')} style={{ textAlign: 'right', padding: '0.7rem 0.65rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)', cursor: 'pointer' }}>Selling Value {renderSortIcon('stockValueAtSelling')}</th>
                  <th onClick={() => handleSort('unrealizedMargin')} style={{ textAlign: 'right', padding: '0.7rem 0.65rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#10b981', cursor: 'pointer' }}>Expected Profit {renderSortIcon('unrealizedMargin')}</th>
                  <th onClick={() => handleSort('avgAgeDays')} style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Holding Age {renderSortIcon('avgAgeDays')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredStockStatus.length === 0 ? (
                  <tr>
                    <td colSpan="13" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      No matching products found in register.
                    </td>
                  </tr>
                ) : (
                  filteredStockStatus.slice(0, rowLimit).map((item, idx) => {
                    const badge = getAgingBadge(item.agingCategory, item.avgAgeDays);
                    return (
                      <tr key={item.itemCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                          {idx + 1}
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem' }}>
                          <div 
                            onClick={() => openItemLedger && openItemLedger(item.itemCode, item.name)}
                            style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer' }}
                            title="Click to view Item Movement Ledger"
                          >
                            {item.name}
                          </div>
                          {(item.manufacturer || item.caseSize) && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                              {item.manufacturer}{item.manufacturer && item.caseSize ? ' • ' : ''}{item.caseSize ? `Case: ${item.caseSize}` : ''}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          {item.group}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.5rem', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                          {fmtN(item.openingStock)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.5rem', color: 'var(--accent-success)', fontSize: '0.82rem', fontWeight: 500 }}>
                          {fmtN(item.purchasedQtyIn ?? 0)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.5rem', color: 'var(--accent-info)', fontSize: '0.82rem', fontWeight: 500 }}>
                          {fmtN(item.qtyOut)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontWeight: 700, fontSize: '0.85rem' }}>
                          {item.currentQty < 0 ? (
                            <span 
                              title="Negative Stock: Outward billed before purchase entry recorded"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                padding: '0.12rem 0.45rem',
                                borderRadius: '0.35rem',
                                background: 'rgba(239, 68, 68, 0.15)',
                                color: '#ef4444',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                fontSize: '0.8rem'
                              }}
                            >
                              <AlertTriangle size={11} /> {fmtN(item.currentQty)}
                            </span>
                          ) : (
                            <span style={{ color: item.currentQty === 0 ? 'var(--text-tertiary)' : item.currentQty <= 10 ? 'var(--accent-warning)' : 'var(--text-primary)' }}>
                              {fmtN(item.currentQty)}
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.55rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }} title={item.lastPurchaseBillNo ? `Bill #${item.lastPurchaseBillNo} (${item.lastPurchaseParty || 'Supplier'}) on ${fmtShortDate(item.lastPurchaseDate)}` : (item.costSource || '')}>
                          <span>{fmt(item.costPrice)}</span>
                          {item.costSource === 'ESTIMATED_85' && (
                            <span style={{ marginLeft: '0.25rem', fontSize: '0.62rem', color: '#f59e0b', fontWeight: 600 }}>Est.</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.55rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {fmt(item.sellingPrice)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.65rem', fontWeight: 600, color: 'var(--accent-primary)', fontSize: '0.85rem' }}>
                          {fmt(item.stockValueAtCost)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.65rem', fontWeight: 600, color: 'var(--accent-success)', fontSize: '0.85rem' }}>
                          {fmt(item.stockValueAtSelling)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.65rem', fontSize: '0.85rem' }}>
                          <span style={{ fontWeight: 600, color: '#10b981' }}>{fmt(item.unrealizedMargin)}</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', display: 'block' }}>{item.unrealizedMarginPct}%</span>
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                          <span style={{ fontSize: '0.72rem', padding: '0.12rem 0.45rem', borderRadius: '0.35rem', background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`, fontWeight: 600 }}>
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredStockStatus.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                    <td colSpan="3" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                      Grand Register Total ({filteredStockStatus.length} products)
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.5rem', color: '#a78bfa', fontSize: '0.85rem' }}>
                      {fmtN(filteredTotals.openingStock)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.5rem', color: 'var(--accent-success)', fontSize: '0.85rem' }}>
                      {fmtN(filteredTotals.qtyIn)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.5rem', color: 'var(--accent-info)', fontSize: '0.85rem' }}>
                      {fmtN(filteredTotals.qtyOut)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--accent-warning)', fontSize: '0.88rem' }}>
                      {fmtN(filteredTotals.currentQty)}
                    </td>
                    <td colSpan="2" style={{ textAlign: 'right', padding: '0.85rem 0.55rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.65rem', color: 'var(--accent-primary)', fontSize: '0.92rem' }}>
                      {fmt(filteredTotals.costValuation)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.65rem', color: 'var(--accent-success)', fontSize: '0.92rem' }}>
                      {fmt(filteredTotals.sellingValuation)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.65rem', color: '#10b981', fontSize: '0.92rem' }}>
                      {fmt(filteredTotals.unrealizedMargin)}
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                      —
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <ProgressiveRowsFooter
            shownCount={Math.min(rowLimit, filteredStockStatus.length)}
            totalCount={filteredStockStatus.length}
            onShowMore={() => setRowLimit(prev => prev + 100)}
            onShowAll={() => setRowLimit(filteredStockStatus.length)}
          />
        </div>
      )}

      {/* ─── TAB: CATEGORYWISE STOCK REGISTER ───────────────────── */}
      {activeTab === 'categorywise' && renderGroupedRegisterTab({
        title: 'Categorywise Stock Register & Old Stuck Capital',
        subtitle: 'Category-wise stock summary showing product count, purchase value, selling value, expected profit & old stuck stock.',
        badgeLabel: 'Categories',
        searchPlaceholder: 'Search category or group name…',
        countLabel: 'categories',
        colHeader: 'Category / Group Name',
        emptyText: 'No matching categories found in register.',
        totalLabel: 'Grand Category Total',
        registerList: categorywiseRegister,
        totals: categoryTotals,
        onRowClick: (cat) => {
          setSelectedGroup(cat.categoryName === 'General' ? 'UNASSIGNED' : cat.categoryName);
          setActiveTab('valuation');
        }
      })}

      {/* ─── TAB: BRANDWISE STOCK REGISTER ───────────────────── */}
      {activeTab === 'brandwise' && renderGroupedRegisterTab({
        title: 'Brand / Companywise Stock Register & Profit',
        subtitle: 'Brand-wise consolidated stock summary showing product count, purchase value, selling value, expected profit & old stuck stock.',
        badgeLabel: 'Brands',
        searchPlaceholder: 'Search brand or manufacturer name…',
        countLabel: 'brands',
        colHeader: 'Brand / Manufacturer Name',
        emptyText: 'No matching brands found in register.',
        totalLabel: 'Grand Brand Total',
        registerList: brandwiseRegister,
        totals: brandTotals,
        onRowClick: (cat) => {
          setSelectedMfg(cat.categoryName === 'Unassigned Brand' ? 'UNASSIGNED' : cat.categoryName);
          setActiveTab('valuation');
        }
      })}

      {/* ─── TAB: MATERIAL CENTRE WISE INVENTORY MATRIX & BREAKDOWN ─────────── */}
      {activeTab === 'material_centre' && hasMaterialCenters && (
        <div className="content-card" style={{ marginBottom: '1.5rem' }}>
          
          {/* Card Header & Store Selector Strip */}
          <div style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'linear-gradient(90deg, rgba(2, 132, 199, 0.08), transparent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <Building2 size={20} color="#0284c7" />
                Material Centre Wise Stock Matrix & Multi-Store Inventory
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Real-time multi-location physical inventory balance across godowns, counters, and main stores with location-wise valuation and turnover.
              </p>
            </div>

            {/* Quick Centre Filter Pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
              <button
                onClick={() => setSelectedMaterialCenter('ALL')}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '0.45rem',
                  border: selectedMaterialCenter === 'ALL' ? '1px solid #0284c7' : '1px solid var(--glass-border)',
                  background: selectedMaterialCenter === 'ALL' ? 'rgba(2, 132, 199, 0.15)' : 'var(--bg-secondary)',
                  color: selectedMaterialCenter === 'ALL' ? '#0284c7' : 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  transition: 'all 0.15s ease'
                }}
              >
                <Store size={13} /> All Centres ({materialCentersList.length})
              </button>

              {materialCentersList.map(mc => (
                <button
                  key={mc.code}
                  onClick={() => setSelectedMaterialCenter(selectedMaterialCenter === mc.code ? 'ALL' : mc.code)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '0.45rem',
                    border: selectedMaterialCenter === mc.code ? '1.5px solid #0ea5e9' : '1px solid var(--glass-border)',
                    background: selectedMaterialCenter === mc.code ? 'rgba(14, 165, 233, 0.18)' : 'var(--bg-secondary)',
                    color: selectedMaterialCenter === mc.code ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontSize: '0.78rem',
                    fontWeight: selectedMaterialCenter === mc.code ? 700 : 500,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    transition: 'all 0.15s ease'
                  }}
                  title={`Click to focus on ${mc.name}`}
                >
                  <Warehouse size={13} color={selectedMaterialCenter === mc.code ? '#0ea5e9' : 'var(--text-tertiary)'} />
                  <span>{mc.name}</span>
                  <span style={{ 
                    fontSize: '0.7rem', 
                    padding: '0.1rem 0.35rem', 
                    borderRadius: '0.3rem', 
                    background: selectedMaterialCenter === mc.code ? '#0284c7' : 'var(--glass-bg-subtle)',
                    color: selectedMaterialCenter === mc.code ? '#fff' : 'var(--text-tertiary)'
                  }}>
                    {mc.totalItems || 0} Products
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Material Centre Location Stat Cards Grid */}
          <div style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'var(--glass-bg-subtle)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '1rem'
          }}>
            {materialCentersList.map(mc => {
              const isSelected = selectedMaterialCenter === mc.code;
              return (
                <div
                  key={mc.code}
                  style={{
                    background: 'var(--bg-secondary)',
                    border: isSelected ? '1.5px solid #0ea5e9' : '1px solid var(--glass-border)',
                    boxShadow: isSelected ? '0 0 16px rgba(14, 165, 233, 0.2)' : 'none',
                    borderRadius: '0.65rem',
                    padding: '1.1rem 1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.85rem',
                    position: 'relative',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {/* Top line with Centre Name and Group badge */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Warehouse size={17} color="#0ea5e9" />
                        <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {mc.name}
                        </h4>
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.15rem', display: 'block' }}>
                        Group: {mc.parentGrp || 'Stores'}
                      </span>
                    </div>

                    <span style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      padding: '0.2rem 0.5rem',
                      borderRadius: '0.35rem',
                      background: 'rgba(2, 132, 199, 0.12)',
                      color: '#0284c7',
                      border: '1px solid rgba(2, 132, 199, 0.25)'
                    }}>
                      {mc.totalItems || 0} Products
                    </span>
                  </div>

                  {/* Main Valuation & Units Display */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', padding: '0.5rem 0', borderTop: '1px dashed var(--glass-border)', borderBottom: '1px dashed var(--glass-border)' }}>
                    <div>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block' }}>Purchase Value</span>
                      <strong style={{ fontSize: '1.1rem', color: '#0ea5e9', display: 'block', marginTop: '0.15rem' }}>
                        {fmt(mc.costValuation)}
                      </strong>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        Selling Value: {fmt(mc.sellingValuation)}
                      </span>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block' }}>Stock In Hand</span>
                      <strong style={{ fontSize: '1.1rem', color: 'var(--text-primary)', display: 'block', marginTop: '0.15rem' }}>
                        {fmtN(mc.totalStockQty)} <span style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Units</span>
                      </strong>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        Opening: {fmtN(mc.openingStock)}
                      </span>
                    </div>
                  </div>

                  {/* Turnover movement indicators */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem' }}>
                    <span style={{ color: 'var(--accent-success)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                      ↑ In: <strong>{fmtN(mc.inwardQty)}</strong>
                    </span>
                    <span style={{ color: 'var(--accent-info)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                      ↓ Out: <strong>{fmtN(mc.outwardQty)}</strong>
                    </span>
                    <button
                      onClick={() => setSelectedMaterialCenter(isSelected ? 'ALL' : mc.code)}
                      style={{
                        background: isSelected ? 'var(--accent-primary)' : 'transparent',
                        color: isSelected ? '#fff' : 'var(--accent-primary)',
                        border: '1px solid var(--accent-primary)',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '0.35rem',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {isSelected ? 'Viewing' : 'Filter Centre'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Comparative BarChart across Material Centres */}
          {materialCentersList.length > 1 && (
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)' }}>
              <div style={{ marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <BarChart2 size={15} color="var(--accent-primary)" />
                  Valuation Distribution across Material Centres
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  Valuation in ₹ INR
                </span>
              </div>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={materialCentersList} margin={{ top: 10, right: 20, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--text-tertiary)" fontSize={12} tickLine={false} />
                    <YAxis stroke="var(--text-tertiary)" fontSize={11} tickFormatter={(v) => `₹${(v / 100000).toFixed(1)}L`} />
                    <Tooltip
                      formatter={(val, name) => [
                        name.includes('Qty') || name.includes('Stock') ? fmtN(val) : fmt(val),
                        name
                      ]}
                      contentStyle={{ background: 'var(--bg-primary)', borderColor: 'var(--glass-border)', borderRadius: '0.5rem', fontSize: '0.78rem' }}
                    />
                    <Bar dataKey="costValuation" name="Cost Valuation (₹)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="sellingValuation" name="Selling Value (₹)" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Search Bar for Material Centre Matrix */}
          <div style={{ padding: '0.9rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 300px', maxWidth: '450px' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input 
                type="text" 
                placeholder="Search item name, code, group or brand…" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 2rem 0.45rem 2.25rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.5rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  outline: 'none'
                }}
              />
              {searchTerm && (
                <button 
                  onClick={() => setSearchTerm('')}
                  style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {selectedMaterialCenter !== 'ALL' && (
                <div style={{
                  padding: '0.3rem 0.6rem',
                  borderRadius: '0.4rem',
                  background: 'rgba(2, 132, 199, 0.12)',
                  color: '#0284c7',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}>
                  Filtered: {materialCentersList.find(m => m.code === selectedMaterialCenter)?.name || selectedMaterialCenter}
                  <button onClick={() => setSelectedMaterialCenter('ALL')} style={{ background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', padding: 0 }}>
                    <X size={12} />
                  </button>
                </div>
              )}
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Showing <strong>{filteredStockStatus.length}</strong> items across <strong>{materialCentersList.length}</strong> Material Centres
              </div>
            </div>
          </div>

          {/* Matrix Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '180px' }}>Item Description</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Category</th>
                  
                  {/* Dynamic Column Header for each Material Centre */}
                  {materialCentersList.map(mc => (
                    <th key={mc.code} style={{
                      textAlign: 'right',
                      padding: '0.7rem 0.6rem',
                      fontSize: '0.72rem',
                      textTransform: 'uppercase',
                      color: '#0284c7',
                      background: selectedMaterialCenter === mc.code ? 'rgba(2, 132, 199, 0.08)' : 'transparent',
                      minWidth: '110px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.3rem' }}>
                        <Warehouse size={12} />
                        <span>{mc.name}</span>
                      </div>
                      <span style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', textTransform: 'none', fontWeight: 'normal', display: 'block' }}>
                        Qty (Valuation)
                      </span>
                    </th>
                  ))}

                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-warning)', minWidth: '85px' }} title={selectedMaterialCenter !== 'ALL' ? 'Closing stock in the selected Material Centre' : 'Combined closing stock across all Material Centres'}>
                    {selectedMaterialCenter !== 'ALL' ? `${materialCentersList.find(m => m.code === selectedMaterialCenter)?.name || selectedMaterialCenter} Qty` : 'Total Qty'}
                  </th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.55rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Cost Rate</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.65rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)', minWidth: '100px' }}>Purchase Value</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.65rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)', minWidth: '100px' }}>Selling Value</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.65rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#10b981', minWidth: '90px' }}>Expected Profit</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Aging</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', width: '65px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredStockStatus.length === 0 ? (
                  <tr>
                    <td colSpan={10 + materialCentersList.length} style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-tertiary)' }}>
                      No inventory records found matching your filters.
                    </td>
                  </tr>
                ) : (
                  filteredStockStatus.slice(0, rowLimit).map((item, idx) => {
                    const badge = getAgingBadge(item.agingCategory, item.avgAgeDays);
                    return (
                      <tr 
                        key={item.itemCode || idx}
                        style={{ borderBottom: '1px solid var(--glass-border)' }}
                      >
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.76rem' }}>
                          {idx + 1}
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                            {item.name}
                          </div>
                          {item.manufacturer && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                              {item.manufacturer}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          {item.group}
                        </td>

                        {/* Dynamic MC Quantities & Values */}
                        {materialCentersList.map(mc => {
                          const mcQty = item[`mc_${mc.code}_qty`] || 0;
                          const mcVal = item[`mc_${mc.code}_val`] || 0;
                          const hasNonZero = Math.abs(mcQty) > 0;
                          return (
                            <td 
                              key={mc.code} 
                              style={{ 
                                textAlign: 'right', 
                                padding: '0.65rem 0.6rem',
                                background: selectedMaterialCenter === mc.code ? 'rgba(2, 132, 199, 0.04)' : 'transparent'
                              }}
                            >
                              <div style={{
                                fontWeight: hasNonZero ? 700 : 400,
                                fontSize: '0.84rem',
                                color: mcQty < 0 ? 'var(--accent-danger)' : hasNonZero ? 'var(--text-primary)' : 'var(--text-tertiary)'
                              }}>
                                {hasNonZero ? fmtN(mcQty) : '—'}
                              </div>
                              {mcQty > 0 && mcVal > 0 && (
                                <div style={{ fontSize: '0.68rem', color: '#0284c7' }}>
                                  {fmt(mcVal)}
                                </div>
                              )}
                            </td>
                          );
                        })}

                        <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontWeight: 700, fontSize: '0.85rem', color: item.currentQty <= 0 ? 'var(--accent-danger)' : 'var(--accent-warning)' }}>
                          {fmtN(item.currentQty)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.55rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {fmt(item.costPrice)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.65rem', fontWeight: 600, color: 'var(--accent-primary)', fontSize: '0.85rem' }}>
                          {fmt(item.stockValueAtCost)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.65rem', fontWeight: 600, color: 'var(--accent-success)', fontSize: '0.85rem' }}>
                          {fmt(item.stockValueAtSelling)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.65rem', fontSize: '0.85rem' }}>
                          <span style={{ fontWeight: 600, color: '#10b981' }}>{fmt(item.unrealizedMargin)}</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', display: 'block' }}>{item.unrealizedMarginPct}%</span>
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                          <span style={{ fontSize: '0.72rem', padding: '0.12rem 0.45rem', borderRadius: '0.35rem', background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`, fontWeight: 600 }}>
                            {badge.label}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                          <button
                            onClick={() => openItemLedger && openItemLedger(item.itemCode, item.name)}
                            style={{
                              background: 'rgba(59, 130, 246, 0.1)',
                              border: '1px solid rgba(59, 130, 246, 0.25)',
                              color: 'var(--accent-primary)',
                              borderRadius: '0.35rem',
                              padding: '0.22rem 0.5rem',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem'
                            }}
                            title="Open Item Ledger"
                          >
                            <ExternalLink size={11} /> Ledger
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredStockStatus.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                    <td colSpan="3" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                      Grand Matrix Total ({filteredStockStatus.length} products)
                    </td>
                    
                    {/* Sum per Material Centre column */}
                    {materialCentersList.map(mc => {
                      const mcTot = mcTotals.byMc[mc.code] || { qty: 0, val: 0 };
                      return (
                        <td key={mc.code} style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: '#0284c7', fontSize: '0.85rem' }}>
                          <div>{fmtN(mcTot.qty)}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{fmt(mcTot.val)}</div>
                        </td>
                      );
                    })}

                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--accent-warning)', fontSize: '0.88rem' }}>
                      {fmtN(mcTotals.totalQty)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.55rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.65rem', color: 'var(--accent-primary)', fontSize: '0.92rem' }}>
                      {fmt(mcTotals.costValuation)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.65rem', color: 'var(--accent-success)', fontSize: '0.92rem' }}>
                      {fmt(mcTotals.sellingValuation)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.65rem', color: '#10b981', fontSize: '0.92rem' }}>
                      {fmt(mcTotals.unrealizedMargin)}
                    </td>
                    <td colSpan="2" style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                      —
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <ProgressiveRowsFooter
            shownCount={Math.min(rowLimit, filteredStockStatus.length)}
            totalCount={filteredStockStatus.length}
            onShowMore={() => setRowLimit(prev => prev + 100)}
            onShowAll={() => setRowLimit(filteredStockStatus.length)}
          />
        </div>
      )}

      {/* ─── TAB: VALUATION & CAPITAL OVERVIEW ───────────────────────────────── */}
      {activeTab === 'valuation' && (
        <>
          {/* Top Trapped Capital Alert Section */}
          {topDeadStockItems.length > 0 && (
            <div className="content-card" style={{ marginBottom: '1.5rem', borderLeft: '4px solid var(--accent-danger)' }}>
              <div style={{
                padding: '1rem 1.25rem',
                borderBottom: '1px solid var(--glass-border)',
                background: 'linear-gradient(90deg, rgba(239, 68, 68, 0.08), transparent)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem'
              }}>
                <div>
                  <h3 style={{ fontSize: '0.98rem', fontWeight: 600, color: 'var(--accent-danger)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <ShieldAlert size={18} /> Top Old Stuck Stock Alerts (No Recent Sales)
                  </h3>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0.15rem 0 0 0' }}>
                    These top {topDeadStockItems.length} products tie up the most cash without recent movement. Consider discount offers or supplier returns.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('dead_capital')}
                  style={{
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: 'var(--accent-danger)',
                    padding: '0.3rem 0.7rem',
                    borderRadius: '0.4rem',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem'
                  }}
                >
                  View All ({deadCapitalItems.length}) <ChevronRight size={13} />
                </button>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                  <thead>
                    <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                      <th style={{ width: '40px', textAlign: 'center', padding: '0.55rem 0.4rem', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                      <th style={{ padding: '0.55rem 0.65rem', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Product</th>
                      <th style={{ padding: '0.55rem 0.5rem', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Group</th>
                      <th style={{ textAlign: 'right', padding: '0.55rem 0.5rem', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Stock Qty</th>
                      <th style={{ textAlign: 'right', padding: '0.55rem 0.65rem', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--accent-danger)' }}>Trapped Value</th>
                      <th style={{ textAlign: 'center', padding: '0.55rem 0.5rem', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Holding Age</th>
                      <th style={{ textAlign: 'center', padding: '0.55rem 0.5rem', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Last Sale</th>
                      <th style={{ textAlign: 'center', padding: '0.55rem 0.6rem', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topDeadStockItems.slice(0, 5).map((item, idx) => (
                      <tr key={item.itemCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ textAlign: 'center', padding: '0.5rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                          {idx + 1}
                        </td>
                        <td style={{ padding: '0.5rem 0.65rem' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                            {item.name}
                          </span>
                        </td>
                        <td style={{ padding: '0.5rem 0.5rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {item.group}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.5rem 0.5rem', fontWeight: 600, fontSize: '0.82rem' }}>
                          {fmtN(item.currentQty)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.5rem 0.65rem', fontWeight: 700, color: 'var(--accent-danger)', fontSize: '0.86rem' }}>
                          {fmt(item.stockValueAtCost)}
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.5rem 0.5rem' }}>
                          <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.4rem', borderRadius: '0.3rem', background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', fontWeight: 600 }}>
                            {item.avgAgeDays} Days
                          </span>
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.5rem 0.5rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {item.daysSinceLastSale !== null ? `${item.daysSinceLastSale}d ago` : 'Never Sold'}
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.5rem 0.6rem' }}>
                          <button
                            onClick={() => openItemLedger && openItemLedger(item.itemCode, item.name)}
                            style={{
                              background: 'rgba(59, 130, 246, 0.1)',
                              border: '1px solid rgba(59, 130, 246, 0.25)',
                              color: 'var(--accent-primary)',
                              borderRadius: '0.3rem',
                              padding: '0.2rem 0.45rem',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            Ledger
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Directory Table: Stock Valuation & Margin Buffer */}
          <div className="content-card">
            
            {/* Table Header Card Bar */}
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--glass-border)',
              background: 'var(--glass-bg-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
            }}>
              
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                    <Layers size={20} color="var(--accent-primary)" />
                    Current Stock Status &amp; Expected Profit
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                    Complete stock list with purchase rate, selling rate, total valuation, expected profit &amp; holding age.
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
                    <IndianRupee size={14} /> Total Filtered Cost: {fmt(filteredTotals.costValuation)}
                  </div>
                </div>
              </div>

              {/* Search and Filters Toolbar */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.25rem' }}>
                
                {/* Search Box */}
                <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 260px', maxWidth: '360px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input 
                    type="text" 
                    placeholder="Search product, code, or manufacturer…" 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.45rem 2rem 0.45rem 2.25rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.5rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      outline: 'none'
                    }}
                  />
                  {searchTerm && (
                    <button 
                      onClick={() => setSearchTerm('')}
                      style={{
                        position: 'absolute',
                        right: '0.5rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        display: 'flex'
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Dropdown Filters */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
                  
                  {/* Aging Bracket Filter */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.3rem 0.6rem' }}>
                    <Clock size={13} style={{ color: 'var(--accent-primary)' }} />
                    <select
                      value={selectedAging}
                      onChange={(e) => setSelectedAging(e.target.value)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Ages</option>
                      <option value="b0_30" style={{ background: 'var(--bg-primary)' }}>0–30d (Fresh)</option>
                      <option value="b31_60" style={{ background: 'var(--bg-primary)' }}>31–60d (Active)</option>
                      <option value="b61_90" style={{ background: 'var(--bg-primary)' }}>61–90d (Slow)</option>
                      <option value="b91_180" style={{ background: 'var(--bg-primary)' }}>91–180d (At Risk)</option>
                      <option value="b180_plus" style={{ background: 'var(--bg-primary)' }}>180d+ (Old Stuck Stock)</option>
                    </select>
                  </div>

                  {/* Manufacturer Filter */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.3rem 0.6rem' }}>
                    <Building2 size={13} style={{ color: 'var(--accent-info)' }} />
                    <select
                      value={selectedMfg}
                      onChange={(e) => setSelectedMfg(e.target.value)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Brands ({manufacturers.length})</option>
                      <option value="UNASSIGNED" style={{ background: 'var(--bg-primary)' }}>Unassigned Brand</option>
                      {manufacturers.map(mfg => (
                        <option key={mfg} value={mfg} style={{ background: 'var(--bg-primary)' }}>{mfg}</option>
                      ))}
                    </select>
                  </div>

                  {/* Group Filter */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.3rem 0.6rem' }}>
                    <Tag size={13} style={{ color: '#a78bfa' }} />
                    <select
                      value={selectedGroup}
                      onChange={(e) => setSelectedGroup(e.target.value)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Categories ({groups.length})</option>
                      <option value="UNASSIGNED" style={{ background: 'var(--bg-primary)' }}>Unassigned</option>
                      {groups.map(grp => (
                        <option key={grp} value={grp} style={{ background: 'var(--bg-primary)' }}>{grp}</option>
                      ))}
                    </select>
                  </div>

                  {/* Stock Status Level Filter */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.3rem 0.6rem' }}>
                    <Filter size={13} style={{ color: 'var(--accent-warning)' }} />
                    <select
                      value={selectedStockLevel}
                      onChange={(e) => setSelectedStockLevel(e.target.value)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Stock Levels</option>
                      <option value="IN_STOCK" style={{ background: 'var(--bg-primary)' }}>In Stock (&gt;0)</option>
                      <option value="LOW_STOCK" style={{ background: 'var(--bg-primary)' }}>Low Stock (&lt;10)</option>
                      <option value="OUT_OF_STOCK" style={{ background: 'var(--bg-primary)' }}>Out of Stock (&le;0)</option>
                      <option value="NEGATIVE" style={{ background: 'var(--bg-primary)' }}>Negative Stock ({stockCounts.negative})</option>
                      <option value="EXPIRING" style={{ background: 'var(--bg-primary)' }}>Near Expiry / Expired ({stockCounts.expiring})</option>
                    </select>
                  </div>

                  {/* Material Centre Location Filter */}
                  {hasMaterialCenters && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.3rem 0.6rem' }}>
                      <Building2 size={13} style={{ color: '#0ea5e9' }} />
                      <select
                        value={selectedMaterialCenter}
                        onChange={(e) => setSelectedMaterialCenter(e.target.value)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.8rem',
                          outline: 'none',
                          cursor: 'pointer'
                        }}
                      >
                        <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Material Centres ({materialCentersList.length})</option>
                        {materialCentersList.map(mc => (
                          <option key={mc.code} value={mc.code} style={{ background: 'var(--bg-primary)' }}>
                            {mc.name} ({mc.totalItems || 0} Products)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Reset Button */}
                  {hasActiveFilters && (
                    <button
                      onClick={resetFilters}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        background: 'rgba(239, 68, 68, 0.12)',
                        color: 'var(--accent-danger)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        borderRadius: '0.5rem',
                        padding: '0.3rem 0.6rem',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      <RotateCcw size={12} /> Reset
                    </button>
                  )}

                </div>

              </div>

            </div>

            {/* Directory Table */}
            <div style={{ overflowX: 'auto' }}>
              <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                    <th style={{ width: '40px', textAlign: 'center', padding: '0.65rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                    <th onClick={() => handleSort('name')} style={{ padding: '0.65rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '180px', cursor: 'pointer' }}>Product {renderSortIcon('name')}</th>
                    <th onClick={() => handleSort('group')} style={{ padding: '0.65rem 0.5rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Category {renderSortIcon('group')}</th>
                    <th onClick={() => handleSort('manufacturer')} style={{ padding: '0.65rem 0.5rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Brand {renderSortIcon('manufacturer')}</th>
                    <th onClick={() => handleSort('currentQty')} style={{ textAlign: 'right', padding: '0.65rem 0.55rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Stock Qty {renderSortIcon('currentQty')}</th>
                    <th onClick={() => handleSort('costPrice')} style={{ textAlign: 'right', padding: '0.65rem 0.55rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)', cursor: 'pointer' }}>Cost Rate {renderSortIcon('costPrice')}</th>
                    <th onClick={() => handleSort('sellingPrice')} style={{ textAlign: 'right', padding: '0.65rem 0.55rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)', cursor: 'pointer' }}>Selling Rate {renderSortIcon('sellingPrice')}</th>
                    <th onClick={() => handleSort('stockValueAtCost')} style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)', cursor: 'pointer' }}>Purchase Value {renderSortIcon('stockValueAtCost')}</th>
                    {valuationMode !== 'COST' && (
                      <th onClick={() => handleSort('stockValueAtSelling')} style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)', cursor: 'pointer' }}>Selling Value {renderSortIcon('stockValueAtSelling')}</th>
                    )}
                    {valuationMode === 'MARGIN' && (
                      <th onClick={() => handleSort('unrealizedMargin')} style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#10b981', cursor: 'pointer' }}>Expected Profit {renderSortIcon('unrealizedMargin')}</th>
                    )}
                    <th onClick={() => handleSort('avgAgeDays')} style={{ textAlign: 'center', padding: '0.65rem 0.55rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', cursor: 'pointer' }}>Holding Age {renderSortIcon('avgAgeDays')}</th>
                    <th style={{ textAlign: 'center', padding: '0.65rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStockStatus.length === 0 ? (
                    <tr>
                      <td colSpan="12" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}>
                          <SlidersHorizontal size={28} style={{ opacity: 0.4 }} />
                          <span>No matching products found for current filters.</span>
                          {hasActiveFilters && (
                            <button 
                              onClick={resetFilters}
                              style={{ 
                                marginTop: '0.4rem', 
                                background: 'var(--bg-secondary)', 
                                border: '1px solid var(--glass-border)', 
                                color: 'var(--accent-primary)', 
                                padding: '0.3rem 0.75rem', 
                                borderRadius: '0.4rem', 
                                fontSize: '0.78rem', 
                                cursor: 'pointer' 
                              }}
                            >
                              Reset Filters
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredStockStatus.slice(0, rowLimit).map((item, idx) => {
                      const mfgText = (item.manufacturer || item.mfgData || '').trim();
                      const grpText = (item.group || item.parentGrp || 'General').trim();
                      const rank = idx + 1;
                      const badge = getAgingBadge(item.agingCategory, item.avgAgeDays);

                      // Rank Badge Styling
                      let rankStyle = {
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border)',
                        color: 'var(--text-secondary)'
                      };
                      if (rank === 1) {
                        rankStyle = { background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: '#fff', border: 'none', fontWeight: 700 };
                      } else if (rank === 2) {
                        rankStyle = { background: 'linear-gradient(135deg, #94a3b8, #64748b)', color: '#fff', border: 'none', fontWeight: 700 };
                      } else if (rank === 3) {
                        rankStyle = { background: 'linear-gradient(135deg, #b45309, #78350f)', color: '#fff', border: 'none', fontWeight: 700 };
                      }

                      const isLow = item.currentQty > 0 && item.currentQty < 10;
                      const isOut = item.currentQty <= 0;

                      return (
                        <tr key={item.itemCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                          
                          {/* Rank # */}
                          <td style={{ textAlign: 'center', padding: '0.55rem 0.4rem' }}>
                            <span style={{ 
                              display: 'inline-flex', 
                              alignItems: 'center', 
                              justifyContent: 'center', 
                              width: '22px', 
                              height: '22px', 
                              borderRadius: '50%', 
                              fontSize: '0.7rem',
                              ...rankStyle 
                            }}>
                              {rank}
                            </span>
                          </td>

                          {/* Product Name + Pack / Expiry Badges */}
                          <td style={{ padding: '0.55rem 0.75rem', maxWidth: '250px' }}>
                            <div 
                              onClick={() => openItemLedger && openItemLedger(item.itemCode, item.name)}
                              style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} 
                              title={`Click to open ledger: ${item.name}`}
                            >
                              {item.name}
                            </div>
                            {(item.caseSize || item.expiredQty > 0 || item.expiringSoonQty > 0) && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.18rem' }}>
                                {item.caseSize && (
                                  <span style={{ fontSize: '0.64rem', padding: '0.04rem 0.35rem', borderRadius: '0.25rem', background: 'rgba(148,163,184,0.14)', color: 'var(--text-secondary)' }}>
                                    Case: {item.caseSize}
                                  </span>
                                )}
                                {item.expiredQty > 0 ? (
                                  <span style={{ fontSize: '0.64rem', padding: '0.04rem 0.35rem', borderRadius: '0.25rem', background: 'rgba(239,68,68,0.15)', color: '#ef4444', fontWeight: 600 }}>
                                    Expired: {fmtN(item.expiredQty)}
                                  </span>
                                ) : item.expiringSoonQty > 0 ? (
                                  <span style={{ fontSize: '0.64rem', padding: '0.04rem 0.35rem', borderRadius: '0.25rem', background: 'rgba(245,158,11,0.15)', color: '#f59e0b', fontWeight: 600 }}>
                                    Exp: {fmtShortDate(item.earliestExpiryDate)}
                                  </span>
                                ) : null}
                              </div>
                            )}
                          </td>

                          {/* Group */}
                          <td style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>
                            <span style={{ fontSize: '0.72rem', padding: '0.12rem 0.45rem', borderRadius: '0.35rem', background: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)', border: '1px solid var(--glass-border)' }}>
                              {grpText}
                            </span>
                          </td>

                          {/* Manufacturer */}
                          <td style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {mfgText || '—'}
                          </td>

                          {/* Current Stock Qty, Status & Cover Days */}
                          <td style={{ textAlign: 'right', padding: '0.55rem 0.55rem', whiteSpace: 'nowrap' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.84rem', color: isOut ? 'var(--accent-danger)' : isLow ? 'var(--accent-warning)' : 'var(--text-primary)' }}>
                              {fmtN(item.currentQty)}
                            </div>
                            <div style={{ marginTop: '0.05rem' }}>
                              {isOut ? (
                                <span style={{ fontSize: '0.62rem', padding: '0.05rem 0.3rem', borderRadius: '0.2rem', background: 'rgba(239, 68, 68, 0.15)', color: 'var(--accent-danger)', fontWeight: 600 }}>
                                  Out of Stock
                                </span>
                              ) : isLow ? (
                                <span style={{ fontSize: '0.62rem', padding: '0.05rem 0.3rem', borderRadius: '0.2rem', background: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-warning)', fontWeight: 600 }}>
                                  Low Stock
                                </span>
                              ) : item.stockCoverDays !== null && item.stockCoverDays !== undefined ? (
                                <span style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)' }}>
                                  Est. {item.stockCoverDays}d cover
                                </span>
                              ) : null}
                            </div>
                          </td>

                          {/* Cost Rate with Supplier & Source Tooltip */}
                          <td
                            style={{ textAlign: 'right', padding: '0.55rem 0.55rem', fontSize: '0.8rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}
                            title={item.lastPurchaseBillNo ? `Bill #${item.lastPurchaseBillNo} (${item.lastPurchaseParty || 'Supplier'}) on ${fmtShortDate(item.lastPurchaseDate)}` : (item.costSource || '')}
                          >
                            <span>{fmt(item.costPrice)}</span>
                            {item.costSource === 'ESTIMATED_85' && (
                              <span style={{ marginLeft: '0.25rem', fontSize: '0.62rem', color: '#f59e0b', fontWeight: 600 }}>Est.</span>
                            )}
                          </td>

                          {/* Selling Rate */}
                          <td style={{ textAlign: 'right', padding: '0.55rem 0.55rem', fontSize: '0.8rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            {fmt(item.sellingPrice)}
                          </td>

                          {/* Valuation at Cost */}
                          <td style={{ textAlign: 'right', padding: '0.55rem 0.75rem', whiteSpace: 'nowrap' }}>
                            <div style={{ fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.86rem' }}>
                              {fmt(item.stockValueAtCost)}
                            </div>
                          </td>

                          {/* Selling Value */}
                          {valuationMode !== 'COST' && (
                            <td style={{ textAlign: 'right', padding: '0.55rem 0.75rem', whiteSpace: 'nowrap' }}>
                              <div style={{ fontWeight: 700, color: 'var(--accent-success)', fontSize: '0.86rem' }}>
                                {fmt(item.stockValueAtSelling)}
                              </div>
                            </td>
                          )}

                          {/* Expected Profit */}
                          {valuationMode === 'MARGIN' && (
                            <td style={{ textAlign: 'right', padding: '0.55rem 0.75rem', whiteSpace: 'nowrap' }}>
                              <div style={{ fontWeight: 700, color: '#10b981', fontSize: '0.86rem' }}>
                                {fmt(item.unrealizedMargin)}
                              </div>
                              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                                {item.unrealizedMarginPct}% margin
                              </div>
                            </td>
                          )}

                          {/* Holding Age Status */}
                          <td style={{ textAlign: 'center', padding: '0.55rem 0.55rem', whiteSpace: 'nowrap' }}>
                            <span style={{ fontSize: '0.72rem', padding: '0.15rem 0.45rem', borderRadius: '0.35rem', background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`, fontWeight: 600 }}>
                              {badge.label}
                            </span>
                          </td>

                          {/* Action Button */}
                          <td style={{ textAlign: 'center', padding: '0.55rem 0.6rem', whiteSpace: 'nowrap' }}>
                            <button
                              onClick={() => openItemLedger && openItemLedger(item.itemCode, item.name)}
                              style={{
                                background: 'rgba(59, 130, 246, 0.08)',
                                border: '1px solid rgba(59, 130, 246, 0.2)',
                                color: 'var(--accent-primary)',
                                borderRadius: '0.35rem',
                                padding: '0.2rem 0.5rem',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                              title="View Ledger"
                            >
                              Ledger
                            </button>
                          </td>

                        </tr>
                      );
                    })
                  )}
                </tbody>

                {/* Summary Footer Row */}
                {filteredStockStatus.length > 0 && (
                  <tfoot>
                    <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                      <td colSpan="4" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.86rem' }}>
                        Summary Total ({filteredStockStatus.length} products)
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.85rem 0.55rem', color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                        {fmtN(filteredTotals.currentQty)}
                      </td>
                      <td colSpan="2" style={{ textAlign: 'right', padding: '0.85rem 0.55rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                        —
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.85rem 0.75rem', color: 'var(--accent-primary)', fontSize: '0.94rem' }}>
                        {fmt(filteredTotals.costValuation)}
                      </td>
                      {valuationMode !== 'COST' && (
                        <td style={{ textAlign: 'right', padding: '0.85rem 0.75rem', color: 'var(--accent-success)', fontSize: '0.94rem' }}>
                          {fmt(filteredTotals.sellingValuation)}
                        </td>
                      )}
                      {valuationMode === 'MARGIN' && (
                        <td style={{ textAlign: 'right', padding: '0.85rem 0.75rem', color: '#10b981', fontSize: '0.94rem' }}>
                          {fmt(filteredTotals.unrealizedMargin)}
                        </td>
                      )}
                      <td colSpan="2" style={{ textAlign: 'center', padding: '0.85rem 0.55rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                        —
                      </td>
                    </tr>
                  </tfoot>
                )}

              </table>
            </div>
            <ProgressiveRowsFooter
              shownCount={Math.min(rowLimit, filteredStockStatus.length)}
              totalCount={filteredStockStatus.length}
              onShowMore={() => setRowLimit(prev => prev + 100)}
              onShowAll={() => setRowLimit(filteredStockStatus.length)}
            />

          </div>
        </>
      )}

    </div>
  );
};

export default InventoryDashboard;

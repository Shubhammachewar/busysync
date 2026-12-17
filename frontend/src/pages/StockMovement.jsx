import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import { getDocumentBrandingSync, drawJsPdfHeaderBanner, applyJsPdfFooterAndTerms } from '../utils/jsPdfBranding';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  Package, TrendingUp, TrendingDown, Search, Activity, Check, ChevronDown, Layers,
  FileText, Download, Share2, Building2, CheckCircle2, AlertCircle,
  BarChart2, Tag, DollarSign, Calendar
} from 'lucide-react';
import { useLedger } from '../contexts/LedgerContext';

/* ─── System Formatters ──────────────────────────────────────────────────────── */
const fmtQty  = v => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);
const fmtCurr = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const TYPE_STYLES = {
  OPENING_BALANCE:  { bg: 'rgba(139, 92, 246, 0.15)', color: '#a78bfa', border: 'rgba(139, 92, 246, 0.3)', label: 'Opening Stock' },
  PURCHASE:         { bg: 'rgba(59, 130, 246, 0.15)',  color: '#60a5fa', border: 'rgba(59, 130, 246, 0.3)',  label: 'Purchase'  },
  PURCHASE_RETURN:  { bg: 'rgba(245, 158, 11, 0.15)',  color: '#fbbf24', border: 'rgba(245, 158, 11, 0.3)',  label: 'Pur. Return'},
  SALES:            { bg: 'rgba(239, 68, 68, 0.15)',   color: '#f87171', border: 'rgba(239, 68, 68, 0.3)',   label: 'Sale'      },
  SALES_RETURN:     { bg: 'rgba(16, 185, 129, 0.15)',  color: '#34d399', border: 'rgba(16, 185, 129, 0.3)',  label: 'Sale Return' },
};
const getTypeStyle = t => TYPE_STYLES[t] || { bg: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)', border: 'var(--glass-border)', label: t ? t.replace(/_/g, ' ') : '—' };

/* ─── Net Sales PDF Generator ────────────────────────────────────────────── */
const generateNetSalesPdf = ({ title, itemName, dateRange, accountGroup, rows, totals }) => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const branding = getDocumentBrandingSync('analytics_report');
  let y = drawJsPdfHeaderBanner(doc, branding, 'STOCK MOVEMENT & AUDIT REPORT', `Generated Date: ${new Date().toLocaleDateString('en-IN')}`);

  // Meta Info Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(10, y, pageWidth - 20, 18, 2, 2, 'FD');

  doc.setTextColor(6, 182, 212);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('PARTY-WISE NET SALES REGISTER', 14, y + 5);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(itemName ? `Item: ${itemName}` : (title || 'Net Sales Register'), 14, y + 11);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Period: ${dateRange || 'All Dates'}`, pageWidth - 14, y + 5, { align: 'right' });
  doc.text(`Group: ${accountGroup || 'All'} | Total Parties: ${rows?.length || 0}`, pageWidth - 14, y + 11, { align: 'right' });

  y += 24;

  const cols = [
    { header: 'SR NO',       x: 14,  align: 'center' },
    { header: 'PARTY NAME',  x: 26,  align: 'left' },
    { header: 'ADDRESS',     x: 82,  align: 'left' },
    { header: 'MOBILE',      x: 122, align: 'left' },
    { header: 'PURCHASE',    x: 154, align: 'right' },
    { header: 'RETURN',      x: 176, align: 'right' },
    { header: 'NET SALE',    x: 198, align: 'right' }
  ];

  doc.setFillColor(15, 23, 42);
  doc.rect(10, y - 4, pageWidth - 20, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  cols.forEach(col => doc.text(col.header, col.x, y, { align: col.align }));

  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const rowHeight = 6.5;

  (rows || []).forEach((row, index) => {
    if (y > pageHeight - 20) {
      doc.addPage();
      y = 15;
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

    if (index % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(10, y - 4, pageWidth - 20, rowHeight, 'F');
    }

    doc.setDrawColor(241, 245, 249);
    doc.line(10, y + 2.5, pageWidth - 10, y + 2.5);

    doc.setTextColor(100, 116, 139);
    doc.text(String(index + 1), 14, y, { align: 'center' });
    
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text((row.partyName || '—').substring(0, 28), 26, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text((row.address || '—').substring(0, 22), 82, y);
    doc.text((row.mobileNo || '—').substring(0, 14), 122, y);

    doc.setTextColor(16, 185, 129);
    doc.setFont('helvetica', 'bold');
    doc.text(new Intl.NumberFormat('en-IN').format(row.totalSaleQty || 0), 154, y, { align: 'right' });

    doc.setTextColor(239, 68, 68);
    doc.text(new Intl.NumberFormat('en-IN').format(row.returnQty || 0), 176, y, { align: 'right' });

    doc.setTextColor(6, 182, 212);
    doc.text(new Intl.NumberFormat('en-IN').format(row.netSaleQty || 0), 198, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');

    y += rowHeight;
  });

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
    doc.setTextColor(16, 185, 129);
    doc.text(new Intl.NumberFormat('en-IN').format(totals.totalSaleQty || 0), 154, y + 1, { align: 'right' });

    doc.setTextColor(239, 68, 68);
    doc.text(new Intl.NumberFormat('en-IN').format(totals.returnQty || 0), 176, y + 1, { align: 'right' });

    doc.setTextColor(6, 182, 212);
    doc.setFontSize(8.5);
    doc.text(new Intl.NumberFormat('en-IN').format(totals.netSaleQty || 0), 198, y + 1, { align: 'right' });
  }

  applyJsPdfFooterAndTerms(doc, branding, y + 4);

  const filename = `Party_Net_Sales_${(itemName || 'Register').replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
};

/* ─── Custom Recharts Tooltip ────────────────────────────────────────────────── */
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--bg-secondary)',
      border: 'var(--border-strong)',
      borderRadius: 'var(--radius-md)',
      padding: '0.75rem 1rem',
      fontSize: '0.8rem',
      boxShadow: 'var(--shadow-lg)',
      backdropFilter: 'blur(10px)'
    }}>
      <div style={{ color: 'var(--text-tertiary)', marginBottom: 6, fontWeight: 600 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, margin: '2px 0' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.color, display: 'inline-block' }}></span>
          {p.name}: {p.name.toLowerCase().includes('value') || p.name.toLowerCase().includes('price') ? fmtCurr(p.value) : fmtQty(p.value)}
        </div>
      ))}
    </div>
  );
};

/* ─── Sleek Date Input Component ───────────────────────────────────── */
const DdMmYyyyInput = ({ value, onChange, style, accentColor = 'var(--accent-primary)' }) => {
  const dateInputRef = useRef(null);
  
  const isoToDd = (iso) => {
    if (!iso) return '';
    const parts = iso.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return iso;
  };

  const [text, setText] = useState(() => isoToDd(value));

  useEffect(() => {
    setText(isoToDd(value));
  }, [value]);

  const handleTextChange = (e) => {
    let raw = e.target.value.replace(/[^0-9-]/g, '');
    const digitsOnly = raw.replace(/-/g, '');
    
    if (digitsOnly.length <= 8) {
      let formatted = digitsOnly;
      if (digitsOnly.length > 2 && digitsOnly.length <= 4) {
        formatted = `${digitsOnly.slice(0, 2)}-${digitsOnly.slice(2)}`;
      } else if (digitsOnly.length > 4) {
        formatted = `${digitsOnly.slice(0, 2)}-${digitsOnly.slice(2, 4)}-${digitsOnly.slice(4, 8)}`;
      }
      setText(formatted);

      if (digitsOnly.length === 8) {
        const dd = digitsOnly.slice(0, 2);
        const mm = digitsOnly.slice(2, 4);
        const yyyy = digitsOnly.slice(4, 8);
        const day = parseInt(dd, 10);
        const month = parseInt(mm, 10);
        const year = parseInt(yyyy, 10);
        if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900 && year <= 2100) {
          const iso = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
          onChange(iso);
        }
      }
    } else {
      setText(raw);
    }
  };

  const handleNativeDateChange = (e) => {
    const iso = e.target.value;
    if (iso) {
      setText(isoToDd(iso));
      onChange(iso);
    }
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', position: 'relative' }}>
      <input
        type="text"
        placeholder="DD-MM-YYYY"
        value={text}
        onChange={handleTextChange}
        maxLength={10}
        style={{
          width: 90,
          padding: '0.25rem 0.4rem',
          background: 'var(--bg-primary)',
          border: 'var(--border-subtle)',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--text-primary)',
          fontSize: '0.75rem',
          fontWeight: 600,
          outline: 'none',
          fontFamily: 'monospace',
          textAlign: 'center',
          ...style
        }}
      />
      <input
        ref={dateInputRef}
        type="date"
        value={value || ''}
        onChange={handleNativeDateChange}
        style={{
          position: 'absolute',
          opacity: 0,
          width: 0,
          height: 0,
          pointerEvents: 'none'
        }}
      />
      <button
        type="button"
        onClick={() => {
          if (dateInputRef.current && typeof dateInputRef.current.showPicker === 'function') {
            dateInputRef.current.showPicker();
          } else if (dateInputRef.current) {
            dateInputRef.current.focus();
            dateInputRef.current.click();
          }
        }}
        style={{
          background: 'transparent',
          border: 'none',
          color: accentColor,
          cursor: 'pointer',
          padding: '0 0.25rem',
          display: 'flex',
          alignItems: 'center'
        }}
        title="Pick date from calendar"
      >
        <Calendar size={13} />
      </button>
    </div>
  );
};

/* ─── Main Stock Movement Page Component ───────────────────────────────────────── */
const StockMovement = () => {
  const { openPartyLedger } = useLedger();
  const [items, setItems]               = useState([]);
  const [selectedItem, setSelectedItem] = useState('');
  const [data, setData]                 = useState(null);
  const [loading, setLoading]           = useState(true);
  
  // UI Tabs & Filters
  const [activeTab, setActiveTab]       = useState('ledger'); // 'ledger' | 'net_sales' | 'analytics'
  const [searchTerm, setSearchTerm]     = useState('');
  const [_selectedMfg, _setSelectedMfg]   = useState('ALL');
  const [_selectedGroup, _setSelectedGroup] = useState('ALL');
  const [typeFilter, setTypeFilter]     = useState('ALL');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [itemSearch, setItemSearch]     = useState('');
  
  // Custom Date Range State
  const [datePreset, setDatePreset]   = useState('ALL');
  const [startDate, setStartDate]     = useState('');
  const [endDate, setEndDate]         = useState('');
  
  const dropdownRef = useRef(null);

  /* Unified API Fetching Function */
  const fetchStockMovement = useCallback((itemCodeToFetch, startD, endD) => {
    setLoading(true);
    const targetItem = itemCodeToFetch !== undefined ? itemCodeToFetch : selectedItem;
    const targetStart = startD !== undefined ? startD : startDate;
    const targetEnd = endD !== undefined ? endD : endDate;

    const params = new URLSearchParams();
    if (targetItem) {
      params.append('itemCode', targetItem);
    } else {
      params.append('listOnly', '1');
    }
    if (targetStart) params.append('startDate', targetStart);
    if (targetEnd) params.append('endDate', targetEnd);

    const url = `/api/dashboards/stock-movement?${params.toString()}`;

    fetch(url)
      .then(r => r.json())
      .then(result => {
        if (result && Array.isArray(result.items)) {
          setItems(result.items);
          if (targetItem && result.item && result.item.itemCode) {
            setSelectedItem(result.item.itemCode);
          }
          setData(result);
        }
      })
      .catch(err => {
        console.error('Error fetching stock movement data:', err);
      })
      .finally(() => setLoading(false));
  }, [selectedItem, startDate, endDate]);

  /* Handle Date Preset Selection */
  const handlePresetChange = (preset) => {
    setDatePreset(preset);
    const now = new Date();
    let s = '';
    let e = '';

    if (preset === 'TODAY') {
      const todayStr = now.toISOString().split('T')[0];
      s = todayStr;
      e = todayStr;
    } else if (preset === 'THIS_MONTH') {
      s = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      e = now.toISOString().split('T')[0];
    } else if (preset === 'LAST_30_DAYS') {
      const past = new Date(now);
      past.setDate(past.getDate() - 30);
      s = past.toISOString().split('T')[0];
      e = now.toISOString().split('T')[0];
    } else if (preset === 'THIS_FY') {
      const currentYear = now.getFullYear();
      s = now.getMonth() >= 3 ? `${currentYear}-04-01` : `${currentYear - 1}-04-01`;
      e = now.getMonth() >= 3 ? `${currentYear + 1}-03-31` : `${currentYear}-03-31`;
    }

    setStartDate(s);
    setEndDate(e);
    if (selectedItem) {
      fetchStockMovement(selectedItem, s, e);
    }
  };

  /* Load item list on mount (no item selected by default unless ?itemCode= provided) */
  useEffect(() => {
    const initialCode = new URLSearchParams(window.location.search).get('itemCode') || '';
    if (initialCode) setSelectedItem(initialCode);
    fetchStockMovement(initialCode);
  }, []); // Run only on mount


  /* Handle Item Change */
  const handleItemSelect = (itemCode) => {
    setSelectedItem(itemCode);
    setDropdownOpen(false);
    fetchStockMovement(itemCode);
  };

  /* Close dropdown when clicking outside */
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Manufacturers List
  const _manufacturers = useMemo(() => {
    const set = new Set();
    items.forEach(i => {
      const m = (i.mfgData || '').trim();
      if (m) set.add(m);
    });
    return Array.from(set).sort();
  }, [items]);

  // Groups List
  const _groups = useMemo(() => {
    const set = new Set();
    items.forEach(i => {
      const g = (i.parentGrp || '').trim();
      if (g) set.add(g);
    });
    return Array.from(set).sort();
  }, [items]);

  // Filtered Items for Selector Dropdown
  const filteredDropdownItems = useMemo(() => {
    return items.filter(i => {
      return !itemSearch || i.name?.toLowerCase().includes(itemSearch.toLowerCase());
    });
  }, [items, itemSearch]);

  // Active Item Object (null until user selects an item)
  const activeItem = useMemo(() => {
    if (!selectedItem) return null;
    return items.find(i => i.itemCode === selectedItem) || data?.item || null;
  }, [items, selectedItem, data]);

  // Account Group State & List
  const [accountGroupFilter, setAccountGroupFilter] = useState('ALL');

  const accountGroupsList = useMemo(() => {
    if (!data?.ledger) return [];
    const set = new Set();
    data.ledger.forEach(txn => {
      if (txn.parentGrp && txn.parentGrp !== '—') set.add(txn.parentGrp);
    });
    return Array.from(set).sort();
  }, [data]);

  // Filtered Ledger Entries
  const filteredLedger = useMemo(() => {
    if (!data || !Array.isArray(data.ledger)) return [];
    return data.ledger.filter(txn => {
      // Type Filter
      if (typeFilter === 'PURCHASE' && !['PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN'].includes(txn.type)) return false;
      if (typeFilter === 'SALES' && !['SALES', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE'].includes(txn.type)) return false;
      if (typeFilter === 'RETURNS' && !['SALES_RETURN', 'PURCHASE_RETURN'].includes(txn.type)) return false;

      // Account Group Filter
      if (accountGroupFilter !== 'ALL' && txn.type !== 'OPENING_BALANCE' && txn.parentGrp !== accountGroupFilter) return false;

      // Table Search
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const party = (txn.partyName || '').toLowerCase();
        const vch = (txn.vchNo || '').toLowerCase();
        const addr = (txn.address || '').toLowerCase();
        const grp = (txn.parentGrp || '').toLowerCase();
        return party.includes(q) || vch.includes(q) || addr.includes(q) || grp.includes(q);
      }

      return true;
    });
  }, [data, typeFilter, accountGroupFilter, searchTerm]);

  // Filtered Net Sales Rows & Totals
  const filteredNetSalesRows = useMemo(() => {
    let rows = data?.itemNetSalesByParty || [];
    if (accountGroupFilter !== 'ALL') {
      rows = rows.filter(r => r.parentGrp === accountGroupFilter || r.group === accountGroupFilter);
    }
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      rows = rows.filter(r => (r.partyName || '').toLowerCase().includes(q) || (r.address || '').toLowerCase().includes(q) || (r.mobileNo || '').includes(q));
    }
    return rows;
  }, [data?.itemNetSalesByParty, accountGroupFilter, searchTerm]);

  const filteredNetSalesTotals = useMemo(() => {
    return filteredNetSalesRows.reduce((acc, p) => {
      acc.totalSaleQty += (p.totalSaleQty || 0);
      acc.totalSaleAmt += (p.totalSaleAmt || 0);
      acc.returnQty += (p.returnQty || 0);
      acc.returnAmt += (p.returnAmt || 0);
      acc.netSaleQty += (p.netSaleQty || 0);
      acc.netSaleAmt += (p.netSaleAmt || 0);
      return acc;
    }, { totalSaleQty: 0, totalSaleAmt: 0, returnQty: 0, returnAmt: 0, netSaleQty: 0, netSaleAmt: 0, totalParties: filteredNetSalesRows.length });
  }, [filteredNetSalesRows]);

  // Recharts Trajectory Data
  const chartData = useMemo(() => {
    if (!data?.ledger) return [];
    return data.ledger.map(t => ({
      date: fmtDate(t.date),
      balance: t.balance,
      inward: t.qtyIn || 0,
      outward: t.qtyOut || 0,
      amount: t.amount || 0
    }));
  }, [data]);

  // CSV Export Handler
  const handleExportCSV = () => {
    if (!filteredLedger.length) return;
    const headers = ['Date', 'Voucher No', 'Type', 'Party Name', 'Town/Address', 'Qty In', 'Qty Out', 'Amount (INR)', 'Running Balance'];
    const csvRows = [headers.join(',')];

    filteredLedger.forEach(t => {
      const row = [
        `"${fmtDate(t.date)}"`,
        `"${t.vchNo || '—'}"`,
        `"${getTypeStyle(t.type).label}"`,
        `"${(t.partyName || '').replace(/"/g, '""')}"`,
        `"${(t.address || '').replace(/"/g, '""')}"`,
        t.qtyIn || 0,
        t.qtyOut || 0,
        t.amount || 0,
        t.balance || 0
      ];
      csvRows.push(row.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Stock_Movement_${activeItem?.name || 'Item'}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // PDF Share Handler
  const handleSharePdf = async () => {
    if (!activeItem || !data?.ledger) return;
    try {
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`/api/dashboards/item-ledger/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemName: activeItem.name,
          ledger: data.ledger,
          totals: {
            totalIn: data.kpis?.totalIn,
            totalOut: data.kpis?.totalOut,
            closingBalance: data.kpis?.currentBalance
          },
          targetWhatsApp: (() => {
            const promptNum = window.prompt('Enter 10-digit WhatsApp number to receive this PDF:');
            if (!promptNum) return '';
            const cleaned = promptNum.replace(/\D/g, '');
            return cleaned.length === 10 ? `91${cleaned}` : cleaned;
          })()
        })
      });
      const result = await res.json();
      if (result.success) {
        toast.success('Stock Ledger PDF generated and queued for WhatsApp delivery!');
      } else {
        toast.error(result.error || 'Failed to share PDF');
      }
    } catch  {
      toast.error('Error generating PDF report');
    }
  };

  const stockStatusPill = useMemo(() => {
    const bal = data?.kpis?.currentBalance || 0;
    if (bal > 10) return { label: 'HEALTHY STOCK', color: 'var(--accent-success)', bg: 'rgba(16, 185, 129, 0.15)', icon: CheckCircle2 };
    if (bal > 0)  return { label: 'LOW STOCK ALERT', color: 'var(--accent-warning)', bg: 'rgba(245, 158, 11, 0.15)', icon: AlertCircle };
    return { label: 'OUT OF STOCK', color: 'var(--accent-danger)', bg: 'rgba(239, 68, 68, 0.15)', icon: AlertCircle };
  }, [data]);

  return (
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '2.5rem' }}>

            {/* ── Page Header ── */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Layers size={26} color="var(--accent-primary)" />
            Stock Movement & Item Register
          </h1>
          <p className="page-subtitle">Real-time stock audit, inward procurement, dispatches, and running stock balance trajectory.</p>
        </div>

        {/* Action Controls & Navigation Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem' }}>
          
          {/* Main Tab Switcher */}
          <div style={{
            display: 'flex',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '0.6rem',
            padding: '0.25rem',
            gap: '0.25rem'
          }}>
            <button
              onClick={() => { setActiveTab('ledger'); setTypeFilter('ALL'); }}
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
                background: activeTab === 'ledger' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'ledger' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <FileText size={14} /> Ledger Audit
            </button>

            <button
              onClick={() => { setActiveTab('net_sales'); setTypeFilter('SALES'); }}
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
                background: activeTab === 'net_sales' ? 'linear-gradient(135deg, #06b6d4, #0891b2)' : 'transparent',
                color: activeTab === 'net_sales' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <TrendingUp size={14} /> Net Sales Audit
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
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
                background: activeTab === 'analytics' ? 'linear-gradient(135deg, #8b5cf6, #7c3aed)' : 'transparent',
                color: activeTab === 'analytics' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <BarChart2 size={14} /> Trajectory
            </button>
          </div>

          {/* Quick Period Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            {[
              { id: 'TODAY', label: 'Today' },
              { id: 'LAST_30_DAYS', label: '30D' },
              { id: 'THIS_MONTH', label: 'This Month' },
              { id: 'THIS_FY', label: 'Full FY' }
            ].map(p => (
              <button
                key={p.id}
                onClick={() => handlePresetChange(p.id)}
                style={{
                  padding: '0.35rem 0.65rem',
                  borderRadius: '0.35rem',
                  fontSize: '0.74rem',
                  fontWeight: datePreset === p.id ? 700 : 500,
                  color: datePreset === p.id ? '#fff' : 'var(--text-secondary)',
                  background: datePreset === p.id ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Action Buttons */}
          {data && (
            <>
              <button
                onClick={handleExportCSV}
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
                onClick={handleSharePdf}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '0.5rem',
                  border: 'none',
                  background: 'var(--accent-primary)',
                  color: '#ffffff',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
                title="Share PDF report via WhatsApp"
              >
                <Share2 size={14} /> Share PDF
              </button>
            </>
          )}

        </div>
      </div>

      {/* ── System Filter Control Bar (Selector) ────────────────── */}
      <div className="content-card" style={{ padding: '1rem 1.5rem', marginBottom: '1.25rem', overflow: 'visible', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
        
        {/* Custom Dropdown Selector */}
        <div ref={dropdownRef} style={{ position: 'relative', flex: '1 1 300px', maxWidth: '500px', zIndex: 300 }}>
          <button
            type="button"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.5rem',
              padding: '0.6rem 1rem',
              fontWeight: 600,
              cursor: 'pointer',
              color: 'var(--text-primary)',
              fontSize: '0.9rem'
            }}
            onClick={() => { setDropdownOpen(!dropdownOpen); setItemSearch(''); }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', overflow: 'hidden' }}>
              <Package size={18} color="var(--accent-primary)" />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: activeItem?.name ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                {activeItem?.name || 'Select Item Master...'}
              </span>
            </div>
            <ChevronDown size={14} color="var(--text-tertiary)" />
          </button>

          {dropdownOpen && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, marginTop: '0.25rem',
              width: '100%', background: 'var(--bg-primary)',
              border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)', overflow: 'hidden',
              zIndex: 1000
            }}>
              <div style={{ padding: '0.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    autoFocus
                    type="text"
                    placeholder="Search by item name, group or brand..."
                    value={itemSearch}
                    onChange={e => setItemSearch(e.target.value)}
                    style={{
                      width: '100%', boxSizing: 'border-box',
                      padding: '0.45rem 0.5rem 0.45rem 2rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.35rem', color: 'var(--text-primary)',
                      fontSize: '0.82rem', outline: 'none'
                    }}
                  />
                </div>
              </div>
              <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {filteredDropdownItems.slice(0, 100).map(item => {
                  const active = selectedItem === item.itemCode;
                  return (
                    <button
                      key={item.itemCode}
                      onClick={() => handleItemSelect(item.itemCode)}
                      style={{
                        width: '100%', textAlign: 'left', padding: '0.65rem 0.9rem',
                        background: active ? 'rgba(59,130,246,0.12)' : 'transparent',
                        border: 'none', borderBottom: '1px solid var(--glass-border)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                        fontSize: '0.84rem', fontWeight: active ? 600 : 400,
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        fontFamily: 'inherit'
                      }}
                      onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--glass-bg-hover)'; }}
                      onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, overflow: 'hidden' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>{item.name}</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          {item.mfgData ? `Mfg: ${item.mfgData}` : (item.parentGrp ? `Grp: ${item.parentGrp}` : '')}
                        </span>
                      </div>
                      {active && <Check size={16} color="var(--accent-primary)" />}
                    </button>
                  );
                })}
                {filteredDropdownItems.length > 100 && (
                  <div style={{ padding: '0.5rem 0.9rem', fontSize: '0.74rem', color: 'var(--text-tertiary)', textAlign: 'center', background: 'var(--glass-bg-subtle)' }}>
                    Showing first 100 of {filteredDropdownItems.length.toLocaleString('en-IN')} items — type to narrow results
                  </div>
                )}
                {filteredDropdownItems.length === 0 && (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                    No items matched your search
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        
        {/* Date Inputs inside selector bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          <input
            type="date"
            value={startDate}
            onChange={e => { setStartDate(e.target.value); setDatePreset('CUSTOM'); if (selectedItem) fetchStockMovement(selectedItem, e.target.value, endDate); }}
            style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)', borderRadius: '0.35rem', padding: '0.4rem 0.6rem',
              fontSize: '0.8rem', outline: 'none'
            }}
          />
          <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>to</span>
          <input
            type="date"
            value={endDate}
            onChange={e => { setEndDate(e.target.value); setDatePreset('CUSTOM'); if (selectedItem) fetchStockMovement(selectedItem, startDate, e.target.value); }}
            style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)', borderRadius: '0.35rem', padding: '0.4rem 0.6rem',
              fontSize: '0.8rem', outline: 'none'
            }}
          />
        </div>
      </div>

      {/* ── System Tab Navigation Pills ──────────────────────────────────── */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: 'var(--border-subtle)', paddingBottom: '0.65rem', flexWrap: 'wrap' }}>
        <button
          onClick={() => { setActiveTab('ledger'); setTypeFilter('ALL'); }}
          style={{
            padding: '0.55rem 1.1rem', fontSize: '0.825rem', fontWeight: 600,
            borderRadius: '9999px', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '0.45rem',
            background: activeTab === 'ledger' ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
            color: activeTab === 'ledger' ? '#fff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'ledger' ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none',
            transition: 'all var(--transition-fast)'
          }}
        >
          <FileText size={15} /> Stock Ledger Audit
        </button>

        <button
          onClick={() => { setActiveTab('net_sales'); setTypeFilter('SALES'); }}
          style={{
            padding: '0.55rem 1.1rem', fontSize: '0.825rem', fontWeight: 600,
            borderRadius: '9999px', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '0.45rem',
            background: activeTab === 'net_sales' ? 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)' : 'var(--glass-bg-subtle)',
            color: activeTab === 'net_sales' ? '#fff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'net_sales' ? '0 4px 12px rgba(6,182,212,0.35)' : 'none',
            transition: 'all var(--transition-fast)'
          }}
        >
          <TrendingUp size={15} /> Net Sales Audit (Sales - Returns)
        </button>

        <button
          onClick={() => setActiveTab('analytics')}
          style={{
            padding: '0.55rem 1.1rem', fontSize: '0.825rem', fontWeight: 600,
            borderRadius: '9999px', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '0.45rem',
            background: activeTab === 'analytics' ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
            color: activeTab === 'analytics' ? '#fff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'analytics' ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none',
            transition: 'all var(--transition-fast)'
          }}
        >
          <BarChart2 size={15} /> Trajectory & Analytics
        </button>
      </div>

      {/* ── Loading State ──────────────────────────────────────────────── */}
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--text-secondary)', padding: '4rem' }}>
          <div className="loader" style={{ width: 30, height: 30 }} />
          <span style={{ fontSize: '0.95rem' }}>Loading live stock movement ledger…</span>
        </div>
      )}

      {/* ── Empty State (No Item Selected by Default) ───────────────────── */}
      {!loading && !activeItem && (
        <div className="glass-panel" style={{ padding: '3.25rem 1.5rem', textAlign: 'center', marginTop: '0.5rem' }}>
          <div style={{
            width: 56, height: 56, borderRadius: '9999px',
            background: 'rgba(59, 130, 246, 0.12)', color: 'var(--accent-primary)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: '0.9rem'
          }}>
            <Package size={28} />
          </div>
          <h3 style={{ margin: '0 0 0.45rem 0', fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Select an Item to View Stock Movement
          </h3>
          <p style={{ margin: '0 auto 1.25rem auto', maxWidth: '460px', fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Choose any product from the selector above ({items.length.toLocaleString('en-IN')} items available) to inspect its live Inward/Outward ledger, Net Sales by party, and balance trajectory.
          </p>
          <button
            type="button"
            onClick={() => { setDropdownOpen(true); setItemSearch(''); }}
            style={{
              padding: '0.6rem 1.25rem',
              borderRadius: '0.5rem',
              border: 'none',
              background: 'var(--accent-primary)',
              color: '#fff',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem'
            }}
          >
            <Search size={15} /> Select Item Master
          </button>
        </div>
      )}

      {/* ── Main System Dashboard Body ───────────────────────────────────── */}
      {!loading && data && activeItem && (
        <>
          {/* Active Item Master Header Bar */}
          {activeItem && (
            <div className="glass-panel" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.25rem', borderLeft: '4px solid var(--accent-primary)', background: 'var(--bg-secondary)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ width: 44, height: 44, borderRadius: 'var(--radius-md)', background: 'rgba(59, 130, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-primary)' }}>
                    <Package size={24} />
                  </div>
                  <div>
                    <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      {activeItem.name}
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.2rem', marginTop: '0.3rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {activeItem.parentGrp && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Tag size={14} color="var(--text-tertiary)" /> Group: <strong>{activeItem.parentGrp}</strong></span>}
                      {activeItem.mfgData && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Building2 size={14} color="var(--text-tertiary)" /> Manufacturer: <strong>{activeItem.mfgData}</strong></span>}
                      {data.kpis?.avgInwardPrice > 0 && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><DollarSign size={14} color="var(--text-tertiary)" /> Avg Cost: <strong>{fmtCurr(data.kpis.avgInwardPrice)}/unit</strong></span>}
                    </div>
                  </div>
                </div>

                {/* Stock Status Badge */}
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                  padding: '0.4rem 0.85rem', borderRadius: '9999px',
                  background: stockStatusPill.bg, color: stockStatusPill.color,
                  fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.04em'
                }}>
                  <stockStatusPill.icon size={15} />
                  {stockStatusPill.label}
                </div>
              </div>
            </div>
          )}

          {/* 4-Card Overview System KPI Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
            
            {/* Card 1: Opening Stock */}
            <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #a78bfa' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ width: 42, height: 42, borderRadius: 'var(--radius-md)', background: 'rgba(167, 139, 250, 0.15)', color: '#a78bfa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Layers size={22} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Opening Stock</span>
                  <span style={{ fontSize: '1.35rem', fontWeight: 700, color: '#a78bfa', lineHeight: 1.2 }}>{fmtQty(data.kpis?.openingStock)}</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: 2 }}>Initial Master Balance</span>
                </div>
              </div>
            </div>

            {/* Card 2: Total Inward */}
            <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid var(--accent-success)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ width: 42, height: 42, borderRadius: 'var(--radius-md)', background: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-success)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <TrendingUp size={22} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Inward</span>
                  <span style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--accent-success)', lineHeight: 1.2 }}>+{fmtQty(data.kpis?.totalIn)}</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--accent-success)', marginTop: 2 }}>Purchases: {fmtCurr(data.kpis?.totalInValue)}</span>
                </div>
              </div>
            </div>

            {/* Card 3: Total Outward */}
            <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid var(--accent-danger)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ width: 42, height: 42, borderRadius: 'var(--radius-md)', background: 'rgba(239, 68, 68, 0.15)', color: 'var(--accent-danger)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <TrendingDown size={22} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Outward</span>
                  <span style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--accent-danger)', lineHeight: 1.2 }}>-{fmtQty(data.kpis?.totalOut)}</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--accent-danger)', marginTop: 2 }}>Sales: {fmtCurr(data.kpis?.totalOutValue)}</span>
                </div>
              </div>
            </div>

            {/* Card 4: Net Closing Stock */}
            <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #38bdf8' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ width: 42, height: 42, borderRadius: 'var(--radius-md)', background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Package size={22} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Net Closing Stock</span>
                  <span style={{ fontSize: '1.35rem', fontWeight: 700, color: '#38bdf8', lineHeight: 1.2 }}>
                    {fmtQty(data.kpis?.currentStock !== undefined ? data.kpis.currentStock : (data.kpis?.closingStock !== undefined ? data.kpis.closingStock : (data.kpis?.openingStock || 0) + (data.kpis?.totalIn || 0) - (data.kpis?.totalOut || 0)))}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#38bdf8', marginTop: 2 }}>Current Available Stock</span>
                </div>
              </div>
            </div>
          </div>

          {/* TAB 1: STOCK LEDGER AUDIT TABLE */}
          {activeTab === 'ledger' && (
            <div className="glass-panel">
              {/* Table Header Bar */}
              <div style={{
                padding: '1.1rem 1.5rem',
                borderBottom: 'var(--border-subtle)',
                background: 'var(--glass-bg-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <FileText size={18} color="var(--accent-primary)" />
                  <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                    Stock Movement Ledger
                  </h2>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', background: 'var(--bg-primary)', padding: '0.15rem 0.55rem', borderRadius: 'var(--radius-sm)', border: 'var(--border-subtle)' }}>
                    {filteredLedger.length} Transactions
                  </span>
                </div>

                {/* Filter Controls */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  {/* Search in table */}
                  <div style={{ position: 'relative', width: 220 }}>
                    <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                    <input
                      type="text"
                      placeholder="Filter by party or vch..."
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      style={{
                        width: '100%', boxSizing: 'border-box',
                        padding: '0.4rem 0.5rem 0.4rem 2rem',
                        background: 'var(--bg-primary)',
                        border: 'var(--border-subtle)',
                        borderRadius: 'var(--radius-md)', color: 'var(--text-primary)',
                        fontSize: '0.78rem', outline: 'none'
                      }}
                    />
                  </div>

                  {/* Date Range Filter Bar */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}>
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
                            borderRadius: 'var(--radius-sm)',
                            border: 'none',
                            cursor: 'pointer',
                            transition: 'all var(--transition-fast)',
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', padding: '0.2rem 0.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--accent-primary)' }}>
                        <DdMmYyyyInput
                          value={startDate}
                          onChange={val => {
                            setStartDate(val);
                            fetchStockMovement(selectedItem, val, endDate);
                          }}
                          accentColor="var(--accent-primary)"
                        />
                        <span style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', fontWeight: 700 }}>→</span>
                        <DdMmYyyyInput
                          value={endDate}
                          onChange={val => {
                            setEndDate(val);
                            fetchStockMovement(selectedItem, startDate, val);
                          }}
                          accentColor="var(--accent-primary)"
                        />
                      </div>
                    )}
                  </div>

                  {/* Account Group Filter */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--bg-primary)', padding: '0.2rem 0.5rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
                    <Building2 size={14} color="var(--accent-primary)" />
                    <select
                      value={accountGroupFilter}
                      onChange={e => setAccountGroupFilter(e.target.value)}
                      style={{
                        padding: '0.25rem 0.4rem',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="ALL">All Account Groups</option>
                      {accountGroupsList.map(grp => (
                        <option key={grp} value={grp}>{grp}</option>
                      ))}
                    </select>
                  </div>

                  {/* Filter Pills */}
                  <div style={{ display: 'flex', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
                    {['ALL', 'PURCHASE', 'SALES', 'RETURNS'].map(type => (
                      <button
                        key={type}
                        onClick={() => setTypeFilter(type)}
                        style={{
                          padding: '0.25rem 0.65rem', fontSize: '0.74rem', fontWeight: 600,
                          borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                          background: typeFilter === type ? 'var(--accent-primary)' : 'transparent',
                          color: typeFilter === type ? '#fff' : 'var(--text-secondary)'
                        }}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Table */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: 'var(--border-subtle)' }}>
                      {['Date', 'Vch No', 'Type', 'Party Name', 'Town / Address', 'Qty Inward', 'Qty Outward', 'Amount (₹)', 'Running Balance'].map((h, i) => (
                        <th key={h} style={{
                          padding: '0.75rem 1rem',
                          color: 'var(--text-tertiary)',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                          textAlign: i >= 5 ? 'right' : 'left',
                          whiteSpace: 'nowrap'
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLedger.map((txn, idx) => {
                      const ts = getTypeStyle(txn.type);
                      const isOpening = txn.type === 'OPENING_BALANCE' || txn.id === 'opening-stock';
                      return (
                        <tr
                          key={txn.id ?? idx}
                          style={{
                            borderBottom: 'var(--border-subtle)',
                            background: isOpening ? 'var(--glass-bg-subtle)' : 'transparent',
                            transition: 'background var(--transition-fast)'
                          }}
                          onMouseEnter={e => { if (!isOpening) e.currentTarget.style.background = 'var(--glass-bg-hover)'; }}
                          onMouseLeave={e => { if (!isOpening) e.currentTarget.style.background = 'transparent'; }}
                        >
                          {/* Date */}
                          <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.84rem', whiteSpace: 'nowrap' }}>
                            {fmtDate(txn.date)}
                          </td>

                          {/* Vch No */}
                          <td style={{ padding: '0.75rem 1rem', color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.84rem' }}>
                            {txn.vchNo || '—'}
                          </td>

                          {/* Type */}
                          <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }}>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                              padding: '0.2rem 0.55rem', borderRadius: 'var(--radius-sm)',
                              fontSize: '0.72rem', fontWeight: 700,
                              background: ts.bg, color: ts.color, border: `1px solid ${ts.border}`
                            }}>
                              {ts.label}
                            </span>
                          </td>

                          {/* Party Name */}
                          <td style={{ padding: '0.75rem 1rem' }}>
                            {txn.partyName ? (
                              <span 
                                onClick={() => openPartyLedger(txn.accountCode, txn.partyName)}
                                style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--accent-primary)', cursor: 'pointer', textDecoration: 'underline' }}
                              >
                                {txn.partyName}
                              </span>
                            ) : '—'}
                          </td>

                          {/* Address / Town */}
                          <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                            {txn.address || '—'}
                          </td>

                          {/* Qty Inward */}
                          <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: 'var(--accent-success)', fontWeight: 600, fontSize: '0.84rem' }}>
                            {txn.qtyIn > 0 ? `+${fmtQty(txn.qtyIn)}` : '—'}
                          </td>

                          {/* Qty Outward */}
                          <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: 'var(--accent-danger)', fontWeight: 600, fontSize: '0.84rem' }}>
                            {txn.qtyOut > 0 ? `-${fmtQty(txn.qtyOut)}` : '—'}
                          </td>

                          {/* Amount */}
                          <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                            {txn.amount > 0 ? fmtCurr(txn.amount) : '—'}
                          </td>

                          {/* Balance */}
                          <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                            <span style={{
                              fontWeight: 700, fontSize: '0.9rem',
                              color: txn.balance > 0 ? 'var(--text-primary)' : (txn.balance < 0 ? 'var(--accent-danger)' : 'var(--text-tertiary)'),
                            }}>
                              {fmtQty(txn.balance)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredLedger.length === 0 && (
                      <tr>
                        <td colSpan={9} style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
                          No stock movement transactions found matching criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: NET SALES AUDIT TABLE */}
          {activeTab === 'net_sales' && (
            <div className="glass-panel">
              {/* Header Bar */}
              <div style={{
                padding: '1.1rem 1.5rem',
                borderBottom: 'var(--border-subtle)',
                background: 'var(--glass-bg-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <TrendingUp size={18} color="#06b6d4" />
                  <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                    Party-Wise Net Sales: <span style={{ color: 'var(--accent-primary)' }}>{data?.item?.name || 'Selected Item'}</span>
                  </h2>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', background: 'var(--bg-primary)', padding: '0.15rem 0.55rem', borderRadius: 'var(--radius-sm)', border: 'var(--border-subtle)' }}>
                    {filteredNetSalesRows.length} Parties
                  </span>
                </div>

                {/* Filter Toolbar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  {/* Search in table */}
                  <div style={{ position: 'relative', width: 200 }}>
                    <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                    <input
                      type="text"
                      placeholder="Search party, address, mobile..."
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      style={{
                        width: '100%', boxSizing: 'border-box',
                        padding: '0.4rem 0.5rem 0.4rem 2rem',
                        background: 'var(--bg-primary)',
                        border: 'var(--border-subtle)',
                        borderRadius: 'var(--radius-md)', color: 'var(--text-primary)',
                        fontSize: '0.78rem', outline: 'none'
                      }}
                    />
                  </div>

                  {/* Date Range Filter Bar */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}>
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
                            borderRadius: 'var(--radius-sm)',
                            border: 'none',
                            cursor: 'pointer',
                            transition: 'all var(--transition-fast)',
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', padding: '0.2rem 0.5rem', borderRadius: 'var(--radius-md)', border: '1px solid #06b6d4', boxShadow: '0 0 12px rgba(6, 182, 212, 0.2)' }}>
                        <DdMmYyyyInput
                          value={startDate}
                          onChange={val => {
                            setStartDate(val);
                            fetchStockMovement(selectedItem, val, endDate);
                          }}
                          accentColor="#06b6d4"
                        />
                        <span style={{ fontSize: '0.74rem', color: '#06b6d4', fontWeight: 700 }}>→</span>
                        <DdMmYyyyInput
                          value={endDate}
                          onChange={val => {
                            setEndDate(val);
                            fetchStockMovement(selectedItem, startDate, val);
                          }}
                          accentColor="#06b6d4"
                        />
                      </div>
                    )}
                  </div>

                  {/* Account Group Filter Dropdown */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--bg-primary)', padding: '0.2rem 0.6rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
                    <Building2 size={14} color="var(--accent-primary)" />
                    <select
                      value={accountGroupFilter}
                      onChange={e => setAccountGroupFilter(e.target.value)}
                      style={{
                        padding: '0.2rem 0.4rem',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="ALL">All Account Groups</option>
                      {accountGroupsList.map(grp => (
                        <option key={grp} value={grp}>{grp}</option>
                      ))}
                    </select>
                  </div>

                  {/* PDF Download Button */}
                  <button
                    onClick={() => generateNetSalesPdf({
                      title: `PARTY-WISE NET SALES REGISTER (${data?.item?.name || 'Selected Item'})`,
                      itemName: data?.item?.name || 'Selected Item',
                      dateRange: datePreset === 'ALL' ? 'All Dates' : `${startDate || 'Start'} to ${endDate || 'End'}`,
                      accountGroup: accountGroupFilter,
                      rows: filteredNetSalesRows,
                      totals: filteredNetSalesTotals
                    })}
                    style={{
                      padding: '0.4rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      borderRadius: 'var(--radius-md)',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      color: '#ffffff',
                      boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
                    }}
                  >
                    <Download size={14} /> Download Net Sales PDF
                  </button>
                </div>
              </div>

              {/* 7-Column Redesigned Table */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: 'var(--border-subtle)' }}>
                      <th style={{ width: 60, textAlign: 'center', padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>Sr No</th>
                      <th style={{ textAlign: 'left', padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>Party Name</th>
                      <th style={{ textAlign: 'left', padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>Address</th>
                      <th style={{ textAlign: 'left', padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>Mobile</th>
                      <th style={{ textAlign: 'right', padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>Purchase</th>
                      <th style={{ textAlign: 'right', padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>Return</th>
                      <th style={{ textAlign: 'right', padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>Net Sale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!filteredNetSalesRows || filteredNetSalesRows.length === 0 ? (
                      <tr><td colSpan={7} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-tertiary)' }}>No Party Sales Records Found matching criteria</td></tr>
                    ) : (
                      filteredNetSalesRows.map((row, idx) => (
                        <tr 
                          key={idx} 
                          style={{ borderBottom: 'var(--border-subtle)', transition: 'background var(--transition-fast)' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'var(--glass-bg-hover)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        >
                          <td style={{ textAlign: 'center', fontWeight: 700, color: 'var(--text-tertiary)', padding: '0.75rem 1rem' }}>{idx + 1}</td>
                          <td style={{ padding: '0.75rem 1rem' }}>
                            <span 
                              onClick={() => openPartyLedger(row.accountCode, row.partyName)}
                              style={{ fontWeight: 600, color: 'var(--accent-primary)', cursor: 'pointer', textDecoration: 'underline' }}
                            >
                              {row.partyName}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', padding: '0.75rem 1rem' }}>{row.address || '—'}</td>
                          <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', padding: '0.75rem 1rem' }}>{row.mobileNo || '—'}</td>
                          <td style={{ textAlign: 'right', color: '#10b981', fontWeight: 600, padding: '0.75rem 1rem' }}>
                            {fmtQty(row.totalSaleQty)}
                          </td>
                          <td style={{ textAlign: 'right', color: '#ef4444', fontWeight: 600, padding: '0.75rem 1rem' }}>
                            {fmtQty(row.returnQty)}
                          </td>
                          <td style={{ textAlign: 'right', color: '#06b6d4', fontWeight: 700, fontSize: '0.92rem', padding: '0.75rem 1rem' }}>
                            {fmtQty(row.netSaleQty)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {filteredNetSalesTotals && (
                    <tfoot>
                      <tr style={{ background: 'var(--bg-secondary)', borderTop: 'var(--border-strong)', fontWeight: 700, fontSize: '0.9rem' }}>
                        <td colSpan={4} style={{ textAlign: 'right', padding: '0.85rem 1rem', color: 'var(--text-primary)' }}>Grand Total for {data?.item?.name || 'Item'} ({filteredNetSalesTotals.totalParties} Parties):</td>
                        <td style={{ textAlign: 'right', padding: '0.85rem 1rem', color: '#10b981' }}>
                          {fmtQty(filteredNetSalesTotals.totalSaleQty)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.85rem 1rem', color: '#ef4444' }}>
                          {fmtQty(filteredNetSalesTotals.returnQty)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.85rem 1rem', color: '#06b6d4', fontSize: '0.98rem' }}>
                          {fmtQty(filteredNetSalesTotals.netSaleQty)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: ANALYTICS & TRAJECTORY */}
          {activeTab === 'analytics' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Chart 1: Balance Trajectory */}
              <div className="glass-panel" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                  <Activity size={18} color="var(--accent-primary)" />
                  <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                    Running Stock Balance Trajectory
                  </span>
                </div>
                <div style={{ height: 320 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor="var(--accent-primary)" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="var(--accent-primary)" stopOpacity={0}    />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border-subtle)" vertical={false} />
                      <XAxis dataKey="date" stroke="var(--text-tertiary)" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} tickLine={false} axisLine={false} interval={Math.floor(chartData.length / 8)} />
                      <YAxis stroke="var(--text-tertiary)" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} tickLine={false} axisLine={false} tickFormatter={fmtQty} width={50} />
                      <Tooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="balance" name="Stock Balance" stroke="var(--accent-primary)" strokeWidth={2.5} fill="url(#balGrad)" dot={false} activeDot={{ r: 5, fill: 'var(--accent-primary)', stroke: '#fff', strokeWidth: 2 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 2: Inward vs Outward Movement */}
              <div className="glass-panel" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                  <TrendingUp size={18} color="var(--accent-success)" />
                  <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                    Inward Purchases vs Outward Dispatches Movement Comparison
                  </span>
                </div>
                <div style={{ height: 320 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border-subtle)" vertical={false} />
                      <XAxis dataKey="date" stroke="var(--text-tertiary)" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} tickLine={false} axisLine={false} interval={Math.floor(chartData.length / 8)} />
                      <YAxis stroke="var(--text-tertiary)" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} tickLine={false} axisLine={false} tickFormatter={fmtQty} width={50} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend verticalAlign="top" height={30} wrapperStyle={{ fontSize: '0.8rem' }} />
                      <Bar dataKey="inward" name="Inward Qty (+)" fill="var(--accent-success)" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="outward" name="Outward Qty (-)" fill="var(--accent-danger)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

            </div>
          )}

        </>
      )}
    </div>
  );
};

export default StockMovement;

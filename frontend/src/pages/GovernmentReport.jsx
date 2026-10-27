import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Landmark, FileText, Search, Package, X, Download, Printer,
  Building2, Tag, CheckCircle2, RotateCcw, Layers, ShieldCheck, Phone, MapPin,
  Share2, Send, Clock, Trash2, AlertCircle
} from 'lucide-react';
import { useIndustry } from '../contexts/IndustryContext';
import { useAuth } from '../contexts/AuthContext';

/* ── System Formatters ──────────────────────────────────────────────────────── */
const fmtQty  = v => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);
const _fmtCurr = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/* ── Main Government Report Component ────────────────────────────────────────── */
const GovernmentReport = () => {
  const { industryCode: activeCompanyIndustry, allProfiles } = useIndustry();
  const { selectedCompany } = useAuth();
  const [activeTab, setActiveTab] = useState('itemwise'); // 'itemwise' | 'categorywise' | 'govtformat'
  const [items, setItems]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [shopDetails, setShopDetails] = useState(null);

  // Filters for Item Register List
  const [search, setSearch]             = useState('');
  const [selectedMfg, setSelectedMfg]   = useState('ALL');
  const [selectedGroup, setSelectedGroup] = useState('ALL');

  // Filters for Category Wise Tab
  const [categorySearch, setCategorySearch] = useState('');

  // Filters for Government Format Tab
  const [govtCategory, setGovtCategory]   = useState('ALL');
  const [startDate, setStartDate]         = useState('');
  const [endDate, setEndDate]             = useState('');
  const [hideZeroItems, setHideZeroItems] = useState(true);
  const [govtReportData, setGovtReportData] = useState(null);
  const [govtLoading, setGovtLoading]     = useState(false);

  // Item Register Modal / Popup State
  const [activeItemModal, setActiveItemModal] = useState(null);
  const [ledgerData, setLedgerData]           = useState(null);
  const [modalLoading, setModalLoading]       = useState(false);

  // Category Register Modal State
  const [activeCategoryModal, setActiveCategoryModal] = useState(null);
  const [pdfGenerating, setPdfGenerating] = useState(false);

  // WhatsApp Share & Schedule Modal State
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [waModalTab, setWaModalTab]               = useState('share'); // 'share' | 'schedule'
  const [waPhone, setWaPhone]                     = useState('');
  const [waSending, setWaSending]                 = useState(false);
  const [waMessageStatus, setWaMessageStatus]     = useState(null);

  // Schedule Monthly Report Form State
  const [schedCategory, setSchedCategory]   = useState('ALL');
  const [schedPhone, setSchedPhone]         = useState('');
  const [schedDay, setSchedDay]             = useState(1);
  const [schedTime, setSchedTime]           = useState('09:00');
  const [schedSaving, setSchedSaving]       = useState(false);
  const [schedulesList, setSchedulesList]   = useState([]);

  const fetchSchedules = useCallback(async () => {
    try {
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`http://${host}:3001/api/dashboards/government-report/whatsapp/schedules`);
      const data = await res.json();
      if (data.schedules) setSchedulesList(data.schedules);
    } catch (err) {
      console.error('Failed to fetch report schedules:', err);
    }
  }, []);

  const handleSendWhatsAppInstant = async () => {
    if (!waPhone.trim()) {
      setWaMessageStatus({ type: 'error', text: 'Please enter a recipient mobile number.' });
      return;
    }
    setWaSending(true);
    setWaMessageStatus(null);
    try {
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`http://${host}:3001/api/dashboards/government-report/whatsapp/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: waPhone.trim(),
          rows: filteredGovtRows,
          totals: govtTotals,
          filters: { category: govtCategory, startDate, endDate }
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWaMessageStatus({ type: 'success', text: data.message || 'Report sent successfully via WhatsApp!' });
        setWaPhone('');
      } else {
        setWaMessageStatus({ type: 'error', text: data.error || 'Failed to send WhatsApp message.' });
      }
    } catch  {
      setWaMessageStatus({ type: 'error', text: 'Error connecting to server.' });
    } finally {
      setWaSending(false);
    }
  };

  const handleSaveSchedule = async () => {
    if (!schedPhone.trim()) {
      setWaMessageStatus({ type: 'error', text: 'Please enter recipient mobile number for schedule.' });
      return;
    }
    setSchedSaving(true);
    setWaMessageStatus(null);
    try {
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`http://${host}:3001/api/dashboards/government-report/whatsapp/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: schedPhone.trim(),
          category: schedCategory,
          dayOfMonth: schedDay,
          timeOfDay: schedTime,
          label: `${schedCategory} Monthly Stock Register`
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWaMessageStatus({ type: 'success', text: data.message || 'Monthly schedule saved successfully!' });
        setSchedPhone('');
        fetchSchedules();
      } else {
        setWaMessageStatus({ type: 'error', text: data.error || 'Failed to save schedule.' });
      }
    } catch  {
      setWaMessageStatus({ type: 'error', text: 'Error connecting to server.' });
    } finally {
      setSchedSaving(false);
    }
  };

  const handleDeleteSchedule = async (id) => {
    try {
      const host = window.location.hostname || 'localhost';
      await fetch(`http://${host}:3001/api/dashboards/government-report/whatsapp/schedule/${id}`, {
        method: 'DELETE'
      });
      fetchSchedules();
    } catch (err) {
      console.error('Failed to delete schedule:', err);
    }
  };

  /* Load Items Catalog and Shop Settings on Mount */
  useEffect(() => {
    setLoading(true);
    const host = window.location.hostname || 'localhost';
    
    // Fetch Stock Movement Items
    fetch(`http://${host}:3001/api/dashboards/stock-movement`)
      .then(r => r.json())
      .then(res => {
        if (res && Array.isArray(res.items)) {
          setItems(res.items);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));

    // Fetch Shop Profile Details
    const compId = selectedCompany?.id || selectedCompany?.companyCode;
    const profileUrl = compId
      ? `http://${host}:3001/api/dashboards/settings/shop-profile?companyId=${encodeURIComponent(compId)}`
      : `http://${host}:3001/api/dashboards/settings/shop-profile`;
    fetch(profileUrl, { headers: compId ? { 'x-company-id': compId } : {} })
      .then(r => r.json())
      .then(res => setShopDetails(res))
      .catch(console.error);
  }, []);

  // Re-fetch Shop Profile Details when selectedCompany changes
  useEffect(() => {
    if (selectedCompany?.id || selectedCompany?.companyCode) {
      const host = window.location.hostname || 'localhost';
      const compId = selectedCompany?.id || selectedCompany?.companyCode;
      fetch(`http://${host}:3001/api/dashboards/settings/shop-profile?companyId=${encodeURIComponent(compId)}`, {
        headers: { 'x-company-id': compId }
      })
        .then(r => r.json())
        .then(res => setShopDetails(res))
        .catch(console.error);
    }
  }, [selectedCompany?.id, selectedCompany?.companyCode]);

  /* Fetch Government Format Report Data */
  const fetchGovtFormatReport = useCallback(() => {
    setGovtLoading(true);
    const host = window.location.hostname || 'localhost';
    let url = `http://${host}:3001/api/dashboards/government-report?category=${encodeURIComponent(govtCategory)}`;
    if (startDate) url += `&startDate=${startDate}`;
    if (endDate) url += `&endDate=${endDate}`;

    fetch(url)
      .then(r => r.json())
      .then(res => {
        setGovtReportData(res);
      })
      .catch(err => {
        console.error('Error loading govt report:', err);
        setGovtReportData(null);
      })
      .finally(() => setGovtLoading(false));
  }, [govtCategory, startDate, endDate]);

  /* Trigger Govt Report Fetch when tab or filters change */
  useEffect(() => {
    if (activeTab === 'govtformat') {
      fetchGovtFormatReport();
    }
  }, [activeTab, fetchGovtFormatReport]);

  /* Manufacturers List */
  const manufacturers = useMemo(() => {
    const set = new Set();
    items.forEach(i => {
      const m = (i.mfgData || '').trim();
      if (m) set.add(m);
    });
    return Array.from(set).sort();
  }, [items]);

  /* Groups List */
  const groups = useMemo(() => {
    const set = new Set();
    items.forEach(i => {
      const g = (i.parentGrp || '').trim();
      if (g) set.add(g);
    });
    return Array.from(set).sort();
  }, [items]);

  /* Filtered Items for Catalog Grid */
  const filteredItems = useMemo(() => {
    return items.filter(i => {
      const q = search.toLowerCase().trim();
      const nameMatch = !q || i.name?.toLowerCase().includes(q) || i.itemCode?.toLowerCase().includes(q);
      const mfgMatch = selectedMfg === 'ALL' || i.mfgData === selectedMfg;
      const grpMatch = selectedGroup === 'ALL' || i.parentGrp === selectedGroup;
      const zeroMatch = !hideZeroItems || Number(i.openingStock || 0) !== 0 || Number(i.totalIn || 0) !== 0 || Number(i.totalOut || 0) !== 0;
      return nameMatch && mfgMatch && grpMatch && zeroMatch;
    });
  }, [items, search, selectedMfg, selectedGroup, hideZeroItems]);

  /* Category Wise Data Aggregation */
  const categorySummaryList = useMemo(() => {
    const catMap = {};

    items.forEach(item => {
      const cat = (item.parentGrp || 'General').trim() || 'General';
      if (!catMap[cat]) {
        catMap[cat] = {
          categoryName: cat,
          totalItems: 0,
          totalOpeningStock: 0,
          items: []
        };
      }
      catMap[cat].totalItems += 1;
      catMap[cat].totalOpeningStock += Number(item.openingStock || 0);
      catMap[cat].items.push(item);
    });

    const list = Object.values(catMap).sort((a, b) => a.categoryName.localeCompare(b.categoryName));

    if (!categorySearch) return list;
    const q = categorySearch.toLowerCase().trim();
    return list.filter(c => c.categoryName.toLowerCase().includes(q));
  }, [items, categorySearch]);

  /* Filtered Government Format Rows (Optionally hiding zero data / no movement items) */
  const filteredGovtRows = useMemo(() => {
    if (!govtReportData?.rows) return [];
    if (!hideZeroItems) return govtReportData.rows;

    return govtReportData.rows
      .filter(r => {
        const op = Number(r.openingBalance || 0);
        const pur = Number(r.purchaseQty || 0);
        const sale = Number(r.saleQty || 0);
        const close = Number(r.closingBal || 0);
        return op !== 0 || pur !== 0 || sale !== 0 || close !== 0;
      })
      .map((r, idx) => ({ ...r, srNo: idx + 1 }));
  }, [govtReportData, hideZeroItems]);

  /* Open Item Register Modal Popup */
  const handleOpenItemRegister = (item) => {
    setActiveItemModal(item);
    setModalLoading(true);
    const host = window.location.hostname || 'localhost';
    fetch(`http://${host}:3001/api/dashboards/stock-movement?itemCode=${encodeURIComponent(item.itemCode)}`)
      .then(r => r.json())
      .then(res => {
        setLedgerData(res);
      })
      .catch(err => {
        console.error('Error fetching item register modal data:', err);
        setLedgerData(null);
      })
      .finally(() => setModalLoading(false));
  };

  /* Calculated Register Rows for Item Modal Table */
  const registerRows = useMemo(() => {
    if (!ledgerData || !Array.isArray(ledgerData.ledger)) return [];

    let currentOpStock = Number(ledgerData.kpis?.openingStock || 0);

    return ledgerData.ledger.map((txn, idx) => {
      const isOpening = txn.type === 'OPENING_BALANCE' || txn.id === 'opening-stock';
      const qtyIn = Number(txn.qtyIn || 0);
      const qtyOut = Number(txn.qtyOut || 0);

      let opForThisRow = 0;
      let closingForThisRow = Number(txn.balance || 0);

      if (isOpening) {
        opForThisRow = Number(txn.balance || currentOpStock);
        closingForThisRow = opForThisRow;
      } else {
        opForThisRow = closingForThisRow - qtyIn + qtyOut;
      }

      return {
        id: txn.id ?? idx,
        date: txn.date,
        type: txn.type,
        vchNo: txn.vchNo,
        partyName: txn.partyName,
        openingStock: opForThisRow,
        purchase: qtyIn,
        sale: qtyOut,
        closingStock: closingForThisRow,
        isOpening
      };
    });
  }, [ledgerData]);

  /* Export CSV Handler for Item Register */
  const handleExportItemCSV = () => {
    if (!registerRows.length || !activeItemModal) return;
    const headers = ['Date', 'Item Name', 'Opening Stock', 'Purchase (Qty In)', 'Sale (Qty Out)', 'Closing Stock'];
    const csvRows = [headers.join(',')];

    registerRows.forEach(row => {
      const line = [
        `"${fmtDate(row.date)}"`,
        `"${(activeItemModal.name || '').replace(/"/g, '""')}"`,
        row.openingStock || 0,
        row.purchase || 0,
        row.sale || 0,
        row.closingStock || 0
      ];
      csvRows.push(line.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Govt_Item_Register_${activeItemModal.name}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  /* Export CSV Handler for Category Summary */
  const handleExportCategoryCSV = () => {
    if (!categorySummaryList.length) return;
    const headers = ['Category Group Name', 'Total Items Count', 'Total Opening Stock'];
    const csvRows = [headers.join(',')];

    categorySummaryList.forEach(cat => {
      const line = [
        `"${(cat.categoryName || '').replace(/"/g, '""')}"`,
        cat.totalItems || 0,
        cat.totalOpeningStock || 0
      ];
      csvRows.push(line.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Govt_Category_Wise_Register_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  /* Export CSV Handler for Govt Format Report */
  const handleExportGovtFormatCSV = () => {
    if (!filteredGovtRows.length) return;
    const headers = ['Sr No', 'Item Name', 'Category', 'Manufacturer', 'Opening Balance', 'Purchase Qty', 'Sale Qty', 'Closing Bal'];
    const csvRows = [headers.join(',')];

    filteredGovtRows.forEach(r => {
      const line = [
        r.srNo,
        `"${(r.itemName || '').replace(/"/g, '""')}"`,
        `"${(r.category || '').replace(/"/g, '""')}"`,
        `"${(r.mfg || '').replace(/"/g, '""')}"`,
        r.openingBalance || 0,
        r.purchaseQty || 0,
        r.saleQty || 0,
        r.closingBal || 0
      ];
      csvRows.push(line.join(','));
    });

    // Add Totals row
    if (govtReportData?.totals) {
      csvRows.push(['TOTAL', 'Total All Items', '', '', govtReportData.totals.totalOpening || 0, govtReportData.totals.totalPurchase || 0, govtReportData.totals.totalSale || 0, govtReportData.totals.totalClosing || 0].join(','));
    }

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Government_Format_Report_${govtCategory}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  /* Download PDF Handler for Govt Format Report */
  const handleDownloadPDF = async () => {
    if (!filteredGovtRows.length) return;
    setPdfGenerating(true);
    try {
      const host = window.location.hostname || 'localhost';
      const response = await fetch(`http://${host}:3001/api/dashboards/government-report/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: filteredGovtRows,
          totals: govtReportData.totals,
          filters: {
            category: govtCategory,
            startDate,
            endDate
          }
        })
      });

      if (!response.ok) throw new Error('PDF Generation failed');

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Government_Statutory_Stock_Register_${govtCategory}_${new Date().toISOString().split('T')[0]}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Error downloading Govt Report PDF:', err);
      toast.error('Could not generate PDF. Printing directly is also available.');
    } finally {
      setPdfGenerating(false);
    }
  };

  /* Print Handler */
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '2.5rem' }}>

      {/* ── Print Media A4 Landscape Stylesheet ───────────────────────────── */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm 10mm 12mm 10mm;
          }
          html, body, #root, .page-wrapper, .content-card, .table-responsive, .printable-area {
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            border: none !important;
            background: transparent !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            float: none !important;
            position: static !important;
          }
          .page-header, .page-header-left, .no-print, button, input, select, label, .sidebar, .topbar, .app-header, .navbar, nav, header, [class*="header"], [class*="topbar"], [class*="sidebar"] {
            display: none !important;
          }
          .shop-details-banner {
            border: 2px solid #000000 !important;
            padding: 10px !important;
            margin-bottom: 12px !important;
            text-align: center !important;
            background: #ffffff !important;
            page-break-after: avoid !important;
          }
          .shop-details-banner h1 {
            color: #000000 !important;
            font-size: 20pt !important;
            margin: 0 0 4px 0 !important;
          }
          .shop-details-banner p, .shop-details-banner div {
            color: #000000 !important;
            font-size: 10pt !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            page-break-after: auto !important;
          }
          table thead {
            display: table-header-group !important;
          }
          table tfoot {
            display: table-footer-group !important;
          }
          table tr {
            page-break-inside: avoid !important;
            page-break-after: auto !important;
          }
          table th, table td {
            border: 1px solid #000000 !important;
            color: #000000 !important;
            padding: 5px 6px !important;
            font-size: 9.5pt !important;
          }
          table tfoot tr td {
            border: 2px solid #000000 !important;
            font-weight: bold !important;
            background: #f1f5f9 !important;
          }
        }
      `}</style>

      {/* ── EXECUTIVE STATUTORY AUDIT HERO BANNER ─────────────────────────── */}
      <div
        className="content-card no-print"
        style={{
          marginBottom: '1.5rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          padding: '1.5rem 1.75rem',
          boxShadow: 'var(--shadow-md)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1.25rem' }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: 48, height: 48, borderRadius: '0.85rem',
              background: 'rgba(59, 130, 246, 0.15)',
              border: '1px solid rgba(59, 130, 246, 0.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 4px 14px rgba(59, 130, 246, 0.2)'
            }}>
              <Landmark size={26} color="var(--accent-primary)" />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                <span style={{
                  padding: '0.15rem 0.6rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 800,
                  background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)',
                  letterSpacing: '0.05em', textTransform: 'uppercase'
                }}>
                  Official Compliance Engine
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>• Maharashtra Agriculture Dept Statutory Formats</span>
              </div>
              <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                Government Statutory Audit &amp; Compliance Registers
              </h1>
            </div>
          </div>

          {/* Quick Metrics Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{
              padding: '0.5rem 0.9rem', borderRadius: '0.65rem',
              background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)',
              display: 'flex', alignItems: 'center', gap: '0.5rem'
            }}>
              <Package size={15} color="var(--accent-primary)" />
              <div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>Items</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>{items.length}</div>
              </div>
            </div>

            <div style={{
              padding: '0.5rem 0.9rem', borderRadius: '0.65rem',
              background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)',
              display: 'flex', alignItems: 'center', gap: '0.5rem'
            }}>
              <Building2 size={15} color="#a78bfa" />
              <div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>Manufacturers</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>{manufacturers.length}</div>
              </div>
            </div>

            <div style={{
              padding: '0.5rem 0.9rem', borderRadius: '0.65rem',
              background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)',
              display: 'flex', alignItems: 'center', gap: '0.5rem'
            }}>
              <Tag size={15} color="#f59e0b" />
              <div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>Categories</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>{groups.length}</div>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* ── EXECUTIVE SEGMENTED NAVIGATION TAB SWITCHER ──────────────────── */}
      <div className="no-print" style={{
        display: 'flex',
        gap: '0.5rem',
        marginBottom: '1.5rem',
        padding: '0.35rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        borderRadius: '0.85rem',
        width: 'fit-content',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <button
          onClick={() => setActiveTab('itemwise')}
          style={{
            padding: '0.65rem 1.25rem', fontSize: '0.86rem', fontWeight: 700,
            borderRadius: '0.65rem', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            background: activeTab === 'itemwise' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'itemwise' ? '#ffffff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'itemwise' ? '0 4px 12px rgba(59, 130, 246, 0.35)' : 'none'
          }}
        >
          <FileText size={16} /> Item-Wise Register
        </button>

        <button
          onClick={() => setActiveTab('categorywise')}
          style={{
            padding: '0.65rem 1.25rem', fontSize: '0.86rem', fontWeight: 700,
            borderRadius: '0.65rem', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            background: activeTab === 'categorywise' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'categorywise' ? '#ffffff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'categorywise' ? '0 4px 12px rgba(59, 130, 246, 0.35)' : 'none'
          }}
        >
          <Tag size={16} /> Category-Wise Summary
        </button>

        <button
          onClick={() => setActiveTab('govtformat')}
          style={{
            padding: '0.65rem 1.25rem', fontSize: '0.86rem', fontWeight: 700,
            borderRadius: '0.65rem', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            background: activeTab === 'govtformat' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
            color: activeTab === 'govtformat' ? '#ffffff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'govtformat' ? '0 4px 12px rgba(16, 185, 129, 0.35)' : 'none'
          }}
        >
          <ShieldCheck size={16} /> Government Statutory Format
        </button>
      </div>

      {/* ── TAB 1: ITEM WISE REGISTER CATALOG ────────────────────────────── */}
      {activeTab === 'itemwise' && (
        <>
          {/* Filter Bar */}
          <div className="content-card no-print" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.25rem', background: 'var(--glass-bg-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              
              {/* Search Bar */}
              <div style={{ position: 'relative', flex: 1, minWidth: 260, maxWidth: 420 }}>
                <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search item name..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '0.6rem 0.6rem 0.6rem 2.3rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem', color: 'var(--text-primary)',
                    fontSize: '0.84rem', outline: 'none'
                  }}
                />
              </div>

              {/* Group & Mfg Dropdowns */}
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <select
                  value={selectedMfg}
                  onChange={e => setSelectedMfg(e.target.value)}
                  style={{
                    padding: '0.55rem 0.85rem', background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                    color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', cursor: 'pointer'
                  }}
                >
                  <option value="ALL">All Manufacturers ({manufacturers.length})</option>
                  {manufacturers.map(mfg => (
                    <option key={mfg} value={mfg}>{mfg}</option>
                  ))}
                </select>

                <select
                  value={selectedGroup}
                  onChange={e => setSelectedGroup(e.target.value)}
                  style={{
                    padding: '0.55rem 0.85rem', background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                    color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', cursor: 'pointer'
                  }}
                >
                  <option value="ALL">All Groups ({groups.length})</option>
                  {groups.map(grp => (
                    <option key={grp} value={grp}>{grp}</option>
                  ))}
                </select>

                {/* Data Visibility Filter (Hide Zero Data / Inactive Items) */}
                <label style={{
                  display: 'flex', alignItems: 'center', gap: '0.55rem', cursor: 'pointer',
                  userSelect: 'none', background: hideZeroItems ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-secondary)',
                  padding: '0.5rem 0.85rem', borderRadius: '0.5rem',
                  border: hideZeroItems ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                  transition: 'all 0.15s ease'
                }}>
                  <input
                    type="checkbox"
                    checked={hideZeroItems}
                    onChange={e => setHideZeroItems(e.target.checked)}
                    style={{ accentColor: 'var(--accent-primary)', width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: hideZeroItems ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                    Hide Zero Data Items
                  </span>
                </label>

                {(selectedMfg !== 'ALL' || selectedGroup !== 'ALL' || search || !hideZeroItems) && (
                  <button
                    onClick={() => { setSelectedMfg('ALL'); setSelectedGroup('ALL'); setSearch(''); setHideZeroItems(true); }}
                    className="btn btn-secondary"
                    style={{ padding: '0.55rem 0.75rem', fontSize: '0.8rem', gap: '0.4rem', color: 'var(--accent-danger)' }}
                  >
                    <RotateCcw size={14} /> Reset
                  </button>
                )}
              </div>

            </div>
          </div>

          {/* Loading Indicator */}
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--text-secondary)', padding: '4rem' }}>
              <div className="loader" style={{ width: 28, height: 28 }} />
              <span style={{ fontSize: '0.92rem' }}>Loading items catalog…</span>
            </div>
          )}

          {/* Items Register Table */}
          {!loading && (
            <div className="content-card">
              <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <Package size={18} color="var(--accent-primary)" />
                  <span style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--text-primary)' }}>
                    Item Wise Government Register Catalog
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '0.15rem 0.5rem', borderRadius: '0.3rem', border: '1px solid var(--glass-border)' }}>
                    {filteredItems.length} Items
                  </span>
                </div>
              </div>

              <div className="table-responsive">
                <table className="page-table">
                  <thead>
                    <tr>
                      {['Sr No', 'Item Name', 'Category Group', 'Manufacturer', 'Master Opening Stock', 'Closing Balance', 'Action'].map((h, i) => (
                        <th key={h} style={{
                          padding: '0.75rem 1rem',
                          borderBottom: '1px solid var(--glass-border)',
                          color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700,
                          textTransform: 'uppercase', letterSpacing: '0.06em',
                          textAlign: i === 0 ? 'center' : (i === 4 || i === 5 ? 'right' : (i === 6 ? 'center' : 'left')),
                          background: 'var(--bg-secondary)', position: 'sticky', top: 0, zIndex: 1
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((item, idx) => (
                      <tr
                        key={item.itemCode || item.name}
                        style={{ borderBottom: '1px solid var(--glass-border-subtle)', transition: 'background 0.15s ease' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--glass-bg-subtle)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <td style={{ padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.8rem', fontWeight: 600, textAlign: 'center' }}>
                          {idx + 1}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.86rem' }}>
                          {item.name}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                          {item.parentGrp || '—'}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                          {item.mfgData || '—'}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: '#a78bfa', fontSize: '0.88rem' }}>
                          {fmtQty(item.openingStock)}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 800, color: 'var(--accent-primary)', fontSize: '0.9rem' }}>
                          {fmtQty(item.closingStock ?? (Number(item.openingStock || 0) + Number(item.totalIn || 0) - Number(item.totalOut || 0)))}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                          <button
                            onClick={() => handleOpenItemRegister(item)}
                            className="btn btn-primary"
                            style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', gap: '0.35rem' }}
                          >
                            <FileText size={14} /> Open Register
                          </button>
                        </td>
                      </tr>
                    ))}

                    {filteredItems.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
                          No items found matching criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── TAB 2: CATEGORY WISE REGISTER DATA ──────────────────────────── */}
      {activeTab === 'categorywise' && (
        <>
          {/* Search Control Bar */}
          <div className="content-card no-print" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.25rem', background: 'var(--glass-bg-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 260, maxWidth: 420 }}>
                <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search category group name..."
                  value={categorySearch}
                  onChange={e => setCategorySearch(e.target.value)}
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '0.6rem 0.6rem 0.6rem 2.3rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem', color: 'var(--text-primary)',
                    fontSize: '0.84rem', outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.6rem' }}>
                <button onClick={handleExportCategoryCSV} className="btn btn-secondary" style={{ padding: '0.55rem 0.85rem', fontSize: '0.8rem', gap: '0.4rem' }}>
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>
          </div>

          {/* Category Summary Table */}
          <div className="content-card">
            <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Tag size={18} color="var(--accent-primary)" />
                <span style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--text-primary)' }}>
                  Category Wise Government Register Summary
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '0.15rem 0.5rem', borderRadius: '0.3rem', border: '1px solid var(--glass-border)' }}>
                  {categorySummaryList.length} Categories
                </span>
              </div>
            </div>

            <div className="table-responsive">
              <table className="page-table">
                <thead>
                  <tr>
                    {['Sr No', 'Category Group Name', 'Total Items Count', 'Total Master Opening Stock', 'Action'].map((h, i) => (
                      <th key={h} style={{
                        padding: '0.75rem 1rem',
                        borderBottom: '1px solid var(--glass-border)',
                        color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700,
                        textTransform: 'uppercase', letterSpacing: '0.06em',
                        textAlign: i === 0 ? 'center' : (i === 3 ? 'right' : (i === 4 ? 'center' : 'left')),
                        background: 'var(--bg-secondary)', position: 'sticky', top: 0, zIndex: 1
                      }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {categorySummaryList.map((cat, idx) => (
                    <tr
                      key={cat.categoryName}
                      style={{ borderBottom: '1px solid var(--glass-border-subtle)', transition: 'background 0.15s ease' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--glass-bg-subtle)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.84rem', fontWeight: 600, textAlign: 'center' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.9rem' }}>
                        {cat.categoryName}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                        <span style={{ background: 'var(--bg-secondary)', padding: '0.2rem 0.6rem', borderRadius: '0.35rem', border: '1px solid var(--glass-border)', fontWeight: 600 }}>
                          {cat.totalItems} Items
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.9rem' }}>
                        {fmtQty(cat.totalOpeningStock)}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                        <button
                          onClick={() => setActiveCategoryModal(cat)}
                          className="btn btn-secondary"
                          style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', gap: '0.35rem' }}
                        >
                          <Layers size={14} /> View Category Items ({cat.totalItems})
                        </button>
                      </td>
                    </tr>
                  ))}

                  {categorySummaryList.length === 0 && (
                    <tr>
                      <td colSpan={4} style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
                        No category groups found matching criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ── TAB 3: GOVERNMENT FORMAT REGISTER ───────────────────────────── */}
      {activeTab === 'govtformat' && (
        <div className="printable-area">
          {/* Controls: Category Selector & Date Range */}
          <div className="content-card no-print" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.25rem', background: 'var(--glass-bg-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              
              {/* Category Dropdown & Date Picker */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', flex: 1 }}>
                
                {/* Select Category */}
                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4, display: 'block' }}>
                    Select Category Group
                  </label>
                  <select
                    value={govtCategory}
                    onChange={e => setGovtCategory(e.target.value)}
                    style={{
                      padding: '0.55rem 0.85rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                      color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none', cursor: 'pointer',
                      fontWeight: 600
                    }}
                  >
                    <option value="ALL">All Categories ({groups.length})</option>
                    {groups.map(grp => (
                      <option key={grp} value={grp}>{grp}</option>
                    ))}
                  </select>
                </div>

                {/* From Date */}
                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4, display: 'block' }}>
                    From Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                    style={{
                      padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                      color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none'
                    }}
                  />
                </div>

                {/* To Date */}
                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4, display: 'block' }}>
                    To Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={e => setEndDate(e.target.value)}
                    style={{
                      padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                      color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none'
                    }}
                  />
                </div>

                {/* Hide Zero Data Items Toggle */}
                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4, display: 'block' }}>
                    Data Visibility Filter
                  </label>
                  <label style={{
                    display: 'flex', alignItems: 'center', gap: '0.55rem', cursor: 'pointer',
                    userSelect: 'none', background: hideZeroItems ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-secondary)',
                    padding: '0.5rem 0.85rem', borderRadius: '0.5rem',
                    border: hideZeroItems ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                    transition: 'all 0.15s ease'
                  }}>
                    <input
                      type="checkbox"
                      checked={hideZeroItems}
                      onChange={e => setHideZeroItems(e.target.checked)}
                      style={{ accentColor: 'var(--accent-primary)', width: 16, height: 16, cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: '0.82rem', fontWeight: 600, color: hideZeroItems ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                      Hide Zero Data Items
                    </span>
                  </label>
                </div>

                {/* Reset Filters */}
                {(govtCategory !== 'ALL' || startDate || endDate || hideZeroItems) && (
                  <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <button
                      onClick={() => { setGovtCategory('ALL'); setStartDate(''); setEndDate(''); setHideZeroItems(false); }}
                      className="btn btn-secondary"
                      style={{ padding: '0.55rem 0.75rem', fontSize: '0.8rem', gap: '0.4rem', color: 'var(--accent-danger)' }}
                    >
                      <RotateCcw size={14} /> Reset
                    </button>
                  </div>
                )}

              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  onClick={() => { setShowWhatsAppModal(true); fetchSchedules(); setWaMessageStatus(null); }}
                  className="btn btn-secondary"
                  style={{ padding: '0.55rem 0.85rem', fontSize: '0.8rem', gap: '0.4rem', color: '#22c55e', borderColor: 'rgba(34, 197, 94, 0.4)' }}
                >
                  <Share2 size={14} /> WhatsApp Share & Schedule
                </button>
                <button onClick={handleExportGovtFormatCSV} className="btn btn-secondary" style={{ padding: '0.55rem 0.85rem', fontSize: '0.8rem', gap: '0.4rem' }}>
                  <Download size={14} /> Export CSV
                </button>
                <button onClick={handleDownloadPDF} disabled={pdfGenerating} className="btn btn-secondary" style={{ padding: '0.55rem 0.85rem', fontSize: '0.8rem', gap: '0.4rem', color: '#a78bfa' }}>
                  <FileText size={14} /> {pdfGenerating ? 'Generating PDF...' : 'Download PDF'}
                </button>
                <button onClick={handlePrint} className="btn btn-primary" style={{ padding: '0.55rem 0.85rem', fontSize: '0.8rem', gap: '0.4rem' }}>
                  <Printer size={14} /> Print Report (A4)
                </button>
              </div>

            </div>
          </div>

          {/* Loading Indicator */}
          {govtLoading && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--text-secondary)', padding: '4rem' }}>
              <div className="loader" style={{ width: 28, height: 28 }} />
              <span style={{ fontSize: '0.92rem' }}>Generating government statutory format report…</span>
            </div>
          )}

          {/* Statutory Government Format Report Container */}
          {!govtLoading && govtReportData && (
            <div className="content-card" style={{ padding: '1.5rem' }}>
              
              {/* ── SHOP DETAILS HEADER BANNER – MULTI-LAYOUT ───────────────── */}
              {(() => {
                const sd = shopDetails || {};
                const layout = sd.reportHeaderLayout || 'centered';
                const accent = sd.reportHeaderAccentColor || '#1a56db';
                const name = sd.reportHeaderTitle || sd.shopName || 'SHUBHAM KRUSHI KENDRA';
                const tagline = sd.reportHeaderTagline || '';
                const showLogo = sd.reportHeaderShowLogo !== false;
                const showAddr = sd.reportHeaderShowAddress !== false;
                const showPhone = sd.reportHeaderShowPhone !== false;
                const showGstin = sd.reportHeaderShowGstin !== false;
                const showEmail = sd.reportHeaderShowEmail !== false;
                const showLic = sd.reportHeaderShowLicences !== false;
                const customNote = sd.reportHeaderCustomNote || '';
                const customFields = sd.reportHeaderCustomFields || [];

                const activeInd = activeCompanyIndustry || sd.activeIndustryCode || 'AGRI';
                let resolvedLics = [];

                let indLics = sd.industryLicenses;
                if (typeof indLics === 'string') {
                  try { indLics = JSON.parse(indLics); } catch (_) { indLics = null; }
                }

                if (indLics) {
                  const activeObj = indLics[activeInd];
                  if (activeObj) {
                    if (Array.isArray(activeObj.licenses)) {
                      activeObj.licenses.forEach(l => {
                        if (l.show !== false && l.value && String(l.value).trim()) {
                          resolvedLics.push(`${(l.shortLabel || l.label || '').toUpperCase()}: ${l.value}`);
                        }
                      });
                    } else if (Array.isArray(activeObj)) {
                      activeObj.forEach(l => {
                        if (l.show !== false && l.value && String(l.value).trim()) {
                          resolvedLics.push(`${(l.shortLabel || l.label || l.id || '').toUpperCase()}: ${l.value}`);
                        }
                      });
                    } else if (typeof activeObj === 'object') {
                      Object.entries(activeObj).forEach(([k, val]) => {
                        if (k !== 'label' && val && typeof val === 'string' && val.trim()) {
                          const formatted = k.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()).trim();
                          resolvedLics.push(`${formatted.toUpperCase()}: ${val.trim()}`);
                        }
                      });
                    }
                  }

                  const customList = Array.isArray(indLics.customLicenses) 
                    ? indLics.customLicenses 
                    : (Array.isArray(indLics.CUSTOM) ? indLics.CUSTOM : []);

                  if (customList.length > 0) {
                    customList.forEach(cl => {
                      if ((!cl.industryCode || cl.industryCode === activeInd) && cl.show !== false && cl.value && String(cl.value).trim()) {
                        resolvedLics.push(`${(cl.shortLabel || cl.label || 'LICENCE').toUpperCase()}: ${cl.value}`);
                      }
                    });
                  }
                }

                // Fallback to legacy agricultural fields ONLY if active industry is AGRI
                if (resolvedLics.length === 0 && activeInd === 'AGRI') {
                  resolvedLics = [
                    sd.reportHeaderShowInsecticide !== false && sd.insecticideLicence && `INSECTICIDE LIC: ${sd.insecticideLicence}`,
                    sd.reportHeaderShowSeed !== false && sd.seedLicence && `SEED LIC: ${sd.seedLicence}`,
                    sd.reportHeaderShowFertilizer !== false && sd.fertilizerLicence && `FERTILIZER LIC: ${sd.fertilizerLicence}`,
                    sd.reportHeaderShowWholesaleFert !== false && sd.wholesaleFertilizerLicence && `WHOLESALE FERT LIC: ${sd.wholesaleFertilizerLicence}`,
                    sd.reportHeaderShowMfmsRetail !== false && sd.mfmsIdRetail && `mFMS RETAIL ID: ${sd.mfmsIdRetail}`,
                    sd.reportHeaderShowMfmsWholesale !== false && sd.mfmsIdWholesale && `mFMS WHOLESALE ID: ${sd.mfmsIdWholesale}`,
                  ].filter(Boolean);
                } else if (resolvedLics.length === 0 && activeInd && activeInd !== 'AGRI') {
                  const prof = allProfiles?.[activeInd];
                  if (prof && Array.isArray(prof.defaultLicenses)) {
                    prof.defaultLicenses.forEach(def => {
                      if (def.show !== false && def.defaultValue) {
                        resolvedLics.push(`${(def.shortLabel || def.label || '').toUpperCase()}: ${def.defaultValue}`);
                      }
                    });
                  }
                }

                const licences = resolvedLics;

                const bannerBase = {
                  border: `2px solid ${accent}55`,
                  borderRadius: '0.85rem',
                  padding: '1.1rem 1.35rem',
                  marginBottom: '1.25rem',
                  background: `linear-gradient(135deg, ${accent}08 0%, #ffffff05 100%)`,
                  boxShadow: `0 4px 18px ${accent}18`,
                  position: 'relative',
                  overflow: 'hidden',
                };

                /* accent stripe */
                const stripe = (<div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: `linear-gradient(90deg, ${accent} 0%, ${accent}88 100%)` }} />);

                /* shared sub-components */
                const licenceBlock = showLic && licences.length > 0 ? (
                  <div style={{ marginTop: '0.6rem', paddingTop: '0.5rem', borderTop: `1px dashed ${accent}40`, display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.9rem', fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {licences.map((l, i) => <span key={i}>{l}</span>)}
                  </div>
                ) : null;
                const customFieldBlock = customFields.filter(f => f.value).length > 0 ? (
                  <div style={{ marginTop: '0.4rem', display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.9rem', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    {customFields.filter(f => f.value).map(f => <span key={f.id}><strong>{f.label}:</strong> {f.value}</span>)}
                  </div>
                ) : null;
                const fmtDate = (d) => {
                  if (!d) return '';
                  const dt = new Date(d);
                  return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
                };
                const dateText = `${startDate ? fmtDate(startDate) : '01-Apr-2025'} TO ${endDate ? fmtDate(endDate) : fmtDate(new Date())}`;
                const noteRow = customNote ? <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.3rem', fontStyle: 'italic', textAlign: 'center' }}>{customNote}</div> : null;

                /* ── Centred Layout ── */
                if (layout === 'centered') return (
                  <div className="shop-details-banner" style={{ ...bannerBase, textAlign: 'center' }}>
                    {stripe}
                    {showLogo && sd.shopLogoUrl && <img src={sd.shopLogoUrl} alt="Logo" style={{ height: 60, objectFit: 'contain', display: 'block', margin: '0 auto 6px' }} />}
                    <h1 style={{ margin: '0 0 0.1rem 0', fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: `2px solid ${accent}`, paddingBottom: '0.3rem', display: 'inline-block' }}>{name}</h1>
                    {tagline && <div style={{ fontSize: '0.8rem', color: accent, fontWeight: 700, marginBottom: '0.3rem', marginTop: '0.15rem' }}>{tagline}</div>}
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '1.1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', flexWrap: 'wrap', marginTop: '0.3rem' }}>
                      {showAddr && sd.shopAddress && <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><MapPin size={13} color={accent} />{sd.shopAddress}</span>}
                      {showPhone && <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><Phone size={13} color="#22c55e" /><strong style={{ color: 'var(--text-primary)' }}>{sd.shopPhone || '7020954451'}</strong></span>}
                      {showGstin && sd.shopGstin && <span>GSTIN: <strong style={{ color: 'var(--text-primary)' }}>{sd.shopGstin}</strong></span>}
                      {showEmail && sd.shopEmail && <span>✉ <strong style={{ color: 'var(--text-primary)' }}>{sd.shopEmail}</strong></span>}
                    </div>
                    {licenceBlock}{customFieldBlock}
                    <div style={{ marginTop: '0.5rem', paddingTop: '0.35rem', borderTop: `1px solid ${accent}30`, fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', textAlign: 'center' }}>
                      DATE: <span style={{ color: accent }}>{dateText}</span>
                    </div>
                    {noteRow}
                  </div>
                );

                /* ── Logo-Left Layout ── */
                if (layout === 'left-logo') return (
                  <div className="shop-details-banner" style={{ ...bannerBase }}>
                    {stripe}
                    <div style={{ display: 'flex', gap: '1.1rem', alignItems: 'flex-start' }}>
                      {showLogo && (
                        <div style={{
                          width: 68, height: 68, borderRadius: '0.75rem', flexShrink: 0, marginTop: 2,
                          background: `${accent}18`, border: `1px solid ${accent}40`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden'
                        }}>
                          {sd.shopLogoUrl
                            ? <img src={sd.shopLogoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                            : <Building2 size={32} color={accent} />}
                        </div>
                      )}
                      <div style={{ flex: 1, borderLeft: `4px solid ${accent}`, paddingLeft: '0.9rem' }}>
                        <h1 style={{ margin: '0 0 0.1rem 0', fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{name}</h1>
                        {tagline && <div style={{ fontSize: '0.78rem', color: accent, fontWeight: 700, marginBottom: '0.3rem' }}>{tagline}</div>}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                          {showAddr && sd.shopAddress && <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><MapPin size={12} color={accent} />{sd.shopAddress}</span>}
                          {showPhone && <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><Phone size={12} color="#22c55e" /><strong style={{ color: 'var(--text-primary)' }}>{sd.shopPhone || '7020954451'}</strong></span>}
                          {showGstin && sd.shopGstin && <span>GSTIN: <strong style={{ color: 'var(--text-primary)' }}>{sd.shopGstin}</strong></span>}
                          {showEmail && sd.shopEmail && <span>✉ {sd.shopEmail}</span>}
                        </div>
                        {licenceBlock}{customFieldBlock}
                        <div style={{ marginTop: '0.5rem', paddingTop: '0.35rem', borderTop: `1px solid ${accent}30`, fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', textAlign: 'left' }}>
                          DATE: <span style={{ color: accent }}>{dateText}</span>
                        </div>
                        {customNote && <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontStyle: 'italic', marginTop: '0.25rem' }}>{customNote}</div>}
                      </div>
                    </div>
                  </div>
                );

                /* ── COMPACT ── */
                if (layout === 'compact') return (
                  <div className="shop-details-banner" style={bannerBase}>
                    {stripe}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', borderBottom: `2px solid ${accent}40`, paddingBottom: '0.5rem', marginBottom: '0.5rem' }}>
                      <div>
                        <h1 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{name}</h1>
                        {tagline && <div style={{ fontSize: '0.72rem', color: accent, fontWeight: 700 }}>{tagline}</div>}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'right' }}>
                        {showPhone && <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'flex-end' }}><Phone size={12} color="#22c55e" />{sd.shopPhone || '7020954451'}</div>}
                        {showGstin && sd.shopGstin && <div>GSTIN: <strong style={{ color: 'var(--text-primary)' }}>{sd.shopGstin}</strong></div>}
                        <div style={{ fontSize: '0.72rem', color: accent, fontWeight: 700 }}>DATE: {startDate ? fmtDate(startDate) : '01-Apr-2025'} – {endDate ? fmtDate(endDate) : fmtDate(new Date())}</div>
                      </div>
                    </div>
                    {showAddr && sd.shopAddress && <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}><MapPin size={12} color={accent} />{sd.shopAddress}</div>}
                    {licenceBlock}{customFieldBlock}{noteRow}
                  </div>
                );

                /* ── BOXED ── */
                if (layout === 'boxed') return (
                  <div className="shop-details-banner" style={{ ...bannerBase, border: `2px solid ${accent}`, textAlign: 'center' }}>
                    {stripe}
                    {showLogo && sd.shopLogoUrl && <img src={sd.shopLogoUrl} alt="Logo" style={{ height: 56, objectFit: 'contain', display: 'block', margin: '0 auto 8px' }} />}
                    <h1 style={{ margin: '0 0 0.15rem 0', fontSize: '1.3rem', fontWeight: 900, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{name}</h1>
                    {tagline && <div style={{ fontSize: '0.8rem', color: accent, fontWeight: 700, marginBottom: '0.4rem' }}>{tagline}</div>}
                    <div style={{ height: 2, background: accent, margin: '0.5rem 0', opacity: 0.5 }} />
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '1.1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                      {showAddr && sd.shopAddress && <span>📍 {sd.shopAddress}</span>}
                      {showPhone && <span>📞 <strong style={{ color: 'var(--text-primary)' }}>{sd.shopPhone || '7020954451'}</strong></span>}
                      {showGstin && sd.shopGstin && <span>GSTIN: <strong style={{ color: 'var(--text-primary)' }}>{sd.shopGstin}</strong></span>}
                      {showEmail && sd.shopEmail && <span>✉ {sd.shopEmail}</span>}
                    </div>
                    {licenceBlock}{customFieldBlock}
                    <div style={{ marginTop: '0.5rem', paddingTop: '0.35rem', borderTop: `1px solid ${accent}30`, fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', textAlign: 'center' }}>
                      DATE: <span style={{ color: accent }}>{dateText}</span>
                    </div>
                    {noteRow}
                  </div>
                );

                /* ── BANNER ── */
                if (layout === 'banner') return (
                  <div className="shop-details-banner" style={{ ...bannerBase, background: `linear-gradient(135deg, ${accent}20 0%, ${accent}08 100%)` }}>
                    {stripe}
                    <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <div style={{ width: 56, height: 56, borderRadius: '50%', background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden', boxShadow: `0 4px 12px ${accent}50` }}>
                        {sd.shopLogoUrl ? <img src={sd.shopLogoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Building2 size={26} color="#fff" />}
                      </div>
                      <div>
                        <h1 style={{ margin: '0 0 0.05rem 0', fontSize: '1.3rem', fontWeight: 900, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{name}</h1>
                        {tagline && <div style={{ fontSize: '0.8rem', color: accent, fontWeight: 700 }}>{tagline}</div>}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      {showAddr && sd.shopAddress && <span>📍 {sd.shopAddress}</span>}
                      {showPhone && <span>📞 <strong style={{ color: 'var(--text-primary)' }}>{sd.shopPhone || '7020954451'}</strong></span>}
                      {showGstin && sd.shopGstin && <span>GSTIN: <strong style={{ color: 'var(--text-primary)' }}>{sd.shopGstin}</strong></span>}
                      {showEmail && sd.shopEmail && <span>✉ {sd.shopEmail}</span>}
                    </div>
                    {licenceBlock}{customFieldBlock}
                    <div style={{ marginTop: '0.5rem', paddingTop: '0.35rem', borderTop: `1px solid ${accent}30`, fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', textAlign: 'left' }}>
                      DATE: <span style={{ color: accent }}>{dateText}</span>
                    </div>
                    {noteRow}
                  </div>
                );

                /* ── MINIMAL (WITH LOGO) ── */
                if (layout === 'minimal-logo' || layout === 'minimal') return (
                  <div className="shop-details-banner" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '0.65rem', padding: '0.85rem 1.15rem', marginBottom: '1.1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1.5px solid ${accent}`, paddingBottom: '0.55rem', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                        {showLogo && sd.shopLogoUrl && (
                          <img src={sd.shopLogoUrl} alt="Logo" style={{ height: 40, width: 40, objectFit: 'contain', borderRadius: '0.35rem' }} />
                        )}
                        <div>
                          <h1 style={{ margin: '0 0 0.1rem 0', fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>{name}</h1>
                          {tagline && <div style={{ fontSize: '0.76rem', color: accent, fontWeight: 600 }}>{tagline}</div>}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {showGstin && sd.shopGstin && <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>GSTIN: <span style={{ fontFamily: 'monospace' }}>{sd.shopGstin}</span></div>}
                        {showPhone && <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'flex-end', fontWeight: 600 }}><Phone size={12} color="#22c55e" />{sd.shopPhone || '7020954451'}</div>}
                        <div style={{ fontSize: '0.75rem', color: accent, fontWeight: 700, marginTop: '0.15rem' }}>DATE: {dateText}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {showAddr && sd.shopAddress && <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><MapPin size={12} color={accent} />{sd.shopAddress}</span>}
                      {showEmail && sd.shopEmail && <span>✉ {sd.shopEmail}</span>}
                    </div>
                    {licenceBlock}{customFieldBlock}{noteRow}
                  </div>
                );

                /* ── MINIMAL (WITHOUT LOGO / PURE TEXT) ── */
                if (layout === 'minimal-text') return (
                  <div className="shop-details-banner" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '0.65rem', padding: '0.85rem 1.15rem', marginBottom: '1.1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: `1.5px solid ${accent}`, paddingBottom: '0.55rem', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <div>
                        <h1 style={{ margin: '0 0 0.1rem 0', fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.02em' }}>{name}</h1>
                        {tagline && <div style={{ fontSize: '0.76rem', color: accent, fontWeight: 600 }}>{tagline}</div>}
                      </div>
                      <div style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {showGstin && sd.shopGstin && <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>GSTIN: <span style={{ fontFamily: 'monospace' }}>{sd.shopGstin}</span></div>}
                        {showPhone && <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'flex-end', fontWeight: 600 }}><Phone size={12} color="#22c55e" />{sd.shopPhone || '7020954451'}</div>}
                        <div style={{ fontSize: '0.75rem', color: accent, fontWeight: 700, marginTop: '0.15rem' }}>DATE: {dateText}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {showAddr && sd.shopAddress && <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><MapPin size={12} color={accent} />{sd.shopAddress}</span>}
                      {showEmail && sd.shopEmail && <span>✉ {sd.shopEmail}</span>}
                    </div>
                    {licenceBlock}{customFieldBlock}{noteRow}
                  </div>
                );

                /* ── TWO COLUMN (default/fallback) ── */
                return (
                  <div className="shop-details-banner" style={bannerBase}>
                    {stripe}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1rem', alignItems: 'start', borderBottom: `2px solid ${accent}40`, paddingBottom: '0.6rem', marginBottom: '0.5rem' }}>
                      <div>
                        {showLogo && sd.shopLogoUrl && <img src={sd.shopLogoUrl} alt="Logo" style={{ height: 40, objectFit: 'contain', marginBottom: 4 }} />}
                        <h1 style={{ margin: '0 0 0.05rem 0', fontSize: '1.2rem', fontWeight: 900, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{name}</h1>
                        {tagline && <div style={{ fontSize: '0.78rem', color: accent, fontWeight: 700, marginBottom: '0.25rem' }}>{tagline}</div>}
                        {showAddr && sd.shopAddress && <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}><MapPin size={12} color={accent} />{sd.shopAddress}</div>}
                      </div>
                      <div style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        {showPhone && <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'flex-end', fontWeight: 700, color: 'var(--text-primary)' }}><Phone size={13} color="#22c55e" />{sd.shopPhone || '7020954451'}</div>}
                        {showGstin && sd.shopGstin && <div>GSTIN: <strong style={{ color: 'var(--text-primary)' }}>{sd.shopGstin}</strong></div>}
                        {showEmail && sd.shopEmail && <div>✉ {sd.shopEmail}</div>}
                        <div style={{ fontSize: '0.78rem', color: accent, fontWeight: 700, marginTop: '0.25rem' }}>DATE: {startDate ? fmtDate(startDate) : '01-Apr-2025'} – {endDate ? fmtDate(endDate) : fmtDate(new Date())}</div>
                      </div>
                    </div>
                    {licenceBlock}{customFieldBlock}
                    {customNote && <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontStyle: 'italic', marginTop: '0.3rem' }}>{customNote}</div>}
                  </div>
                );
              })()}

              {/* Report Data Table with Full Borders & Multi-page Carry Forward */}
              <div className="table-responsive">
                <table className="page-table" style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid var(--glass-border)' }}>
                  <thead>
                    <tr>
                      <th style={{ padding: '0.8rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--text-tertiary)', fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', textAlign: 'center', width: 55, background: 'var(--bg-secondary)' }}>
                        SR NO
                      </th>
                      <th style={{ padding: '0.8rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--text-tertiary)', fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', textAlign: 'left', background: 'var(--bg-secondary)' }}>
                        ITEM NAME
                      </th>
                      <th style={{ padding: '0.8rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--text-tertiary)', fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', textAlign: 'left', background: 'var(--bg-secondary)' }}>
                        MANUFACTURER
                      </th>
                      <th style={{ padding: '0.8rem 0.8rem', border: '1px solid var(--glass-border)', color: '#a78bfa', fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', textAlign: 'right', background: 'var(--bg-secondary)' }}>
                        OPENING BALANCE
                      </th>
                      <th style={{ padding: '0.8rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--accent-success)', fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', textAlign: 'right', background: 'var(--bg-secondary)' }}>
                        PURCHASE
                      </th>
                      <th style={{ padding: '0.8rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--accent-danger)', fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', textAlign: 'right', background: 'var(--bg-secondary)' }}>
                        SALE
                      </th>
                      <th style={{ padding: '0.8rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--accent-primary)', fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', textAlign: 'right', background: 'var(--bg-secondary)' }}>
                        CLOSING
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredGovtRows.map((row, idx) => (
                      <tr
                        key={row.itemCode}
                        style={{
                          borderBottom: '1px solid var(--glass-border)',
                          background: idx % 2 === 0 ? 'transparent' : 'var(--glass-bg-subtle)'
                        }}
                      >
                        {/* Sr No */}
                        <td style={{ padding: '0.7rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--text-tertiary)', fontSize: '0.82rem', fontWeight: 600, textAlign: 'center' }}>
                          {row.srNo}
                        </td>

                        {/* Item Name */}
                        <td style={{ padding: '0.7rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.88rem' }}>
                          {row.itemName}
                        </td>

                        {/* Manufacturer */}
                        <td style={{ padding: '0.7rem 0.8rem', border: '1px solid var(--glass-border)', color: 'var(--text-secondary)', fontSize: '0.84rem', fontWeight: 500 }}>
                          {row.mfg || '—'}
                        </td>

                        {/* Opening Balance */}
                        <td style={{ padding: '0.7rem 0.8rem', border: '1px solid var(--glass-border)', textAlign: 'right', fontSize: '0.88rem', fontWeight: 600, color: '#a78bfa' }}>
                          {fmtQty(row.openingBalance)}
                        </td>

                        {/* Purchase Qty */}
                        <td style={{ padding: '0.7rem 0.8rem', border: '1px solid var(--glass-border)', textAlign: 'right', fontSize: '0.88rem', fontWeight: 600, color: row.purchaseQty > 0 ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                          {row.purchaseQty > 0 ? `+${fmtQty(row.purchaseQty)}` : '—'}
                        </td>

                        {/* Sale Qty */}
                        <td style={{ padding: '0.7rem 0.8rem', border: '1px solid var(--glass-border)', textAlign: 'right', fontSize: '0.88rem', fontWeight: 600, color: row.saleQty > 0 ? 'var(--accent-danger)' : 'var(--text-tertiary)' }}>
                          {row.saleQty > 0 ? `-${fmtQty(row.saleQty)}` : '—'}
                        </td>

                        {/* Closing Bal */}
                        <td style={{ padding: '0.7rem 0.8rem', border: '1px solid var(--glass-border)', textAlign: 'right', fontSize: '0.92rem', fontWeight: 800, color: 'var(--accent-primary)' }}>
                          {fmtQty(row.closingBal)}
                        </td>
                      </tr>
                    ))}

                    {filteredGovtRows.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.9rem', border: '1px solid var(--glass-border)' }}>
                          No statutory items recorded for selected category, date range and filters.
                        </td>
                      </tr>
                    )}
                  </tbody>

                  {/* ── TOTAL AT END OF REPORT FOOTER ── */}
                  {govtReportData.totals && filteredGovtRows.length > 0 && (
                    <tfoot>
                      <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)' }}>
                        <td colSpan={3} style={{ padding: '0.85rem 1rem', border: '2px solid var(--glass-border)', fontWeight: 900, fontSize: '0.92rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          TOTAL REPORT SUMMARY
                        </td>
                        <td style={{ padding: '0.85rem 1rem', border: '2px solid var(--glass-border)', textAlign: 'right', fontWeight: 900, fontSize: '0.95rem', color: '#a78bfa' }}>
                          {fmtQty(govtReportData.totals.totalOpening)}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', border: '2px solid var(--glass-border)', textAlign: 'right', fontWeight: 900, fontSize: '0.95rem', color: 'var(--accent-success)' }}>
                          +{fmtQty(govtReportData.totals.totalPurchase)}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', border: '2px solid var(--glass-border)', textAlign: 'right', fontWeight: 900, fontSize: '0.95rem', color: 'var(--accent-danger)' }}>
                          -{fmtQty(govtReportData.totals.totalSale)}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', border: '2px solid var(--glass-border)', textAlign: 'right', fontWeight: 900, fontSize: '1rem', color: 'var(--accent-primary)' }}>
                          {fmtQty(govtReportData.totals.totalClosing)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

            </div>
          )}
        </div>
      )}

      {/* ── ITEM WISE REGISTER MODAL / POPUP MODULE ───────────────────────── */}
      {activeItemModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1100, padding: '1.5rem'
        }}>
          <div className="animate-fade-in" style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
            borderRadius: '1rem', width: '100%', maxWidth: '980px', maxHeight: '90vh',
            display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.8)',
            overflow: 'hidden'
          }}>
            
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)',
              background: 'var(--glass-bg-subtle)', display: 'flex',
              justify: 'space-between', alignItems: 'center'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-primary)', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Landmark size={15} /> Official Government Register
                </div>
                <h2 style={{ margin: '0.2rem 0 0 0', fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  Item Name: <span style={{ color: 'var(--accent-primary)' }}>{activeItemModal.name}</span>
                </h2>
                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.3rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {activeItemModal.parentGrp && <span>Group: <strong>{activeItemModal.parentGrp}</strong></span>}
                  {activeItemModal.mfgData && <span>Mfg: <strong>{activeItemModal.mfgData}</strong></span>}
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <button onClick={handleExportItemCSV} className="btn btn-secondary" style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem', gap: '0.35rem' }}>
                  <Download size={14} /> Export CSV
                </button>
                <button onClick={handlePrint} className="btn btn-secondary" style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem', gap: '0.35rem' }}>
                  <Printer size={14} /> Print
                </button>
                <button
                  onClick={() => { setActiveItemModal(null); setLedgerData(null); }}
                  style={{
                    background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem', width: 34, height: 34, display: 'flex',
                    alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1 }}>
              {modalLoading && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--text-secondary)', padding: '3rem' }}>
                  <div className="loader" style={{ width: 28, height: 28 }} />
                  <span style={{ fontSize: '0.9rem' }}>Building government stock register…</span>
                </div>
              )}

              {!modalLoading && (
                <div className="table-responsive" style={{ borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                  <table className="page-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-primary)' }}>
                        <th style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-tertiary)', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', textAlign: 'left' }}>
                          Date
                        </th>
                        <th style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--glass-border)', color: '#a78bfa', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', textAlign: 'right' }}>
                          Opening Stock
                        </th>
                        <th style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--glass-border)', color: 'var(--accent-success)', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', textAlign: 'right' }}>
                          Purchase (Qty In)
                        </th>
                        <th style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--glass-border)', color: 'var(--accent-danger)', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', textAlign: 'right' }}>
                          Sale (Qty Out)
                        </th>
                        <th style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--glass-border)', color: 'var(--accent-primary)', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', textAlign: 'right' }}>
                          Closing Stock
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {registerRows.map((row, idx) => (
                        <tr
                          key={row.id}
                          style={{
                            borderBottom: '1px solid var(--glass-border-subtle)',
                            background: row.isOpening ? 'rgba(139, 92, 246, 0.08)' : (idx % 2 === 0 ? 'transparent' : 'var(--glass-bg-subtle)')
                          }}
                        >
                          <td style={{ padding: '0.7rem 1rem', fontSize: '0.84rem', color: 'var(--text-secondary)', fontWeight: row.isOpening ? 700 : 400 }}>
                            {fmtDate(row.date)}
                          </td>
                          <td style={{ padding: '0.7rem 1rem', textAlign: 'right', fontSize: '0.86rem', fontWeight: 600, color: '#a78bfa' }}>
                            {fmtQty(row.openingStock)}
                          </td>
                          <td style={{ padding: '0.7rem 1rem', textAlign: 'right', fontSize: '0.86rem', fontWeight: 600, color: row.purchase > 0 ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                            {row.purchase > 0 ? `+${fmtQty(row.purchase)}` : '—'}
                          </td>
                          <td style={{ padding: '0.7rem 1rem', textAlign: 'right', fontSize: '0.86rem', fontWeight: 600, color: row.sale > 0 ? 'var(--accent-danger)' : 'var(--text-tertiary)' }}>
                            {row.sale > 0 ? `-${fmtQty(row.sale)}` : '—'}
                          </td>
                          <td style={{ padding: '0.7rem 1rem', textAlign: 'right', fontSize: '0.9rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                            {fmtQty(row.closingStock)}
                          </td>
                        </tr>
                      ))}

                      {registerRows.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.88rem' }}>
                            No register entries recorded for this item.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer Summary */}
            {ledgerData?.kpis && (
              <div style={{
                padding: '1rem 1.5rem', borderTop: '1px solid var(--glass-border)',
                background: 'var(--glass-bg-subtle)', display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', textAlign: 'center'
              }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Initial Opening</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#a78bfa', marginTop: 2 }}>{fmtQty(ledgerData.kpis.openingStock)}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Total Purchase In</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-success)', marginTop: 2 }}>+{fmtQty(ledgerData.kpis.totalIn)}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Total Sale Out</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-danger)', marginTop: 2 }}>-{fmtQty(ledgerData.kpis.totalOut)}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Net Closing Balance</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-primary)', marginTop: 2 }}>{fmtQty(ledgerData.kpis.currentBalance)}</div>
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* ── CATEGORY ITEMS BREAKDOWN MODAL ────────────────────────────────── */}
      {activeCategoryModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1100, padding: '1.5rem'
        }}>
          <div className="animate-fade-in" style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
            borderRadius: '1rem', width: '100%', maxWidth: '880px', maxHeight: '85vh',
            display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.8)',
            overflow: 'hidden'
          }}>
            
            {/* Header */}
            <div style={{
              padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)',
              background: 'var(--glass-bg-subtle)', display: 'flex',
              justify: 'space-between', alignItems: 'center'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-primary)', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Tag size={15} /> Category Group Register
                </div>
                <h2 style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Category: <span style={{ color: 'var(--accent-primary)' }}>{activeCategoryModal.categoryName}</span>
                </h2>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                  Total Items: <strong>{activeCategoryModal.totalItems}</strong> | Total Master Opening Stock: <strong>{fmtQty(activeCategoryModal.totalOpeningStock)}</strong>
                </div>
              </div>

              <button
                onClick={() => setActiveCategoryModal(null)}
                style={{
                  background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)',
                  borderRadius: '0.5rem', width: 34, height: 34, display: 'flex',
                  alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body Table */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1 }}>
              <div className="table-responsive">
                <table className="page-table">
                  <thead>
                    <tr>
                      {['Sr No', 'Item Name', 'Manufacturer', 'Opening Stock', 'Action'].map((h, i) => (
                        <th key={h} style={{
                          padding: '0.75rem 1rem', borderBottom: '1px solid var(--glass-border)',
                          color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700,
                          textTransform: 'uppercase', textAlign: i === 0 ? 'center' : (i === 3 ? 'right' : (i === 4 ? 'center' : 'left')),
                          background: 'var(--bg-primary)'
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeCategoryModal.items.map((item, idx) => (
                      <tr key={item.itemCode || item.name} style={{ borderBottom: '1px solid var(--glass-border-subtle)' }}>
                        <td style={{ padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.8rem', fontWeight: 600, textAlign: 'center' }}>
                          {idx + 1}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.86rem' }}>
                          {item.name}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                          {item.mfgData || '—'}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                          {fmtQty(item.openingStock)}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                          <button
                            onClick={() => {
                              setActiveCategoryModal(null);
                              handleOpenItemRegister(item);
                            }}
                            className="btn btn-primary"
                            style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem', gap: '0.3rem' }}
                          >
                            <FileText size={13} /> Open Item Register
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ── WHATSAPP SHARE & SCHEDULE MODAL ─────────────────────────────────────── */}
      {showWhatsAppModal && (
        <div className="modal-overlay no-print" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-primary)', border: '1px solid var(--glass-border)',
            borderRadius: '1rem', width: '100%', maxWidth: 580, overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)'
          }}>
            
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem', background: 'var(--bg-secondary)',
              borderBottom: '1px solid var(--glass-border)', display: 'flex',
              justify: 'space-between', alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <div style={{ width: 36, height: 36, borderRadius: '0.5rem', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Share2 size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    WhatsApp Report Sharing & Scheduling
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Send instant report or schedule automated monthly reports to target WhatsApp numbers.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowWhatsAppModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.2rem' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Tabs Header */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--glass-border)', background: 'var(--bg-secondary)' }}>
              <button
                onClick={() => { setWaModalTab('share'); setWaMessageStatus(null); }}
                style={{
                  flex: 1, padding: '0.75rem 1rem', fontSize: '0.85rem', fontWeight: 700,
                  border: 'none', background: waModalTab === 'share' ? 'var(--bg-primary)' : 'transparent',
                  color: waModalTab === 'share' ? '#22c55e' : 'var(--text-secondary)',
                  borderBottom: waModalTab === 'share' ? '2px solid #22c55e' : 'none',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
                }}
              >
                <Send size={15} /> Instant WhatsApp Share
              </button>
              <button
                onClick={() => { setWaModalTab('schedule'); setWaMessageStatus(null); }}
                style={{
                  flex: 1, padding: '0.75rem 1rem', fontSize: '0.85rem', fontWeight: 700,
                  border: 'none', background: waModalTab === 'schedule' ? 'var(--bg-primary)' : 'transparent',
                  color: waModalTab === 'schedule' ? '#22c55e' : 'var(--text-secondary)',
                  borderBottom: waModalTab === 'schedule' ? '2px solid #22c55e' : 'none',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
                }}
              >
                <Clock size={15} /> Schedule Monthly Report
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.5rem', maxHeight: '70vh', overflowY: 'auto' }}>
              
              {/* Feedback Message Alert */}
              {waMessageStatus && (
                <div style={{
                  padding: '0.75rem 1rem', borderRadius: '0.5rem', marginBottom: '1.25rem',
                  fontSize: '0.84rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem',
                  background: waMessageStatus.type === 'success' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  color: waMessageStatus.type === 'success' ? '#22c55e' : 'var(--accent-danger)',
                  border: waMessageStatus.type === 'success' ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
                }}>
                  {waMessageStatus.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                  <span>{waMessageStatus.text}</span>
                </div>
              )}

              {/* ── TAB 1: INSTANT SHARE ────────────────────────────────── */}
              {waModalTab === 'share' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                  
                  <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '0.75rem', border: '1px solid var(--glass-border)' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                      Current Selected Category Report
                    </div>
                    <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {govtCategory === 'ALL' ? 'All Categories' : govtCategory} Stock Register
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                      Period: {startDate ? fmtDate(startDate) : '01-Apr-2025'} to {endDate ? fmtDate(endDate) : fmtDate(new Date())} ({filteredGovtRows.length} Items)
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '0.4rem' }}>
                      Recipient WhatsApp Mobile Number
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ padding: '0.6rem 0.85rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        +91
                      </span>
                      <input
                        type="text"
                        placeholder="e.g. 9876543210"
                        value={waPhone}
                        onChange={e => setWaPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                        style={{
                          flex: 1, padding: '0.6rem 0.85rem', background: 'var(--bg-secondary)',
                          border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                          color: 'var(--text-primary)', fontSize: '0.9rem', outline: 'none', fontWeight: 600
                        }}
                      />
                    </div>
                    <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                      The PDF report will be automatically attached and sent directly to this WhatsApp contact.
                    </p>
                  </div>

                  <button
                    onClick={handleSendWhatsAppInstant}
                    disabled={waSending}
                    className="btn btn-primary"
                    style={{ padding: '0.75rem 1.25rem', fontSize: '0.9rem', background: '#22c55e', color: '#fff', border: 'none', borderRadius: '0.5rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', cursor: 'pointer' }}
                  >
                    <Send size={16} /> {waSending ? 'Sending PDF via WhatsApp...' : 'Send PDF Report Now'}
                  </button>

                </div>
              )}

              {/* ── TAB 2: SCHEDULE MONTHLY REPORT ───────────────────────── */}
              {waModalTab === 'schedule' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  
                  {/* Schedule Creation Form */}
                  <div style={{ background: 'var(--bg-secondary)', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Clock size={16} color="#22c55e" /> Schedule New Monthly Auto-Send Rule
                    </h4>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                      {/* Select Category */}
                      <div>
                        <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 4, display: 'block' }}>
                          Target Category Group
                        </label>
                        <select
                          value={schedCategory}
                          onChange={e => setSchedCategory(e.target.value)}
                          style={{
                            width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-primary)',
                            border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                            color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none', fontWeight: 600
                          }}
                        >
                          <option value="ALL">All Categories ({groups.length})</option>
                          {groups.map(grp => (
                            <option key={grp} value={grp}>{grp}</option>
                          ))}
                        </select>
                      </div>

                      {/* Recipient Phone */}
                      <div>
                        <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 4, display: 'block' }}>
                          Recipient Phone Number
                        </label>
                        <input
                          type="text"
                          placeholder="9876543210"
                          value={schedPhone}
                          onChange={e => setSchedPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                          style={{
                            width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-primary)',
                            border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                            color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none', fontWeight: 600
                          }}
                        />
                      </div>

                      {/* Day of Month */}
                      <div>
                        <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 4, display: 'block' }}>
                          Monthly Execution Day
                        </label>
                        <select
                          value={schedDay}
                          onChange={e => setSchedDay(Number(e.target.value))}
                          style={{
                            width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-primary)',
                            border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                            color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none', fontWeight: 600
                          }}
                        >
                          <option value={1}>1st day of every month</option>
                          <option value={5}>5th day of every month</option>
                          <option value={10}>10th day of every month</option>
                          <option value={15}>15th day of every month</option>
                          <option value={20}>20th day of every month</option>
                          <option value={28}>28th day of every month</option>
                          <option value={30}>30th day of every month</option>
                        </select>
                      </div>

                      {/* Preferred Time */}
                      <div>
                        <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 4, display: 'block' }}>
                          Send Time
                        </label>
                        <input
                          type="time"
                          value={schedTime}
                          onChange={e => setSchedTime(e.target.value)}
                          style={{
                            width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-primary)',
                            border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                            color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none'
                          }}
                        />
                      </div>
                    </div>

                    <button
                      onClick={handleSaveSchedule}
                      disabled={schedSaving}
                      className="btn btn-primary"
                      style={{ padding: '0.6rem 1rem', fontSize: '0.84rem', background: '#22c55e', color: '#fff', border: 'none', borderRadius: '0.5rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', cursor: 'pointer', marginTop: '0.4rem' }}
                    >
                      <Clock size={15} /> {schedSaving ? 'Saving Schedule...' : 'Save Monthly Schedule Rule'}
                    </button>

                  </div>

                  {/* Active Schedules List */}
                  <div>
                    <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Active Scheduled Monthly Rules ({schedulesList.length})
                    </h4>
                    {schedulesList.length === 0 ? (
                      <div style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.82rem', background: 'var(--bg-secondary)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                        No active monthly report schedules found. Add a new rule above.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {schedulesList.map(sch => (
                          <div key={sch.id} style={{
                            padding: '0.75rem 1rem', background: 'var(--bg-secondary)',
                            border: '1px solid var(--glass-border)', borderRadius: '0.5rem',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                          }}>
                            <div>
                              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                                {sch.category} Category → +91 {sch.phone}
                              </div>
                              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                                Day {sch.dayOfMonth} of month at {sch.timeOfDay}
                              </div>
                            </div>
                            <button
                              onClick={() => handleDeleteSchedule(sch.id)}
                              style={{ background: 'rgba(239, 68, 68, 0.15)', border: 'none', color: 'var(--accent-danger)', padding: '0.4rem 0.6rem', borderRadius: '0.4rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', fontWeight: 700 }}
                            >
                              <Trash2 size={13} /> Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              )}

            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default GovernmentReport;

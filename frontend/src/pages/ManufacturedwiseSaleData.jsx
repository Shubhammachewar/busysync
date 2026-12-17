import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  Factory, Building2, Calendar, FileText, Download, Search,
  RefreshCw, Layers, ChevronDown, CheckCircle2,
  MessageSquare, Send, X
} from 'lucide-react';
import jsPDF from 'jspdf';
import { getDocumentBrandingSync, drawJsPdfHeaderBanner, applyJsPdfFooterAndTerms } from '../utils/jsPdfBranding';
import { useLedger } from '../contexts/LedgerContext';
import { useAuth } from '../contexts/AuthContext';

/* ─── System Quantity Formatter ────────────────────────────────────────────── */
const fmtQty = v => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);

/* ─── Sleek DD-MM-YYYY Date Input Component ───────────────────────────────────── */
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
          width: 86,
          padding: '0.2rem 0.4rem',
          background: 'var(--bg-primary)',
          border: '1px solid var(--glass-border)',
          borderRadius: '0.35rem',
          color: 'var(--text-primary)',
          fontSize: '0.74rem',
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
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: '0 0.25rem',
          color: accentColor,
          display: 'flex',
          alignItems: 'center'
        }}
        title="Open date picker"
      >
        <Calendar size={13} />
      </button>
    </div>
  );
};

/* ─── PDF Generator for Manufacturedwise Sales ────────────────────────────── */
const buildPdfDoc = ({ manufacturer, accountGroup, itemGroup = 'ALL', datePeriod, items, rows, totals, company }) => {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const branding = getDocumentBrandingSync('analytics_report', company);
  let y = drawJsPdfHeaderBanner(doc, branding, 'MANUFACTURER SALES REGISTER', `${manufacturer ? `Brand: ${manufacturer}` : 'All Brands'} | Period: ${datePeriod}`);

  // 2. Meta Info Rounded Box (System Standard)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(10, y, pageWidth - 20, 20, 3, 3, 'FD');

  doc.setFillColor(6, 182, 212);
  doc.rect(14, y + 3, 3, 14, 'F');

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`MANUFACTURER-WISE SALES REGISTER: ${(manufacturer || 'All').toUpperCase()}`, 21, y + 8);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Account Group: ${accountGroup}  |  Item Group: ${itemGroup}  |  Period: ${datePeriod}  |  Total Parties: ${rows.length}`, 21, y + 14);

  y += 24;

  // 3. Dynamic Column Fit-to-Page Layout Calculation
  const startX = 10;
  const tableWidth = pageWidth - 20; // 277mm

  const srNoX = 14;
  const partyX = 24;
  const addressX = 74;
  const mobileX = 114;

  const fixedColsWidth = 138; // SrNo (12) + Party (50) + Address (40) + Mobile (26) + Total (28)
  const remainingWidth = Math.max(60, tableWidth - fixedColsWidth);
  const itemCount = Math.max(1, items.length);
  const itemWidth = Math.max(18, remainingWidth / itemCount);
  const _totalNetColX = startX + 110 + (itemCount * itemWidth);

  const itemXs = items.map((_, idx) => startX + 110 + (idx * itemWidth));

  const drawHeaderRow = (currentY) => {
    // Header Background
    doc.setFillColor(15, 23, 42);
    doc.rect(startX, currentY - 4, tableWidth, 9, 'F');

    // Header Top & Bottom Border
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.4);
    doc.rect(startX, currentY - 4, tableWidth, 9, 'S');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);

    doc.text('SR NO', srNoX, currentY + 1, { align: 'center' });
    doc.text('PARTY NAME', partyX, currentY + 1);
    doc.text('ADDRESS', addressX, currentY + 1);
    doc.text('MOBILE', mobileX, currentY + 1);

    items.forEach((item, idx) => {
      const nameStr = (item.name || '').substring(0, 12);
      doc.text(nameStr, itemXs[idx] + itemWidth - 2, currentY + 1, { align: 'right' });
    });

    doc.setTextColor(6, 182, 212);
    doc.text('TOTAL NET SALE', startX + tableWidth - 3, currentY + 1, { align: 'right' });
  };

  drawHeaderRow(y);
  y += 9;

  // 4. Table Body Rows with Grid Borders
  const rowHeight = 7;
  rows.forEach((row, idx) => {
    if (y > pageHeight - 22) {
      doc.addPage();
      y = 15;
      drawHeaderRow(y);
      y += 9;
    }

    // Alternating Row Background
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(startX, y - 4, tableWidth, rowHeight, 'F');
    }

    // Cell Grid Borders
    doc.setDrawColor(226, 232, 240); // #e2e8f0
    doc.setLineWidth(0.2);
    doc.line(startX, y + 3, startX + tableWidth, y + 3); // Horizontal bottom line
    doc.line(startX, y - 4, startX, y + 3); // Outer Left border
    doc.line(startX + tableWidth, y - 4, startX + tableWidth, y + 3); // Outer Right border

    // Vertical cell dividers
    doc.line(20, y - 4, 20, y + 3);
    doc.line(72, y - 4, 72, y + 3);
    doc.line(112, y - 4, 112, y + 3);
    doc.line(138, y - 4, 138, y + 3);
    itemXs.forEach(x => doc.line(x, y - 4, x, y + 3));

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);

    // Sr No
    doc.setTextColor(100, 116, 139);
    doc.text(String(idx + 1), srNoX, y + 1, { align: 'center' });

    // Party Name
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    const partyNameStr = (row.partyName || '—').substring(0, 24);
    doc.text(partyNameStr, partyX, y + 1);

    // Address & Mobile
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text((row.address || '—').substring(0, 18), addressX, y + 1);
    doc.text((row.mobile || '—').substring(0, 13), mobileX, y + 1);

    // Item Quantities
    items.forEach((item, itemIdx) => {
      const q = row.itemQuantities?.[item.itemCode] || 0;
      doc.setTextColor(q > 0 ? 15 : 148, q > 0 ? 23 : 163, q > 0 ? 42 : 184);
      doc.text(fmtQty(q), itemXs[itemIdx] + itemWidth - 2, y + 1, { align: 'right' });
    });

    // Total Net Sale
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(6, 182, 212);
    doc.text(fmtQty(row.totalNetSaleQty || 0), startX + tableWidth - 3, y + 1, { align: 'right' });

    y += rowHeight;
  });

  // 5. Grand Totals Summary Footer
  if (y > pageHeight - 22) {
    doc.addPage();
    y = 15;
  }

  doc.setFillColor(241, 245, 249);
  doc.rect(startX, y - 4, tableWidth, 8, 'F');
  doc.setLineWidth(0.4);
  doc.setDrawColor(148, 163, 184);
  doc.line(startX, y - 4, startX + tableWidth, y - 4);
  doc.line(startX, y + 4, startX + tableWidth, y + 4);
  doc.line(startX, y - 4, startX, y + 4);
  doc.line(startX + tableWidth, y - 4, startX + tableWidth, y + 4);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`GRAND TOTAL NET SALE (${rows.length} PARTIES):`, partyX, y + 1);

  items.forEach((item, itemIdx) => {
    const itemTot = totals.itemTotals?.[item.itemCode] || 0;
    doc.text(fmtQty(itemTot), itemXs[itemIdx] + itemWidth - 2, y + 1, { align: 'right' });
  });

  doc.setTextColor(6, 182, 212);
  doc.setFontSize(8.5);
  doc.text(fmtQty(totals.grandTotalQty || 0), startX + tableWidth - 3, y + 1, { align: 'right' });

  // 6. Universal PDF Footer & Terms (Applied across all pages)
  applyJsPdfFooterAndTerms(doc, branding, y + 4);

  return doc;
};

const generatePdf = (params, company) => {
  const doc = buildPdfDoc({ ...params, company });
  const filename = `Manufacturedwise_Sales_${(params.manufacturer || 'Register').replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
};

/* ─── Main Component ───────────────────────────────────────────────────────── */
const ManufacturedwiseSaleData = () => {
  const { openPartyLedger, openItemLedger } = useLedger();
  const { selectedCompany } = useAuth();

  const [manufacturers, setManufacturers]   = useState([]);
  const [accountGroups, setAccountGroups]   = useState([]);
  const [itemGroups, setItemGroups]         = useState([]);
  const [selectedMfg, setSelectedMfg]       = useState('');
  const [selectedGrp, setSelectedGrp]       = useState('ALL');
  const [selectedItemGrp, setSelectedItemGrp] = useState('ALL');

  const [items, setItems]                   = useState([]);
  const [rows, setRows]                     = useState([]);
  const [totals, setTotals]                 = useState({ itemTotals: {}, grandTotalQty: 0 });
  const [loading, setLoading]               = useState(false);

  // Item Multi-Select & Visibility State
  const [selectedItemCodes, setSelectedItemCodes] = useState(new Set());
  const [showItemSelector, setShowItemSelector]   = useState(false);
  const [itemSearchText, setItemSearchText]       = useState('');

  // Date Filter State
  const [datePreset, setDatePreset]         = useState('ALL');
  const [startDate, setStartDate]           = useState('');
  const [endDate, setEndDate]               = useState('');
  const [searchQuery, setSearchQuery]       = useState('');

  // WhatsApp Share State
  const [showWaModal, setShowWaModal]       = useState(false);
  const [waPhone, setWaPhone]               = useState('');
  const [isSharingWa, setIsSharingWa]       = useState(false);
  const [waStatus, setWaStatus]             = useState(null);

  const handleShareWhatsApp = async (targetPhone) => {
    const phoneToUse = targetPhone || waPhone;
    if (!phoneToUse || !phoneToUse.trim()) {
      toast.error("Please enter a valid WhatsApp mobile number.");
      return;
    }

    setIsSharingWa(true);
    setWaStatus(null);

    try {
      const pdfDoc = buildPdfDoc({
        manufacturer: selectedMfg,
        accountGroup: selectedGrp === 'ALL' ? 'All Groups' : selectedGrp,
        itemGroup: selectedItemGrp === 'ALL' ? 'All Item Groups' : selectedItemGrp,
        datePeriod: datePeriodStr,
        items: displayedItems,
        rows: filteredRows,
        totals: visibleGrandTotals,
        company: selectedCompany
      });

      const pdfBase64 = pdfDoc.output('datauristring');

      const res = await fetch(`/api/dashboards/manufacturer-sales/whatsapp/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetWhatsApp: phoneToUse.trim(),
          manufacturer: selectedMfg,
          accountGroup: selectedGrp === 'ALL' ? 'All Groups' : selectedGrp,
          datePeriod: datePeriodStr,
          pdfBase64,
          totalParties: filteredRows.length,
          grandTotalQty: visibleGrandTotals.grandTotalQty
        })
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Backend server is restarting or endpoint unavailable. Please try again.');
      }

      const result = await res.json();
      if (res.ok && result.success) {
        setWaStatus({
          type: 'success',
          msg: result.message || 'Manufacturer sales report PDF successfully sent via WhatsApp!',
          url: result.waWebUrl
        });
        if (!result.dispatched && result.waWebUrl) {
          window.open(result.waWebUrl, '_blank');
        }
      } else {
        setWaStatus({ type: 'error', msg: result.error || 'Failed to send WhatsApp message.' });
      }
    } catch (err) {
      console.error('Error sharing manufacturer sales via WhatsApp:', err);
      setWaStatus({ type: 'error', msg: 'Network error: ' + err.message });
    } finally {
      setIsSharingWa(false);
    }
  };

  // Fetch Dropdown Metadata on Mount / Company switch
  useEffect(() => {
    const compParam = selectedCompany?.id ? `&companyId=${encodeURIComponent(selectedCompany.id)}` : '';
    fetch(`/api/dashboards/manufacturer-sales?onlyMeta=true${compParam}`)
      .then(r => r.json())
      .then(res => {
        setManufacturers(res.manufacturers || []);
        setAccountGroups(res.accountGroups || []);
        setItemGroups(res.itemGroups || []);
      })
      .catch(console.error);
  }, [selectedCompany?.id]);

  // Fetch Report Data when selectedMfg, selectedGrp, or selectedItemGrp changes
  const fetchReportData = useCallback((mfg, grp, itemGrp, sDate, eDate) => {
    if (!mfg) {
      setItems([]);
      setRows([]);
      setTotals({ itemTotals: {}, grandTotalQty: 0 });
      setSelectedItemCodes(new Set());
      setLoading(false);
      return;
    }

    setLoading(true);
    const qs = new URLSearchParams();
    if (selectedCompany?.id) qs.append('companyId', selectedCompany.id);
    qs.append('manufacturer', mfg);
    if (grp && grp !== 'ALL') qs.append('accountGroup', grp);
    if (itemGrp && itemGrp !== 'ALL') qs.append('itemGroup', itemGrp);
    if (sDate) qs.append('startDate', sDate);
    if (eDate) qs.append('endDate', eDate);

    fetch(`/api/dashboards/manufacturer-sales?${qs.toString()}`)
      .then(r => r.json())
      .then(res => {
        if (res.manufacturers?.length) setManufacturers(res.manufacturers);
        if (res.accountGroups?.length) setAccountGroups(res.accountGroups);
        if (res.itemGroups?.length) setItemGroups(res.itemGroups);
        const fetchedItems = res.items || [];
        setItems(fetchedItems);
        setRows(res.rows || []);
        setTotals(res.totals || { itemTotals: {}, grandTotalQty: 0 });
        setSelectedItemCodes(new Set(fetchedItems.map(i => i.itemCode)));
        setLoading(false);
      })
      .catch(err => {
        console.error('Error fetching manufacturer sales data:', err);
        setLoading(false);
      });
  }, [selectedCompany?.id]);

  useEffect(() => {
    if (selectedMfg) {
      fetchReportData(selectedMfg, selectedGrp, selectedItemGrp, startDate, endDate);
    }
  }, [selectedMfg, selectedGrp, selectedItemGrp, startDate, endDate, fetchReportData]);

  // Helper for timezone-safe local YYYY-MM-DD
  const formatLocalDate = (d) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Handle Preset Change
  const handlePresetSelect = (presetId) => {
    setDatePreset(presetId);
    const now = new Date();
    let s = '', e = '';

    if (presetId === 'TODAY') {
      s = e = formatLocalDate(now);
    } else if (presetId === 'YESTERDAY') {
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      s = e = formatLocalDate(yest);
    } else if (presetId === 'THIS_MONTH') {
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const mStr = String(now.getMonth() + 1).padStart(2, '0');
      s = `${now.getFullYear()}-${mStr}-01`;
      e = `${now.getFullYear()}-${mStr}-${String(lastDay).padStart(2, '0')}`;
    } else if (presetId === 'LAST_30') {
      const past = new Date(now);
      past.setDate(now.getDate() - 30);
      s = formatLocalDate(past);
      e = formatLocalDate(now);
    } else if (presetId === 'THIS_FY') {
      const curYr = now.getFullYear();
      const startYr = now.getMonth() >= 3 ? curYr : curYr - 1;
      s = `${startYr}-04-01`;
      e = `${startYr + 1}-03-31`;
    } else if (presetId === 'CUSTOM') {
      if (!startDate && !endDate) {
        const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const mStr = String(now.getMonth() + 1).padStart(2, '0');
        s = `${now.getFullYear()}-${mStr}-01`;
        e = `${now.getFullYear()}-${mStr}-${String(lastDay).padStart(2, '0')}`;
      } else {
        return;
      }
    }

    setStartDate(s);
    setEndDate(e);
  };

  // Filtered Rows by search text
  const filteredRows = useMemo(() => {
    if (!searchQuery) return rows;
    const q = searchQuery.toLowerCase();
    return rows.filter(r => 
      (r.partyName && r.partyName.toLowerCase().includes(q)) ||
      (r.address && r.address.toLowerCase().includes(q)) ||
      (r.mobile && r.mobile.includes(q))
    );
  }, [rows, searchQuery]);

  // Toggle state for hiding 0-transaction item columns
  const [hideZeroTxnItems, setHideZeroTxnItems] = useState(true);

  // Filtered Items (Hide 0-transaction item columns when toggle is enabled & filter by selectedItemCodes)
  const displayedItems = useMemo(() => {
    if (!items || !Array.isArray(items)) return [];
    let list = items;
    if (hideZeroTxnItems) {
      list = list.filter(item => (totals?.itemTotals?.[item.itemCode] || 0) !== 0);
    }
    if (selectedItemCodes && selectedItemCodes.size > 0) {
      list = list.filter(item => selectedItemCodes.has(item.itemCode));
    }
    return list;
  }, [items, totals, hideZeroTxnItems, selectedItemCodes]);

  // Dynamically compute row Net, Gross, and Return Qty for visible items
  const getRowNetQty = (row) => {
    return displayedItems.reduce((acc, item) => acc + (row.itemQuantities?.[item.itemCode] || 0), 0);
  };
  const getRowGrossQty = (row) => {
    return displayedItems.reduce((acc, item) => acc + (row.itemGrossSales?.[item.itemCode] || 0), 0);
  };
  const getRowReturnQty = (row) => {
    return displayedItems.reduce((acc, item) => acc + (row.itemReturns?.[item.itemCode] || 0), 0);
  };

  // Dynamically compute visible grand totals for table & PDF
  const visibleGrandTotals = useMemo(() => {
    let grandTotalQty = 0;
    let grandGrossSaleQty = 0;
    let grandReturnQty = 0;
    const itemTotals = {};
    const itemGrossTotals = {};
    const itemReturnTotals = {};

    displayedItems.forEach(item => {
      const net = totals.itemTotals?.[item.itemCode] || 0;
      const gross = totals.itemGrossTotals?.[item.itemCode] || 0;
      const ret = totals.itemReturnTotals?.[item.itemCode] || 0;

      itemTotals[item.itemCode] = net;
      itemGrossTotals[item.itemCode] = gross;
      itemReturnTotals[item.itemCode] = ret;

      grandTotalQty += net;
      grandGrossSaleQty += gross;
      grandReturnQty += ret;
    });

    return { itemTotals, itemGrossTotals, itemReturnTotals, grandTotalQty, grandGrossSaleQty, grandReturnQty };
  }, [displayedItems, totals]);

  // Date Period String
  const datePeriodStr = useMemo(() => {
    if (datePreset === 'ALL') return 'All Dates';
    if (startDate && endDate) return `${startDate} to ${endDate}`;
    if (startDate) return `From ${startDate}`;
    if (endDate) return `Up to ${endDate}`;
    return 'Custom';
  }, [datePreset, startDate, endDate]);

  // View Mode: 'NET' (Net Sale) or 'BREAKDOWN' (Sale - Sale Return)
  const [viewMode, setViewMode] = useState('NET');

  // Export CSV
  const exportCsv = () => {
    if (!filteredRows.length) return;
    const headers = ['Sr No', 'Party Name', 'Address', 'Mobile', ...displayedItems.map(i => i.name), 'Total Net Sale'];
    const csvRows = [headers.join(',')];

    filteredRows.forEach((r, idx) => {
      const rowData = [
        idx + 1,
        `"${r.partyName || ''}"`,
        `"${r.address || ''}"`,
        `"${r.mobile || ''}"`,
        ...displayedItems.map(i => {
          if (viewMode === 'BREAKDOWN') {
            const gross = r.itemGrossSales?.[i.itemCode] || 0;
            const ret = r.itemReturns?.[i.itemCode] || 0;
            const net = r.itemQuantities?.[i.itemCode] || 0;
            return ret > 0 ? `"${gross} - ${ret} = ${net}"` : net;
          }
          return r.itemQuantities?.[i.itemCode] || 0;
        }),
        r.totalNetSaleQty || 0
      ];
      csvRows.push(rowData.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Manufacturedwise_Sales_${selectedMfg || 'Register'}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '3rem' }}>
      
      {/* ── Page Header ─────────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom: '1.25rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Factory size={26} color="var(--accent-primary)" />
            Brand-Wise Sales Report
          </h1>
          <p className="page-subtitle">Customer-wise net sales report filtered by company brand and customer group.</p>
        </div>
      </div>

      {/* ── Filter Controls Header Card ─────────────────────────────────── */}
      <div className="content-card" style={{ padding: '1.1rem 1.35rem', marginBottom: '1.25rem', background: 'var(--glass-bg-subtle)', overflow: 'visible', position: 'relative', zIndex: 50 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          {/* Top Filter Row: Manufacturer & Account Group & Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              
              {/* Manufacturer Selection */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', background: 'var(--bg-primary)', padding: '0.35rem 0.75rem', borderRadius: '0.45rem', border: '1px solid var(--accent-primary)', boxShadow: '0 0 10px rgba(59, 130, 246, 0.15)' }}>
                <Factory size={15} color="var(--accent-primary)" />
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Manufacturer:</span>
                <select
                  value={selectedMfg}
                  onChange={e => setSelectedMfg(e.target.value)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.83rem',
                    fontWeight: 700,
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="" style={{ background: 'var(--bg-secondary)', color: 'var(--text-tertiary)' }}>-- Select Manufacturer --</option>
                  {manufacturers.map(mfg => (
                    <option key={mfg} value={mfg} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                      {mfg}
                    </option>
                  ))}
                </select>
              </div>

              {/* Account Group Selection */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', background: 'var(--bg-primary)', padding: '0.35rem 0.75rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)' }}>
                <Building2 size={15} color="#06b6d4" />
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Account Group:</span>
                <select
                  value={selectedGrp}
                  onChange={e => setSelectedGrp(e.target.value)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.83rem',
                    fontWeight: 700,
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="ALL" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>All Account Groups</option>
                  {accountGroups.map(grp => (
                    <option key={grp} value={grp} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                      {grp}
                    </option>
                  ))}
                </select>
              </div>

              {/* Item Group Selection */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', background: 'var(--bg-primary)', padding: '0.35rem 0.75rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)' }}>
                <Layers size={15} color="#3b82f6" />
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Item Group:</span>
                <select
                  value={selectedItemGrp}
                  onChange={e => setSelectedItemGrp(e.target.value)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.83rem',
                    fontWeight: 700,
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="ALL" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>All Item Groups</option>
                  {itemGroups.map(grp => (
                    <option key={grp} value={grp} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                      {grp}
                    </option>
                  ))}
                </select>
              </div>

              {/* View Mode Toggle: Net Sale vs Sale - Sale Return */}
              {selectedMfg && (
                <div style={{ display: 'inline-flex', alignItems: 'center', background: 'var(--bg-primary)', padding: '0.18rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)' }}>
                  <button
                    onClick={() => setViewMode('NET')}
                    style={{
                      padding: '0.22rem 0.65rem',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      borderRadius: '0.35rem',
                      border: 'none',
                      cursor: 'pointer',
                      background: viewMode === 'NET' ? 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)' : 'transparent',
                      color: viewMode === 'NET' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    Net Sale
                  </button>
                  <button
                    onClick={() => setViewMode('BREAKDOWN')}
                    style={{
                      padding: '0.22rem 0.65rem',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      borderRadius: '0.35rem',
                      border: 'none',
                      cursor: 'pointer',
                      background: viewMode === 'BREAKDOWN' ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)' : 'transparent',
                      color: viewMode === 'BREAKDOWN' ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    Sale – Return
                  </button>
                </div>
              )}

              {/* Select / Hide Specific Items Dropdown Button */}
              {selectedMfg && items.length > 0 && (
                <div style={{ position: 'relative' }}>
                  <button
                    onClick={() => setShowItemSelector(!showItemSelector)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      background: 'var(--bg-primary)',
                      padding: '0.35rem 0.75rem',
                      borderRadius: '0.45rem',
                      border: selectedItemCodes.size < items.length ? '1px solid var(--accent-warning, #f59e0b)' : '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                    title="Select or hide specific items from table & PDF"
                  >
                    <Layers size={14} color={selectedItemCodes.size < items.length ? '#f59e0b' : '#3b82f6'} />
                    <span>Items ({displayedItems.length} / {items.length} Visible)</span>
                    <ChevronDown size={13} style={{ transform: showItemSelector ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                  </button>

                  {/* Popover Dropdown Panel */}
                  {showItemSelector && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        zIndex: 99999,
                        width: '320px',
                        maxHeight: '380px',
                        background: 'var(--bg-elevated, #1e293b)',
                        border: '1px solid var(--glass-border, rgba(255,255,255,0.15))',
                        borderRadius: '0.75rem',
                        boxShadow: '0 20px 60px rgba(0,0,0,0.85)',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden'
                      }}
                    >
                      {/* Header toolbar */}
                      <div style={{ padding: '0.65rem 0.85rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
                          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>Select Items to Show / Hide</span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{selectedItemCodes.size} selected</span>
                        </div>

                        <div style={{ position: 'relative', marginBottom: '0.45rem' }}>
                          <Search size={13} style={{ position: 'absolute', left: '0.55rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                          <input
                            type="text"
                            placeholder="Search items..."
                            value={itemSearchText}
                            onChange={e => setItemSearchText(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '0.3rem 0.5rem 0.3rem 1.8rem',
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--glass-border)',
                              borderRadius: '0.35rem',
                              fontSize: '0.76rem',
                              color: 'var(--text-primary)',
                              outline: 'none'
                            }}
                          />
                        </div>

                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          <button
                            onClick={() => setSelectedItemCodes(new Set(items.map(i => i.itemCode)))}
                            style={{ flex: 1, padding: '0.25rem', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: 'none', borderRadius: '0.3rem', cursor: 'pointer' }}
                          >
                            Select All
                          </button>
                          <button
                            onClick={() => setSelectedItemCodes(new Set())}
                            style={{ flex: 1, padding: '0.25rem', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: 'none', borderRadius: '0.3rem', cursor: 'pointer' }}
                          >
                            Deselect All
                          </button>
                        </div>
                      </div>

                      {/* Scrollable Checkbox List */}
                      <div style={{ flex: 1, overflowY: 'auto', padding: '0.4rem 0.6rem' }}>
                        {items
                          .filter(i => !itemSearchText || (i.name || '').toLowerCase().includes(itemSearchText.toLowerCase()))
                          .map(item => {
                            const isChecked = selectedItemCodes.has(item.itemCode);
                            const itemNetQty = totals.itemTotals?.[item.itemCode] || 0;
                            return (
                              <label
                                key={item.itemCode}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  padding: '0.35rem 0.45rem',
                                  borderRadius: '0.35rem',
                                  cursor: 'pointer',
                                  fontSize: '0.78rem',
                                  color: isChecked ? 'var(--text-primary)' : 'var(--text-tertiary)',
                                  background: isChecked ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                                  marginBottom: '0.15rem'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => {
                                      const next = new Set(selectedItemCodes);
                                      if (next.has(item.itemCode)) next.delete(item.itemCode);
                                      else next.add(item.itemCode);
                                      setSelectedItemCodes(next);
                                    }}
                                    style={{ cursor: 'pointer' }}
                                  />
                                  <span style={{ fontWeight: isChecked ? 600 : 400 }}>{item.name}</span>
                                </div>
                                <span style={{ fontSize: '0.7rem', color: itemNetQty > 0 ? '#10b981' : 'var(--text-tertiary)', fontFamily: 'monospace', fontWeight: 600 }}>
                                  {fmtQty(itemNetQty)}
                                </span>
                              </label>
                            );
                          })}
                      </div>

                      {/* Done / Close footer */}
                      <div style={{ padding: '0.45rem 0.65rem', borderTop: '1px solid var(--glass-border)', textAlign: 'right', background: 'var(--glass-bg-subtle)' }}>
                        <button
                          onClick={() => setShowItemSelector(false)}
                          style={{ padding: '0.25rem 0.75rem', fontSize: '0.74rem', fontWeight: 700, background: 'var(--accent-primary)', color: '#ffffff', border: 'none', borderRadius: '0.35rem', cursor: 'pointer' }}
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Hide Zero-Transaction Item Columns Toggle */}
              {selectedMfg && (
                <label style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  background: 'var(--bg-primary)',
                  padding: '0.35rem 0.75rem',
                  borderRadius: '0.45rem',
                  border: hideZeroTxnItems ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                  cursor: 'pointer',
                  userSelect: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: hideZeroTxnItems ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  transition: 'all 0.2s ease',
                  boxShadow: hideZeroTxnItems ? '0 0 10px rgba(59, 130, 246, 0.15)' : 'none'
                }}>
                  <input
                    type="checkbox"
                    checked={hideZeroTxnItems}
                    onChange={e => setHideZeroTxnItems(e.target.checked)}
                    style={{ accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                  />
                  Hide 0-Transaction Columns ({(items?.length || 0) - (displayedItems?.length || 0)} Hidden)
                </label>
              )}

            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                onClick={exportCsv}
                disabled={!selectedMfg || !filteredRows.length}
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  borderRadius: '0.45rem',
                  border: '1px solid var(--glass-border)',
                  cursor: !selectedMfg || !filteredRows.length ? 'not-allowed' : 'pointer',
                  opacity: !selectedMfg || !filteredRows.length ? 0.5 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)'
                }}
              >
                <Download size={14} /> Excel / CSV
              </button>

              <button
                onClick={() => generatePdf({
                  manufacturer: selectedMfg,
                  accountGroup: selectedGrp,
                  itemGroup: selectedItemGrp,
                  datePeriod: datePeriodStr,
                  items: displayedItems,
                  rows: filteredRows,
                  totals: visibleGrandTotals
                }, selectedCompany)}
                disabled={!selectedMfg || !filteredRows.length}
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  borderRadius: '0.45rem',
                  border: 'none',
                  cursor: !selectedMfg || !filteredRows.length ? 'not-allowed' : 'pointer',
                  opacity: !selectedMfg || !filteredRows.length ? 0.5 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
                  color: '#ffffff',
                  boxShadow: '0 4px 12px rgba(6, 182, 212, 0.3)'
                }}
              >
                <FileText size={14} /> PDF Download
              </button>

              {/* WhatsApp Share Button */}
              <button
                onClick={() => {
                  setWaStatus(null);
                  setShowWaModal(true);
                }}
                disabled={!selectedMfg || !filteredRows.length || isSharingWa}
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  borderRadius: '0.45rem',
                  border: 'none',
                  cursor: !selectedMfg || !filteredRows.length || isSharingWa ? 'not-allowed' : 'pointer',
                  opacity: !selectedMfg || !filteredRows.length || isSharingWa ? 0.5 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                  transition: 'all 0.2s ease'
                }}
                title="Send Report PDF via WhatsApp"
              >
                {isSharingWa ? <RefreshCw size={14} className="spin" /> : <MessageSquare size={14} />}
                <span>WhatsApp Share</span>
              </button>
            </div>
          </div>

          {/* Bottom Filter Row: Date Preset Bar & Search Input */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', paddingTop: '0.65rem', borderTop: '1px solid var(--glass-border-subtle)' }}>
            
            {/* Date Range Presets */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: 'All Dates' },
                { id: 'TODAY', label: 'Today' },
                { id: 'YESTERDAY', label: 'Yesterday' },
                { id: 'THIS_MONTH', label: 'This Month' },
                { id: 'LAST_30', label: '30 Days' },
                { id: 'THIS_FY', label: 'This FY' },
                { id: 'CUSTOM', label: 'Custom' },
              ].map(p => (
                <button
                  key={p.id}
                  onClick={() => handlePresetSelect(p.id)}
                  style={{
                    padding: '0.22rem 0.65rem',
                    fontSize: '0.74rem',
                    fontWeight: 700,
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

              {datePreset === 'CUSTOM' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', padding: '0.2rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--accent-primary)', boxShadow: '0 0 12px rgba(59, 130, 246, 0.2)' }}>
                  <DdMmYyyyInput
                    value={startDate}
                    onChange={val => {
                      setDatePreset('CUSTOM');
                      setStartDate(val);
                    }}
                    accentColor="var(--accent-primary)"
                  />
                  <span style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', fontWeight: 700 }}>→</span>
                  <DdMmYyyyInput
                    value={endDate}
                    onChange={val => {
                      setDatePreset('CUSTOM');
                      setEndDate(val);
                    }}
                    accentColor="var(--accent-primary)"
                  />
                </div>
              )}
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', width: 240 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search party, address, mobile..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  width: '100%', boxSizing: 'border-box',
                  padding: '0.35rem 0.65rem 0.35rem 2rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.45rem', color: 'var(--text-primary)',
                  fontSize: '0.78rem', outline: 'none'
                }}
              />
            </div>

          </div>

        </div>
      </div>

      {/* ── Data Matrix Table ───────────────────────────────────────────── */}
      <div className="content-card" style={{ padding: 0, overflow: 'hidden' }}>
        {!selectedMfg ? (
          <div style={{ padding: '4.5rem 2rem', textAlign: 'center', background: 'var(--glass-bg-subtle)' }}>
            <div style={{
              width: 58, height: 58, borderRadius: '50%',
              background: 'rgba(59, 130, 246, 0.12)', color: 'var(--accent-primary)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 1.25rem auto'
            }}>
              <Factory size={28} />
            </div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.4rem 0' }}>
              Select a Manufacturer to View Sales Data
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0 auto', maxWidth: 440, lineHeight: 1.5 }}>
              Please select a manufacturer from the dropdown menu above to load and view party-wise item sales data.
            </p>
          </div>
        ) : loading ? (
          <div style={{ padding: '4rem 2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
            <RefreshCw size={24} className="spinning" style={{ marginBottom: '0.75rem', color: 'var(--accent-primary)' }} />
            <div>Loading Manufacturedwise Sales Data…</div>
          </div>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: '4rem 2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
            <Factory size={32} style={{ opacity: 0.3, marginBottom: '0.75rem' }} />
            <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-secondary)' }}>No Sales Transactions Found</div>
            <p style={{ fontSize: '0.82rem', margin: '0.25rem 0 0 0' }}>There are no party sales records for manufacturer <strong>{selectedMfg}</strong> in this period.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ padding: '0.75rem 0.65rem', textAlign: 'center', width: '50px' }}>Sr No</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'left', minWidth: '180px' }}>Party Name</th>
                  <th style={{ padding: '0.75rem 0.85rem', textAlign: 'left', minWidth: '140px' }}>Address</th>
                  <th style={{ padding: '0.75rem 0.85rem', textAlign: 'left', minWidth: '110px' }}>Mobile</th>
                  
                  {/* Dynamic Item Columns */}
                  {displayedItems.map(item => (
                    <th key={item.itemCode} style={{ padding: '0.75rem 0.75rem', textAlign: 'right', minWidth: '110px' }}>
                      <span
                        className="ledger-link"
                        onClick={() => openItemLedger(item.itemCode, item.name)}
                        style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--accent-primary)' }}
                        title={`Click to open Item Ledger for ${item.name}`}
                      >
                        {item.name}
                      </span>
                      {item.unit && <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>({item.unit})</div>}
                    </th>
                  ))}

                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right', minWidth: '130px', color: '#06b6d4', background: 'rgba(6, 182, 212, 0.08)' }}>
                    {viewMode === 'BREAKDOWN' ? 'Total Sale - Return' : 'Total Net Sale'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, idx) => (
                  <tr key={row.accountCode || idx} style={{ borderBottom: '1px solid var(--glass-border-subtle)', transition: 'background 0.15s ease' }}>
                    <td style={{ padding: '0.65rem', textAlign: 'center', color: 'var(--text-tertiary)', fontWeight: 600 }}>{idx + 1}</td>
                    
                    {/* Party Link */}
                    <td style={{ padding: '0.65rem 1rem' }}>
                      <span
                        className="ledger-link"
                        onClick={() => openPartyLedger(row.accountCode, row.partyName)}
                        style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--accent-primary)' }}
                      >
                        {row.partyName}
                      </span>
                    </td>

                    <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)' }}>{row.address}</td>
                    <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>{row.mobile}</td>

                    {/* Item Quantities */}
                    {displayedItems.map(item => {
                      const netQty = row.itemQuantities?.[item.itemCode] || 0;
                      const grossQty = row.itemGrossSales?.[item.itemCode] || 0;
                      const retQty = row.itemReturns?.[item.itemCode] || 0;

                      if (viewMode === 'BREAKDOWN') {
                        return (
                          <td key={item.itemCode} style={{ padding: '0.65rem 0.75rem', textAlign: 'right', fontFamily: 'monospace', fontSize: '0.78rem' }}>
                            {retQty > 0 ? (
                              <div>
                                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{fmtQty(grossQty)}</span>
                                <span style={{ color: '#ef4444', fontSize: '0.72rem', marginLeft: '0.2rem' }}>(-{fmtQty(retQty)})</span>
                                <div style={{ color: '#06b6d4', fontWeight: 800, fontSize: '0.78rem' }}>= {fmtQty(netQty)}</div>
                              </div>
                            ) : (
                              <div style={{ color: grossQty > 0 ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: grossQty > 0 ? 700 : 400 }}>
                                {fmtQty(grossQty)}
                              </div>
                            )}
                          </td>
                        );
                      }

                      return (
                        <td key={item.itemCode} style={{ padding: '0.65rem 0.75rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: netQty > 0 ? 700 : 400, color: netQty > 0 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                          {fmtQty(netQty)}
                        </td>
                      );
                    })}

                    {/* Total Net Sale Qty (Dynamic for visible items) */}
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 800, color: '#06b6d4', background: 'rgba(6, 182, 212, 0.04)' }}>
                      {(() => {
                        const rowNet = getRowNetQty(row);
                        const rowGross = getRowGrossQty(row);
                        const rowRet = getRowReturnQty(row);

                        if (viewMode === 'BREAKDOWN' && rowRet > 0) {
                          return (
                            <div>
                              <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>{fmtQty(rowGross)} S</div>
                              <div style={{ color: '#ef4444', fontSize: '0.72rem' }}>-{fmtQty(rowRet)} R</div>
                              <div style={{ color: '#06b6d4', fontWeight: 800, fontSize: '0.85rem' }}>= {fmtQty(rowNet)}</div>
                            </div>
                          );
                        }
                        return fmtQty(rowNet);
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Grand Totals Footer */}
              <tfoot>
                <tr style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--glass-border)', fontWeight: 800 }}>
                  <td colSpan={4} style={{ padding: '0.85rem 1rem', textAlign: 'left', color: 'var(--text-primary)' }}>
                    GRAND TOTAL {viewMode === 'BREAKDOWN' ? 'SALE - RETURN' : 'NET SALE'} ({filteredRows.length} PARTIES)
                  </td>

                  {displayedItems.map(item => {
                    const netTot = visibleGrandTotals.itemTotals?.[item.itemCode] || 0;
                    const grossTot = visibleGrandTotals.itemGrossTotals?.[item.itemCode] || 0;
                    const retTot = visibleGrandTotals.itemReturnTotals?.[item.itemCode] || 0;

                    if (viewMode === 'BREAKDOWN') {
                      return (
                        <td key={item.itemCode} style={{ padding: '0.85rem 0.75rem', textAlign: 'right', fontFamily: 'monospace', fontSize: '0.78rem' }}>
                          {retTot > 0 ? (
                            <div>
                              <div style={{ color: 'var(--text-secondary)' }}>{fmtQty(grossTot)} S</div>
                              <div style={{ color: '#ef4444', fontSize: '0.72rem' }}>-{fmtQty(retTot)} R</div>
                              <div style={{ color: '#06b6d4', fontWeight: 800 }}>= {fmtQty(netTot)}</div>
                            </div>
                          ) : (
                            <div style={{ color: 'var(--text-primary)', fontWeight: 800 }}>{fmtQty(grossTot)}</div>
                          )}
                        </td>
                      );
                    }

                    return (
                      <td key={item.itemCode} style={{ padding: '0.85rem 0.75rem', textAlign: 'right', color: 'var(--text-primary)', fontFamily: 'monospace', fontSize: '0.88rem' }}>
                        {fmtQty(netTot)}
                      </td>
                    );
                  })}

                  <td style={{ padding: '0.85rem 1rem', textAlign: 'right', color: '#06b6d4', fontFamily: 'monospace', fontSize: '0.92rem', background: 'rgba(6, 182, 212, 0.12)' }}>
                    {viewMode === 'BREAKDOWN' && visibleGrandTotals.grandReturnQty > 0 ? (
                      <div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>{fmtQty(visibleGrandTotals.grandGrossSaleQty)} S</div>
                        <div style={{ color: '#ef4444', fontSize: '0.72rem' }}>-{fmtQty(visibleGrandTotals.grandReturnQty)} R</div>
                        <div style={{ color: '#06b6d4', fontWeight: 800, fontSize: '0.92rem' }}>= {fmtQty(visibleGrandTotals.grandTotalQty)}</div>
                      </div>
                    ) : (
                      fmtQty(visibleGrandTotals.grandTotalQty)
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* ── WhatsApp Report Sharing Modal ─────────────────────────────────── */}
      {showWaModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 99999,
            padding: '1rem'
          }}
          onClick={() => setShowWaModal(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              background: 'var(--bg-elevated, #1e293b)',
              border: '1px solid var(--glass-border, rgba(255,255,255,0.15))',
              borderRadius: '1rem',
              boxShadow: '0 25px 60px rgba(0,0,0,0.8)',
              overflow: 'hidden'
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(5, 150, 105, 0.05) 100%)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                  <MessageSquare size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>WhatsApp Share</h3>
                  <p style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', margin: 0 }}>Send Manufacturer Sales PDF Report</p>
                </div>
              </div>
              <button
                onClick={() => setShowWaModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.2rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: 'var(--glass-bg-subtle)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>Report Details</div>
                <div>🏭 <b>Manufacturer:</b> {selectedMfg || 'All'}</div>
                <div>🏢 <b>Account Group:</b> {selectedGrp === 'ALL' ? 'All Groups' : selectedGrp}</div>
                <div>👥 <b>Parties:</b> {filteredRows.length} | 📦 <b>Net Qty:</b> {fmtQty(visibleGrandTotals.grandTotalQty)}</div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.45rem' }}>
                  Recipient WhatsApp Mobile Number:
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <span style={{ position: 'absolute', left: '0.75rem', fontSize: '0.85rem', fontWeight: 700, color: '#10b981' }}>+91</span>
                  <input
                    type="text"
                    placeholder="Enter 10-digit mobile number"
                    value={waPhone}
                    onChange={e => setWaPhone(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !isSharingWa) handleShareWhatsApp(); }}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem 0.55rem 2.8rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.5rem',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      outline: 'none',
                      fontFamily: 'monospace'
                    }}
                  />
                </div>
              </div>

              {/* Status Banner */}
              {waStatus && (
                <div style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  background: waStatus.type === 'success' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                  color: waStatus.type === 'success' ? '#10b981' : '#f87171',
                  border: waStatus.type === 'success' ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
                }}>
                  {waStatus.type === 'success' ? <CheckCircle2 size={16} /> : <X size={16} />}
                  <span>{waStatus.msg}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  onClick={() => setShowWaModal(false)}
                  style={{
                    padding: '0.5rem 1rem',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    borderRadius: '0.45rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>

                <button
                  onClick={() => handleShareWhatsApp()}
                  disabled={isSharingWa || !waPhone.trim()}
                  style={{
                    padding: '0.5rem 1.1rem',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    borderRadius: '0.45rem',
                    border: 'none',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: '#ffffff',
                    cursor: isSharingWa || !waPhone.trim() ? 'not-allowed' : 'pointer',
                    opacity: isSharingWa || !waPhone.trim() ? 0.6 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
                  }}
                >
                  {isSharingWa ? <RefreshCw size={15} className="spin" /> : <Send size={15} />}
                  <span>{isSharingWa ? 'Sending Report PDF...' : 'Send via WhatsApp'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default ManufacturedwiseSaleData;

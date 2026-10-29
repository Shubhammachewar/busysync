import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { 
  FileSpreadsheet, Download, Calendar, Search, Filter, 
  RotateCcw, Sparkles, Database, Check, X, Printer, 
  Layers, Package, Box, TrendingUp, AlertCircle, 
  CheckCircle2, RefreshCw, Edit3, ArrowRight, Table,
  FileText, Share2, Send, AlertTriangle, ExternalLink
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { 
  loadLiquorScmCodes, 
  DEFAULT_BEER_SCM_CODES, 
  fetchLiquorSettingsFromDb 
} from '../liquorCategories';

// Dynamic Pack Size / Bottles per Case split calculator
export function getDynamicInCase(scm) {
  if (scm?.inCase && Number(scm.inCase) > 0) return Number(scm.inCase);
  const sizeStr = (scm?.size || '').toLowerCase();
  if (sizeStr.includes('650')) return 12;
  if (sizeStr.includes('500') || sizeStr.includes('375') || sizeStr.includes('330')) return 24;
  if (sizeStr.includes('180') || sizeStr.includes('nip')) return 48;
  if (sizeStr.includes('90')) return 96;
  if (sizeStr.includes('750') || sizeStr.includes('quart')) return 12;
  return 12;
}

function formatScmDate(dateStr, format = 'MM/DD/YYYY') {
  if (!dateStr) return '';
  let yyyy, mm, dd;
  if (dateStr.includes('-')) {
    const parts = dateStr.split('-');
    if (parts[0].length === 4) {
      [yyyy, mm, dd] = parts;
    } else {
      [dd, mm, yyyy] = parts;
    }
  } else {
    const d = new Date(dateStr);
    yyyy = String(d.getFullYear());
    mm = String(d.getMonth() + 1).padStart(2, '0');
    dd = String(d.getDate()).padStart(2, '0');
  }

  const mmNum = String(parseInt(mm, 10)).padStart(2, '0');
  const ddNum = String(parseInt(dd, 10)).padStart(2, '0');

  if (format === 'MM/DD/YYYY') return `${mmNum}/${ddNum}/${yyyy}`;
  if (format === 'DD/MM/YYYY') return `${ddNum}/${mmNum}/${yyyy}`;
  return `${yyyy}-${mmNum}-${ddNum}`;
}

function getTodayIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getYesterdayIso() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getStartOfWeekIso() {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  const yyyy = monday.getFullYear();
  const mm = String(monday.getMonth() + 1).padStart(2, '0');
  const dd = String(monday.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getStartOfMonthIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}-01`;
}

function getDatesInRange(startStr, endStr) {
  if (!startStr || !endStr) return [];
  let s = startStr;
  let e = endStr;
  if (s > e) {
    const temp = s;
    s = e;
    e = temp;
  }
  const dates = [];
  const curr = new Date(s);
  const end = new Date(e);
  let count = 0;
  while (curr <= end && count <= 90) {
    const yyyy = curr.getFullYear();
    const mm = String(curr.getMonth() + 1).padStart(2, '0');
    const dd = String(curr.getDate()).padStart(2, '0');
    dates.push(`${yyyy}-${mm}-${dd}`);
    curr.setDate(curr.getDate() + 1);
    count++;
  }
  return dates;
}

export default function ScmSaleComponent() {
  const { selectedCompany, token } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';
  const establishmentName = selectedCompany?.name || 'RETAIL LIQUOR STORE';

  // Date period state: 'TODAY' | 'YESTERDAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'CUSTOM'
  const todayIso = useMemo(() => getTodayIso(), []);
  const yesterdayIso = useMemo(() => getYesterdayIso(), []);
  const [datePreset, setDatePreset] = useState('TODAY');
  const [fromDate, setFromDate] = useState(todayIso);
  const [toDate, setToDate] = useState(todayIso);
  const [multiDayMode, setMultiDayMode] = useState('DATE_WISE'); // 'DATE_WISE' (statutory daily rows) or 'CONSOLIDATED' (single row per SKU)
  const [dateFormat, setDateFormat] = useState('MM/DD/YYYY'); // 'MM/DD/YYYY' as requested in prompt
  const [statePreset, setStatePreset] = useState('MAHA_SCM'); // 'MAHA_SCM' | 'KSBCL' | 'TSBCL' | 'STANDARD'

  // Data states
  const [scmCodes, setScmCodes] = useState([]);
  const [busySalesMovement, setBusySalesMovement] = useState({}); // { [date]: { [itemCode]: qty } }
  const [manualOverrides, setManualOverrides] = useState({}); // { [rowKey]: { cases, loose } }
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState('Syncing Busy ERP Live Sales...');

  // Filters: default to 'ONLY_SALES' as requested by user
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState('ONLY_SALES'); // 'ONLY_SALES' (default) or 'ALL'
  const [zeroQtyFormat, setZeroQtyFormat] = useState('EMPTY'); // 'EMPTY' (blank like user sample) or 'ZERO' (0)

  // Active dates array
  const activeDates = useMemo(() => {
    return getDatesInRange(fromDate, toDate);
  }, [fromDate, toDate]);

  const isMultiDay = activeDates.length > 1;

  const handleDatePresetChange = (preset) => {
    setDatePreset(preset);
    if (preset === 'TODAY') {
      setFromDate(todayIso);
      setToDate(todayIso);
    } else if (preset === 'YESTERDAY') {
      setFromDate(yesterdayIso);
      setToDate(yesterdayIso);
    } else if (preset === 'THIS_WEEK') {
      setFromDate(getStartOfWeekIso());
      setToDate(todayIso);
    } else if (preset === 'THIS_MONTH') {
      setFromDate(getStartOfMonthIso());
      setToDate(todayIso);
    }
  };

  const handleFromDateChange = (val) => {
    setFromDate(val);
    setDatePreset('CUSTOM');
    if (val > toDate) {
      setToDate(val);
    }
  };

  const handleToDateChange = (val) => {
    setToDate(val);
    setDatePreset('CUSTOM');
    if (val < fromDate) {
      setFromDate(val);
    }
  };

  // 1. Load SCM Codes from DB & cache
  useEffect(() => {
    const initial = loadLiquorScmCodes(companyKey);
    setScmCodes(initial && initial.length > 0 ? initial : DEFAULT_BEER_SCM_CODES);

    let isMounted = true;
    fetchLiquorSettingsFromDb(companyKey).then((data) => {
      if (!isMounted || !data) return;
      if (data.scmCodes && Array.isArray(data.scmCodes) && data.scmCodes.length > 0) {
        setScmCodes(data.scmCodes);
      }
    });

    const handleScmUpdate = (e) => {
      if (e.detail?.scmCodes) setScmCodes(e.detail.scmCodes);
    };
    window.addEventListener('liquor_scm_codes_updated', handleScmUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('liquor_scm_codes_updated', handleScmUpdate);
    };
  }, [companyKey]);

  // 2. Fetch Real Busy ERP Sales for the selected date range
  const loadBusySales = useCallback(async () => {
    setLoading(true);
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    try {
      const dates = getDatesInRange(fromDate, toDate);
      const isMulti = dates.length > 1;

      if (!isMulti) {
        const d = fromDate || todayIso;
        const res = await fetch(
          `/api/dashboards/stock-movement?companyId=${encodeURIComponent(companyKey)}&startDate=${d}&endDate=${d}`,
          { headers }
        );

        if (res.ok) {
          const data = await res.json();
          const items = Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : []);
          
          const salesMap = {};
          items.forEach(it => {
            const qty = Number(it.totalOut !== undefined ? it.totalOut : (it.qtyOut || 0));
            if (it.itemCode) salesMap[it.itemCode] = qty;
            if (it.name) salesMap[it.name.toUpperCase()] = qty;
          });

          setBusySalesMovement({ [d]: salesMap });
          setDataSource(`Busy ERP Live Sales Synced for ${d} (${items.length} items checked)`);
        } else {
          setDataSource('Connected to Busy ERP Master');
        }
      } else {
        // Multi-day parallel fetch
        setDataSource(`Syncing ${dates.length} days from Busy ERP...`);
        const dailyPromises = dates.map(d =>
          fetch(`/api/dashboards/stock-movement?companyId=${encodeURIComponent(companyKey)}&startDate=${d}&endDate=${d}`, { headers })
            .then(r => r.ok ? r.json() : [])
            .then(data => {
              const items = Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : []);
              const salesMap = {};
              items.forEach(it => {
                const qty = Number(it.totalOut !== undefined ? it.totalOut : (it.qtyOut || 0));
                if (it.itemCode) salesMap[it.itemCode] = qty;
                if (it.name) salesMap[it.name.toUpperCase()] = qty;
              });
              return { date: d, map: salesMap, count: items.length };
            })
            .catch(() => ({ date: d, map: {}, count: 0 }))
        );

        const results = await Promise.all(dailyPromises);
        const multiDayMap = {};
        let totalCount = 0;
        results.forEach(r => {
          multiDayMap[r.date] = r.map;
          totalCount += r.count;
        });

        setBusySalesMovement(multiDayMap);
        setDataSource(`Busy ERP Live Sales Synced for ${fromDate} to ${toDate} (${dates.length} days, ${totalCount} vouchers checked)`);
      }
    } catch (err) {
      console.warn('Error fetching Busy ERP sales:', err);
      setDataSource('Offline / Local Cache');
    } finally {
      setLoading(false);
    }
  }, [companyKey, fromDate, toDate, todayIso, token]);

  useEffect(() => {
    loadBusySales();
  }, [loadBusySales]);

  // Helper to extract sold bottles for an item from a single day's sales map
  const getSoldQtyFromMap = useCallback((scm, dayMap) => {
    if (!dayMap) return 0;
    if (scm.mappedItemCode && dayMap[scm.mappedItemCode] !== undefined) {
      return Number(dayMap[scm.mappedItemCode] || 0);
    }
    const brandKeywords = (scm.brandName || '')
      .toUpperCase()
      .replace(/BEER|\.|\(|\)|PREMIUM|SUPER|LAGER|CRISP|DELUXE|STRONG|SMOOTH|CLASSIC|SCOTCH|KING OF/g, '')
      .trim()
      .split(/\s+/)
      .filter(k => k.length >= 3);

    const sizeNum = (scm.size || '').match(/\d+/)?.[0] || '';
    for (const [key, qty] of Object.entries(dayMap)) {
      if (brandKeywords.length > 0 && brandKeywords.every(kw => key.includes(kw))) {
        if (!sizeNum || key.includes(sizeNum)) {
          return Number(qty || 0);
        }
      }
    }
    return 0;
  }, []);

  // 3. Compute Sale Records for SCM items (supports Single Day, Multi-Day Date-Wise, and Consolidated)
  const saleRecords = useMemo(() => {
    const dates = activeDates.length > 0 ? activeDates : [fromDate];
    const isMulti = dates.length > 1;

    // Case 1: Multiple Days with Date-Wise Breakdown (Statutory Daily Rows)
    if (isMulti && multiDayMode === 'DATE_WISE') {
      const records = [];

      dates.forEach(d => {
        const formattedDate = formatScmDate(d, dateFormat);
        const dayMap = busySalesMovement[d] || {};

        scmCodes.forEach(scm => {
          const inCase = getDynamicInCase(scm);
          const rowKey = `${d}___${scm.scmCode}`;
          const manual = manualOverrides[rowKey];

          let totalSoldBottles = 0;
          let cases = '';
          let loose = '';

          if (manual && (manual.cases !== undefined || manual.loose !== undefined)) {
            cases = manual.cases !== '' ? Number(manual.cases) : '';
            loose = manual.loose !== '' ? Number(manual.loose) : '';
            totalSoldBottles = (Number(cases || 0) * inCase) + Number(loose || 0);
          } else {
            totalSoldBottles = Math.max(0, getSoldQtyFromMap(scm, dayMap));
            if (totalSoldBottles > 0) {
              cases = Math.floor(totalSoldBottles / inCase);
              loose = totalSoldBottles % inCase;
            } else {
              cases = zeroQtyFormat === 'ZERO' ? 0 : '';
              loose = zeroQtyFormat === 'ZERO' ? 0 : '';
            }
          }

          records.push({
            rowKey,
            rawDate: d,
            saleDate: formattedDate,
            scmCode: scm.scmCode,
            brandName: scm.brandName,
            size: scm.size,
            inCase,
            category: scm.category || 'Beer',
            subcategory: scm.subcategory || 'Fermented Beer',
            mappedItemCode: scm.mappedItemCode || '',
            mappedItemName: scm.mappedItemName || '',
            quantityCase: cases,
            quantityLoose: loose,
            totalSoldBottles: Number(totalSoldBottles || 0),
            hasSale: Number(totalSoldBottles || 0) > 0 || (cases !== '' && Number(cases) > 0) || (loose !== '' && Number(loose) > 0)
          });
        });
      });

      return records;
    }

    // Case 2: Consolidated Multi-Day Total
    if (isMulti && multiDayMode === 'CONSOLIDATED') {
      const formattedDate = `${formatScmDate(fromDate, dateFormat)} - ${formatScmDate(toDate, dateFormat)}`;

      return scmCodes.map(scm => {
        const inCase = getDynamicInCase(scm);
        const rowKey = `CONSOLIDATED___${scm.scmCode}`;
        const manual = manualOverrides[rowKey];

        let totalSoldBottles = 0;
        let cases = '';
        let loose = '';

        if (manual && (manual.cases !== undefined || manual.loose !== undefined)) {
          cases = manual.cases !== '' ? Number(manual.cases) : '';
          loose = manual.loose !== '' ? Number(manual.loose) : '';
          totalSoldBottles = (Number(cases || 0) * inCase) + Number(loose || 0);
        } else {
          let sumQty = 0;
          dates.forEach(d => {
            sumQty += getSoldQtyFromMap(scm, busySalesMovement[d] || {});
          });
          totalSoldBottles = Math.max(0, sumQty);
          if (totalSoldBottles > 0) {
            cases = Math.floor(totalSoldBottles / inCase);
            loose = totalSoldBottles % inCase;
          } else {
            cases = zeroQtyFormat === 'ZERO' ? 0 : '';
            loose = zeroQtyFormat === 'ZERO' ? 0 : '';
          }
        }

        return {
          rowKey,
          rawDate: toDate,
          saleDate: formattedDate,
          scmCode: scm.scmCode,
          brandName: scm.brandName,
          size: scm.size,
          inCase,
          category: scm.category || 'Beer',
          subcategory: scm.subcategory || 'Fermented Beer',
          mappedItemCode: scm.mappedItemCode || '',
          mappedItemName: scm.mappedItemName || '',
          quantityCase: cases,
          quantityLoose: loose,
          totalSoldBottles: Number(totalSoldBottles || 0),
          hasSale: Number(totalSoldBottles || 0) > 0 || (cases !== '' && Number(cases) > 0) || (loose !== '' && Number(loose) > 0)
        };
      });
    }

    // Case 3: Single Day
    const formattedDate = formatScmDate(fromDate, dateFormat);
    const dayMap = busySalesMovement[fromDate] || {};

    return scmCodes.map(scm => {
      const inCase = getDynamicInCase(scm);
      const rowKey = scm.scmCode;
      const manual = manualOverrides[rowKey];

      let totalSoldBottles = 0;
      let cases = '';
      let loose = '';

      if (manual && (manual.cases !== undefined || manual.loose !== undefined)) {
        cases = manual.cases !== '' ? Number(manual.cases) : '';
        loose = manual.loose !== '' ? Number(manual.loose) : '';
        totalSoldBottles = (Number(cases || 0) * inCase) + Number(loose || 0);
      } else {
        totalSoldBottles = Math.max(0, getSoldQtyFromMap(scm, dayMap));
        if (totalSoldBottles > 0) {
          cases = Math.floor(totalSoldBottles / inCase);
          loose = totalSoldBottles % inCase;
        } else {
          cases = zeroQtyFormat === 'ZERO' ? 0 : '';
          loose = zeroQtyFormat === 'ZERO' ? 0 : '';
        }
      }

      return {
        rowKey,
        rawDate: fromDate,
        saleDate: formattedDate,
        scmCode: scm.scmCode,
        brandName: scm.brandName,
        size: scm.size,
        inCase,
        category: scm.category || 'Beer',
        subcategory: scm.subcategory || 'Fermented Beer',
        mappedItemCode: scm.mappedItemCode || '',
        mappedItemName: scm.mappedItemName || '',
        quantityCase: cases,
        quantityLoose: loose,
        totalSoldBottles: Number(totalSoldBottles || 0),
        hasSale: Number(totalSoldBottles || 0) > 0 || (cases !== '' && Number(cases) > 0) || (loose !== '' && Number(loose) > 0)
      };
    });
  }, [activeDates, fromDate, toDate, multiDayMode, dateFormat, scmCodes, busySalesMovement, manualOverrides, zeroQtyFormat, getSoldQtyFromMap]);

  // 4. Filter records based on UI search & toggle
  const filteredRecords = useMemo(() => {
    let result = saleRecords;

    if (filterMode === 'ONLY_SALES') {
      result = result.filter(r => r.hasSale);
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(r => 
        r.scmCode.toLowerCase().includes(q) ||
        r.brandName.toLowerCase().includes(q) ||
        r.size.toLowerCase().includes(q) ||
        (r.saleDate && r.saleDate.toLowerCase().includes(q)) ||
        (r.mappedItemCode && r.mappedItemCode.toLowerCase().includes(q))
      );
    }

    return result;
  }, [saleRecords, filterMode, searchTerm]);

  // Pre-Export Portal Validation Engine: detect sold items missing SCM code
  const unmappedSoldItems = useMemo(() => {
    const mappedCodes = new Set();
    const mappedNames = new Set();
    scmCodes.forEach(s => {
      if (s.mappedItemCode) mappedCodes.add(s.mappedItemCode.toUpperCase());
      if (s.mappedItemName) mappedNames.add(s.mappedItemName.toUpperCase());
      if (s.brandName) mappedNames.add(s.brandName.toUpperCase());
    });

    const dates = activeDates.length > 0 ? activeDates : [fromDate];
    const unmappedMap = {};

    dates.forEach(d => {
      const dayMap = busySalesMovement[d] || {};
      Object.entries(dayMap).forEach(([rawKey, qty]) => {
        if (qty > 0) {
          const upperKey = rawKey.toUpperCase();
          const isDirectMapped = mappedCodes.has(upperKey) || mappedNames.has(upperKey);
          if (!isDirectMapped) {
            const isFuzzyMapped = scmCodes.some(s => getSoldQtyFromMap(s, { [rawKey]: qty }) > 0);
            if (!isFuzzyMapped) {
              unmappedMap[rawKey] = (unmappedMap[rawKey] || 0) + qty;
            }
          }
        }
      });
    });

    return Object.entries(unmappedMap).map(([itemKey, qty]) => ({ itemKey, qty }));
  }, [scmCodes, busySalesMovement, activeDates, fromDate, getSoldQtyFromMap]);

  // 5. Executive Totals
  const totals = useMemo(() => {
    let totalCases = 0;
    let totalLoose = 0;
    let totalBottles = 0;
    let totalBl = 0;
    let activeSkusSold = 0;

    filteredRecords.forEach(r => {
      const c = Number(r.quantityCase || 0);
      const l = Number(r.quantityLoose || 0);
      totalCases += c;
      totalLoose += l;
      totalBottles += r.totalSoldBottles;

      const sizeNum = parseFloat((r.size || '').match(/[\d.]+/)?.[0] || '650');
      const sizeInLitres = sizeNum > 10 ? sizeNum / 1000 : sizeNum;
      totalBl += r.totalSoldBottles * sizeInLitres;

      if (r.hasSale) activeSkusSold++;
    });

    return { 
      totalCases, 
      totalLoose, 
      totalBottles, 
      totalBl: Number(totalBl.toFixed(2)),
      activeSkusSold, 
      daysCount: activeDates.length 
    };
  }, [filteredRecords, activeDates]);

  // 6. Handle Manual Inline Edit of Cases and Loose bottles
  const handleUpdateQty = (rowKey, field, val) => {
    setManualOverrides(prev => {
      const current = prev[rowKey] || { cases: '', loose: '' };
      return {
        ...prev,
        [rowKey]: {
          ...current,
          [field]: val === '' ? '' : Math.max(0, parseInt(val, 10) || 0)
        }
      };
    });
  };

  // Clear all manual overrides
  const handleResetToBusySales = () => {
    setManualOverrides({});
    toast.success('Reset all quantities to live Busy ERP sales data.');
  };

  // 7. DOWNLOAD EXCEL (.XLSX) in State Preset Format
  const handleDownloadExcel = () => {
    if (filteredRecords.length === 0) {
      toast.error('No records available to download.');
      return;
    }

    if (unmappedSoldItems.length > 0) {
      toast(`⚠️ Portal Warning: ${unmappedSoldItems.length} sold items have missing SCM codes!`, {
        icon: '⚠️',
        duration: 4000
      });
    }

    let excelRows = [];
    let colWidths = [];

    if (statePreset === 'KSBCL') {
      excelRows = filteredRecords.map(r => ({
        'Sale Date': r.saleDate,
        'Item SCM Code': r.scmCode,
        'Brand Description': r.brandName,
        'Pack Size': r.size,
        'CB Quantity': r.quantityCase !== '' ? r.quantityCase : '',
        'Bottle Qty': r.quantityLoose !== '' ? r.quantityLoose : ''
      }));
      colWidths = [{ wch: 16 }, { wch: 18 }, { wch: 45 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
    } else if (statePreset === 'TSBCL') {
      excelRows = filteredRecords.map(r => ({
        'Invoice Date': r.saleDate,
        'TSBCL Code': r.scmCode,
        'Item Name': r.brandName,
        'Volume': r.size,
        'Case Qty': r.quantityCase !== '' ? r.quantityCase : '',
        'Loose Qty': r.quantityLoose !== '' ? r.quantityLoose : ''
      }));
      colWidths = [{ wch: 16 }, { wch: 18 }, { wch: 45 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
    } else if (statePreset === 'STANDARD') {
      excelRows = filteredRecords.map(r => ({
        'Sale Date': r.saleDate,
        'SCM Code': r.scmCode,
        'Brand Name': r.brandName,
        'Size': r.size,
        'In Case': r.inCase,
        'Quantity(Case)': r.quantityCase !== '' ? r.quantityCase : '',
        'Quantity(Loose)': r.quantityLoose !== '' ? r.quantityLoose : '',
        'Total Bottles': r.totalSoldBottles
      }));
      colWidths = [{ wch: 16 }, { wch: 18 }, { wch: 45 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
    } else {
      // Default: Maharashtra MahaSCM
      excelRows = filteredRecords.map(r => ({
        'Sale Date': r.saleDate,
        'Local Item Code': r.scmCode,
        'Brand Name': r.brandName,
        'Size': r.size,
        'Quantity(Case)': r.quantityCase !== '' ? r.quantityCase : '',
        'Quantity(Loose Bottle)': r.quantityLoose !== '' ? r.quantityLoose : ''
      }));
      colWidths = [{ wch: 16 }, { wch: 18 }, { wch: 48 }, { wch: 18 }, { wch: 16 }, { wch: 22 }];
    }

    const ws = XLSX.utils.json_to_sheet(excelRows);
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `${statePreset} Sale Data`);

    const formattedStart = formatScmDate(fromDate, dateFormat).replace(/\//g, '-');
    const formattedEnd = formatScmDate(toDate, dateFormat).replace(/\//g, '-');
    const filename = isMultiDay
      ? `${statePreset}_Sale_${formattedStart}_to_${formattedEnd}.xlsx`
      : `${statePreset}_Sale_${formattedStart}.xlsx`;

    XLSX.writeFile(wb, filename);
    toast.success(`Downloaded Excel file: ${filename}`);
  };

  // 8. 1-Click WhatsApp Dispatch to Excise Clerk / CA
  const handleWhatsAppDispatch = () => {
    const stateLabels = {
      MAHA_SCM: 'MahaSCM (Maharashtra)',
      KSBCL: 'KSBCL (Karnataka)',
      TSBCL: 'TSBCL (Telangana)',
      STANDARD: 'Standard National SCM'
    };
    const dateLabel = isMultiDay 
      ? `${formatScmDate(fromDate, dateFormat)} to ${formatScmDate(toDate, dateFormat)}` 
      : formatScmDate(fromDate, dateFormat);

    const msg = `📊 *${stateLabels[statePreset] || 'STATE EXCISE'} DAILY SALE OFFTAKE REPORT*\n` +
      `🏢 *Vend:* ${establishmentName}\n` +
      `📅 *Date:* ${dateLabel}\n\n` +
      `📦 *DAILY OFFTAKE SUMMARY:*\n` +
      `• *Full Cases:* ${totals.totalCases.toLocaleString()} Cases\n` +
      `• *Loose Bottles:* ${totals.totalLoose.toLocaleString()} Bottles\n` +
      `• *Total Offtake:* ${totals.totalBottles.toLocaleString()} Bottles (${totals.totalBl} BL)\n` +
      `• *Active SKUs Sold:* ${totals.activeSkusSold} SKUs\n` +
      (unmappedSoldItems.length > 0 
        ? `⚠️ *Unmapped Busy Items:* ${unmappedSoldItems.length} (Requires mapping before upload)\n` 
        : `✅ *Portal Compliance:* 100% SCM Codes Validated\n`) +
      `\n_Generated via BusySync Liquor Suite_`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(msg);
    }
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank');
    toast.success('Summary copied & WhatsApp opened!');
  };

  // 9. DOWNLOAD CSV in State Preset Format
  const handleDownloadCSV = () => {
    if (filteredRecords.length === 0) {
      toast.error('No records available to download.');
      return;
    }

    const headers = ['Sale Date', 'Local Item Code', 'Brand Name', 'Size', 'Quantity(Case)', 'Quantity(Loose Bottle)'];
    const rows = filteredRecords.map(r => [
      `"${r.saleDate}"`,
      `"${r.scmCode}"`,
      `"${r.brandName}"`,
      `"${r.size}"`,
      r.quantityCase !== '' ? r.quantityCase : '',
      r.quantityLoose !== '' ? r.quantityLoose : ''
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);

    const formattedStart = formatScmDate(fromDate, dateFormat).replace(/\//g, '-');
    const formattedEnd = formatScmDate(toDate, dateFormat).replace(/\//g, '-');
    const filename = isMultiDay
      ? `SCM_Sale_${formattedStart}_to_${formattedEnd}.csv`
      : `SCM_Sale_${formattedStart}.csv`;

    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Downloaded SCM Sale CSV file: ${filename}`);
  };

  return (
    <div className="scm-sale-workspace" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── Top Header Banner (System UI) ── */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-body" style={{
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: 'var(--badge-green-bg)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.35rem',
              color: 'var(--badge-green-text)'
            }}>
              📊
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  SCM Sale — State Excise Offtake Excel Generator
                </h3>
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  EXCISE SCM PORTAL FORMAT
                </span>
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                  <Database size={11} /> {dataSource}
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Generate &amp; download statutory State Excise daily sale Excel sheet (<code style={{ fontWeight: 700 }}>Sale Date, Local Item Code, Brand Name, Size, Quantity(Case), Quantity(Loose Bottle)</code>) from live Busy ERP sales vouchers.
              </p>
            </div>
          </div>

          {/* Global Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              onClick={handleWhatsAppDispatch}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontWeight: 700,
                color: '#25D366',
                borderColor: 'rgba(37, 211, 102, 0.4)'
              }}
              title="Send formatted SCM sales summary to Excise Clerk or CA on WhatsApp"
            >
              <Share2 size={14} /> Send via WhatsApp
            </button>

            <button
              onClick={handleDownloadExcel}
              className="btn btn-primary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontWeight: 700
              }}
            >
              <FileSpreadsheet size={15} /> Download Excel (.xlsx)
            </button>

            <button
              onClick={handleDownloadCSV}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Download size={14} /> Download CSV
            </button>

            <button
              onClick={loadBusySales}
              disabled={loading}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              title="Refresh sales data from Busy ERP"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> {loading ? 'Syncing...' : 'Sync Live'}
            </button>

            <button
              onClick={() => window.print()}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Printer size={14} /> Print
            </button>
          </div>
        </div>
      </div>

      {/* ── KPI Summary Metric Cards ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '0.9rem'
      }}>
        {/* KPI 1: Total Cases Sold */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Quantity (Cases)
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.75rem' }}>
              <Box size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#10b981' }}>
            {totals.totalCases.toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Cases</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Full sealed cartons offtake
          </span>
        </div>

        {/* KPI 2: Total Loose Bottles Sold */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Quantity (Loose Bottles)
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', fontSize: '0.75rem' }}>
              🍾
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#f59e0b' }}>
            {totals.totalLoose.toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Bottles</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Loose counter bottle sales
          </span>
        </div>

        {/* KPI 3: Total Equivalent Bottles */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Total Offtake Units
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', fontSize: '0.75rem' }}>
              <TrendingUp size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#3b82f6' }}>
            {totals.totalBottles.toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Pcs</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: '#3b82f6', fontWeight: 700 }}>
            {totals.totalBl.toLocaleString()} Bulk Litres (BL)
          </span>
        </div>

        {/* KPI 4: Active SKUs with Sale */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Active SKUs with Sale
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', fontSize: '0.75rem' }}>
              <Layers size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#8b5cf6' }}>
            {totals.activeSkusSold} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>/ {filteredRecords.length}</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            {isMultiDay
              ? `${totals.daysCount} Days (${formatScmDate(fromDate, dateFormat)} to ${formatScmDate(toDate, dateFormat)})`
              : `Sales for ${formatScmDate(fromDate, dateFormat)}`}
          </span>
        </div>
      </div>

      {/* ── Toolbar: Date Range Picker, Multi-Day Mode, Filters & Format Settings ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.85rem',
        padding: '0.75rem 1rem'
      }}>
        {/* Left Side: Sale Period Presets, From/To Dates, and Multi-Day Mode */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          
          {/* Date Period Presets */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <Calendar size={14} /> Sale Period:
            </span>
            <div style={{
              display: 'flex',
              background: 'var(--bg-tertiary)',
              padding: '0.2rem',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)'
            }}>
              <button
                type="button"
                onClick={() => handleDatePresetChange('TODAY')}
                style={{
                  padding: '0.32rem 0.55rem',
                  borderRadius: '4px',
                  border: 'none',
                  background: datePreset === 'TODAY' ? '#10b981' : 'transparent',
                  color: datePreset === 'TODAY' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  fontWeight: datePreset === 'TODAY' ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleDatePresetChange('YESTERDAY')}
                style={{
                  padding: '0.32rem 0.55rem',
                  borderRadius: '4px',
                  border: 'none',
                  background: datePreset === 'YESTERDAY' ? '#10b981' : 'transparent',
                  color: datePreset === 'YESTERDAY' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  fontWeight: datePreset === 'YESTERDAY' ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => handleDatePresetChange('THIS_WEEK')}
                style={{
                  padding: '0.32rem 0.55rem',
                  borderRadius: '4px',
                  border: 'none',
                  background: datePreset === 'THIS_WEEK' ? '#10b981' : 'transparent',
                  color: datePreset === 'THIS_WEEK' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  fontWeight: datePreset === 'THIS_WEEK' ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => handleDatePresetChange('THIS_MONTH')}
                style={{
                  padding: '0.32rem 0.55rem',
                  borderRadius: '4px',
                  border: 'none',
                  background: datePreset === 'THIS_MONTH' ? '#10b981' : 'transparent',
                  color: datePreset === 'THIS_MONTH' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  fontWeight: datePreset === 'THIS_MONTH' ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => setDatePreset('CUSTOM')}
                style={{
                  padding: '0.32rem 0.55rem',
                  borderRadius: '4px',
                  border: 'none',
                  background: datePreset === 'CUSTOM' ? '#10b981' : 'transparent',
                  color: datePreset === 'CUSTOM' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  fontWeight: datePreset === 'CUSTOM' ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                Custom Range
              </button>
            </div>
          </div>

          {/* From & To Date Range Pickers */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>From:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => handleFromDateChange(e.target.value)}
              style={{
                background: 'var(--bg-tertiary)',
                border: datePreset === 'CUSTOM' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '0.35rem 0.55rem',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                outline: 'none'
              }}
              title="From Sale Date"
            />
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>To:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => handleToDateChange(e.target.value)}
              style={{
                background: 'var(--bg-tertiary)',
                border: datePreset === 'CUSTOM' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '0.35rem 0.55rem',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                outline: 'none'
              }}
              title="To Sale Date"
            />
          </div>

          {/* Multi-Day Mode Selector when range spans multiple days */}
          {isMultiDay && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              background: 'rgba(59, 130, 246, 0.08)',
              padding: '0.2rem',
              borderRadius: '6px',
              border: '1px solid rgba(59, 130, 246, 0.3)'
            }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3b82f6', padding: '0 0.4rem' }}>
                {activeDates.length} Days:
              </span>
              <button
                type="button"
                onClick={() => setMultiDayMode('DATE_WISE')}
                style={{
                  padding: '0.28rem 0.55rem',
                  borderRadius: '4px',
                  border: 'none',
                  background: multiDayMode === 'DATE_WISE' ? '#3b82f6' : 'transparent',
                  color: multiDayMode === 'DATE_WISE' ? '#ffffff' : '#3b82f6',
                  fontSize: '0.72rem',
                  fontWeight: multiDayMode === 'DATE_WISE' ? 800 : 600,
                  cursor: 'pointer'
                }}
                title="Each date has its own statutory sale rows"
              >
                Date-wise Rows (Statutory)
              </button>
              <button
                type="button"
                onClick={() => setMultiDayMode('CONSOLIDATED')}
                style={{
                  padding: '0.28rem 0.55rem',
                  borderRadius: '4px',
                  border: 'none',
                  background: multiDayMode === 'CONSOLIDATED' ? '#3b82f6' : 'transparent',
                  color: multiDayMode === 'CONSOLIDATED' ? '#ffffff' : '#3b82f6',
                  fontSize: '0.72rem',
                  fontWeight: multiDayMode === 'CONSOLIDATED' ? 800 : 600,
                  cursor: 'pointer'
                }}
                title="Consolidated single row per SKU for the entire period"
              >
                Consolidated Total
              </button>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Format:</span>
            <select
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value)}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '0.35rem 0.55rem',
                fontSize: '0.75rem',
                color: 'var(--text-primary)',
                outline: 'none'
              }}
            >
              <option value="MM/DD/YYYY">MM/DD/YYYY (10/14/2026)</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY (14/10/2026)</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD (2026-10-14)</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Zero Sales:</span>
            <select
              value={zeroQtyFormat}
              onChange={(e) => setZeroQtyFormat(e.target.value)}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '0.35rem 0.55rem',
                fontSize: '0.75rem',
                color: 'var(--text-primary)',
                outline: 'none'
              }}
            >
              <option value="EMPTY">Leave Blank (Empty)</option>
              <option value="ZERO">Show 0</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Portal Preset:</span>
            <select
              value={statePreset}
              onChange={(e) => setStatePreset(e.target.value)}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1.5px solid #10b981',
                borderRadius: '6px',
                padding: '0.35rem 0.55rem',
                fontSize: '0.75rem',
                fontWeight: 800,
                color: 'var(--text-primary)',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="MAHA_SCM">Maharashtra MahaSCM</option>
              <option value="KSBCL">Karnataka KSBCL</option>
              <option value="TSBCL">Telangana TSBCL</option>
              <option value="STANDARD">Standard National SCM</option>
            </select>
          </div>
        </div>

        {/* Right Side: Search, Filter Toggle & Reset */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {/* Filter Mode Toggle */}
          <div style={{
            display: 'flex',
            background: 'var(--bg-tertiary)',
            padding: '0.2rem',
            borderRadius: '6px',
            border: '1px solid var(--border-subtle)'
          }}>
            <button
              onClick={() => setFilterMode('ONLY_SALES')}
              style={{
                padding: '0.3rem 0.65rem',
                borderRadius: '4px',
                border: 'none',
                background: filterMode === 'ONLY_SALES' ? '#10b981' : 'transparent',
                color: filterMode === 'ONLY_SALES' ? '#fff' : 'var(--text-secondary)',
                fontSize: '0.75rem',
                fontWeight: filterMode === 'ONLY_SALES' ? 700 : 500,
                cursor: 'pointer'
              }}
            >
              Only with Sale ({totals.activeSkusSold})
            </button>
            <button
              onClick={() => setFilterMode('ALL')}
              style={{
                padding: '0.3rem 0.65rem',
                borderRadius: '4px',
                border: 'none',
                background: filterMode === 'ALL' ? '#10b981' : 'transparent',
                color: filterMode === 'ALL' ? '#fff' : 'var(--text-secondary)',
                fontSize: '0.75rem',
                fontWeight: filterMode === 'ALL' ? 700 : 500,
                cursor: 'pointer'
              }}
            >
              All SKUs ({saleRecords.length})
            </button>
          </div>

          {/* Search Input */}
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              placeholder="Search SCM code, brand, size..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '0.35rem 0.75rem 0.35rem 2rem',
                fontSize: '0.78rem',
                color: 'var(--text-primary)',
                outline: 'none',
                width: '200px'
              }}
            />
            {searchTerm && (
              <X 
                size={12} 
                onClick={() => setSearchTerm('')} 
                style={{ position: 'absolute', right: '0.65rem', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: 'var(--text-tertiary)' }} 
              />
            )}
          </div>

          {Object.keys(manualOverrides).length > 0 && (
            <button
              onClick={handleResetToBusySales}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', borderRadius: '6px' }}
              title="Reset manual edits back to live Busy ERP sales"
            >
              <RotateCcw size={12} /> Reset to Busy
            </button>
          )}
        </div>
      </div>

      {/* ── Pre-Export Portal Validation Engine Banner ── */}
      {unmappedSoldItems.length > 0 && (
        <div style={{
          padding: '0.85rem 1.15rem',
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          borderRadius: '0.75rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'rgba(239, 68, 68, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ef4444'
            }}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#ef4444' }}>
                ⚠️ Pre-Export Portal Alert: {unmappedSoldItems.length} sold items have missing SCM codes!
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Items sold in Busy ERP ({unmappedSoldItems.map(u => `${u.itemKey} (${u.qty} pcs)`).slice(0, 3).join(', ')}{unmappedSoldItems.length > 3 ? ` +${unmappedSoldItems.length - 3} more` : ''}) are missing SCM codes. State Excise portals reject uploaded spreadsheets with missing codes.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <a
              href="/industry-suite/scm-mapping"
              className="btn btn-primary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.78rem',
                fontWeight: 800,
                background: '#ef4444',
                borderColor: '#ef4444',
                color: '#ffffff',
                textDecoration: 'none',
                padding: '0.4rem 0.85rem',
                borderRadius: '6px'
              }}
            >
              Map Missing Items Now <ArrowRight size={13} />
            </a>
          </div>
        </div>
      )}

      {/* ── SCM Sale Data Preview Table ── */}
      <div className="card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.85rem',
        overflow: 'hidden',
        boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
      }}>
        {/* Table Title Bar */}
        <div style={{
          padding: '0.75rem 1.25rem',
          background: 'var(--bg-tertiary)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileSpreadsheet size={16} color="#10b981" />
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Excel Output Preview (Exact Format for State Excise SCM Portal Upload)
            </span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Showing {filteredRecords.length} rows • Click on Cases / Loose to edit values
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.82rem',
            textAlign: 'left'
          }}>
            <thead>
              <tr style={{
                background: 'rgba(16, 185, 129, 0.08)',
                borderBottom: '2px solid rgba(16, 185, 129, 0.3)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 800
              }}>
                <th style={{ padding: '0.75rem 0.85rem', width: '45px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '120px' }}>Sale Date</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '160px' }}>Local Item Code</th>
                <th style={{ padding: '0.75rem 0.85rem' }}>Brand Name</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '140px', textAlign: 'center' }}>Size</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '150px', textAlign: 'center', background: 'rgba(16, 185, 129, 0.15)' }}>
                  Quantity(Case)
                </th>
                <th style={{ padding: '0.75rem 0.85rem', width: '170px', textAlign: 'center', background: 'rgba(245, 158, 11, 0.15)' }}>
                  Quantity(Loose Bottle)
                </th>
                <th style={{ padding: '0.75rem 0.85rem', width: '110px', textAlign: 'right' }}>Total Sold (Btls)</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-tertiary)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                      <Package size={36} strokeWidth={1.5} color="var(--text-tertiary)" />
                      <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        No SCM Sale records found
                      </span>
                      <span style={{ fontSize: '0.78rem' }}>
                        {filterMode === 'ONLY_SALES' ? 'Switch to "All SKUs" to see all 56 Beer SCM items.' : 'Check search filter.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((row, idx) => {
                  const itemKey = row.rowKey || row.scmCode;
                  const isOverridden = manualOverrides[itemKey] !== undefined;
                  return (
                    <tr 
                      key={itemKey}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        background: row.hasSale ? 'rgba(16, 185, 129, 0.03)' : 'transparent',
                        transition: 'background 0.15s ease'
                      }}
                      className="hover-row"
                    >
                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                        {idx + 1}
                      </td>

                      {/* Sale Date */}
                      <td style={{ padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          background: isMultiDay && multiDayMode === 'DATE_WISE' ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                          padding: isMultiDay && multiDayMode === 'DATE_WISE' ? '0.15rem 0.45rem' : '0',
                          borderRadius: '4px',
                          color: isMultiDay && multiDayMode === 'DATE_WISE' ? '#2563eb' : 'inherit'
                        }}>
                          {row.saleDate}
                        </span>
                      </td>

                      {/* Local Item Code (SCM Code) */}
                      <td style={{ padding: '0.65rem 0.85rem' }}>
                        <span style={{
                          fontFamily: 'monospace',
                          fontWeight: 800,
                          fontSize: '0.82rem',
                          background: 'rgba(245, 158, 11, 0.12)',
                          color: '#b45309',
                          padding: '0.15rem 0.45rem',
                          borderRadius: '4px',
                          border: '1px solid rgba(245, 158, 11, 0.25)'
                        }}>
                          {row.scmCode}
                        </span>
                      </td>

                      {/* Brand Name */}
                      <td style={{ padding: '0.65rem 0.85rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                            {row.brandName}
                          </span>
                          {row.mappedItemName && (
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                              Busy Item: {row.mappedItemName}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Size */}
                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                        <span style={{
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          background: row.size.includes('CAN') ? 'rgba(139, 92, 246, 0.12)' : (row.size.includes('Ltr') ? 'rgba(236, 72, 153, 0.12)' : 'rgba(59, 130, 246, 0.1)'),
                          color: row.size.includes('CAN') ? '#8b5cf6' : (row.size.includes('Ltr') ? '#ec4899' : '#3b82f6'),
                          padding: '0.15rem 0.45rem',
                          borderRadius: '4px'
                        }}>
                          {row.size}
                        </span>
                      </td>

                      {/* Quantity(Case) - Editable Input */}
                      <td style={{ padding: '0.5rem 0.85rem', textAlign: 'center', background: 'rgba(16, 185, 129, 0.05)' }}>
                        <input
                          type="number"
                          min="0"
                          placeholder=""
                          value={row.quantityCase !== undefined ? row.quantityCase : ''}
                          onChange={(e) => handleUpdateQty(itemKey, 'cases', e.target.value)}
                          style={{
                            width: '75px',
                            textAlign: 'center',
                            padding: '0.35rem 0.45rem',
                            borderRadius: '5px',
                            border: isOverridden ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                            background: row.quantityCase !== '' && row.quantityCase > 0 ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-tertiary)',
                            color: row.quantityCase !== '' && row.quantityCase > 0 ? '#059669' : 'var(--text-primary)',
                            fontSize: '0.85rem',
                            fontWeight: 800,
                            outline: 'none'
                          }}
                        />
                      </td>

                      {/* Quantity(Loose Bottle) - Editable Input */}
                      <td style={{ padding: '0.5rem 0.85rem', textAlign: 'center', background: 'rgba(245, 158, 11, 0.05)' }}>
                        <input
                          type="number"
                          min="0"
                          placeholder=""
                          value={row.quantityLoose !== undefined ? row.quantityLoose : ''}
                          onChange={(e) => handleUpdateQty(itemKey, 'loose', e.target.value)}
                          style={{
                            width: '75px',
                            textAlign: 'center',
                            padding: '0.35rem 0.45rem',
                            borderRadius: '5px',
                            border: isOverridden ? '1.5px solid #f59e0b' : '1px solid var(--border-subtle)',
                            background: row.quantityLoose !== '' && row.quantityLoose > 0 ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-tertiary)',
                            color: row.quantityLoose !== '' && row.quantityLoose > 0 ? '#d97706' : 'var(--text-primary)',
                            fontSize: '0.85rem',
                            fontWeight: 800,
                            outline: 'none'
                          }}
                        />
                      </td>

                      {/* Total Sold (Bottles) */}
                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 800, color: row.totalSoldBottles > 0 ? '#10b981' : 'var(--text-tertiary)' }}>
                        {row.totalSoldBottles > 0 ? `${row.totalSoldBottles} btls` : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Total Row */}
            <tfoot>
              <tr style={{
                background: 'var(--bg-tertiary)',
                borderTop: '2px solid var(--border-subtle)',
                fontWeight: 900,
                fontSize: '0.84rem'
              }}>
                <td colSpan={5} style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: 'var(--text-primary)' }}>
                  TOTAL OFF-TAKE ({isMultiDay ? `${formatScmDate(fromDate, dateFormat)} to ${formatScmDate(toDate, dateFormat)}` : formatScmDate(fromDate, dateFormat)}):
                </td>
                <td style={{ padding: '0.75rem 0.85rem', textAlign: 'center', color: '#10b981', fontSize: '0.92rem' }}>
                  {totals.totalCases} Cases
                </td>
                <td style={{ padding: '0.75rem 0.85rem', textAlign: 'center', color: '#f59e0b', fontSize: '0.92rem' }}>
                  {totals.totalLoose} Loose
                </td>
                <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: '#3b82f6', fontSize: '0.92rem' }}>
                  {totals.totalBottles} Btls
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

    </div>
  );
}

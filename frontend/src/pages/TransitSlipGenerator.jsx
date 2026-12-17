/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  Truck, FileText, Calendar, Search, CheckSquare, Square,
  Printer, Download, Share2, RefreshCw, User, Phone, MapPin,
  Package, ChevronDown, ChevronUp, Clock, CheckCircle2, AlertCircle,
  Eye, History, ArrowRight, Save, Trash2, Copy, ExternalLink,
  Layers, ShieldCheck, Filter, Hash, Building2, ArrowUp, ArrowDown,
  Navigation, Scale, Send, Check, X, AlertTriangle, IndianRupee,
  Boxes, SplitSquareVertical, Globe, Smartphone, RotateCcw
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

/* ── Number and Date Formatters ────────────────────────────────────────────── */
const fmtQty = (v) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);
const fmtCurr = (v) => {
  if (typeof window !== 'undefined' && (
    localStorage.getItem('busysync_hide_sale_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_all_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_numbers') === 'true' ||
    document.documentElement.getAttribute('data-hide-sales') === 'true' ||
    document.documentElement.getAttribute('data-hide-numbers') === 'true'
  )) {
    return '₹ ••••••';
  }
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
};
const fmtDate = (d) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return String(d);
  }
};

/* ── Weight Estimator Helper ──────────────────────────────────────────────── */
function estimateItemWeightKg(itemName, qty) {
  if (!itemName) return (qty || 1) * 1;
  const name = String(itemName).toUpperCase();
  const q = Number(qty) || 0;

  // Patterns like 50KG, 45 KG, 25KG
  const kgMatch = name.match(/(\d+(?:\.\d+)?)\s*(?:KG|KGS|KILO)/i);
  if (kgMatch) return parseFloat(kgMatch[1]) * q;

  // Patterns like 500GM, 250 GM, 100G
  const gmMatch = name.match(/(\d+(?:\.\d+)?)\s*(?:GM|GMS|GRAM|G)\b/i);
  if (gmMatch) return (parseFloat(gmMatch[1]) / 1000) * q;

  // Patterns like 5LTR, 1 LTR, 500ML
  const ltrMatch = name.match(/(\d+(?:\.\d+)?)\s*(?:LTR|LITRE|LITER|L)\b/i);
  if (ltrMatch) return parseFloat(ltrMatch[1]) * 1.1 * q; // Approx liquid density

  const mlMatch = name.match(/(\d+(?:\.\d+)?)\s*(?:ML)\b/i);
  if (mlMatch) return (parseFloat(mlMatch[1]) / 1000) * 1.1 * q;

  // Agri defaults by keywords
  if (name.includes('UREA') || name.includes('DAP') || name.includes('MOP') || name.includes('NPK') || name.includes('FERTILIZER') || name.includes('KHAT')) {
    return 45 * q; // Average fertilizer bag is 45-50kg
  }
  if (name.includes('SEED') || name.includes('BIJ') || name.includes('BIYANE')) {
    return 10 * q; // Average seed pack
  }

  // Default fallback: 1 kg per unit
  return 1 * q;
}

const VEHICLE_PRESETS = [
  { label: 'Tempo / Pick-up (1.5 Ton)', capacityKg: 1500 },
  { label: 'Bolero Maxi Truck (1.8 Ton)', capacityKg: 1800 },
  { label: 'Tata 407 / Eicher (2.5 Ton)', capacityKg: 2500 },
  { label: 'Mini Truck (3.5 Ton)', capacityKg: 3500 },
  { label: 'Heavy Truck (7.5 Ton)', capacityKg: 7500 },
  { label: 'Custom Capacity', capacityKg: 2000 }
];

const TransitSlipGenerator = () => {
  const { selectedCompany } = useAuth();
  const printRef = useRef(null);

  const getApiBase = () => {
    if (window.location.protocol === 'https:' || !window.location.port || window.location.port === '80' || window.location.port === '443' || window.location.port === '3001' || window.location.port === '5173') {
      return '';
    }
    const host = window.location.hostname || 'localhost';
    return `${window.location.protocol}//${host}:${window.location.port || '3001'}`;
  };

  // Active Tab: 'generate' | 'history'
  const [activeTab, setActiveTab] = useState('generate');

  // Sub-view: 'manifest' | 'loading_sheet' | 'both'
  const [printSectionMode, setPrintSectionMode] = useState('both'); // 'both', 'manifest_only', 'loading_sheet_only'
  const [printLanguage, setPrintLanguage] = useState('ENGLISH'); // 'ENGLISH' | 'BILINGUAL' (Marathi + English)

  // Today string
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Filter Bar state
  const [dateFilterMode, setDateFilterMode] = useState('TODAY');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [searchTerm, setSearchTerm] = useState('');

  // Bills Data
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(false);

  // Ordered list of selected bill IDs for Stop 1, Stop 2... sequencing
  const [orderedSelectedIds, setOrderedSelectedIds] = useState([]);

  // Payment Mode and Collection override per bill: { [billId]: { mode: 'COD'|'CREDIT'|'PAID', toCollect: number } }
  const [paymentOverrides, setPaymentOverrides] = useState({});

  // Transit Slip Details
  const [slipNo, setSlipNo] = useState(`TS-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`);
  const [dispatchDate, setDispatchDate] = useState(todayStr);
  const [salesmanName, setSalesmanName] = useState('');
  const [salesmanPhone, setSalesmanPhone] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [vehicleCapacityKg, setVehicleCapacityKg] = useState(2500);
  const [routeNotes, setRouteNotes] = useState('');
  const [showValuesOnSlip, setShowValuesOnSlip] = useState(true);

  // Per-Slip Settings: Map Integration & Payments
  const [enableMaps, setEnableMaps] = useState(() => {
    const saved = localStorage.getItem('busysync_transit_enable_maps');
    return saved !== null ? saved === 'true' : true;
  });
  const [enablePayments, setEnablePayments] = useState(() => {
    const saved = localStorage.getItem('busysync_transit_enable_payments');
    return saved !== null ? saved === 'true' : true;
  });
  const [enableBatchNumber, setEnableBatchNumber] = useState(() => {
    const saved = localStorage.getItem('busysync_transit_enable_batch_number');
    return saved !== null ? saved === 'true' : true;
  });

  const toggleEnableMaps = () => {
    setEnableMaps(prev => {
      const next = !prev;
      localStorage.setItem('busysync_transit_enable_maps', String(next));
      return next;
    });
  };

  const toggleEnablePayments = () => {
    setEnablePayments(prev => {
      const next = !prev;
      localStorage.setItem('busysync_transit_enable_payments', String(next));
      return next;
    });
  };

  const toggleEnableBatchNumber = () => {
    setEnableBatchNumber(prev => {
      const next = !prev;
      localStorage.setItem('busysync_transit_enable_batch_number', String(next));
      return next;
    });
  };

  // Suggestions
  const [knownSalesmen, setKnownSalesmen] = useState([]);
  const [knownVehicles, setKnownVehicles] = useState([]);

  // Shop / Company Details for Print Header & Global Footer
  const [shopDetails, setShopDetails] = useState({
    name: selectedCompany?.name || 'Agri Business Center',
    address: selectedCompany?.address || '',
    gstin: selectedCompany?.gstin || '',
    phone: '',
    universalPdfFooterText: ''
  });

  // History state
  const [savedSlips, setSavedSlips] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [savingSlip, setSavingSlip] = useState(false);
  const [expandedHistorySlipId, setExpandedHistorySlipId] = useState(null);

  // WhatsApp Sending States
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waTargetPhone, setWaTargetPhone] = useState('');
  const [waSending, setWaSending] = useState(false);
  const [waAttachPdf, setWaAttachPdf] = useState(true);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // Expanded items in bill selector
  const [expandedBillId, setExpandedBillId] = useState(null);

  // Fetch Bills from API
  const fetchBills = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('busysync_token') || '';
      const params = new URLSearchParams();

      if (dateFilterMode === 'TODAY') {
        params.set('date', todayStr);
      } else if (dateFilterMode === 'YESTERDAY') {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        params.set('date', y.toISOString().slice(0, 10));
      } else if (dateFilterMode === 'THIS_WEEK') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        params.set('startDate', d.toISOString().slice(0, 10));
        params.set('endDate', todayStr);
      } else if (dateFilterMode === 'THIS_MONTH') {
        const d = new Date();
        const mStr = String(d.getMonth() + 1).padStart(2, '0');
        const first = `${d.getFullYear()}-${mStr}-01`;
        params.set('startDate', first);
        params.set('endDate', todayStr);
      } else {
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
      }

      if (searchTerm.trim()) {
        params.set('search', searchTerm.trim());
      }

      const selectedFyId = localStorage.getItem('selectedFyId');
      if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL' && selectedFyId !== 'null' && selectedFyId !== 'undefined') {
        params.set('financialYearId', selectedFyId);
      }

      if (selectedCompany?.id) {
        params.set('companyId', selectedCompany.id);
      }

      const res = await fetch(`${getApiBase()}/api/transit-slip/bills?${params.toString()}`, {
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        }
      });

      if (!res.ok) {
        let msg = `Server returned ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson && errJson.error) msg = errJson.error;
        } catch (_) {}
        throw new Error(msg);
      }

      const json = await res.json();
      if (json.success && Array.isArray(json.bills)) {
        setBills(json.bills);
        // Retain selections if they still exist in the newly loaded bills
        setOrderedSelectedIds(prev => prev.filter(id => json.bills.some(b => b.id === id)));
      } else {
        setBills([]);
      }
    } catch (err) {
      console.error('[TransitSlip] fetch bills error:', err);
      toast.error(`Could not load bills: ${err.message || 'Please try again.'}`);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Shop Profile Details
  const fetchShopProfile = async () => {
    try {
      const token = localStorage.getItem('busysync_token') || '';
      const compId = selectedCompany?.id || '';
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shop-profile?companyId=${encodeURIComponent(compId)}`, {
        headers: { 'Authorization': token ? `Bearer ${token}` : '' }
      });
      if (res.ok) {
        const data = await res.json();
        setShopDetails({
          name: data.shopName || selectedCompany?.name || 'Agri Business Center',
          address: data.shopAddress || selectedCompany?.address || '',
          gstin: data.gstin || selectedCompany?.gstin || '',
          phone: data.shopPhone || '',
          universalPdfFooterText: data.universalPdfFooterText || ''
        });
      }
    } catch (err) {
      console.warn('[TransitSlip] Using company context for profile');
    }
  };

  // Fetch Suggestions
  const fetchSuggestions = async () => {
    try {
      const token = localStorage.getItem('busysync_token') || '';
      const res = await fetch(`${getApiBase()}/api/transit-slip/salesmen`, {
        headers: { 'Authorization': token ? `Bearer ${token}` : '' }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.salesmen) setKnownSalesmen(data.salesmen);
        if (data.vehicles) setKnownVehicles(data.vehicles);
      }
    } catch (err) {
      // Non-fatal
    }
  };

  // Fetch Slips History
  const fetchHistory = async () => {
    setHistoryLoading(true);
    try {
      const token = localStorage.getItem('busysync_token') || '';
      const res = await fetch(`${getApiBase()}/api/transit-slip/history`, {
        headers: { 'Authorization': token ? `Bearer ${token}` : '' }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.slips)) {
          setSavedSlips(data.slips);
        }
      }
    } catch (err) {
      console.error('[TransitSlip] History fetch error:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    fetchBills();
    fetchShopProfile();
    fetchSuggestions();
    fetchHistory();
  }, [dateFilterMode, startDate, endDate]);

  // Toggle Single Bill selection and maintain ordered sequence
  const toggleSelectBill = (id) => {
    setOrderedSelectedIds(prev => {
      if (prev.includes(id)) {
        return prev.filter(x => x !== id);
      } else {
        return [...prev, id];
      }
    });
  };

  // Select / Deselect All
  const handleSelectAll = () => {
    if (orderedSelectedIds.length === bills.length && bills.length > 0) {
      setOrderedSelectedIds([]);
    } else {
      setOrderedSelectedIds(bills.map(b => b.id));
    }
  };

  // Reorder Stops Up and Down
  const moveStopUp = (index, e) => {
    e.stopPropagation();
    if (index <= 0) return;
    setOrderedSelectedIds(prev => {
      const copy = [...prev];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  };

  const moveStopDown = (index, e) => {
    e.stopPropagation();
    if (index >= orderedSelectedIds.length - 1) return;
    setOrderedSelectedIds(prev => {
      const copy = [...prev];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  };

  // Ordered Selected Bills Array
  const selectedBills = useMemo(() => {
    const billMap = new Map(bills.map(b => [b.id, b]));
    return orderedSelectedIds
      .map((id, idx) => {
        const b = billMap.get(id);
        if (!b) return null;
        const override = paymentOverrides[id] || {};
        const paymentMode = override.mode || b.defaultPaymentMode || (b.totalAmt > 0 ? 'COD' : 'PAID');
        const toCollect = override.toCollect !== undefined 
          ? override.toCollect 
          : (paymentMode === 'COD' 
              ? (b.defaultToCollect !== undefined ? b.defaultToCollect : b.totalAmt) 
              : 0);
        return {
          ...b,
          stopNumber: idx + 1,
          paymentMode,
          toCollect
        };
      })
      .filter(Boolean);
  }, [bills, orderedSelectedIds, paymentOverrides]);

  // Consolidated Warehouse Loading Summary (Group identical items across all bills)
  const warehouseLoadingSheet = useMemo(() => {
    const itemMap = new Map();
    let totalEstWeightKg = 0;

    selectedBills.forEach(b => {
      (b.items || []).forEach(item => {
        const key = item.itemName.trim().toUpperCase();
        const estWeight = estimateItemWeightKg(item.itemName, item.qty);
        totalEstWeightKg += estWeight;
        const caseSize = item.caseSize || null;

        if (!itemMap.has(key)) {
          itemMap.set(key, {
            name: item.itemName,
            totalQty: item.qty,
            caseSize,
            batches: new Set(item.batchNumber ? [item.batchNumber] : []),
            partiesCount: 1,
            estWeightKg: estWeight
          });
        } else {
          const entry = itemMap.get(key);
          entry.totalQty += item.qty;
          if (!entry.caseSize && caseSize) entry.caseSize = caseSize;
          if (item.batchNumber) entry.batches.add(item.batchNumber);
          entry.partiesCount += 1;
          entry.estWeightKg += estWeight;
        }
      });
    });

    let totalCases = 0;
    let totalLoose = 0;

    const items = Array.from(itemMap.values()).map(entry => {
      let casesText = '—';
      let fullCases = 0;
      let looseQty = 0;
      if (entry.caseSize && entry.caseSize > 0) {
        fullCases = Math.floor(entry.totalQty / entry.caseSize);
        looseQty = Math.round((entry.totalQty % entry.caseSize) * 100) / 100;
        totalCases += fullCases;
        totalLoose += looseQty;
        if (fullCases > 0 && looseQty > 0) {
          casesText = `${fullCases} Case${fullCases > 1 ? 's' : ''} + ${looseQty}`;
        } else if (fullCases > 0) {
          casesText = `${fullCases} Case${fullCases > 1 ? 's' : ''}`;
        } else if (looseQty > 0) {
          casesText = `${looseQty} Loose`;
        }
      }

      return {
        ...entry,
        fullCases,
        looseQty,
        casesText,
        batches: Array.from(entry.batches)
      };
    });

    return {
      items,
      distinctSkuCount: items.length,
      totalEstWeightKg: Math.round(totalEstWeightKg * 10) / 10,
      totalCases,
      totalLoose
    };
  }, [selectedBills]);

  // Aggregate Totals
  const totalSelectedQty = useMemo(() => {
    return selectedBills.reduce((acc, b) => acc + (b.totalQty || 0), 0);
  }, [selectedBills]);

  const totalSelectedAmt = useMemo(() => {
    return selectedBills.reduce((acc, b) => acc + (b.totalAmt || 0), 0);
  }, [selectedBills]);

  const totalCashToCollect = useMemo(() => {
    return selectedBills.reduce((acc, b) => acc + (b.paymentMode === 'COD' ? (b.toCollect || 0) : 0), 0);
  }, [selectedBills]);

  // Capacity status
  const loadPercentage = useMemo(() => {
    if (!vehicleCapacityKg || vehicleCapacityKg <= 0) return 0;
    return Math.round((warehouseLoadingSheet.totalEstWeightKg / vehicleCapacityKg) * 100);
  }, [warehouseLoadingSheet.totalEstWeightKg, vehicleCapacityKg]);

  // Update Payment Status per bill
  const handlePaymentModeChange = (billId, mode, amount) => {
    const bill = bills.find(b => b.id === billId);
    const defaultAmt = bill?.defaultToCollect !== undefined ? bill.defaultToCollect : (bill?.pendingAmt || bill?.totalAmt || 0);
    setPaymentOverrides(prev => ({
      ...prev,
      [billId]: {
        mode,
        toCollect: mode === 'COD' 
          ? (amount !== undefined ? amount : (prev[billId]?.toCollect !== undefined ? prev[billId].toCollect : defaultAmt)) 
          : 0
      }
    }));
  };

  const handleToCollectAmountChange = (billId, val) => {
    const num = parseFloat(val) || 0;
    setPaymentOverrides(prev => ({
      ...prev,
      [billId]: {
        ...(prev[billId] || { mode: 'COD' }),
        toCollect: num
      }
    }));
  };

  // Handle Save Transit Slip
  const handleSaveSlip = async () => {
    if (selectedBills.length === 0) {
      toast.error('Please select at least one bill to generate the transit slip.');
      return;
    }
    if (!salesmanName.trim()) {
      toast.error('Please enter the Salesman Name.');
      return;
    }

    setSavingSlip(true);
    try {
      const host = window.location.hostname || 'localhost';
      const token = localStorage.getItem('busysync_token') || '';
      const payload = {
        slipNo,
        date: dispatchDate,
        salesmanName: salesmanName.trim(),
        salesmanPhone: salesmanPhone.trim(),
        vehicleNo: vehicleNo.trim() || '—',
        vehicleCapacityKg,
        estWeightKg: warehouseLoadingSheet.totalEstWeightKg,
        notes: routeNotes.trim(),
        enableMaps,
        enablePayments,
        enableBatchNumber,
        bills: selectedBills,
        loadingSheet: warehouseLoadingSheet.items,
        totalBills: selectedBills.length,
        grandTotalQty: totalSelectedQty,
        grandTotalAmt: totalSelectedAmt,
        totalCashToCollect: enablePayments ? totalCashToCollect : 0
      };

      const res = await fetch(`${getApiBase()}/api/transit-slip/history`, {
        method: 'POST',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (json.success) {
        toast.success(`Transit Slip ${json.slip.slipNo} saved with ${selectedBills.length} delivery stops!`);
        fetchHistory();
        fetchSuggestions();
      } else {
        toast.error(json.error || 'Failed to save transit slip.');
      }
    } catch (err) {
      console.error('[TransitSlip] Save error:', err);
      toast.error('Failed to save slip to history.');
    } finally {
      setSavingSlip(false);
    }
  };

  // Print Slip
  const handlePrint = () => {
    if (selectedBills.length === 0) {
      toast.error('Please select at least one bill to print transit slip.');
      return;
    }
    window.print();
  };

  // Generate WhatsApp Transit Slip Text
  const buildWhatsAppManifestText = () => {
    let text = `*🚚 GOODS TRANSIT SLIP & DELIVERY DISPATCH*\n`;
    text += `*Slip No:* ${slipNo}\n`;
    text += `*Date:* ${fmtDate(dispatchDate)}\n`;
    text += `*Salesman:* ${salesmanName || '—'} ${salesmanPhone ? `(${salesmanPhone})` : ''}\n`;
    text += `*Vehicle No:* ${vehicleNo || '—'}\n`;
    text += `*Est. Weight:* ${warehouseLoadingSheet.totalEstWeightKg} kg (${fmtQty(warehouseLoadingSheet.totalEstWeightKg / 100)} Qtl)\n`;
    if (routeNotes) text += `*Route:* ${routeNotes}\n`;
    text += `*Total Stops:* ${selectedBills.length} | *Total Qty:* ${fmtQty(totalSelectedQty)}\n`;
    if (enablePayments && totalCashToCollect > 0) {
      text += `*Total Cash to Collect:* ${fmtCurr(totalCashToCollect)}\n`;
    }
    text += `------------------------------------\n\n`;

    // Stops
    selectedBills.forEach((b) => {
      text += `*STOP #${b.stopNumber}: ${b.partyName}*\n`;
      text += `   📍 Address: ${b.address || '—'}\n`;
      if (enableMaps && b.address && b.address !== '—') {
        text += `   🗺️ Map: https://maps.google.com/?q=${encodeURIComponent(b.address)}\n`;
      }
      text += `   📞 Phone: ${b.mobileNo || '—'}\n`;
      text += `   📄 Bill: #${b.vchNo} (${fmtDate(b.date)})\n`;
      text += `   📦 Items & Qty:\n`;
      if (b.items && b.items.length > 0) {
        b.items.forEach(i => {
          let extra = [];
          if (i.caseSize && i.caseSize > 0) {
            const fc = Math.floor(i.qty / i.caseSize);
            const lq = Math.round((i.qty % i.caseSize) * 100) / 100;
            if (fc > 0 && lq > 0) extra.push(`${fc} Cs + ${lq}`);
            else if (fc > 0) extra.push(`${fc} Cs`);
            else if (lq > 0) extra.push(`${lq} Ls`);
          }
          if (enableBatchNumber && i.batchNumber) extra.push(`B: ${i.batchNumber}`);
          const extraStr = extra.length > 0 ? ` (${extra.join(', ')})` : '';
          text += `      • ${i.itemName} - ${i.qty}${extraStr}\n`;
        });
      } else {
        const summary = enableBatchNumber ? b.itemsSummary : (b.itemsSummary || '').replace(/\s*\(B:\s*[^)]+\)/gi, '');
        text += `      • ${summary}\n`;
      }
      text += `   📊 Total Qty: *${fmtQty(b.totalQty)}*\n`;
      if (enablePayments) {
        if (b.paymentMode === 'PAID') {
          text += `   💰 Payment: *PAID* (${b.inferredPaymentMode || 'In Voucher'} - No Cash Due ✅)\n`;
        } else if (b.paymentMode === 'COD') {
          const partialNote = (b.paidAmt && b.paidAmt > 0) ? ` [Paid in Bill: ${fmtCurr(b.paidAmt)}]` : '';
          text += `   💰 Payment: *COD* (Collect: ${fmtCurr(b.toCollect)})${partialNote}\n`;
        } else {
          text += `   💰 Payment: *CREDIT* (Khata / Udhaari)\n`;
        }
      }
      text += `\n`;
    });

    // Loading summary
    text += `------------------------------------\n`;
    text += `*📦 WAREHOUSE LOADING SUMMARY (${warehouseLoadingSheet.distinctSkuCount} SKUs${warehouseLoadingSheet.totalCases > 0 ? `, ${warehouseLoadingSheet.totalCases} Cases` : ''}):*\n`;
    warehouseLoadingSheet.items.forEach(itm => {
      const caseNote = itm.casesText && itm.casesText !== '—' ? ` [${itm.casesText}]` : '';
      text += `• ${itm.name}: *${fmtQty(itm.totalQty)}*${caseNote} (For ${itm.partiesCount} parties)\n`;
    });

    text += `\n*GRAND TOTAL QUANTITY:* ${fmtQty(totalSelectedQty)}\n`;
    if (enablePayments && totalCashToCollect > 0) {
      text += `*TOTAL COD COLLECTION:* ${fmtCurr(totalCashToCollect)}\n`;
    }
    text += `*Dispatched By:* ${shopDetails.name} ${shopDetails.phone ? `(${shopDetails.phone})` : ''}\n`;

    return text;
  };

  // Direct Send Transit Slip to Salesman / Driver (Strictly Internal WhatsApp) with optional PDF attachment
  const handleSendWhatsAppManifest = async () => {
    const target = waTargetPhone || salesmanPhone;
    if (!target.trim()) {
      toast.error('Please enter recipient phone number.');
      return;
    }

    setWaSending(true);
    try {
      const host = window.location.hostname || 'localhost';
      const token = localStorage.getItem('busysync_token') || '';
      const msg = buildWhatsAppManifestText();

      const slipPayload = {
        slipNo,
        date: dispatchDate,
        salesmanName,
        salesmanPhone,
        vehicleNo,
        vehicleCapacityKg,
        estWeightKg: warehouseLoadingSheet.totalEstWeightKg,
        notes: routeNotes,
        enableMaps,
        enablePayments,
        enableBatchNumber,
        bills: selectedBills,
        loadingSheet: warehouseLoadingSheet.items,
        shopDetails,
        globalFooter: shopDetails.universalPdfFooterText || '',
        printLanguage,
        printSectionMode
      };

      const res = await fetch(`${getApiBase()}/api/transit-slip/whatsapp-send`, {
        method: 'POST',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          phone: target.trim(),
          message: msg,
          type: 'TRANSIT_SLIP',
          attachPdf: waAttachPdf,
          slip: waAttachPdf ? slipPayload : null
        })
      });

      const json = await res.json();
      if (json.success) {
        if (json.pdfAttached) {
          if (json.queued) {
            toast.success(`Transit Slip & PDF Document queued in BusySync WhatsApp outbox for ${target}!`);
          } else {
            toast.success(`Transit Slip & Official PDF dispatched via WhatsApp to ${target}!`);
          }
        } else {
          if (json.queued) {
            toast.success(`Transit Slip queued in BusySync Internal WhatsApp outbox for ${target}!`);
          } else {
            toast.success(`Transit Slip dispatched via BusySync Internal WhatsApp to ${target}!`);
          }
        }
        setWaModalOpen(false);
      } else {
        toast.error(json.error || 'Failed to dispatch WhatsApp message');
      }
    } catch (err) {
      console.error('[TransitSlip] Internal WhatsApp dispatch error:', err);
      toast.error('Error dispatching Transit Slip via Internal WhatsApp');
    } finally {
      setWaSending(false);
    }
  };

  // Direct Download Transit Slip PDF document
  const handleDownloadPdf = async () => {
    if (selectedBills.length === 0) {
      toast.error('Select bills first to generate transit slip PDF.');
      return;
    }

    setGeneratingPdf(true);
    try {
      const host = window.location.hostname || 'localhost';
      const token = localStorage.getItem('busysync_token') || '';
      const slipPayload = {
        slipNo,
        date: dispatchDate,
        salesmanName,
        salesmanPhone,
        vehicleNo,
        vehicleCapacityKg,
        estWeightKg: warehouseLoadingSheet.totalEstWeightKg,
        notes: routeNotes,
        enableMaps,
        enablePayments,
        enableBatchNumber,
        bills: selectedBills,
        loadingSheet: warehouseLoadingSheet.items,
        shopDetails,
        globalFooter: shopDetails.universalPdfFooterText || '',
        printLanguage,
        printSectionMode
      };

      const res = await fetch(`${getApiBase()}/api/transit-slip/pdf`, {
        method: 'POST',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(slipPayload)
      });

      if (!res.ok) {
        throw new Error(`Failed to generate PDF (${res.status})`);
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TransitSlip_${slipNo}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Official Transit Slip PDF downloaded successfully!');
    } catch (err) {
      console.error('[TransitSlip] PDF download error:', err);
      toast.error('Failed to download PDF. Please try Print instead.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  // 1-Click Notify Single Customer about delivery dispatch (Strictly Internal WhatsApp)
  const handleNotifyCustomer = async (bill, e) => {
    e.stopPropagation();
    if (!bill.mobileNo || bill.mobileNo === '—') {
      toast.error(`No phone number available for ${bill.partyName}`);
      return;
    }

    try {
      const host = window.location.hostname || 'localhost';
      const token = localStorage.getItem('busysync_token') || '';

      const res = await fetch(`${getApiBase()}/api/transit-slip/notify-customer`, {
        method: 'POST',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          phone: bill.mobileNo,
          partyName: bill.partyName,
          vchNo: bill.vchNo,
          salesmanName,
          vehicleNo,
          totalQty: bill.totalQty,
          amount: enablePayments ? (bill.paymentMode === 'COD' ? (bill.toCollect || bill.pendingAmt) : null) : null,
          enablePayments,
          paymentMode: bill.paymentMode,
          voucherPaymentStatus: bill.voucherPaymentStatus,
          paidAmt: bill.paidAmt,
          pendingAmt: bill.pendingAmt,
          inferredPaymentMode: bill.inferredPaymentMode,
          shopName: shopDetails.name,
          shopPhone: shopDetails.phone
        })
      });

      const json = await res.json();
      if (json.success) {
        if (json.queued) {
          toast.success(`Dispatched out-for-delivery alert to ${bill.partyName} (Queued in BusySync WhatsApp outbox)!`);
        } else {
          toast.success(`Dispatched out-for-delivery alert to ${bill.partyName} via Internal WhatsApp!`);
        }
      } else {
        toast.error(json.error || 'Failed to notify customer via WhatsApp');
      }
    } catch (err) {
      console.error('[TransitSlip] Customer notify error:', err);
      toast.error('Network error notifying customer');
    }
  };



  // Re-open past slip from history
  const handleLoadPastSlip = (slip) => {
    setSlipNo(slip.slipNo);
    setDispatchDate(slip.date);
    setSalesmanName(slip.salesmanName === 'Unassigned' ? '' : slip.salesmanName);
    setSalesmanPhone(slip.salesmanPhone || '');
    setVehicleNo(slip.vehicleNo === '—' ? '' : slip.vehicleNo);
    setVehicleCapacityKg(slip.vehicleCapacityKg || 2500);
    setRouteNotes(slip.notes || '');

    // Restore per-slip settings
    if (slip.enableMaps !== undefined) {
      setEnableMaps(slip.enableMaps);
    }
    if (slip.enablePayments !== undefined) {
      setEnablePayments(slip.enablePayments);
    }
    if (slip.enableBatchNumber !== undefined) {
      setEnableBatchNumber(slip.enableBatchNumber);
    }

    if (slip.bills && Array.isArray(slip.bills)) {
      setBills(slip.bills);
      setOrderedSelectedIds(slip.bills.map(b => b.id));
      const overrides = {};
      slip.bills.forEach(b => {
        overrides[b.id] = {
          mode: b.paymentMode || 'COD',
          toCollect: b.toCollect !== undefined ? b.toCollect : b.totalAmt
        };
      });
      setPaymentOverrides(overrides);
    }
    setActiveTab('generate');
    toast.success(`Loaded ${slip.slipNo} into preview!`);
  };

  // Update delivery confirmation in history
  const handleUpdateDeliveryStatus = async (slipId, billId, status, paymentCollected, paymentMode, notes) => {
    try {
      const token = localStorage.getItem('busysync_token') || '';
      const res = await fetch(`${getApiBase()}/api/transit-slip/history/${slipId}/delivery-status`, {
        method: 'PUT',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          billId,
          deliveryStatus: status,
          paymentCollected,
          paymentMode,
          deliveryNotes: notes
        })
      });

      const json = await res.json();
      if (json.success) {
        toast.success(`Stop status updated to ${status}!`);
        fetchHistory();
      } else {
        toast.error('Failed to update delivery status');
      }
    } catch (err) {
      toast.error('Error updating status');
    }
  };

  // Delete Slip from History
  const handleDeletePastSlip = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this transit slip record?')) return;
    try {
      const token = localStorage.getItem('busysync_token') || '';
      await fetch(`${getApiBase()}/api/transit-slip/history/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': token ? `Bearer ${token}` : '' }
      });
      setSavedSlips(prev => prev.filter(s => s.id !== id));
      toast.success('Slip deleted from history');
    } catch (err) {
      toast.error('Failed to delete slip');
    }
  };

  return (
    <div className="page-wrapper animate-fade-in transit-slip-container" style={{ maxWidth: 1540, margin: '0 auto' }}>
      {/* ── Print Stylesheet ── */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .print-transit-manifest, .print-transit-manifest * {
            visibility: visible;
          }
          .print-transit-manifest {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: #ffffff !important;
            color: #000000 !important;
            padding: 14px 20px;
            font-family: 'Segoe UI', Arial, sans-serif !important;
            font-size: 10.5pt;
            display: block !important;
          }
          .no-print, nav, header, aside, .sidebar, #root > div > div:first-child {
            display: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 10mm 10mm 10mm 10mm;
          }
          .page-break-before {
            page-break-before: always;
          }
          table.print-table {
            width: 100% !important;
            border-collapse: collapse !important;
            margin-top: 8px;
            margin-bottom: 14px;
          }
          table.print-table th, table.print-table td {
            border: 1px solid #222222 !important;
            padding: 5px 7px !important;
            color: #000000 !important;
            vertical-align: top;
          }
          table.print-table th {
            background-color: #f1f5f9 !important;
            font-weight: 700;
            text-transform: uppercase;
            font-size: 9.5pt;
          }
        }
      `}</style>

      {/* ── Page Header ── */}
      <div className="page-header no-print" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: 'linear-gradient(135deg, var(--accent-success) 0%, #059669 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'var(--shadow-sm)',
              color: '#ffffff'
            }}>
              <Truck size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h1 className="page-title" style={{ margin: 0 }}>
                  Transit Slip & Delivery Dispatcher
                </h1>
                <span className="badge badge-green">
                  AgriHub Pro
                </span>
              </div>
              <p className="page-subtitle" style={{ margin: '3px 0 0' }}>
                Multi-stop delivery manifest, vehicle loading sheet, COD collection tracker & WhatsApp dispatch
              </p>
            </div>
          </div>
        </div>

        {/* Tab Switcher & Quick Actions */}
        <div className="page-header-right" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{
            display: 'flex',
            background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-md)',
            padding: 3,
            border: '1px solid var(--border-subtle)'
          }}>
            <button
              onClick={() => setActiveTab('generate')}
              className={`btn btn-sm ${activeTab === 'generate' ? 'btn-primary' : 'btn-ghost'}`}
              style={{
                border: 'none',
                background: activeTab === 'generate' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'generate' ? '#ffffff' : 'var(--text-secondary)'
              }}
            >
              <FileText size={15} />
              Dispatch Generator
            </button>
            <button
              onClick={() => { setActiveTab('history'); fetchHistory(); }}
              className={`btn btn-sm ${activeTab === 'history' ? 'btn-primary' : 'btn-ghost'}`}
              style={{
                border: 'none',
                background: activeTab === 'history' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'history' ? '#ffffff' : 'var(--text-secondary)'
              }}
            >
              <History size={15} />
              Slip History ({savedSlips.length})
            </button>
          </div>

          {activeTab === 'generate' && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                onClick={() => {
                  setWaTargetPhone(salesmanPhone);
                  setWaModalOpen(true);
                }}
                disabled={selectedBills.length === 0}
                className="btn btn-sm"
                style={{
                  background: 'var(--badge-green-bg)',
                  color: 'var(--badge-green-text)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <Smartphone size={15} />
                Transit Slip WhatsApp
              </button>

              <button
                onClick={handleSaveSlip}
                disabled={selectedBills.length === 0 || savingSlip}
                className="btn btn-sm"
                style={{
                  background: 'var(--badge-blue-bg)',
                  color: 'var(--badge-blue-text)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <Save size={15} />
                {savingSlip ? 'Saving...' : 'Save Dispatch'}
              </button>

              <button
                onClick={handleDownloadPdf}
                disabled={selectedBills.length === 0 || generatingPdf}
                className="btn btn-sm btn-secondary"
                title="Download official Transit Slip PDF document"
              >
                <Download size={15} />
                {generatingPdf ? 'Generating PDF...' : 'Download PDF'}
              </button>

              <button
                onClick={handlePrint}
                disabled={selectedBills.length === 0}
                className="btn btn-sm btn-primary"
              >
                <Printer size={15} />
                Print Slip & Loading Sheet
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── 4-Card Overview KPI Grid (System UI Matched) ── */}
      <div className="page-grid no-print" style={{ marginBottom: '1.25rem' }}>
        {/* Card 1: Deliveries Selected */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><Truck size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Stops Selected</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{selectedBills.length}</span>
              <span className="stat-meta positive">{bills.length} Available Bills</span>
            </div>
          </div>
        </div>

        {/* Card 2: Total Quantity */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><Package size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Dispatch Qty</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{fmtQty(totalSelectedQty)}</span>
              <span className="stat-meta">{warehouseLoadingSheet.distinctSkuCount} Product SKUs</span>
            </div>
          </div>
        </div>

        {/* Card 3: Cargo Load */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: `4px solid ${loadPercentage > 100 ? 'var(--accent-danger)' : 'var(--accent-info)'}` }}>
            <div className={`stat-icon ${loadPercentage > 100 ? 'red' : 'sky'}`}><Scale size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Estimated Cargo Load</span>
              <span className="stat-value" style={{ color: loadPercentage > 100 ? 'var(--accent-danger)' : 'inherit' }}>
                {warehouseLoadingSheet.totalEstWeightKg} kg
              </span>
              <span className={`stat-meta ${loadPercentage > 100 ? 'negative' : ''}`}>
                {loadPercentage}% of {vehicleCapacityKg}kg cap
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Payments / Value */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><IndianRupee size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">{enablePayments ? 'Total Cash To Collect' : 'Total Dispatch Value'}</span>
              <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>
                {fmtCurr(enablePayments ? totalCashToCollect : totalSelectedAmt)}
              </span>
              <span className="stat-meta warning">
                {enablePayments ? `${selectedBills.filter(b => b.paymentMode === 'COD').length} COD Deliveries` : 'Gross Billed Value'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── WHATSAPP DISPATCH MODAL (System Dialog) ── */}
      {waModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Smartphone size={20} color="var(--accent-success)" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Dispatch Transit Slip via WhatsApp
                </h3>
              </div>
              <button
                className="modal-close"
                onClick={() => setWaModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem' }}>
              {/* Internal WhatsApp Badge & Status */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--badge-green-bg)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--badge-green-text)',
                fontSize: '0.74rem',
                fontWeight: 600,
                marginBottom: 12
              }}>
                <ShieldCheck size={15} />
                <span>BusySync Internal WhatsApp Engine (Direct & Offline Outbox Queue)</span>
              </div>

              {/* Current Slip Settings Badges */}
              <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                <span className="badge badge-sky">
                  {enableMaps ? '🗺️ GPS Maps: Active' : '🗺️ GPS Maps: Off'}
                </span>
                <span className={`badge ${enablePayments ? 'badge-green' : 'badge-neutral'}`}>
                  {enablePayments ? '💵 Payments & COD: Active' : '📦 Transit Pass Only'}
                </span>
                <span className={`badge ${enableBatchNumber ? 'badge-blue' : 'badge-neutral'}`}>
                  {enableBatchNumber ? '🏷️ Batch No: Shown' : '🏷️ Batch No: Hidden'}
                </span>
              </div>

              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 0, marginBottom: 14 }}>
                Dispatches Transit Slip & Delivery Dispatcher details with {selectedBills.length} delivery stops{enableMaps ? ', GPS navigation links' : ''}, cargo items{enablePayments ? ', and COD cash collection dues' : ''} directly via BusySync's internal WhatsApp session.
              </p>

              {/* PDF Document Attachment Option */}
              <div
                onClick={() => setWaAttachPdf(prev => !prev)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: waAttachPdf ? 'var(--badge-blue-bg)' : 'var(--bg-secondary)',
                  border: waAttachPdf ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  userSelect: 'none',
                  marginBottom: 14
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <FileText size={18} color={waAttachPdf ? 'var(--accent-primary)' : 'var(--text-tertiary)'} />
                  <div>
                    <div style={{ fontSize: '0.79rem', fontWeight: 700, color: waAttachPdf ? 'var(--badge-blue-text)' : 'var(--text-primary)' }}>
                      Attach Official Transit Slip PDF Document
                    </div>
                    <div style={{ fontSize: '0.69rem', color: waAttachPdf ? 'var(--badge-blue-text)' : 'var(--text-secondary)' }}>
                      {waAttachPdf ? '📄 Driver receives high-res A4 printable PDF document attached in WhatsApp' : 'Text manifest only (no PDF attached)'}
                    </div>
                  </div>
                </div>
                {/* Switch pill */}
                <div style={{
                  width: 32,
                  height: 18,
                  borderRadius: 9,
                  background: waAttachPdf ? 'var(--accent-primary)' : 'var(--text-tertiary)',
                  position: 'relative',
                  transition: 'background 0.2s ease',
                  flexShrink: 0
                }}>
                  <div style={{
                    position: 'absolute',
                    top: 2,
                    left: waAttachPdf ? 16 : 2,
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    background: '#ffffff',
                    transition: 'left 0.2s ease'
                  }} />
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 6, color: 'var(--text-primary)' }}>
                  Driver / Salesman Mobile Number *
                </label>
                <input
                  type="text"
                  placeholder="e.g. 9822012345 (10 digits)"
                  value={waTargetPhone}
                  onChange={(e) => setWaTargetPhone(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem'
                  }}
                />
              </div>

              <div style={{
                background: 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-md)',
                padding: 12,
                fontSize: '0.76rem',
                color: 'var(--text-secondary)',
                maxHeight: 140,
                overflowY: 'auto',
                marginBottom: 16,
                border: '1px dashed var(--border-subtle)'
              }}>
                <strong style={{ color: 'var(--text-primary)' }}>Transit Slip WhatsApp Preview:</strong>
                <div style={{ whiteSpace: 'pre-line', marginTop: 4 }}>
                  {buildWhatsAppManifestText().slice(0, 320)}...
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  onClick={() => setWaModalOpen(false)}
                  className="btn btn-ghost"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendWhatsAppManifest}
                  disabled={waSending || !waTargetPhone.trim()}
                  className="btn btn-success"
                >
                  <Send size={15} />
                  {waSending ? (waAttachPdf ? 'Generating PDF & Sending...' : 'Sending...') : (waAttachPdf ? 'Send Slip with PDF Document' : 'Send Transit Slip WhatsApp')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'history' ? (
        /* ── Slip History & Delivery Confirmation Tab (System UI Matched) ── */
        <div className="no-print">
          <div className="content-card" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                  Dispatched Slips & Delivery Audit
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Track completion status, record customer payments, and manage returns for each stop
                </p>
              </div>
              <button
                onClick={fetchHistory}
                className="btn btn-sm btn-ghost"
              >
                <RefreshCw size={13} className={historyLoading ? 'spin' : ''} />
                Refresh History
              </button>
            </div>

            {savedSlips.length === 0 ? (
              <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                <Truck size={42} style={{ opacity: 0.3, marginBottom: 10 }} />
                <p style={{ margin: 0, fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>No transit slips recorded yet.</p>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem' }}>
                  Generate and save your first delivery manifest to track deliveries here.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {savedSlips.map(s => {
                  const isExpanded = expandedHistorySlipId === s.id;
                  const deliveredCount = (s.bills || []).filter(b => b.deliveryStatus === 'DELIVERED').length;
                  const returnedCount = (s.bills || []).filter(b => b.deliveryStatus === 'RETURNED').length;
                  const pendingCount = (s.bills || []).length - deliveredCount - returnedCount;

                  return (
                    <div
                      key={s.id}
                      style={{
                        borderRadius: 'var(--radius-lg)',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        boxShadow: 'var(--shadow-sm)',
                        overflow: 'hidden'
                      }}
                    >
                      {/* Summary Row */}
                      <div
                        onClick={() => setExpandedHistorySlipId(isExpanded ? null : s.id)}
                        style={{
                          padding: '14px 18px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 12,
                          cursor: 'pointer',
                          background: isExpanded ? 'var(--glass-bg-hover)' : 'transparent',
                          transition: 'background var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <div style={{
                            width: 38,
                            height: 38,
                            borderRadius: 'var(--radius-md)',
                            background: deliveredCount === (s.bills || []).length ? 'var(--badge-green-bg)' : 'var(--badge-sky-bg)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: deliveredCount === (s.bills || []).length ? 'var(--badge-green-text)' : 'var(--badge-sky-text)'
                          }}>
                            <Truck size={18} />
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <strong style={{ fontSize: '0.95rem', color: 'var(--accent-primary)' }}>{s.slipNo}</strong>
                              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>• {fmtDate(s.date)}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 8, marginTop: 3, fontSize: '0.8rem', color: 'var(--text-secondary)', alignItems: 'center', flexWrap: 'wrap' }}>
                              <span>👤 {s.salesmanName}</span>
                              <span>•</span>
                              <span>🚛 {s.vehicleNo}</span>
                              <span className="badge badge-sky" style={{ fontSize: '0.66rem', padding: '1px 6px' }}>
                                {s.enableMaps !== false ? '🗺️ Maps ON' : '🗺️ Maps OFF'}
                              </span>
                              <span className="badge badge-green" style={{ fontSize: '0.66rem', padding: '1px 6px' }}>
                                {s.enablePayments !== false ? '💵 Payments ON' : '📦 Pass Only'}
                              </span>
                              <span className={`badge ${s.enableBatchNumber !== false ? 'badge-blue' : 'badge-neutral'}`} style={{ fontSize: '0.66rem', padding: '1px 6px' }}>
                                {s.enableBatchNumber !== false ? '🏷️ Batch ON' : '🏷️ Batch OFF'}
                              </span>
                              {s.notes && (
                                <>
                                  <span>•</span>
                                  <span style={{ color: 'var(--text-tertiary)' }}>{s.notes}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Status Pills & Actions */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          {/* Progress Badges */}
                          <div style={{ display: 'flex', gap: 6, fontSize: '0.74rem' }}>
                            <span className="badge badge-green" style={{ padding: '3px 8px' }}>
                              {deliveredCount} Delivered
                            </span>
                            {returnedCount > 0 && (
                              <span className="badge badge-red" style={{ padding: '3px 8px' }}>
                                {returnedCount} Returned
                              </span>
                            )}
                            {pendingCount > 0 && (
                              <span className="badge badge-amber" style={{ padding: '3px 8px' }}>
                                {pendingCount} En Route
                              </span>
                            )}
                          </div>

                          <div style={{ textAlign: 'right', marginRight: 4 }}>
                            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--accent-success)' }}>
                              {fmtQty(s.grandTotalQty)} Qty
                            </div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                              {(s.bills || []).length} Stops
                            </div>
                          </div>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLoadPastSlip(s);
                            }}
                            className="btn btn-sm btn-primary"
                            style={{ gap: 4, padding: '5px 12px' }}
                          >
                            <Printer size={13} />
                            Print
                          </button>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLoadPastSlip(s);
                              setWaTargetPhone(s.salesmanPhone || '');
                              setWaModalOpen(true);
                            }}
                            className="btn btn-sm"
                            style={{
                              gap: 4,
                              padding: '5px 10px',
                              background: 'var(--badge-green-bg)',
                              color: 'var(--badge-green-text)',
                              border: '1px solid var(--border-subtle)'
                            }}
                            title="Dispatch Transit Slip with PDF via WhatsApp"
                          >
                            <Smartphone size={13} />
                            WhatsApp
                          </button>

                          <button
                            onClick={(e) => handleDeletePastSlip(s.id, e)}
                            className="btn btn-sm btn-danger"
                            style={{ padding: '5px 8px' }}
                          >
                            <Trash2 size={14} />
                          </button>

                          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                      </div>

                      {/* Expanded Stops Checklist */}
                      {isExpanded && (
                        <div style={{
                          padding: '16px 18px',
                          borderTop: '1px solid var(--border-subtle)',
                          background: 'var(--bg-tertiary)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 10
                        }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 2 }}>
                            Delivery Stops Checklist:
                          </div>

                          {(s.bills || []).map((bill, bIdx) => {
                            const isDelivered = bill.deliveryStatus === 'DELIVERED';
                            const isReturned = bill.deliveryStatus === 'RETURNED';

                            return (
                              <div
                                key={bIdx}
                                style={{
                                  padding: '10px 14px',
                                  borderRadius: 'var(--radius-md)',
                                  background: 'var(--bg-secondary)',
                                  border: '1px solid var(--border-subtle)',
                                  boxShadow: 'var(--shadow-sm)',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: 10
                                }}
                              >
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{
                                      fontSize: '0.75rem',
                                      fontWeight: 800,
                                      padding: '1px 6px',
                                      borderRadius: 'var(--radius-sm)',
                                      background: 'var(--accent-success)',
                                      color: '#ffffff'
                                    }}>
                                      Stop #{bIdx + 1}
                                    </span>
                                    <strong style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{bill.partyName}</strong>
                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                      (Bill #{bill.vchNo} • {fmtQty(bill.totalQty)} Qty)
                                    </span>
                                    <span style={{
                                      fontSize: '0.72rem',
                                      padding: '1px 6px',
                                      borderRadius: 4,
                                      background: bill.paymentMode === 'PAID' ? 'var(--badge-green-bg)' : 'var(--badge-sky-bg)',
                                      color: bill.paymentMode === 'PAID' ? 'var(--badge-green-text)' : 'var(--badge-sky-text)',
                                      fontWeight: 700
                                    }}>
                                      {bill.paymentMode === 'PAID' ? 'PAID' : `COD: ${fmtCurr(bill.toCollect || 0)}`}
                                    </span>
                                  </div>

                                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                                    📍 {bill.address || '—'} {bill.mobileNo ? `• 📞 ${bill.mobileNo}` : ''}
                                  </div>
                                </div>

                                {/* Status toggles */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <button
                                    onClick={() => handleUpdateDeliveryStatus(s.id, bill.id, 'DELIVERED', bill.toCollect, 'CASH', 'Delivered successfully')}
                                    className={`btn btn-sm ${isDelivered ? 'btn-success' : 'btn-ghost'}`}
                                    style={{ gap: 4, padding: '5px 10px', fontSize: '0.76rem' }}
                                  >
                                    <Check size={13} />
                                    {isDelivered ? 'Delivered' : 'Mark Delivered'}
                                  </button>

                                  <button
                                    onClick={() => handleUpdateDeliveryStatus(s.id, bill.id, 'RETURNED', 0, 'NONE', 'Returned to warehouse')}
                                    className={`btn btn-sm ${isReturned ? 'btn-danger' : 'btn-ghost'}`}
                                    style={{ gap: 4, padding: '5px 10px', fontSize: '0.76rem' }}
                                  >
                                    <RotateCcw size={13} />
                                    {isReturned ? 'Returned' : 'Mark Return'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ── Main Dispatch Generator Tab ── */
        <div className="no-print" style={{ display: 'grid', gridTemplateColumns: 'minmax(400px, 490px) 1fr', gap: 24, alignItems: 'start' }}>
          
          {/* ── LEFT COLUMN: Dispatch Config, Stop Ordering & Bill Chooser ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            
            {/* 1. Dispatch & Vehicle Details Card */}
            <div className="content-card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Truck size={17} color="var(--accent-success)" />
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>Dispatch & Vehicle Info</h3>
                </div>

                {/* Print Language Toggle */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                  padding: '2px 4px',
                  borderRadius: 'var(--radius-md)'
                }}>
                  <Globe size={13} color="var(--text-secondary)" />
                  <button
                    type="button"
                    onClick={() => setPrintLanguage('BILINGUAL')}
                    style={{
                      border: 'none',
                      background: printLanguage === 'BILINGUAL' ? 'var(--accent-success)' : 'transparent',
                      color: printLanguage === 'BILINGUAL' ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 4,
                      cursor: 'pointer'
                    }}
                  >
                    Bilingual
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintLanguage('ENGLISH')}
                    style={{
                      border: 'none',
                      background: printLanguage === 'ENGLISH' ? 'var(--accent-success)' : 'transparent',
                      color: printLanguage === 'ENGLISH' ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 4,
                      cursor: 'pointer'
                    }}
                  >
                    Eng Only
                  </button>
                </div>
              </div>

              {/* Transit Slip # & Dispatch Date */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Transit Slip #
                  </label>
                  <input
                    type="text"
                    value={slipNo}
                    onChange={(e) => setSlipNo(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Dispatch Date
                  </label>
                  <input
                    type="date"
                    value={dispatchDate}
                    onChange={(e) => setDispatchDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>
              </div>

              {/* Salesman Name & Phone */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Salesman Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Ramesh Kumar"
                    value={salesmanName}
                    onChange={(e) => setSalesmanName(e.target.value)}
                    list="salesmen-datalist"
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem'
                    }}
                  />
                  <datalist id="salesmen-datalist">
                    {knownSalesmen.map((name, i) => (
                      <option key={i} value={name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Salesman Phone
                  </label>
                  <input
                    type="text"
                    placeholder="10-digit Mobile"
                    value={salesmanPhone}
                    onChange={(e) => setSalesmanPhone(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem'
                    }}
                  />
                </div>
              </div>

              {/* Vehicle Number & Capacity Preset */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Vehicle Number *
                  </label>
                  <input
                    type="text"
                    placeholder="MH 12 AB 1234"
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                    list="vehicles-datalist"
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em'
                    }}
                  />
                  <datalist id="vehicles-datalist">
                    {knownVehicles.map((v, i) => (
                      <option key={i} value={v} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Vehicle Limit (kg)
                  </label>
                  <select
                    value={vehicleCapacityKg}
                    onChange={(e) => setVehicleCapacityKg(Number(e.target.value))}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem'
                    }}
                  >
                    {VEHICLE_PRESETS.map((p, i) => (
                      <option key={i} value={p.capacityKg}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Vehicle Load & Weight Meter */}
              <div style={{
                marginTop: 6,
                marginBottom: 12,
                padding: '10px 12px',
                background: 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: '0.78rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)' }}>
                    <Scale size={14} color="var(--accent-info)" />
                    Estimated Cargo Weight:
                  </span>
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {warehouseLoadingSheet.totalEstWeightKg} kg / {vehicleCapacityKg} kg ({loadPercentage}%)
                  </strong>
                </div>

                {/* Progress bar */}
                <div style={{ width: '100%', height: 6, borderRadius: 3, background: 'var(--border-subtle)', overflow: 'hidden' }}>
                  <div style={{
                    width: `${Math.min(loadPercentage, 100)}%`,
                    height: '100%',
                    background: loadPercentage > 100 ? 'var(--accent-danger)' : loadPercentage > 85 ? 'var(--accent-warning)' : 'var(--accent-success)',
                    transition: 'width 0.3s ease'
                  }} />
                </div>

                {loadPercentage > 100 && (
                  <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 4, color: 'var(--accent-danger)', fontSize: '0.72rem', fontWeight: 600 }}>
                    <AlertTriangle size={12} />
                    Vehicle is overloaded by {Math.round(warehouseLoadingSheet.totalEstWeightKg - vehicleCapacityKg)} kg!
                  </div>
                )}
              </div>

              {/* Route Instructions */}
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  Delivery Route / Stop Notes
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rahata - Shirdi - Babhaleshwar Route"
                  value={routeNotes}
                  onChange={(e) => setRouteNotes(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem'
                  }}
                />
              </div>

              {/* Per-Slip Configuration: Map Integration & Payments */}
              <div style={{
                marginTop: 12,
                padding: '10px 12px',
                background: 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    ⚙️ Slip Options (Per-Slip Settings):
                  </span>
                  <span style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>Saved with slip</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
                  {/* Toggle 1: Map GPS Navigation */}
                  <div
                    onClick={toggleEnableMaps}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '7px 9px',
                      borderRadius: 'var(--radius-md)',
                      background: enableMaps ? 'var(--badge-sky-bg)' : 'var(--bg-secondary)',
                      border: enableMaps ? '1px solid var(--accent-info)' : '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Navigation size={13} color={enableMaps ? 'var(--accent-info)' : 'var(--text-tertiary)'} />
                      <div>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: enableMaps ? 'var(--badge-sky-text)' : 'var(--text-secondary)' }}>
                          Map Integration
                        </div>
                        <div style={{ fontSize: '0.65rem', color: enableMaps ? 'var(--badge-sky-text)' : 'var(--text-tertiary)' }}>
                          {enableMaps ? 'GPS Active' : 'Hidden'}
                        </div>
                      </div>
                    </div>
                    {/* Switch pill */}
                    <div style={{
                      width: 30,
                      height: 16,
                      borderRadius: 8,
                      background: enableMaps ? 'var(--accent-info)' : 'var(--text-tertiary)',
                      position: 'relative',
                      transition: 'background 0.2s ease'
                    }}>
                      <div style={{
                        position: 'absolute',
                        top: 2,
                        left: enableMaps ? 16 : 2,
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        background: '#ffffff',
                        transition: 'left 0.2s ease'
                      }} />
                    </div>
                  </div>

                  {/* Toggle 2: Payments / COD */}
                  <div
                    onClick={toggleEnablePayments}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '7px 9px',
                      borderRadius: 'var(--radius-md)',
                      background: enablePayments ? 'var(--badge-green-bg)' : 'var(--bg-secondary)',
                      border: enablePayments ? '1px solid var(--accent-success)' : '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <IndianRupee size={13} color={enablePayments ? 'var(--accent-success)' : 'var(--text-tertiary)'} />
                      <div>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: enablePayments ? 'var(--badge-green-text)' : 'var(--text-secondary)' }}>
                          Payments & COD
                        </div>
                        <div style={{ fontSize: '0.65rem', color: enablePayments ? 'var(--badge-green-text)' : 'var(--text-tertiary)' }}>
                          {enablePayments ? 'Tracking ON' : 'Pass Only'}
                        </div>
                      </div>
                    </div>
                    {/* Switch pill */}
                    <div style={{
                      width: 30,
                      height: 16,
                      borderRadius: 8,
                      background: enablePayments ? 'var(--accent-success)' : 'var(--text-tertiary)',
                      position: 'relative',
                      transition: 'background 0.2s ease'
                    }}>
                      <div style={{
                        position: 'absolute',
                        top: 2,
                        left: enablePayments ? 16 : 2,
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        background: '#ffffff',
                        transition: 'left 0.2s ease'
                      }} />
                    </div>
                  </div>

                  {/* Toggle 3: Batch Number */}
                  <div
                    onClick={toggleEnableBatchNumber}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '7px 9px',
                      borderRadius: 'var(--radius-md)',
                      background: enableBatchNumber ? 'var(--badge-blue-bg)' : 'var(--bg-secondary)',
                      border: enableBatchNumber ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Layers size={13} color={enableBatchNumber ? 'var(--accent-primary)' : 'var(--text-tertiary)'} />
                      <div>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: enableBatchNumber ? 'var(--badge-blue-text)' : 'var(--text-secondary)' }}>
                          Batch Number
                        </div>
                        <div style={{ fontSize: '0.65rem', color: enableBatchNumber ? 'var(--badge-blue-text)' : 'var(--text-tertiary)' }}>
                          {enableBatchNumber ? 'Show Batch' : 'Hidden'}
                        </div>
                      </div>
                    </div>
                    {/* Switch pill */}
                    <div style={{
                      width: 30,
                      height: 16,
                      borderRadius: 8,
                      background: enableBatchNumber ? 'var(--accent-primary)' : 'var(--text-tertiary)',
                      position: 'relative',
                      transition: 'background 0.2s ease'
                    }}>
                      <div style={{
                        position: 'absolute',
                        top: 2,
                        left: enableBatchNumber ? 16 : 2,
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        background: '#ffffff',
                        transition: 'left 0.2s ease'
                      }} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Print Section Choice */}
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Print Sections:</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[
                    { id: 'both', label: 'Slip + Loading Sheet' },
                    { id: 'manifest_only', label: 'Slip Only' },
                    { id: 'loading_sheet_only', label: 'Loading Only' }
                  ].map(sec => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setPrintSectionMode(sec.id)}
                      style={{
                        padding: '3px 8px',
                        borderRadius: 4,
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        border: '1px solid ' + (printSectionMode === sec.id ? 'var(--accent-success)' : 'var(--border-subtle)'),
                        cursor: 'pointer',
                        background: printSectionMode === sec.id ? 'var(--accent-success)' : 'var(--bg-tertiary)',
                        color: printSectionMode === sec.id ? '#ffffff' : 'var(--text-secondary)'
                      }}
                    >
                      {sec.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 2. Bill Chooser & Stop Sequencing Card */}
            <div className="content-card" style={{
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              maxHeight: 620
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckSquare size={16} color="var(--accent-success)" />
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>Select & Sequence Stops</h3>
                </div>
                <span style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: orderedSelectedIds.length > 0 ? 'var(--badge-green-text)' : 'var(--text-secondary)',
                  background: orderedSelectedIds.length > 0 ? 'var(--badge-green-bg)' : 'var(--bg-tertiary)',
                  border: `1px solid ${orderedSelectedIds.length > 0 ? 'rgba(16, 185, 129, 0.3)' : 'var(--border-subtle)'}`,
                  padding: '2px 8px',
                  borderRadius: 12
                }}>
                  {orderedSelectedIds.length} of {bills.length} Selected
                </span>
              </div>

              {/* Date Filter Presets */}
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
                {['TODAY', 'YESTERDAY', 'THIS_WEEK', 'THIS_MONTH', 'CUSTOM'].map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDateFilterMode(mode)}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      border: '1px solid ' + (dateFilterMode === mode ? 'var(--accent-primary)' : 'var(--border-subtle)'),
                      cursor: 'pointer',
                      background: dateFilterMode === mode ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                      color: dateFilterMode === mode ? '#ffffff' : 'var(--text-secondary)'
                    }}
                  >
                    {mode.replace('_', ' ')}
                  </button>
                ))}
              </div>

              {/* Custom Date Inputs if CUSTOM */}
              {dateFilterMode === 'CUSTOM' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    style={{
                      padding: '5px 8px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.75rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  />
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    style={{
                      padding: '5px 8px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.75rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>
              )}

              {/* Search Bar & Select All Action */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search size={14} style={{ position: 'absolute', left: 9, top: 10, color: 'var(--text-tertiary)' }} />
                  <input
                    type="text"
                    placeholder="Search party, bill, mobile, item..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') fetchBills(); }}
                    style={{
                      width: '100%',
                      padding: '7px 8px 7px 28px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem'
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={fetchBills}
                  title="Refresh bills list"
                  style={{
                    padding: '7px 10px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  <RefreshCw size={13} className={loading ? 'spin' : ''} />
                </button>
                <button
                  type="button"
                  onClick={handleSelectAll}
                  style={{
                    padding: '7px 10px',
                    borderRadius: 'var(--radius-md)',
                    background: orderedSelectedIds.length === bills.length && bills.length > 0 ? 'var(--badge-green-bg)' : 'var(--bg-tertiary)',
                    color: orderedSelectedIds.length === bills.length && bills.length > 0 ? 'var(--badge-green-text)' : 'var(--text-primary)',
                    border: `1px solid ${orderedSelectedIds.length === bills.length && bills.length > 0 ? 'rgba(16, 185, 129, 0.3)' : 'var(--border-subtle)'}`,
                    cursor: 'pointer',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap'
                  }}
                >
                  {orderedSelectedIds.length === bills.length && bills.length > 0 ? 'Clear All' : 'Select All'}
                </button>
              </div>

              {/* Bills List */}
              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, paddingRight: 4 }}>
                {loading ? (
                  <div style={{ padding: '30px 10px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <RefreshCw size={24} className="spin" style={{ margin: '0 auto 8px', display: 'block' }} />
                    <span style={{ fontSize: '0.82rem' }}>Loading sales bills...</span>
                  </div>
                ) : bills.length === 0 ? (
                  <div style={{ padding: '30px 10px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <AlertCircle size={24} style={{ margin: '0 auto 8px', display: 'block', opacity: 0.5 }} />
                    <span style={{ fontSize: '0.82rem' }}>No sales vouchers found for selected criteria.</span>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12 }}>
                      <button
                        type="button"
                        onClick={() => setDateFilterMode('YESTERDAY')}
                        style={{
                          fontSize: '0.74rem',
                          padding: '4px 10px',
                          borderRadius: 6,
                          background: 'var(--bg-tertiary)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                          cursor: 'pointer'
                        }}
                      >
                        Check Yesterday
                      </button>
                      <button
                        type="button"
                        onClick={() => setDateFilterMode('THIS_WEEK')}
                        style={{
                          fontSize: '0.74rem',
                          padding: '4px 10px',
                          borderRadius: 6,
                          background: 'var(--bg-tertiary)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                          cursor: 'pointer'
                        }}
                      >
                        Check This Week
                      </button>
                    </div>
                  </div>
                ) : (
                  bills.map(b => {
                    const selectedIdx = orderedSelectedIds.indexOf(b.id);
                    const isSelected = selectedIdx !== -1;
                    const isExpanded = expandedBillId === b.id;
                    const override = paymentOverrides[b.id] || {};
                    const curPaymentMode = override.mode || b.defaultPaymentMode || (b.totalAmt > 0 ? 'COD' : 'PAID');
                    const curToCollect = override.toCollect !== undefined 
                      ? override.toCollect 
                      : (curPaymentMode === 'COD' ? (b.defaultToCollect !== undefined ? b.defaultToCollect : b.totalAmt) : 0);

                    return (
                      <div
                        key={b.id}
                        onClick={() => toggleSelectBill(b.id)}
                        style={{
                          borderRadius: 'var(--radius-md)',
                          padding: '10px 12px',
                          background: isSelected ? 'var(--badge-green-bg)' : 'var(--bg-primary)',
                          border: `1px solid ${isSelected ? 'var(--accent-success)' : 'var(--border-subtle)'}`,
                          boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                          {/* Checkbox or Stop # Badge */}
                          <div style={{ paddingTop: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                            {isSelected ? (
                              <span style={{
                                width: 22,
                                height: 22,
                                borderRadius: '50%',
                                background: 'var(--accent-success)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.74rem',
                                fontWeight: 800
                              }}>
                                {selectedIdx + 1}
                              </span>
                            ) : (
                              <Square size={18} color="var(--text-tertiary)" />
                            )}

                            {/* Reorder Buttons */}
                            {isSelected && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }} onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={(e) => moveStopUp(selectedIdx, e)}
                                  disabled={selectedIdx === 0}
                                  title="Move Stop Earlier"
                                  style={{
                                    border: '1px solid var(--border-subtle)',
                                    background: 'var(--bg-tertiary)',
                                    color: selectedIdx === 0 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                                    borderRadius: 3,
                                    padding: '1px 3px',
                                    cursor: selectedIdx === 0 ? 'default' : 'pointer'
                                  }}
                                >
                                  <ArrowUp size={11} />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => moveStopDown(selectedIdx, e)}
                                  disabled={selectedIdx === orderedSelectedIds.length - 1}
                                  title="Move Stop Later"
                                  style={{
                                    border: '1px solid var(--border-subtle)',
                                    background: 'var(--bg-tertiary)',
                                    color: selectedIdx === orderedSelectedIds.length - 1 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                                    borderRadius: 3,
                                    padding: '1px 3px',
                                    cursor: selectedIdx === orderedSelectedIds.length - 1 ? 'default' : 'pointer'
                                  }}
                                >
                                  <ArrowDown size={11} />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Party Info */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {b.partyName}
                              </span>
                              <span style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--accent-success)', marginLeft: 8 }}>
                                {fmtQty(b.totalQty)} Qty
                              </span>
                            </div>

                            <div style={{ display: 'flex', gap: 8, marginTop: 3, fontSize: '0.74rem', color: 'var(--text-secondary)', alignItems: 'center', flexWrap: 'wrap' }}>
                              <span>#{b.vchNo}</span>
                              <span>•</span>
                              <span>{fmtDate(b.date)}</span>
                              <span>•</span>
                              <span>Total: {fmtCurr(b.totalAmt)}</span>
                              {/* Voucher Payment Status Badge */}
                              {b.voucherPaymentStatus === 'PAID' ? (
                                <span style={{
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                  background: 'var(--badge-green-bg)',
                                  color: 'var(--badge-green-text)',
                                  border: '1px solid rgba(16, 185, 129, 0.2)',
                                  fontSize: '0.69rem',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3
                                }}>
                                  ✓ Paid in Voucher ({b.inferredPaymentMode ? b.inferredPaymentMode.replace('PAID ', '').replace(/[()]/g, '') : 'Cash'})
                                </span>
                              ) : b.voucherPaymentStatus === 'PARTIAL' ? (
                                <span style={{
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                  background: 'var(--badge-amber-bg)',
                                  color: 'var(--badge-amber-text)',
                                  border: '1px solid rgba(245, 158, 11, 0.2)',
                                  fontSize: '0.69rem',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3
                                }}>
                                  ⚠️ Partial (Paid: ₹{b.paidAmt} | Due: ₹{b.pendingAmt})
                                </span>
                              ) : (
                                <span style={{
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                  background: 'var(--badge-sky-bg)',
                                  color: 'var(--badge-sky-text)',
                                  border: '1px solid rgba(56, 189, 248, 0.2)',
                                  fontSize: '0.69rem',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3
                                }}>
                                  Due: ₹{b.totalAmt}
                                </span>
                              )}
                            </div>

                            {/* Address & Phone */}
                            <div style={{ marginTop: 4, fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                              {b.address && b.address !== '—' && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                  <MapPin size={11} color="var(--accent-info)" /> {b.address}
                                </span>
                              )}
                              {b.mobileNo && b.mobileNo !== '—' && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                  <Phone size={11} color="var(--accent-success)" /> {b.mobileNo}
                                </span>
                              )}
                            </div>

                            {/* Payment Mode Selector & Notify Button */}
                            {isSelected && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  marginTop: 8,
                                  padding: '6px 8px',
                                  borderRadius: 'var(--radius-md)',
                                  background: 'var(--bg-tertiary)',
                                  border: '1px solid var(--border-subtle)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: 6
                                }}
                              >
                                {enablePayments ? (
                                  <>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                      <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Payment:</span>
                                      <select
                                        value={curPaymentMode}
                                        onChange={(e) => handlePaymentModeChange(b.id, e.target.value, b.defaultToCollect !== undefined ? b.defaultToCollect : b.totalAmt)}
                                        style={{
                                          padding: '2px 6px',
                                          borderRadius: 4,
                                          background: 'var(--bg-primary)',
                                          color: curPaymentMode === 'COD' ? 'var(--badge-sky-text)' : curPaymentMode === 'PAID' ? 'var(--badge-green-text)' : 'var(--badge-amber-text)',
                                          border: '1px solid var(--border-subtle)',
                                          fontSize: '0.72rem',
                                          fontWeight: 700
                                        }}
                                      >
                                        <option value="COD">Cash on Delivery (COD)</option>
                                        <option value="CREDIT">Credit (Udhaari)</option>
                                        <option value="PAID">Paid in Voucher {b.voucherPaymentStatus === 'PAID' ? `(${b.inferredPaymentMode || 'Settled'})` : ''}</option>
                                      </select>
                                    </div>

                                    {curPaymentMode === 'COD' && (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                        <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Collect ₹:</span>
                                        <input
                                          type="number"
                                          value={curToCollect}
                                          onChange={(e) => handleToCollectAmountChange(b.id, e.target.value)}
                                          style={{
                                            width: 75,
                                            padding: '2px 4px',
                                            borderRadius: 4,
                                            background: 'var(--bg-primary)',
                                            color: 'var(--badge-sky-text)',
                                            border: '1px solid var(--border-subtle)',
                                            fontSize: '0.74rem',
                                            fontWeight: 700,
                                            textAlign: 'right'
                                          }}
                                        />
                                      </div>
                                    )}

                                    {/* Voucher Settlement Explanatory Line */}
                                    {curPaymentMode === 'PAID' && (
                                      <div style={{ width: '100%', fontSize: '0.68rem', color: 'var(--badge-green-text)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                                        ✓ Settled in Busy Voucher ({b.inferredPaymentMode || 'PAID'}) • No cash to collect
                                      </div>
                                    )}
                                    {curPaymentMode === 'COD' && b.paidAmt > 0 && (
                                      <div style={{ width: '100%', fontSize: '0.68rem', color: 'var(--badge-amber-text)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                                        ℹ️ Settled in Voucher: ₹{b.paidAmt} • Remaining Due: ₹{b.pendingAmt}
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                    <span style={{ padding: '2px 6px', borderRadius: 4, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
                                      📦 Pure Goods Transit Pass
                                    </span>
                                  </div>
                                )}

                                {/* Notify Customer 1-Click (BusySync Internal WhatsApp) */}
                                {b.mobileNo && b.mobileNo !== '—' && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleNotifyCustomer(b, e)}
                                    title="Send WhatsApp Out-for-Delivery alert directly via Internal WhatsApp"
                                    style={{
                                      border: '1px solid rgba(16, 185, 129, 0.3)',
                                      background: 'var(--badge-green-bg)',
                                      color: 'var(--badge-green-text)',
                                      padding: '2px 8px',
                                      borderRadius: 4,
                                      fontSize: '0.7rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 3
                                    }}
                                  >
                                    <Send size={10} /> Alert Client
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Items count & toggle preview */}
                            <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                                {b.items.length} items ({b.itemsSummary ? b.itemsSummary.slice(0, 42) + '...' : ''})
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedBillId(isExpanded ? null : b.id);
                                }}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--accent-info)',
                                  cursor: 'pointer',
                                  fontSize: '0.7rem',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 2,
                                  padding: 0
                                }}
                              >
                                {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                {isExpanded ? 'Hide' : 'Details'}
                              </button>
                            </div>

                            {/* Expanded Item Breakdown */}
                            {isExpanded && (
                              <div style={{
                                marginTop: 8,
                                paddingTop: 6,
                                borderTop: '1px dashed var(--border-subtle)',
                                fontSize: '0.72rem',
                                color: 'var(--text-primary)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 3
                              }}>
                                {b.items.map((itm, iIdx) => (
                                  <div key={iIdx} style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>• {itm.itemName}</span>
                                    <span style={{ fontWeight: 600 }}>{itm.qty}{enableBatchNumber && itm.batchNumber ? ` (B: ${itm.batchNumber})` : ''}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>

          {/* ── RIGHT COLUMN: Live Transit Slip & Loading Sheet Preview ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            
            {/* Live Preview Paper Card */}
            <div className="content-card" style={{
              padding: '24px 28px',
              minHeight: 620
            }}>
              
              {/* Slip Header */}
              <div style={{ borderBottom: '2px solid var(--border-subtle)', paddingBottom: 14, marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', textTransform: 'uppercase' }}>
                      {shopDetails.name}
                    </h2>
                    {shopDetails.address && (
                      <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {shopDetails.address}
                      </p>
                    )}
                    <div style={{ display: 'flex', gap: 12, marginTop: 4, fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                      {shopDetails.gstin && <span>GSTIN: <strong style={{ color: 'var(--text-primary)' }}>{shopDetails.gstin}</strong></span>}
                      {shopDetails.phone && <span>Ph: <strong style={{ color: 'var(--text-primary)' }}>{shopDetails.phone}</strong></span>}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{
                      display: 'inline-block',
                      background: 'var(--badge-green-bg)',
                      color: 'var(--badge-green-text)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      padding: '4px 12px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase'
                    }}>
                      {printLanguage === 'BILINGUAL' ? 'माल वाहतूक व वितरण पावती (TRANSIT SLIP)' : 'DELIVERY & TRANSIT SLIP'}
                    </div>
                    <div style={{ marginTop: 6, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                      <strong>Slip #:</strong> {slipNo}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      <strong>Date:</strong> {fmtDate(dispatchDate)}
                    </div>
                  </div>
                </div>

                {/* Salesman & Vehicle Highlight Strip */}
                <div style={{
                  marginTop: 12,
                  padding: '10px 14px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                  gap: 12,
                  fontSize: '0.84rem'
                }}>
                  <div>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.74rem', textTransform: 'uppercase', display: 'block', fontWeight: 600 }}>
                      {printLanguage === 'BILINGUAL' ? 'विक्रेता (Salesman)' : 'Salesman Name'}
                    </span>
                    <strong style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                      {salesmanName || '— (Please specify)'} {salesmanPhone ? `(${salesmanPhone})` : ''}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.74rem', textTransform: 'uppercase', display: 'block', fontWeight: 600 }}>
                      {printLanguage === 'BILINGUAL' ? 'गाडी क्रमांक (Vehicle)' : 'Vehicle Number'}
                    </span>
                    <strong style={{ color: 'var(--accent-success)', fontSize: '0.95rem', letterSpacing: '0.05em' }}>
                      {vehicleNo || '— (Please specify)'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.74rem', textTransform: 'uppercase', display: 'block', fontWeight: 600 }}>
                      {printLanguage === 'BILINGUAL' ? 'अंदाजे वजन (Cargo Wt)' : 'Estimated Weight'}
                    </span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {warehouseLoadingSheet.totalEstWeightKg} kg ({fmtQty(warehouseLoadingSheet.totalEstWeightKg / 100)} Qtl)
                    </strong>
                  </div>
                  {routeNotes && (
                    <div>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.74rem', textTransform: 'uppercase', display: 'block', fontWeight: 600 }}>
                        {printLanguage === 'BILINGUAL' ? 'मार्ग / सूचना (Route)' : 'Route / Remarks'}
                      </span>
                      <strong style={{ color: 'var(--text-primary)' }}>{routeNotes}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* ── Section A: Consolidated Warehouse Loading Sheet (Pick-List) ── */}
              {(printSectionMode === 'both' || printSectionMode === 'loading_sheet_only') && warehouseLoadingSheet.items.length > 0 && (
                <div style={{ marginBottom: 24, padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Boxes size={16} color="var(--accent-success)" />
                      <strong style={{ fontSize: '0.9rem', color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                        {printLanguage === 'BILINGUAL' ? '📦 वाहन माल भरणा यादी (Consolidated Loading Sheet)' : '📦 Consolidated Loading Sheet'}
                      </strong>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {warehouseLoadingSheet.distinctSkuCount} Distinct Products • {warehouseLoadingSheet.totalCases > 0 ? `${warehouseLoadingSheet.totalCases} Full Cases • ` : ''}Total Est: {warehouseLoadingSheet.totalEstWeightKg} kg
                    </span>
                  </div>

                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '6px 8px', width: 35, textAlign: 'center', color: 'var(--text-secondary)' }}>[✓]</th>
                        <th style={{ padding: '6px 8px', color: 'var(--text-secondary)' }}>Item Description</th>
                        <th style={{ padding: '6px 8px', width: 110, color: 'var(--text-secondary)' }}>Batch Nos</th>
                        <th style={{ padding: '6px 8px', width: 140, color: 'var(--text-secondary)' }}>Packing / Cases</th>
                        <th style={{ padding: '6px 8px', width: 90, textAlign: 'right', color: 'var(--text-secondary)' }}>For Parties</th>
                        <th style={{ padding: '6px 8px', width: 110, textAlign: 'right', color: 'var(--text-secondary)' }}>Total Bags / Qty</th>
                      </tr>
                    </thead>
                    <tbody>
                      {warehouseLoadingSheet.items.map((itm, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ textAlign: 'center', color: 'var(--text-tertiary)' }}>[ ]</td>
                          <td style={{ padding: '6px 8px', fontWeight: 600, color: 'var(--text-primary)' }}>{itm.name}</td>
                          <td style={{ padding: '6px 8px', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                            {itm.batches.length > 0 ? itm.batches.join(', ') : '—'}
                          </td>
                          <td style={{ padding: '6px 8px', fontSize: '0.75rem', color: 'var(--text-primary)' }}>
                            {itm.caseSize && itm.caseSize > 0 ? (
                              <span>
                                <strong style={{ color: 'var(--accent-primary)' }}>{itm.casesText}</strong>
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginLeft: 4 }}>({itm.caseSize}/Cs)</span>
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-tertiary)' }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', color: 'var(--text-secondary)' }}>
                            {itm.partiesCount} Stops
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 800, color: 'var(--accent-success)' }}>
                            {fmtQty(itm.totalQty)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* ── Section B: Delivery Stops Manifest (Formatted as requested by user) ── */}
              {(printSectionMode === 'both' || printSectionMode === 'manifest_only') && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '2px solid var(--border-subtle)' }}>
                        <th style={{ padding: '8px 6px', width: 44, textAlign: 'center', fontWeight: 700, color: 'var(--text-secondary)' }}>
                          {printLanguage === 'BILINGUAL' ? 'थांबा (Stop)' : 'Sr No'}
                        </th>
                        <th style={{ padding: '8px 10px', minWidth: 150, fontWeight: 700, color: 'var(--text-secondary)' }}>
                          {printLanguage === 'BILINGUAL' ? 'ग्राहक / पार्टी नाव (Party)' : 'Party Name'}
                        </th>
                        <th style={{ padding: '8px 10px', minWidth: 200, fontWeight: 700, color: 'var(--text-secondary)' }}>
                          {printLanguage === 'BILINGUAL' ? 'वस्तू व नग (Items & Qty)' : 'Items - Qty'}
                        </th>
                        <th style={{ padding: '8px 10px', minWidth: 140, fontWeight: 700, color: 'var(--text-secondary)' }}>
                          {printLanguage === 'BILINGUAL'
                            ? (enableMaps ? 'पत्ता व नकाशा (Address & Map)' : 'पत्ता (Address)')
                            : (enableMaps ? 'Address & GPS Map' : 'Address of Party')}
                        </th>
                        <th style={{ padding: '8px 10px', minWidth: 100, fontWeight: 700, color: 'var(--text-secondary)' }}>
                          {printLanguage === 'BILINGUAL' ? 'मोबाईल (Mobile)' : 'Mobile Number'}
                        </th>
                        <th style={{ padding: '8px 10px', width: 85, textAlign: 'right', fontWeight: 700, color: 'var(--text-secondary)' }}>
                          {printLanguage === 'BILINGUAL' ? 'एकूण नग (Total Qty)' : 'Total Qty'}
                        </th>
                        {enablePayments && (
                          <th style={{ padding: '8px 10px', width: 110, textAlign: 'right', fontWeight: 700, color: 'var(--text-secondary)' }}>
                            {printLanguage === 'BILINGUAL' ? 'पेमेंट / वसूल (Payment)' : 'To Collect'}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedBills.length === 0 ? (
                        <tr>
                          <td colSpan={enablePayments ? 7 : 6} style={{ padding: '40px 10px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                            <CheckSquare size={32} style={{ opacity: 0.3, margin: '0 auto 8px', display: 'block', color: 'var(--text-tertiary)' }} />
                            <p style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>No bills selected yet.</p>
                            <p style={{ margin: '4px 0 0', fontSize: '0.78rem' }}>
                              Check bills on the left panel to build the delivery route.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        selectedBills.map((b, idx) => (
                          <tr
                            key={b.id}
                            style={{
                              borderBottom: '1px solid var(--border-subtle)',
                              background: idx % 2 === 0 ? 'var(--bg-secondary)' : 'var(--bg-tertiary)'
                            }}
                          >
                            {/* 1. Stop / Sr No */}
                            <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: 'var(--accent-success)' }}>
                              #{b.stopNumber}
                            </td>

                            {/* 2. Party Name */}
                            <td style={{ padding: '10px 10px', verticalAlign: 'top' }}>
                              <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.86rem' }}>
                                {b.partyName}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                                Bill: <strong>{b.vchNo}</strong> ({fmtDate(b.date)})
                              </div>
                            </td>

                            {/* 3. Items - Qty */}
                            <td style={{ padding: '10px 10px', verticalAlign: 'top' }}>
                              {b.items && b.items.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                  {b.items.map((itm, iIdx) => {
                                    let caseTag = null;
                                    if (itm.caseSize && itm.caseSize > 0) {
                                      const fc = Math.floor(itm.qty / itm.caseSize);
                                      const lq = Math.round((itm.qty % itm.caseSize) * 100) / 100;
                                      if (fc > 0 && lq > 0) caseTag = `[${fc} Cs + ${lq}]`;
                                      else if (fc > 0) caseTag = `[${fc} Cs]`;
                                      else if (lq > 0) caseTag = `[${lq} Ls]`;
                                    }
                                    return (
                                      <div key={iIdx} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                        <span style={{ color: 'var(--text-primary)' }}>
                                          • {itm.itemName}
                                          {caseTag && (
                                            <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', marginLeft: 6, fontWeight: 600 }}>
                                              {caseTag}
                                            </span>
                                          )}
                                        </span>
                                        <strong style={{ color: 'var(--accent-success)', whiteSpace: 'nowrap' }}>
                                          - {itm.qty}{enableBatchNumber && itm.batchNumber ? ` (B: ${itm.batchNumber})` : ''}
                                        </strong>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-primary)' }}>
                                  {enableBatchNumber ? b.itemsSummary : (b.itemsSummary || '').replace(/\s*\(B:\s*[^)]+\)/gi, '')}
                                </span>
                              )}
                            </td>

                            {/* 4. Address of Party + Optional Google Maps */}
                            <td style={{ padding: '10px 10px', verticalAlign: 'top', color: 'var(--text-primary)', fontSize: '0.8rem' }}>
                              {b.address && b.address !== '—' ? (
                                <div>
                                  <span>{b.address}</span>
                                  {enableMaps && (
                                    <a
                                      href={`https://maps.google.com/?q=${encodeURIComponent(b.address)}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 3,
                                        marginTop: 4,
                                        color: 'var(--accent-info)',
                                        textDecoration: 'none',
                                        fontSize: '0.72rem',
                                        fontWeight: 600
                                      }}
                                    >
                                      <Navigation size={10} /> Open GPS Map
                                    </a>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-tertiary)' }}>—</span>
                              )}
                            </td>

                            {/* 5. Mobile Number */}
                            <td style={{ padding: '10px 10px', verticalAlign: 'top', color: 'var(--text-primary)', fontWeight: 600 }}>
                              {b.mobileNo && b.mobileNo !== '—' ? (
                                <div>
                                  <span>{b.mobileNo}</span>
                                  <a
                                    href={`tel:${b.mobileNo}`}
                                    style={{ display: 'block', fontSize: '0.7rem', color: 'var(--accent-success)', textDecoration: 'none', marginTop: 2 }}
                                  >
                                    Call Party
                                  </a>
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-tertiary)' }}>—</span>
                              )}
                            </td>

                            {/* 6. Total Qty */}
                            <td style={{ padding: '10px 10px', textAlign: 'right', verticalAlign: 'top' }}>
                              <span style={{
                                display: 'inline-block',
                                padding: '2px 8px',
                                borderRadius: 4,
                                background: 'var(--badge-green-bg)',
                                color: 'var(--badge-green-text)',
                                border: '1px solid rgba(16, 185, 129, 0.2)',
                                fontWeight: 800,
                                fontSize: '0.86rem'
                              }}>
                                {fmtQty(b.totalQty)}
                              </span>
                            </td>

                            {/* 7. Payment Mode & Amount (Only if enabled) */}
                            {enablePayments && (
                              <td style={{ padding: '10px 10px', textAlign: 'right', verticalAlign: 'top' }}>
                                <span style={{
                                  display: 'inline-block',
                                  padding: '1px 6px',
                                  borderRadius: 3,
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  background: b.paymentMode === 'COD' ? 'var(--badge-sky-bg)' : b.paymentMode === 'PAID' ? 'var(--badge-green-bg)' : 'var(--badge-amber-bg)',
                                  color: b.paymentMode === 'COD' ? 'var(--badge-sky-text)' : b.paymentMode === 'PAID' ? 'var(--badge-green-text)' : 'var(--badge-amber-text)',
                                  border: `1px solid ${b.paymentMode === 'COD' ? 'rgba(56, 189, 248, 0.2)' : b.paymentMode === 'PAID' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)'}`
                                }}>
                                  {b.paymentMode === 'PAID' ? 'PAID' : b.paymentMode}
                                </span>
                                {b.paymentMode === 'PAID' && (
                                  <div style={{ fontSize: '0.72rem', color: 'var(--badge-green-text)', fontWeight: 600, marginTop: 2 }}>
                                    In Voucher ({b.inferredPaymentMode ? b.inferredPaymentMode.replace('PAID', '').replace(/[()]/g, '').trim() || 'FULL' : 'FULL'})
                                  </div>
                                )}
                                {b.paymentMode === 'COD' && (
                                  <div>
                                    <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.86rem', marginTop: 2 }}>
                                      {fmtCurr(b.toCollect)}
                                    </div>
                                    {b.paidAmt > 0 && (
                                      <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                                        Paid in VCH: {fmtCurr(b.paidAmt)}
                                      </div>
                                    )}
                                  </div>
                                )}
                                {b.paymentMode === 'CREDIT' && (
                                  <div style={{ fontSize: '0.72rem', color: 'var(--badge-amber-text)', fontWeight: 600, marginTop: 2 }}>
                                    Udhaari / Khata
                                  </div>
                                )}
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>

                    {selectedBills.length > 0 && (
                      <tfoot>
                        <tr style={{ background: 'var(--bg-tertiary)', borderTop: '2px solid var(--border-subtle)', borderBottom: '2px solid var(--border-subtle)' }}>
                          <td colSpan={2} style={{ padding: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-primary)' }}>
                            Grand Total ({selectedBills.length} Stops)
                          </td>
                          <td style={{ padding: '10px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                            Sum of all items
                          </td>
                          <td colSpan={2} style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: 'var(--text-secondary)' }}>
                            Total Deliverable Qty:
                          </td>
                          <td style={{ padding: '10px', textAlign: 'right', fontWeight: 900, fontSize: '0.95rem', color: 'var(--accent-success)' }}>
                            {fmtQty(totalSelectedQty)}
                          </td>
                          {enablePayments && (
                            <td style={{ padding: '10px', textAlign: 'right', fontWeight: 800, color: 'var(--badge-sky-text)' }}>
                              {totalCashToCollect > 0 ? `COD: ${fmtCurr(totalCashToCollect)}` : 'Prepaid/Credit'}
                            </td>
                          )}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}

              {/* Signatures & Verification Area */}
              {selectedBills.length > 0 && (
                <div style={{ marginTop: 36, paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 24, textAlign: 'center' }}>
                    <div>
                      <div style={{ height: 38 }}></div>
                      <div style={{ borderTop: '1px dashed var(--border-strong)', paddingTop: 6, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {printLanguage === 'BILINGUAL' ? 'विक्रेता स्वाक्षरी (Salesman Sign)' : 'Salesman Signature'}<br />
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>({salesmanName || 'Salesman'})</span>
                      </div>
                    </div>
                    <div>
                      <div style={{ height: 38 }}></div>
                      <div style={{ borderTop: '1px dashed var(--border-strong)', paddingTop: 6, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {printLanguage === 'BILINGUAL' ? 'वाहन चालक स्वाक्षरी (Driver Sign)' : 'Vehicle Driver Signature'}<br />
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>({vehicleNo || 'Driver'})</span>
                      </div>
                    </div>
                    <div>
                      <div style={{ height: 38 }}></div>
                      <div style={{ borderTop: '1px dashed var(--border-strong)', paddingTop: 6, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {printLanguage === 'BILINGUAL' ? 'गोदाम प्रमुख (Dispatcher Seal)' : 'Warehouse Dispatcher'}<br />
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>(Seal & Sign)</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>

        </div>
      )}

      {/* ── HIDDEN HIGH-CONTRAST PRINT VIEW (Triggered on window.print()) ── */}
      <div className="print-transit-manifest" style={{ display: 'none' }} ref={printRef}>
        {/* Company Header */}
        <div style={{ textAlign: 'center', borderBottom: '2px solid #000000', paddingBottom: 8, marginBottom: 10 }}>
          <h1 style={{ margin: '0 0 3px', fontSize: '18pt', fontWeight: 900, textTransform: 'uppercase' }}>
            {shopDetails.name}
          </h1>
          {shopDetails.address && (
            <p style={{ margin: '0 0 3px', fontSize: '9.5pt', color: '#222222' }}>
              {shopDetails.address}
            </p>
          )}
          <div style={{ fontSize: '9pt', color: '#111111' }}>
            {shopDetails.gstin && <span>GSTIN: <strong>{shopDetails.gstin}</strong> | </span>}
            {shopDetails.phone && <span>Mobile: <strong>{shopDetails.phone}</strong></span>}
          </div>
        </div>

        {/* Title Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, borderBottom: '1px solid #333', paddingBottom: 6 }}>
          <div>
            <div style={{ fontSize: '13pt', fontWeight: 900, textTransform: 'uppercase' }}>
              {printLanguage === 'BILINGUAL' ? 'माल वाहतूक व वितरण पावती (TRANSIT & DELIVERY SLIP)' : 'GOODS TRANSIT & DELIVERY SLIP'}
            </div>
            {routeNotes && (
              <div style={{ fontSize: '9.5pt', marginTop: 1 }}>
                <strong>{printLanguage === 'BILINGUAL' ? 'मार्ग (Route):' : 'Route:'}</strong> {routeNotes}
              </div>
            )}
          </div>
          <div style={{ textAlign: 'right', fontSize: '9.5pt' }}>
            <div><strong>Slip No:</strong> {slipNo}</div>
            <div><strong>Date:</strong> {fmtDate(dispatchDate)}</div>
          </div>
        </div>

        {/* Salesman & Vehicle Details Strip */}
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10, border: '1px solid #000' }}>
          <tbody>
            <tr>
              <td style={{ padding: '5px 8px', width: '35%', borderRight: '1px solid #000' }}>
                <span style={{ fontSize: '8pt', textTransform: 'uppercase', color: '#333' }}>
                  {printLanguage === 'BILINGUAL' ? 'विक्रेता (Salesman):' : 'Salesman Name:'}
                </span><br />
                <strong style={{ fontSize: '10.5pt' }}>{salesmanName || '—'} {salesmanPhone ? `(${salesmanPhone})` : ''}</strong>
              </td>
              <td style={{ padding: '5px 8px', width: '35%', borderRight: '1px solid #000' }}>
                <span style={{ fontSize: '8pt', textTransform: 'uppercase', color: '#333' }}>
                  {printLanguage === 'BILINGUAL' ? 'गाडी क्रमांक (Vehicle):' : 'Vehicle Number:'}
                </span><br />
                <strong style={{ fontSize: '10.5pt', textTransform: 'uppercase' }}>{vehicleNo || '—'}</strong>
              </td>
              <td style={{ padding: '5px 8px', width: '30%' }}>
                <span style={{ fontSize: '8pt', textTransform: 'uppercase', color: '#333' }}>
                  {printLanguage === 'BILINGUAL' ? 'वजन / क्षमता (Cargo Load):' : 'Cargo Weight:'}
                </span><br />
                <strong style={{ fontSize: '10pt' }}>{warehouseLoadingSheet.totalEstWeightKg} kg / {vehicleCapacityKg} kg</strong>
              </td>
            </tr>
          </tbody>
        </table>

        {/* ── Print Section A: Consolidated Warehouse Loading Sheet ── */}
        {(printSectionMode === 'both' || printSectionMode === 'loading_sheet_only') && warehouseLoadingSheet.items.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: '10.5pt', fontWeight: 900, textTransform: 'uppercase', marginBottom: 4 }}>
              {printLanguage === 'BILINGUAL' ? '📦 वाहन माल भरणा यादी (Consolidated Loading Sheet)' : '📦 Warehouse Loading Pick-List'}
            </div>
            <table className="print-table" style={{ marginTop: 2, marginBottom: 10 }}>
              <thead>
                <tr>
                  <th style={{ width: '6%', textAlign: 'center' }}>[✓]</th>
                  <th style={{ width: '42%' }}>Item Description</th>
                  <th style={{ width: '18%' }}>Batch Nos</th>
                  <th style={{ width: '18%' }}>Packing / Cases</th>
                  <th style={{ width: '16%', textAlign: 'right' }}>Total Quantity</th>
                </tr>
              </thead>
              <tbody>
                {warehouseLoadingSheet.items.map((itm, i) => (
                  <tr key={i}>
                    <td style={{ textAlign: 'center' }}>[ ]</td>
                    <td><strong>{itm.name}</strong></td>
                    <td style={{ fontSize: '8.5pt' }}>{itm.batches.length > 0 ? itm.batches.join(', ') : '—'}</td>
                    <td style={{ fontSize: '8.5pt', fontWeight: 600 }}>
                      {itm.caseSize && itm.caseSize > 0 ? `${itm.casesText} (${itm.caseSize}/Cs)` : '—'}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 800 }}>{fmtQty(itm.totalQty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Print Section B: Stop-by-Stop Delivery Manifest ── */}
        {(printSectionMode === 'both' || printSectionMode === 'manifest_only') && (
          <div>
            <div style={{ fontSize: '10.5pt', fontWeight: 900, textTransform: 'uppercase', marginBottom: 4 }}>
              {printLanguage === 'BILINGUAL' ? '📋 ग्राहकनिहाय वितरण यादी (Party-wise Delivery Stops)' : '📋 Delivery Stops Manifest'}
            </div>
            <table className="print-table">
              <thead>
                <tr>
                  <th style={{ width: '6%', textAlign: 'center' }}>Stop</th>
                  <th style={{ width: enablePayments ? '22%' : '26%' }}>Party Name</th>
                  <th style={{ width: enablePayments ? '30%' : '34%' }}>Items - Qty</th>
                  <th style={{ width: enablePayments ? '18%' : '20%' }}>Address of Party</th>
                  <th style={{ width: enablePayments ? '12%' : '14%' }}>Mobile Number</th>
                  <th style={{ width: enablePayments ? '12%' : '14%', textAlign: 'right' }}>Total Qty</th>
                  {enablePayments && (
                    <th style={{ width: '14%', textAlign: 'right' }}>Collection Due</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {selectedBills.map((b) => (
                  <tr key={b.id}>
                    <td style={{ textAlign: 'center', fontWeight: 800 }}>#{b.stopNumber}</td>
                    <td>
                      <strong>{b.partyName}</strong>
                      <div style={{ fontSize: '8pt', color: '#333', marginTop: 1 }}>
                        Bill: {b.vchNo} ({fmtDate(b.date)})
                      </div>
                    </td>
                    <td>
                      {b.items && b.items.length > 0 ? (
                        b.items.map((itm, iIdx) => {
                          let caseStr = '';
                          if (itm.caseSize && itm.caseSize > 0) {
                            const fc = Math.floor(itm.qty / itm.caseSize);
                            const lq = Math.round((itm.qty % itm.caseSize) * 100) / 100;
                            if (fc > 0 && lq > 0) caseStr = ` [${fc} Cs + ${lq}]`;
                            else if (fc > 0) caseStr = ` [${fc} Cs]`;
                            else if (lq > 0) caseStr = ` [${lq} Ls]`;
                          }
                          return (
                            <div key={iIdx} style={{ fontSize: '9pt', lineHeight: '1.2em' }}>
                              • {itm.itemName} - <strong>{itm.qty}{caseStr}{enableBatchNumber && itm.batchNumber ? ` (B: ${itm.batchNumber})` : ''}</strong>
                            </div>
                          );
                        })
                      ) : (
                        <div style={{ fontSize: '9pt' }}>
                          {enableBatchNumber ? b.itemsSummary : (b.itemsSummary || '').replace(/\s*\(B:\s*[^)]+\)/gi, '')}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: '8.5pt' }}>{b.address || '—'}</td>
                    <td style={{ fontWeight: 600, fontSize: '9pt' }}>
                      {b.mobileNo && b.mobileNo !== '—' && b.mobileNo !== '-' ? (
                        <a href={`tel:${String(b.mobileNo).replace(/\D/g, '')}`} style={{ color: '#0284c7', textDecoration: 'underline', fontWeight: 700 }}>
                          📞 {b.mobileNo}
                        </a>
                      ) : '—'}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 800, fontSize: '10pt' }}>
                      {fmtQty(b.totalQty)}
                    </td>
                    {enablePayments && (
                      <td style={{ textAlign: 'right', fontSize: '8.5pt' }}>
                        {b.paymentMode === 'PAID' ? (
                          <div>
                            <strong style={{ color: '#047857' }}>PAID</strong>
                            <div style={{ fontSize: '7.5pt', color: '#444' }}>
                              {b.inferredPaymentMode || 'In Voucher'}
                            </div>
                            <div style={{ fontSize: '7pt', color: '#666' }}>
                              No Cash Due
                            </div>
                          </div>
                        ) : b.paymentMode === 'COD' ? (
                          <div>
                            <div style={{ fontWeight: 700 }}>
                              COD: {fmtCurr(b.toCollect)}
                            </div>
                            {b.paidAmt > 0 && (
                              <div style={{ fontSize: '7.5pt', color: '#555' }}>
                                (Paid in VCH: {fmtCurr(b.paidAmt)})
                              </div>
                            )}
                            <div style={{ fontSize: '7.5pt', color: '#555', marginTop: 2 }}>
                              [ ] Recd ₹______
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div style={{ fontWeight: 700 }}>CREDIT</div>
                            <div style={{ fontSize: '7.5pt', color: '#555' }}>Udhaari / Khata</div>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: '#f8fafc', fontWeight: 800 }}>
                  <td colSpan={2} style={{ padding: '6px' }}>
                    GRAND TOTAL ({selectedBills.length} STOPS)
                  </td>
                  <td style={{ padding: '6px' }}>{warehouseLoadingSheet.distinctSkuCount} SKUs</td>
                  <td colSpan={2} style={{ padding: '6px', textAlign: 'right' }}>
                    TOTAL QUANTITY:
                  </td>
                  <td style={{ padding: '6px', textAlign: 'right', fontSize: '10.5pt' }}>
                    {fmtQty(totalSelectedQty)}
                  </td>
                  {enablePayments && (
                    <td style={{ padding: '6px', textAlign: 'right', fontSize: '9pt' }}>
                      {totalCashToCollect > 0 ? `COD: ${fmtCurr(totalCashToCollect)}` : 'Prepaid'}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Verification Signatures */}
        <div style={{ marginTop: 40, display: 'flex', justifyContent: 'space-between', padding: '0 14px' }}>
          <div style={{ textAlign: 'center', width: '28%' }}>
            <div style={{ borderTop: '1px solid #000', paddingTop: 5, fontWeight: 700, fontSize: '9pt' }}>
              Salesman Signature<br />
              <span style={{ fontSize: '7.5pt', fontWeight: 400 }}>({salesmanName || 'Salesman'})</span>
            </div>
          </div>
          <div style={{ textAlign: 'center', width: '28%' }}>
            <div style={{ borderTop: '1px solid #000', paddingTop: 5, fontWeight: 700, fontSize: '9pt' }}>
              Vehicle Driver Signature<br />
              <span style={{ fontSize: '7.5pt', fontWeight: 400 }}>({vehicleNo || 'Vehicle Driver'})</span>
            </div>
          </div>
          <div style={{ textAlign: 'center', width: '28%' }}>
            <div style={{ borderTop: '1px solid #000', paddingTop: 5, fontWeight: 700, fontSize: '9pt' }}>
              Warehouse Incharge<br />
              <span style={{ fontSize: '7.5pt', fontWeight: 400 }}>(Seal & Signature)</span>
            </div>
          </div>
        </div>

        {/* Physical Page Footer (Pinned strictly to bottom of printed paper) */}
        <div style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          borderTop: '1px solid #cbd5e1',
          paddingTop: 4,
          paddingLeft: '10mm',
          paddingRight: '10mm',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '7.5pt',
          color: '#475569',
          background: '#ffffff'
        }}>
          <span>{shopDetails.universalPdfFooterText || 'Generated by BusySync ERP Suite | Business Automation & Dispatch'}</span>
          <span>Transit Slip: {slipNo}</span>
        </div>
      </div>

    </div>
  );
};

export default TransitSlipGenerator;

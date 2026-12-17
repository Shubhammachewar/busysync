/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  Factory, Layers, Plus, Trash2, Save, RefreshCw, Play, CheckCircle2,
  Printer, MessageSquare, Search, FileText, ArrowRight, Package,
  TrendingUp, Clock, AlertCircle, X, ChevronRight, Calculator, Check,
  Copy, Download, ExternalLink, Sparkles, Filter, ShieldCheck, HelpCircle,
  AlertTriangle, ArrowDownRight, Warehouse, Hash, Tag
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const fmtINR = (val) => {
  const n = Number(val) || 0;
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

// ─── Reusable Item Autocomplete Component ─────────────────────────────────────
const ItemSearchInput = ({
  value,
  itemCode,
  onChange,
  onSelect,
  placeholder = 'Type to search item...',
  style = {}
}) => {
  const [query, setQuery] = useState(value || '');
  const [suggestions, setSuggestions] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearch = async (text) => {
    setQuery(text);
    onChange && onChange(text);
    if (!text || text.trim().length < 1) {
      setSuggestions([]);
      setIsOpen(false);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/manufacturing/items?q=${encodeURIComponent(text.trim())}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.items)) {
        setSuggestions(data.items.slice(0, 8));
        setIsOpen(true);
      }
    } catch (_) {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectItem = (item) => {
    setQuery(item.name);
    setIsOpen(false);
    onSelect && onSelect(item);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', ...style }}>
      <input
        type="text"
        value={query}
        onChange={(e) => handleSearch(e.target.value)}
        onFocus={() => query.trim() && setSuggestions.length > 0 && setIsOpen(true)}
        placeholder={placeholder}
        style={{ width: '100%' }}
      />
      {isOpen && suggestions.length > 0 && (
        <div style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          right: 0,
          zIndex: 9999,
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-md)',
          boxShadow: 'var(--shadow-lg)',
          maxHeight: '220px',
          overflowY: 'auto',
          marginTop: '4px'
        }}>
          {suggestions.map((item) => (
            <div
              key={item.id || item.itemCode}
              onClick={() => handleSelectItem(item)}
              style={{
                padding: '0.5rem 0.75rem',
                borderBottom: '1px solid var(--border-subtle)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                transition: 'background 0.15s'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-tertiary)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            >
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {item.name}
                </div>
                {item.parentGrp && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                    {item.parentGrp}
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{
                  fontSize: '0.68rem',
                  padding: '0.15rem 0.45rem',
                  borderRadius: '99px',
                  fontWeight: 600,
                  background: (item.openingStock || 0) > 0 ? 'var(--badge-green-bg)' : 'var(--badge-red-bg)',
                  color: (item.openingStock || 0) > 0 ? 'var(--badge-green-text)' : 'var(--badge-red-text)'
                }}>
                  {(item.openingStock || 0) > 0 ? `${item.openingStock} in stock` : 'Out of stock'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const ManufacturingStudio = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('production'); // 'production' | 'boms' | 'history'
  const [loading, setLoading] = useState(false);
  const [companyInfo, setCompanyInfo] = useState(null);

  const [overview, setOverview] = useState({
    totalProductionRuns: 0,
    totalFgProduced: 0,
    totalManufacturingCost: 0,
    activeBomCount: 0
  });

  const [boms, setBoms] = useState([]);
  const [orders, setOrders] = useState([]);
  const [bomSearch, setBomSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');

  // ─── Production Run Form State ─────────────────────────────────────────────
  const [selectedBomId, setSelectedBomId] = useState('');
  const [vchNo, setVchNo] = useState(`MFG-${Date.now().toString().slice(-6)}`);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [fgItemCode, setFgItemCode] = useState('');
  const [fgItemName, setFgItemName] = useState('');
  const [fgProducedQty, setFgProducedQty] = useState(10);
  const [fgUnit, setFgUnit] = useState('Pcs');
  const [sourceGodown, setSourceGodown] = useState('Main Store');
  const [targetGodown, setTargetGodown] = useState('Finished Goods Warehouse');
  const [narration, setNarration] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(false);
  const [managerPhone, setManagerPhone] = useState('');

  const [prodRawMaterials, setProdRawMaterials] = useState([]);
  const [prodExpenses, setProdExpenses] = useState([]);
  const [prodByProducts, setProdByProducts] = useState([]);

  // Shortage status report from API
  const [stockReport, setStockReport] = useState({ hasShortage: false, materials: [], shortageCount: 0 });

  // ─── BOM Recipe Designer Modal State ───────────────────────────────────────
  const [showBomModal, setShowBomModal] = useState(false);
  const [editingBomId, setEditingBomId] = useState(null);
  const [bomFormName, setBomFormName] = useState('');
  const [bomFgCode, setBomFgCode] = useState('');
  const [bomFgName, setBomFgName] = useState('');
  const [bomFgQty, setBomFgQty] = useState(1);
  const [bomFgUnit, setBomFgUnit] = useState('Pcs');
  const [bomNotes, setBomNotes] = useState('');
  const [bomItems, setBomItems] = useState([
    { id: '1', type: 'RM', itemCode: '', itemName: '', qty: 1, unit: 'Kg', rate: 0, wastagePercent: 0 }
  ]);

  // Selected Order for Printable Job Card / Voucher Modal
  const [viewingOrder, setViewingOrder] = useState(null);

  // ─── Load Initial Data ─────────────────────────────────────────────────────
  const fetchAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, bomsRes, ordRes, compRes] = await Promise.all([
        fetch('/api/manufacturing/overview'),
        fetch('/api/manufacturing/boms'),
        fetch('/api/manufacturing/orders'),
        fetch('/api/manufacturing/company-info')
      ]);

      const ovData = await ovRes.json();
      const bomsData = await bomsRes.json();
      const ordData = await ordRes.json();
      const compData = await compRes.json();

      if (ovData.success) {
        setOverview({
          totalProductionRuns: ovData.totalProductionRuns,
          totalFgProduced: ovData.totalFgProduced,
          totalManufacturingCost: ovData.totalManufacturingCost,
          activeBomCount: ovData.activeBomCount
        });
      }

      if (bomsData.success) {
        setBoms(bomsData.boms || []);
        if (bomsData.boms?.length > 0 && !selectedBomId) {
          loadBomIntoProduction(bomsData.boms[0]);
        }
      }

      if (ordData.success) {
        setOrders(ordData.orders || []);
      }

      if (compData.success && compData.company) {
        setCompanyInfo(compData.company);
      }
    } catch (err) {
      toast.error('Failed to load manufacturing data: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedBomId]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // ─── Stock Shortage Intelligence Check ─────────────────────────────────────
  const checkStock = useCallback(async (rms) => {
    if (!rms || rms.length === 0) {
      setStockReport({ hasShortage: false, materials: [], shortageCount: 0 });
      return;
    }
    try {
      const res = await fetch('/api/manufacturing/check-stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawMaterials: rms })
      });
      const data = await res.json();
      if (data.success) {
        setStockReport(data);
      }
    } catch (_) {}
  }, []);

  // Run stock check when raw materials change
  useEffect(() => {
    if (prodRawMaterials.length > 0) {
      const timer = setTimeout(() => {
        checkStock(prodRawMaterials);
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [prodRawMaterials, checkStock]);

  // Load BOM into production form
  const loadBomIntoProduction = (bom) => {
    if (!bom) return;
    setSelectedBomId(bom.id);
    setFgItemCode(bom.fgItemCode || '');
    setFgItemName(bom.fgItemName || '');
    setFgUnit(bom.fgUnit || 'Pcs');
    const baseQty = parseFloat(bom.fgQty) || 1;
    const targetQty = fgProducedQty || baseQty;
    const scaleFactor = targetQty / baseQty;

    const rms = (bom.items || [])
      .filter((i) => i.type === 'RM')
      .map((i) => ({
        itemCode: i.itemCode,
        itemName: i.itemName,
        qty: parseFloat((parseFloat(i.qty || 0) * scaleFactor).toFixed(4)),
        unit: i.unit,
        rate: parseFloat(i.rate) || 0,
        subtotal: parseFloat(((parseFloat(i.qty || 0) * scaleFactor) * (parseFloat(i.rate) || 0)).toFixed(2))
      }));

    const exps = (bom.items || [])
      .filter((i) => i.type === 'OVERHEAD' || i.type === 'LABOUR' || i.type === 'EXPENSE')
      .map((i) => ({
        name: i.itemName,
        amount: parseFloat((parseFloat(i.amount || (parseFloat(i.qty || 1) * parseFloat(i.rate || 0))) * scaleFactor).toFixed(2))
      }));

    const byp = (bom.items || [])
      .filter((i) => i.type === 'SCRAP' || i.type === 'BYPRODUCT')
      .map((i) => ({
        itemCode: i.itemCode,
        name: i.itemName,
        qty: parseFloat((parseFloat(i.qty || 0) * scaleFactor).toFixed(4)),
        unit: i.unit || 'Kg',
        rate: parseFloat(i.rate) || 0
      }));

    setProdRawMaterials(rms);
    setProdExpenses(exps);
    setProdByProducts(byp);
    checkStock(rms);
  };

  // Re-scale consumption when batch target output changes
  const handleProductionQtyChange = (newQtyVal) => {
    const newQty = parseFloat(newQtyVal) || 0;
    setFgProducedQty(newQty);

    const bom = boms.find((b) => b.id === selectedBomId);
    if (!bom || !bom.fgQty) return;

    const baseQty = parseFloat(bom.fgQty) || 1;
    const scaleFactor = newQty / baseQty;

    const updatedRms = prodRawMaterials.map((rm) => {
      const origItem = (bom.items || []).find((i) => i.itemName === rm.itemName);
      const origQty = origItem ? parseFloat(origItem.qty) || 0 : rm.qty;
      const scaledQty = parseFloat((origQty * scaleFactor).toFixed(4));
      return {
        ...rm,
        qty: scaledQty,
        subtotal: parseFloat((scaledQty * (parseFloat(rm.rate) || 0)).toFixed(2))
      };
    });
    setProdRawMaterials(updatedRms);

    const updatedExps = prodExpenses.map((exp) => {
      const origItem = (bom.items || []).find((i) => i.itemName === exp.name);
      const origAmt = origItem
        ? parseFloat(origItem.amount) || parseFloat(origItem.qty || 1) * parseFloat(origItem.rate || 0)
        : exp.amount;
      return {
        ...exp,
        amount: parseFloat((origAmt * scaleFactor).toFixed(2))
      };
    });
    setProdExpenses(updatedExps);

    const updatedByp = prodByProducts.map((bp) => {
      const origItem = (bom.items || []).find((i) => i.itemName === bp.name);
      const origQty = origItem ? parseFloat(origItem.qty) || 0 : bp.qty;
      const scaledQty = parseFloat((origQty * scaleFactor).toFixed(4));
      return {
        ...bp,
        qty: scaledQty
      };
    });
    setProdByProducts(updatedByp);
    checkStock(updatedRms);
  };

  // Live Cost Calculations
  const totalRmCost = useMemo(() => {
    return prodRawMaterials.reduce((acc, it) => acc + (parseFloat(it.qty) || 0) * (parseFloat(it.rate) || 0), 0);
  }, [prodRawMaterials]);

  const totalExpenseCost = useMemo(() => {
    return prodExpenses.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
  }, [prodExpenses]);

  const totalScrapRecovery = useMemo(() => {
    return prodByProducts.reduce((acc, it) => acc + (parseFloat(it.qty) || 0) * (parseFloat(it.rate) || 0), 0);
  }, [prodByProducts]);

  const totalBatchCost = useMemo(() => {
    return Math.max(0, totalRmCost + totalExpenseCost - totalScrapRecovery);
  }, [totalRmCost, totalExpenseCost, totalScrapRecovery]);

  const landedCostPerUnit = useMemo(() => {
    const qty = parseFloat(fgProducedQty) || 0;
    if (qty <= 0) return 0;
    return totalBatchCost / qty;
  }, [totalBatchCost, fgProducedQty]);

  // Execute Production Run
  const handleExecuteProduction = async () => {
    if (!fgItemName.trim()) {
      toast.error('Finished Good item name is required.');
      return;
    }
    if (!fgProducedQty || fgProducedQty <= 0) {
      toast.error('Valid output quantity is required.');
      return;
    }
    if (prodRawMaterials.length === 0) {
      toast.error('At least one raw material is required.');
      return;
    }

    if (stockReport.hasShortage) {
      const proceed = window.confirm(
        `⚠️ WARNING: ${stockReport.shortageCount} Raw Material(s) have insufficient stock in ${sourceGodown}!\n\nDo you still wish to execute and permit negative stock?`
      );
      if (!proceed) return;
    }

    setLoading(true);
    try {
      const payload = {
        vchNo,
        date,
        bomId: selectedBomId,
        bomName: boms.find((b) => b.id === selectedBomId)?.name || 'Custom Assembly',
        fgItemCode,
        fgItemName,
        fgProducedQty,
        fgUnit,
        sourceGodown,
        targetGodown,
        narration,
        rawMaterials: prodRawMaterials,
        expenses: prodExpenses,
        byProducts: prodByProducts,
        sendWhatsApp,
        managerPhone
      };

      const res = await fetch('/api/manufacturing/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        toast.success(`✔ Production Voucher ${data.vchNo} executed successfully! Stock inwarded.`);
        setVchNo(`MFG-${Date.now().toString().slice(-6)}`);
        fetchAllData();
      } else {
        toast.error('Production failed: ' + data.error);
      }
    } catch (err) {
      toast.error('Error executing production: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Save BOM Recipe ───────────────────────────────────────────────────────
  const handleSaveBom = async () => {
    if (!bomFormName.trim()) {
      toast.error('Please enter a BOM recipe name.');
      return;
    }
    if (!bomFgName.trim()) {
      toast.error('Please select or enter the finished good to produce.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        id: editingBomId,
        name: bomFormName,
        fgItemCode: bomFgCode,
        fgItemName: bomFgName,
        fgQty: bomFgQty,
        fgUnit: bomFgUnit,
        notes: bomNotes,
        items: bomItems
      };

      const res = await fetch('/api/manufacturing/boms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        toast.success('BOM Recipe saved successfully.');
        setShowBomModal(false);
        fetchAllData();
      } else {
        toast.error('Error saving BOM: ' + data.error);
      }
    } catch (err) {
      toast.error('Error saving BOM: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Clone / Duplicate Recipe ──────────────────────────────────────────────
  const handleCloneBom = async (bomId) => {
    try {
      const res = await fetch(`/api/manufacturing/boms/${bomId}/clone`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        toast.success(`✔ Cloned recipe: ${data.bom.name}`);
        fetchAllData();
      } else {
        toast.error('Failed to clone: ' + data.error);
      }
    } catch (err) {
      toast.error('Error cloning BOM: ' + err.message);
    }
  };

  // ─── Delete BOM Recipe ─────────────────────────────────────────────────────
  const handleDeleteBom = async (id) => {
    if (!window.confirm('Are you sure you want to delete this BOM recipe?')) return;
    try {
      const res = await fetch(`/api/manufacturing/boms/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        toast.success('BOM recipe deleted.');
        fetchAllData();
      }
    } catch (err) {
      toast.error('Error deleting BOM: ' + err.message);
    }
  };

  // Pre-load Quick Industry Templates
  const applyIndustryTemplate = (type) => {
    if (type === 'jewellery') {
      setBomFormName('22K Hallmark Gold Ring (10g Casting)');
      setBomFgCode('JW-RING-22K');
      setBomFgName('22K Hallmarked Gold Designer Ring');
      setBomFgQty(1);
      setBomFgUnit('Pcs');
      setBomNotes('Includes standard 22K alloy gold melting, casting, hand polishing, and hallmark stamping.');
      setBomItems([
        { id: '1', type: 'RM', itemCode: 'RAW-GOLD-24K', itemName: '24K Pure Gold Granules', qty: 0.0092, unit: 'Kg', rate: 7600000, wastagePercent: 1.5 },
        { id: '2', type: 'RM', itemCode: 'RAW-COPPER-ALLOY', itemName: 'Copper Master Alloy', qty: 0.0008, unit: 'Kg', rate: 1200, wastagePercent: 0 },
        { id: '3', type: 'OVERHEAD', itemCode: '', itemName: 'Karigar Making & Polishing Charges', qty: 1, unit: 'Job', rate: 2200, wastagePercent: 0 },
        { id: '4', type: 'SCRAP', itemCode: 'SCRAP-GOLD-DUST', itemName: 'Gold Dust & Filing Scrap Recovery', qty: 0.0002, unit: 'Kg', rate: 6800000, wastagePercent: 0 }
      ]);
    } else if (type === 'agri') {
      setBomFormName('Micronutrient Chelated Spray (100L Batch)');
      setBomFgCode('AGRI-CHEL-100L');
      setBomFgName('Bio-Zinc Plus Chelated Foliar Spray');
      setBomFgQty(100);
      setBomFgUnit('Ltr');
      setBomNotes('Standard 100L reaction vessel stirring at 45°C. Dissolve zinc sulphate followed by citric chelation agent.');
      setBomItems([
        { id: '1', type: 'RM', itemCode: '1676', itemName: 'Zinc Sulphate Heptahydrate', qty: 25, unit: 'Kg', rate: 65, wastagePercent: 1 },
        { id: '2', type: 'RM', itemCode: 'RM-CHEL-02', itemName: 'EDTA Chelation Agent', qty: 12, unit: 'Kg', rate: 180, wastagePercent: 0 },
        { id: '3', type: 'RM', itemCode: 'RM-BOTTLE-1L', itemName: '1-Litre HDPE Agro Packaging Bottle', qty: 100, unit: 'Pcs', rate: 18, wastagePercent: 2 },
        { id: '4', type: 'OVERHEAD', itemCode: '', itemName: 'Vessel Electricity & Labour Overhead', qty: 1, unit: 'Batch', rate: 850, wastagePercent: 0 }
      ]);
    } else if (type === 'assembly') {
      setBomFormName('Submersible Solar Pump 3HP Assembly');
      setBomFgCode('PUMP-3HP-SOLAR');
      setBomFgName('3HP Solar Submersible Water Pump');
      setBomFgQty(1);
      setBomFgUnit('Pcs');
      setBomNotes('Assemble stainless steel pump body, copper wound rotor, mechanical seal, and junction box.');
      setBomItems([
        { id: '1', type: 'RM', itemCode: 'RM-ROTOR-3HP', itemName: 'Copper Wound Submersible Rotor 3HP', qty: 1, unit: 'Pcs', rate: 8500, wastagePercent: 0 },
        { id: '2', type: 'RM', itemCode: 'RM-CASING-SS', itemName: 'Stainless Steel Pump Impeller Casing', qty: 1, unit: 'Pcs', rate: 4200, wastagePercent: 0 },
        { id: '3', type: 'RM', itemCode: 'RM-SEAL-01', itemName: 'Silicon Carbide Mechanical Seal Kit', qty: 1, unit: 'Set', rate: 650, wastagePercent: 0 },
        { id: '4', type: 'OVERHEAD', itemCode: '', itemName: 'Precision Balancing & Hydro-testing Charges', qty: 1, unit: 'Unit', rate: 950, wastagePercent: 0 }
      ]);
    }
  };

  // Export Production History to CSV
  const handleExportCSV = () => {
    if (!orders || orders.length === 0) {
      toast.error('No production records to export.');
      return;
    }
    const headers = ['Voucher No', 'Date', 'BOM Recipe', 'Finished Good', 'Batch Qty', 'Unit', 'RM Cost', 'Overheads', 'Scrap Recovery', 'Total Batch Cost', 'Landed Unit Cost', 'Source Godown', 'Target Godown', 'Status'];
    const rows = orders.map((o) => [
      `"${o.vchNo}"`,
      `"${o.date}"`,
      `"${(o.bomName || 'Custom').replace(/"/g, '""')}"`,
      `"${(o.fgItemName || '').replace(/"/g, '""')}"`,
      o.fgProducedQty,
      `"${o.fgUnit}"`,
      o.totalRmCost || 0,
      o.totalExpenses || 0,
      o.scrapRecovery || 0,
      o.fgTotalCost || 0,
      o.fgUnitCost || 0,
      `"${o.sourceGodown || ''}"`,
      `"${o.targetGodown || ''}"`,
      `"${o.status}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `BusySync_Production_Register_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Production Register exported to CSV.');
  };

  // Copy Shortage List to Clipboard for Procurement / Vendor RFQ
  const handleCopyShortage = () => {
    const lines = stockReport.materials
      .filter((m) => m.isShortage)
      .map((m) => `• ${m.itemName} (${m.itemCode || 'N/A'}): Shortfall ${m.shortfall} ${m.unit} (Need: ${m.requiredQty}, Available: ${m.availableStock})`);
    const text = `*🚨 PRODUCTION SHORTAGE INDENT*\nDate: ${date}\nTarget Finished Good: ${fgItemName} (${fgProducedQty} ${fgUnit})\n━━━━━━━━━━━━━━━━━━━━\n` + lines.join('\n');
    navigator.clipboard.writeText(text);
    toast.success('Shortage indent copied to clipboard!');
  };

  // Filtered lists
  const filteredBoms = useMemo(() => {
    if (!bomSearch.trim()) return boms;
    const q = bomSearch.toLowerCase();
    return boms.filter((b) => b.name?.toLowerCase().includes(q) || b.fgItemName?.toLowerCase().includes(q));
  }, [boms, bomSearch]);

  const filteredOrders = useMemo(() => {
    if (!orderSearch.trim()) return orders;
    const q = orderSearch.toLowerCase();
    return orders.filter(
      (o) =>
        o.vchNo?.toLowerCase().includes(q) ||
        o.bomName?.toLowerCase().includes(q) ||
        o.fgItemName?.toLowerCase().includes(q)
    );
  }, [orders, orderSearch]);

  return (
    <div className="page-wrapper animate-fade-in">
      {/* ─── 1. PAGE HEADER (MATCHES SYSTEM DESIGN) ────────────────────────── */}
      <div className="page-header" style={{ marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', margin: 0 }}>
              <Factory size={24} color="var(--accent-primary)" />
              Bill of Materials &amp; Manufacturing Studio
            </h1>
            <span className="badge badge-blue" style={{ fontSize: '0.7rem' }}>
              BUSY Production Native
            </span>
            <span className="badge badge-green" style={{ fontSize: '0.7rem' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent-success)', display: 'inline-block', marginRight: '4px' }} />
              Live Stock Inward
            </span>
          </div>
          <p className="page-subtitle" style={{ margin: '0.25rem 0 0 0' }}>
            Multi-Tier BOM Recipes, Shortage Intelligence, Scrap Recovery &amp; Automated Landed Cost Valuation
          </p>
        </div>

        <div className="page-header-right" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchAllData}
            disabled={loading}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem' }}
            title="Refresh Production Records"
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem' }}
            title="Download CSV Production Register"
          >
            <Download size={14} />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingBomId(null);
              setBomFormName('');
              setBomFgCode('');
              setBomFgName('');
              setBomFgQty(1);
              setBomFgUnit('Pcs');
              setBomNotes('');
              setBomItems([
                { id: '1', type: 'RM', itemCode: '', itemName: '', qty: 1, unit: 'Kg', rate: 100, wastagePercent: 0 }
              ]);
              setShowBomModal(true);
            }}
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', fontWeight: 600 }}
          >
            <Plus size={15} />
            New BOM Recipe
          </button>
        </div>
      </div>

      {/* ─── 2. SYSTEM KPI METRICS GRID ────────────────────────────────────── */}
      <div className="page-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="pg-3">
          <div className="stat-card">
            <div className="stat-icon blue">
              <Play size={20} />
            </div>
            <div className="stat-body">
              <div className="stat-label">Production Runs</div>
              <div className="stat-value">{overview.totalProductionRuns}</div>
              <div className="stat-meta">Completed vouchers</div>
            </div>
          </div>
        </div>

        <div className="pg-3">
          <div className="stat-card">
            <div className="stat-icon green">
              <Package size={20} />
            </div>
            <div className="stat-body">
              <div className="stat-label">Finished Goods Output</div>
              <div className="stat-value" style={{ color: 'var(--accent-success)' }}>
                {overview.totalFgProduced.toLocaleString('en-IN')} Units
              </div>
              <div className="stat-meta positive">Inwarded to stock</div>
            </div>
          </div>
        </div>

        <div className="pg-3">
          <div className="stat-card">
            <div className="stat-icon amber">
              <TrendingUp size={20} />
            </div>
            <div className="stat-body">
              <div className="stat-label">Total Manufacturing Cost</div>
              <div className="stat-value" style={{ color: 'var(--badge-amber-text)' }}>
                {fmtINR(overview.totalManufacturingCost)}
              </div>
              <div className="stat-meta">RM + Overheads - Scrap</div>
            </div>
          </div>
        </div>

        <div className="pg-3">
          <div className="stat-card">
            <div className="stat-icon purple">
              <Layers size={20} />
            </div>
            <div className="stat-body">
              <div className="stat-label">Active BOM Recipes</div>
              <div className="stat-value" style={{ color: 'var(--badge-purple-text)' }}>
                {overview.activeBomCount}
              </div>
              <div className="stat-meta">Standardized formulas</div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── 3. SYSTEM TAB BAR ──────────────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.35rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg, 12px)',
        marginBottom: '1.25rem',
        overflowX: 'auto',
        scrollbarWidth: 'none'
      }}>
        <button
          type="button"
          onClick={() => setActiveTab('production')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.45rem 1rem',
            borderRadius: 'var(--radius-md, 8px)',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: 'pointer',
            border: 'none',
            background: activeTab === 'production' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'production' ? '#ffffff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'production' ? '0 1px 3px rgba(37,99,235,0.3)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          <Factory size={15} />
          Production Run Entry
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('boms')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.45rem 1rem',
            borderRadius: 'var(--radius-md, 8px)',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: 'pointer',
            border: 'none',
            background: activeTab === 'boms' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'boms' ? '#ffffff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'boms' ? '0 1px 3px rgba(37,99,235,0.3)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          <Layers size={15} />
          BOM Recipes ({boms.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.45rem 1rem',
            borderRadius: 'var(--radius-md, 8px)',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: 'pointer',
            border: 'none',
            background: activeTab === 'history' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'history' ? '#ffffff' : 'var(--text-secondary)',
            boxShadow: activeTab === 'history' ? '0 1px 3px rgba(37,99,235,0.3)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          <Clock size={15} />
          Production Register ({orders.length})
        </button>
      </div>

      {/* ─── TAB 1: PRODUCTION ENTRY (MANUFACTURING VOUCHER) ────────────────── */}
      {activeTab === 'production' && (
        <div className="page-grid">
          {/* Left Column (8 cols): Production Voucher Form */}
          <div className="pg-8" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Shortage Warning Banner (If Any Material is Missing) */}
            {stockReport.hasShortage && (
              <div style={{
                background: 'var(--badge-red-bg)',
                border: '1px solid var(--badge-red-text)',
                borderRadius: 'var(--radius-md)',
                padding: '0.85rem 1.1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <AlertTriangle size={18} color="var(--badge-red-text)" />
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--badge-red-text)' }}>
                      Stock Shortage Detected ({stockReport.shortageCount} Material Deficits)
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                      Available inventory in <i>{sourceGodown}</i> is less than the required batch consumption.
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={handleCopyShortage}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.75rem', gap: '0.35rem' }}
                  >
                    <Copy size={13} /> Copy Shortage Indent
                  </button>
                </div>
              </div>
            )}

            <div className="content-card">
              <div className="content-card-header">
                <div className="content-card-title">
                  <Play size={16} color="var(--accent-primary)" />
                  Execute Production Run
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>VCH NO:</span>
                  <input
                    type="text"
                    value={vchNo}
                    onChange={(e) => setVchNo(e.target.value)}
                    style={{
                      padding: '0.25rem 0.5rem',
                      fontSize: '0.78rem',
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      width: '120px',
                      textAlign: 'center',
                      color: 'var(--accent-primary)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)'
                    }}
                  />
                </div>
              </div>

              <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Recipe Selection & Date */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <div style={{ flex: 2 }}>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                      Select Recipe (Bill of Materials)
                    </label>
                    <select
                      value={selectedBomId}
                      onChange={(e) => {
                        const b = boms.find((x) => x.id === e.target.value);
                        if (b) loadBomIntoProduction(b);
                      }}
                      style={{ width: '100%', fontWeight: 500 }}
                    >
                      <option value="">-- Choose a BOM Recipe --</option>
                      {boms.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} (Yield: {b.fgQty} {b.fgUnit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                      Production Date
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                {/* Finished Good Output Section with Live Autocomplete */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)'
                }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '0.75rem'
                  }}>
                    <span style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      color: 'var(--accent-primary)'
                    }}>
                      <Package size={14} />
                      Finished Good Output (Inward SKU)
                    </span>
                    {fgItemCode && (
                      <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: 'var(--text-tertiary)' }}>
                        SKU: {fgItemCode}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: '0.25rem' }}>
                        Finished Item Name (Search Inventory or Custom)
                      </label>
                      <ItemSearchInput
                        value={fgItemName}
                        onChange={(val) => setFgItemName(val)}
                        onSelect={(item) => {
                          setFgItemName(item.name);
                          setFgItemCode(item.itemCode || '');
                        }}
                        placeholder="Search or enter finished good item..."
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: '0.25rem' }}>
                        Batch Output Qty ({fgUnit})
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={fgProducedQty}
                        onChange={(e) => handleProductionQtyChange(e.target.value)}
                        style={{ width: '100%', fontWeight: 700, textAlign: 'center' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Raw Materials Auto-Consumption Table with Live Availability Badges */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <Layers size={14} color="var(--badge-amber-text)" />
                      Raw Materials Consumed (Auto-Scaled)
                    </span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--badge-amber-text)', fontFamily: 'monospace' }}>
                      RM Subtotal: {fmtINR(totalRmCost)}
                    </span>
                  </div>

                  <div className="table-responsive" style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Raw Material Item</th>
                          <th style={{ textAlign: 'center' }}>Available Stock</th>
                          <th style={{ textAlign: 'center' }}>Batch Qty</th>
                          <th style={{ textAlign: 'right' }}>Rate (₹)</th>
                          <th style={{ textAlign: 'right' }}>Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {prodRawMaterials.map((rm, idx) => {
                          const stockInfo = stockReport.materials?.find(
                            (m) => (m.itemCode && m.itemCode === rm.itemCode) || m.itemName === rm.itemName
                          );
                          const isShort = stockInfo?.isShortage;

                          return (
                            <tr key={idx} style={{ background: isShort ? 'rgba(239, 68, 68, 0.04)' : 'transparent' }}>
                              <td>
                                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{rm.itemName}</div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                {stockInfo ? (
                                  <span style={{
                                    fontSize: '0.7rem',
                                    padding: '0.15rem 0.45rem',
                                    borderRadius: '99px',
                                    fontWeight: 600,
                                    background: isShort ? 'var(--badge-red-bg)' : 'var(--badge-green-bg)',
                                    color: isShort ? 'var(--badge-red-text)' : 'var(--badge-green-text)'
                                  }}>
                                    {isShort ? `Deficit: -${stockInfo.shortfall} ${rm.unit}` : `${stockInfo.availableStock} ${rm.unit}`}
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Checking...</span>
                                )}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <input
                                  type="number"
                                  value={rm.qty}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    setProdRawMaterials((prev) => {
                                      const c = [...prev];
                                      c[idx].qty = val;
                                      return c;
                                    });
                                  }}
                                  style={{ width: '80px', textAlign: 'center', padding: '0.25rem' }}
                                />
                                <span style={{ marginLeft: '0.35rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                  {rm.unit}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>
                                {fmtINR(rm.rate)}
                              </td>
                              <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {fmtINR((parseFloat(rm.qty) || 0) * (parseFloat(rm.rate) || 0))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* By-Products & Scrap Recovery Section */}
                {prodByProducts.length > 0 && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--badge-green-text)' }}>
                        ♻️ By-Products &amp; Scrap Recovery (Cost Deduction)
                      </span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--badge-green-text)', fontFamily: 'monospace' }}>
                        Scrap Credit: -{fmtINR(totalScrapRecovery)}
                      </span>
                    </div>

                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.5rem',
                      background: 'var(--bg-primary)'
                    }}>
                      {prodByProducts.map((bp, idx) => (
                        <div key={idx} style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.4rem 0.6rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-sm)'
                        }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                            {bp.name} ({bp.qty} {bp.unit} @ ₹{bp.rate})
                          </span>
                          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--badge-green-text)' }}>
                            -{fmtINR((parseFloat(bp.qty) || 0) * (parseFloat(bp.rate) || 0))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Direct Expenses / Labour Overheads */}
                {prodExpenses.length > 0 && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Direct Manufacturing Expenses &amp; Wages
                      </span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--badge-purple-text)', fontFamily: 'monospace' }}>
                        Overheads: {fmtINR(totalExpenseCost)}
                      </span>
                    </div>

                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.5rem',
                      background: 'var(--bg-primary)'
                    }}>
                      {prodExpenses.map((exp, idx) => (
                        <div key={idx} style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.4rem 0.6rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-sm)'
                        }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                            {exp.name}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>₹</span>
                            <input
                              type="number"
                              value={exp.amount}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value) || 0;
                                setProdExpenses((prev) => {
                                  const c = [...prev];
                                  c[idx].amount = v;
                                  return c;
                                });
                              }}
                              style={{ width: '90px', textAlign: 'right', padding: '0.2rem 0.4rem', fontFamily: 'monospace', fontWeight: 600 }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Godowns */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                      Source Godown (Raw Materials Out)
                    </label>
                    <input
                      type="text"
                      value={sourceGodown}
                      onChange={(e) => setSourceGodown(e.target.value)}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                      Target Godown (Finished Goods In)
                    </label>
                    <input
                      type="text"
                      value={targetGodown}
                      onChange={(e) => setTargetGodown(e.target.value)}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                {/* WhatsApp Notification Toggle */}
                <div style={{
                  padding: '0.75rem 1rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <MessageSquare size={16} color="var(--accent-success)" />
                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Send WhatsApp Completion Alert
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                        Notify production supervisor or owner immediately
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    {sendWhatsApp && (
                      <input
                        type="text"
                        placeholder="Phone (e.g. 9822012345)"
                        value={managerPhone}
                        onChange={(e) => setManagerPhone(e.target.value)}
                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', width: '160px', fontFamily: 'monospace' }}
                      />
                    )}
                    <input
                      type="checkbox"
                      checked={sendWhatsApp}
                      onChange={(e) => setSendWhatsApp(e.target.checked)}
                      style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                    />
                  </div>
                </div>

                {/* Submit Action */}
                <button
                  type="button"
                  onClick={handleExecuteProduction}
                  disabled={loading}
                  className="btn btn-primary btn-lg"
                  style={{ width: '100%', fontWeight: 700, gap: '0.5rem', marginTop: '0.5rem' }}
                >
                  <CheckCircle2 size={18} />
                  {loading ? 'Processing Stock Movements...' : 'Execute Production & Inward Stock'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column (4 cols): Landed Cost & Quick Selector */}
          <div className="pg-4" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Landed Cost Valuation Card */}
            <div className="content-card">
              <div className="content-card-header">
                <div className="content-card-title">
                  <Calculator size={16} color="var(--accent-primary)" />
                  Landed Cost Valuation
                </div>
              </div>

              <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    <span>Raw Materials Cost:</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-primary)' }}>{fmtINR(totalRmCost)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    <span>Labour &amp; Direct Overheads:</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-primary)' }}>{fmtINR(totalExpenseCost)}</span>
                  </div>
                  {totalScrapRecovery > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--badge-green-text)' }}>
                      <span>Scrap Recovery Deduction:</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>-{fmtINR(totalScrapRecovery)}</span>
                    </div>
                  )}
                  <div style={{
                    borderTop: '1px solid var(--border-subtle)',
                    paddingTop: '0.6rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)'
                  }}>
                    <span>Net Batch Production Cost:</span>
                    <span style={{ fontFamily: 'monospace', color: 'var(--accent-success)' }}>{fmtINR(totalBatchCost)}</span>
                  </div>
                </div>

                {/* Calculated Landed Unit Cost Callout */}
                <div style={{
                  padding: '1.25rem 1rem',
                  background: 'var(--badge-blue-bg)',
                  border: '1px solid var(--badge-blue-text)',
                  borderRadius: 'var(--radius-lg)',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.25rem'
                }}>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700, color: 'var(--badge-blue-text)' }}>
                    Calculated Landed Cost Per Unit
                  </div>
                  <div style={{ fontSize: '1.85rem', fontWeight: 800, fontFamily: 'monospace', color: 'var(--badge-blue-text)' }}>
                    {fmtINR(landedCostPerUnit)}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    per {fgUnit} (batch of {fgProducedQty} units)
                  </div>
                </div>

                <div style={{
                  fontSize: '0.74rem',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.4,
                  background: 'var(--bg-primary)',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)'
                }}>
                  💡 <b>Automated Stock Journal:</b> Saving this voucher deducts raw material inventory from <i>{sourceGodown}</i> and generates <b>{fgProducedQty} {fgUnit}</b> of finished goods in <i>{targetGodown}</i> at exact landed cost.
                </div>
              </div>
            </div>

            {/* Quick BOM Selector Card */}
            <div className="content-card">
              <div className="content-card-header">
                <div className="content-card-title">
                  <Layers size={16} color="var(--text-tertiary)" />
                  Recent BOM Formulas
                </div>
                <button
                  type="button"
                  onClick={() => setShowBomModal(true)}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                >
                  + New
                </button>
              </div>

              <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.75rem' }}>
                {boms.slice(0, 5).map((b) => (
                  <div
                    key={b.id}
                    onClick={() => loadBomIntoProduction(b)}
                    style={{
                      padding: '0.65rem 0.75rem',
                      borderRadius: 'var(--radius-md)',
                      border: selectedBomId === b.id ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      background: selectedBomId === b.id ? 'var(--badge-blue-bg)' : 'var(--bg-primary)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 600, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                      <span>{b.name}</span>
                      <ChevronRight size={14} color="var(--text-tertiary)" />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                      <span>FG: {b.fgItemName}</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-success)' }}>
                        {fmtINR(b.costPerUnit)}/u
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: BOM RECIPES MASTER ──────────────────────────────────────── */}
      {activeTab === 'boms' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, maxWidth: '400px' }}>
              <div style={{ position: 'relative', width: '100%' }}>
                <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Filter BOM recipes by name or product..."
                  value={bomSearch}
                  onChange={(e) => setBomSearch(e.target.value)}
                  style={{ paddingLeft: '32px', width: '100%', fontSize: '0.8rem' }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingBomId(null);
                setBomFormName('');
                setBomFgCode('');
                setBomFgName('');
                setBomFgQty(1);
                setBomFgUnit('Pcs');
                setBomNotes('');
                setBomItems([
                  { id: '1', type: 'RM', itemCode: '', itemName: '', qty: 1, unit: 'Kg', rate: 100, wastagePercent: 0 }
                ]);
                setShowBomModal(true);
              }}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}
            >
              <Plus size={15} /> Add Recipe
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
            {filteredBoms.map((bom) => (
              <div key={bom.id} className="content-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                      {bom.name}
                    </h3>
                    <span className="badge badge-purple">BOM</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    <Package size={14} color="var(--text-tertiary)" />
                    <span>Finished Good: <strong style={{ color: 'var(--text-primary)' }}>{bom.fgItemName}</strong></span>
                  </div>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.5rem 0.75rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.78rem'
                  }}>
                    <span>Batch Yield: <strong>{bom.fgQty} {bom.fgUnit}</strong></span>
                    <span>Cost / Unit: <strong style={{ fontFamily: 'monospace', color: 'var(--accent-success)' }}>{fmtINR(bom.costPerUnit)}</strong></span>
                  </div>

                  {/* Summary of Items */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', paddingTop: '0.25rem' }}>
                    <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, color: 'var(--text-tertiary)' }}>
                      Components &amp; Overheads ({bom.items?.length || 0})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      {(bom.items || []).slice(0, 3).map((it, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          <span>
                            {it.type === 'SCRAP' ? '♻️ ' : ''}
                            {it.itemName} ({it.qty} {it.unit})
                          </span>
                          <span style={{ fontFamily: 'monospace', color: it.type === 'SCRAP' ? 'var(--badge-green-text)' : 'inherit' }}>
                            {it.type === 'SCRAP' ? '-' : ''}{fmtINR(it.amount)}
                          </span>
                        </div>
                      ))}
                      {(bom.items?.length || 0) > 3 && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                          +{bom.items.length - 3} more line items...
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{
                  padding: '0.75rem 1.25rem',
                  borderTop: '1px solid var(--border-subtle)',
                  background: 'var(--glass-bg-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <button
                    type="button"
                    onClick={() => {
                      loadBomIntoProduction(bom);
                      setActiveTab('production');
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ fontWeight: 600, color: 'var(--accent-primary)', gap: '0.35rem' }}
                  >
                    <Play size={13} />
                    Run Batch
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={() => handleCloneBom(bom.id)}
                      className="btn btn-secondary btn-sm"
                      title="Duplicate Recipe"
                    >
                      <Copy size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBomId(bom.id);
                        setBomFormName(bom.name);
                        setBomFgCode(bom.fgItemCode);
                        setBomFgName(bom.fgItemName);
                        setBomFgQty(bom.fgQty);
                        setBomFgUnit(bom.fgUnit);
                        setBomNotes(bom.notes || '');
                        setBomItems(bom.items?.length > 0 ? bom.items : [{ id: '1', type: 'RM', itemCode: '', itemName: '', qty: 1, unit: 'Pcs', rate: 0 }]);
                        setShowBomModal(true);
                      }}
                      className="btn btn-secondary btn-sm"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBom(bom.id)}
                      className="btn btn-danger btn-sm"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── TAB 3: PRODUCTION REGISTER / HISTORY ──────────────────────────── */}
      {activeTab === 'history' && (
        <div className="content-card">
          <div className="content-card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div className="content-card-title">
              <Clock size={16} color="var(--accent-primary)" />
              Production Register &amp; Vouchers
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search vouchers..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  style={{ paddingLeft: '28px', fontSize: '0.75rem', width: '180px' }}
                />
              </div>
              <button
                type="button"
                onClick={handleExportCSV}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem' }}
              >
                <Download size={13} /> Export CSV
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vch No</th>
                  <th>Date</th>
                  <th>BOM Recipe</th>
                  <th>Finished Good Produced</th>
                  <th style={{ textAlign: 'right' }}>Landed Cost / Unit</th>
                  <th style={{ textAlign: 'right' }}>Total Batch Cost</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                  <th style={{ textAlign: 'center' }}>Job Card Slip</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>
                      No production vouchers match your search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => (
                    <tr key={ord.id}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-primary)' }}>{ord.vchNo}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{ord.date}</td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{ord.bomName || 'Custom'}</td>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--accent-success)' }}>
                          {ord.fgProducedQty} {ord.fgUnit}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{ord.fgItemName}</div>
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                        {fmtINR(ord.fgUnitCost)}
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-success)' }}>
                        {fmtINR(ord.fgTotalCost)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="badge badge-green">
                          {ord.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setViewingOrder(ord)}
                          className="btn btn-secondary btn-sm"
                          style={{ gap: '0.35rem', fontSize: '0.75rem' }}
                        >
                          <Printer size={13} /> Print Slip
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── MODAL: CREATE / EDIT BOM RECIPE ────────────────────────────────── */}
      {showBomModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '900px' }}>
            <div className="modal-header">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 700 }}>
                <Layers color="var(--accent-primary)" size={18} />
                {editingBomId ? 'Edit BOM Recipe' : 'New Bill of Materials (BOM Recipe)'}
              </h2>
              <button
                type="button"
                onClick={() => setShowBomModal(false)}
                className="modal-close"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem', overflowY: 'auto' }}>
              {/* Quick Preset Templates */}
              <div style={{
                padding: '0.65rem 0.85rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem'
              }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Sparkles size={14} color="var(--accent-primary)" />
                  Preload Industry Template:
                </span>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => applyIndustryTemplate('jewellery')}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                  >
                    💎 Jewellery Casting
                  </button>
                  <button
                    type="button"
                    onClick={() => applyIndustryTemplate('agri')}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                  >
                    🌾 Fertilizer Blend
                  </button>
                  <button
                    type="button"
                    onClick={() => applyIndustryTemplate('assembly')}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                  >
                    ⚙️ Machinery Assembly
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    BOM Formula Name *
                  </label>
                  <input
                    type="text"
                    value={bomFormName}
                    onChange={(e) => setBomFormName(e.target.value)}
                    placeholder="e.g. 22K Gold Mangalsutra (Pack of 1)"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Finished Good Item Code
                  </label>
                  <input
                    type="text"
                    value={bomFgCode}
                    onChange={(e) => setBomFgCode(e.target.value)}
                    placeholder="e.g. FG-1001"
                    style={{ width: '100%', fontFamily: 'monospace' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Finished Good Item Name *
                  </label>
                  <ItemSearchInput
                    value={bomFgName}
                    onChange={(v) => setBomFgName(v)}
                    onSelect={(it) => {
                      setBomFgName(it.name);
                      setBomFgCode(it.itemCode || '');
                    }}
                    placeholder="Select or enter finished product..."
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Yield Qty
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={bomFgQty}
                    onChange={(e) => setBomFgQty(parseFloat(e.target.value) || 1)}
                    style={{ width: '100%', textAlign: 'center', fontWeight: 600 }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Unit
                  </label>
                  <input
                    type="text"
                    value={bomFgUnit}
                    onChange={(e) => setBomFgUnit(e.target.value)}
                    style={{ width: '100%', textAlign: 'center' }}
                  />
                </div>
              </div>

              {/* Line Items Table */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Raw Materials, Overheads &amp; Scrap Recovery Breakdown
                  </span>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setBomItems((prev) => [
                          ...prev,
                          { id: String(Date.now()), type: 'RM', itemCode: '', itemName: '', qty: 1, unit: 'Kg', rate: 0, wastagePercent: 0 }
                        ]);
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                    >
                      + Raw Material
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBomItems((prev) => [
                          ...prev,
                          { id: String(Date.now()), type: 'OVERHEAD', itemCode: '', itemName: '', qty: 1, unit: 'Job', rate: 0, wastagePercent: 0 }
                        ]);
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                    >
                      + Overhead
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBomItems((prev) => [
                          ...prev,
                          { id: String(Date.now()), type: 'SCRAP', itemCode: '', itemName: 'Scrap Recovery', qty: 1, unit: 'Kg', rate: 0, wastagePercent: 0 }
                        ]);
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                    >
                      + Scrap Realization
                    </button>
                  </div>
                </div>

                <div className="table-responsive" style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Classification</th>
                        <th>Item / Overhead / Scrap Name</th>
                        <th style={{ textAlign: 'center' }}>Qty</th>
                        <th style={{ textAlign: 'center' }}>Unit</th>
                        <th style={{ textAlign: 'right' }}>Rate (₹)</th>
                        <th style={{ textAlign: 'right' }}>Amount</th>
                        <th style={{ textAlign: 'center' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {bomItems.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td>
                            <select
                              value={it.type}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBomItems((prev) => {
                                  const c = [...prev];
                                  c[idx].type = val;
                                  return c;
                                });
                              }}
                              style={{ padding: '0.2rem 0.4rem', fontSize: '0.75rem' }}
                            >
                              <option value="RM">Raw Material</option>
                              <option value="OVERHEAD">Overhead / Labour</option>
                              <option value="SCRAP">Scrap Recovery (-)</option>
                            </select>
                          </td>
                          <td>
                            <ItemSearchInput
                              value={it.itemName}
                              onChange={(val) => {
                                setBomItems((prev) => {
                                  const c = [...prev];
                                  c[idx].itemName = val;
                                  return c;
                                });
                              }}
                              onSelect={(sel) => {
                                setBomItems((prev) => {
                                  const c = [...prev];
                                  c[idx].itemName = sel.name;
                                  c[idx].itemCode = sel.itemCode || '';
                                  return c;
                                });
                              }}
                              placeholder="Type or select ingredient..."
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              value={it.qty}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setBomItems((prev) => {
                                  const c = [...prev];
                                  c[idx].qty = val;
                                  return c;
                                });
                              }}
                              style={{ width: '60px', textAlign: 'center', padding: '0.2rem 0.3rem', fontSize: '0.78rem' }}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="text"
                              value={it.unit}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBomItems((prev) => {
                                  const c = [...prev];
                                  c[idx].unit = val;
                                  return c;
                                });
                              }}
                              style={{ width: '50px', textAlign: 'center', padding: '0.2rem 0.3rem', fontSize: '0.78rem' }}
                            />
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <input
                              type="number"
                              value={it.rate}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setBomItems((prev) => {
                                  const c = [...prev];
                                  c[idx].rate = val;
                                  return c;
                                });
                              }}
                              style={{ width: '80px', textAlign: 'right', padding: '0.2rem 0.4rem', fontSize: '0.78rem', fontFamily: 'monospace' }}
                            />
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: it.type === 'SCRAP' ? 'var(--badge-green-text)' : 'inherit' }}>
                            {it.type === 'SCRAP' ? '-' : ''}
                            {fmtINR((parseFloat(it.qty) || 0) * (parseFloat(it.rate) || 0))}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setBomItems((prev) => prev.filter((_, i) => i !== idx));
                              }}
                              className="btn btn-danger btn-sm"
                              style={{ padding: '0.2rem 0.4rem' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  Standard Operating Procedure (SOP) &amp; Notes
                </label>
                <textarea
                  value={bomNotes}
                  onChange={(e) => setBomNotes(e.target.value)}
                  rows="2"
                  placeholder="Manufacturing instructions, mixing tolerance, melting point, hallmarking standards..."
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>
            </div>

            <div style={{
              padding: '1rem 1.25rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--glass-bg-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.75rem'
            }}>
              <button
                type="button"
                onClick={() => setShowBomModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveBom}
                disabled={loading}
                className="btn btn-primary btn-sm"
                style={{ fontWeight: 600 }}
              >
                Save BOM Recipe
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: OFFICIAL JOB CARD & PRODUCTION SLIP ─────────────────────── */}
      {viewingOrder && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '780px' }}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Manufacturing Job Card &amp; Stock Transfer Voucher
                </h3>
                <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--accent-primary)', fontWeight: 600 }}>
                  Voucher No: {viewingOrder.vchNo}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingOrder(null)}
                className="modal-close"
              >
                <X size={18} />
              </button>
            </div>

            <div id="printable-job-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', overflowY: 'auto' }}>
              {/* Slip Header with Company Details */}
              <div style={{
                borderBottom: '2px solid var(--border-strong)',
                paddingBottom: '1rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start'
              }}>
                <div>
                  <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    {companyInfo?.name || 'BusySync Manufacturing Enterprise'}
                  </h2>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                    {companyInfo?.address || 'Industrial Estate, Sector 9'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    GSTIN: <b>{companyInfo?.gstin || '—'}</b> • Code: {companyInfo?.companyCode || '—'}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{
                    display: 'inline-block',
                    padding: '0.25rem 0.65rem',
                    background: 'var(--badge-blue-bg)',
                    color: 'var(--badge-blue-text)',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    letterSpacing: '0.04em'
                  }}>
                    PRODUCTION VOUCHER
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: '0.35rem' }}>
                    Date: <b style={{ color: 'var(--text-primary)' }}>{viewingOrder.date}</b>
                  </div>
                </div>
              </div>

              {/* Voucher Meta Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '0.75rem',
                fontSize: '0.8rem',
                background: 'var(--bg-primary)',
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)'
              }}>
                <div>BOM Recipe: <strong style={{ color: 'var(--text-primary)' }}>{viewingOrder.bomName}</strong></div>
                <div>Finished Good SKU: <strong style={{ color: 'var(--accent-success)' }}>{viewingOrder.fgItemName}</strong></div>
                <div>Batch Produced: <strong style={{ color: 'var(--text-primary)' }}>{viewingOrder.fgProducedQty} {viewingOrder.fgUnit}</strong></div>
                <div>Landed Cost / Unit: <strong style={{ fontFamily: 'monospace', color: 'var(--accent-success)' }}>{fmtINR(viewingOrder.fgUnitCost)}</strong></div>
                <div>From Warehouse: <span style={{ color: 'var(--text-secondary)' }}>{viewingOrder.sourceGodown}</span></div>
                <div>To Warehouse: <span style={{ color: 'var(--text-secondary)' }}>{viewingOrder.targetGodown}</span></div>
              </div>

              {/* Raw Materials Table */}
              {viewingOrder.items?.rawMaterials && (
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                    Raw Materials Consumed
                  </div>
                  <div className="table-responsive" style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Material Item</th>
                          <th style={{ textAlign: 'center' }}>Qty</th>
                          <th style={{ textAlign: 'right' }}>Valuation Rate</th>
                          <th style={{ textAlign: 'right' }}>Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewingOrder.items.rawMaterials.map((rm, idx) => (
                          <tr key={idx}>
                            <td style={{ fontWeight: 600 }}>{rm.itemName}</td>
                            <td style={{ textAlign: 'center' }}>{rm.qty} {rm.unit || ''}</td>
                            <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{fmtINR(rm.rate)}</td>
                            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>
                              {fmtINR((parseFloat(rm.qty) || 0) * (parseFloat(rm.rate) || 0))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Scrap Recovery (If Any) */}
              {viewingOrder.items?.byProducts && viewingOrder.items.byProducts.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--badge-green-text)', marginBottom: '0.4rem' }}>
                    Scrap &amp; Wastage Realization Credited
                  </div>
                  <div className="table-responsive" style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                    <table className="data-table">
                      <tbody>
                        {viewingOrder.items.byProducts.map((bp, idx) => (
                          <tr key={idx}>
                            <td>{bp.name}</td>
                            <td style={{ textAlign: 'center' }}>{bp.qty} {bp.unit}</td>
                            <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>₹{bp.rate}</td>
                            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: 'var(--badge-green-text)' }}>
                              -{fmtINR((parseFloat(bp.qty) || 0) * (parseFloat(bp.rate) || 0))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Total Batch Valuation Callout */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0.85rem 1.25rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)'
              }}>
                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontWeight: 700 }}>
                    Total Capitalized Batch Valuation
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Total manufacturing expense inwarded to asset ledger
                  </div>
                </div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'monospace', color: 'var(--accent-success)' }}>
                  {fmtINR(viewingOrder.fgTotalCost)}
                </div>
              </div>

              {/* Signatures Block */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '1.5rem',
                marginTop: '1.5rem',
                paddingTop: '1rem',
                borderTop: '1px dashed var(--border-strong)',
                textAlign: 'center',
                fontSize: '0.75rem',
                color: 'var(--text-secondary)'
              }}>
                <div>
                  <div style={{ height: '35px' }}></div>
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.35rem', fontWeight: 600 }}>
                    Prepared By (Operator)
                  </div>
                </div>
                <div>
                  <div style={{ height: '35px' }}></div>
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.35rem', fontWeight: 600 }}>
                    Quality Inspector (Passed)
                  </div>
                </div>
                <div>
                  <div style={{ height: '35px' }}></div>
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.35rem', fontWeight: 600 }}>
                    Warehouse Incharge (Received)
                  </div>
                </div>
              </div>
            </div>

            <div style={{
              padding: '0.75rem 1.25rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--glass-bg-subtle)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem'
            }}>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}
              >
                <Printer size={14} /> Print Job Card Slip
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManufacturingStudio;

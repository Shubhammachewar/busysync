/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import html2canvas from 'html2canvas';
import {
  Tag, Percent, DollarSign, Download, Share2, Copy, Printer, RefreshCw,
  Search, Check, CheckSquare, Square, Filter, Building2, Store, Sparkles,
  Layers, Package, Phone, MapPin, FileText, ArrowRight, ShieldCheck, Eye,
  Sliders, Calendar, Plus, Trash2, Edit3, Save, X, ExternalLink, Award,
  Clock, AlertCircle, Bookmark, Send, ChevronDown, CheckCircle2
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

/* ─── Poster Themes ────────────────────────────────────────────────────────── */
const POSTER_THEMES = {
  emerald: {
    id: 'emerald',
    name: 'Agri Emerald & Gold',
    badge: 'AGRO / KRUSHAK',
    headerBg: 'linear-gradient(135deg, #064e3b 0%, #065f46 50%, #047857 100%)',
    headerAccent: '#fbbf24',
    cardBorder: '1px solid rgba(16, 185, 129, 0.4)',
    tableHeaderBg: '#064e3b',
    tableHeaderColor: '#f0fdf4',
    altRowBg: 'rgba(6, 78, 59, 0.05)',
    dealBadgeBg: '#059669',
    dealBadgeColor: '#ffffff',
    footerBg: '#022c22',
    accentText: '#10b981',
    highlightBorder: '#10b981'
  },
  sapphire: {
    id: 'sapphire',
    name: 'Corporate Sapphire',
    badge: 'WHOLESALE EXECUTIVE',
    headerBg: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #2563eb 100%)',
    headerAccent: '#38bdf8',
    cardBorder: '1px solid rgba(59, 130, 246, 0.4)',
    tableHeaderBg: '#1e3a8a',
    tableHeaderColor: '#eff6ff',
    altRowBg: 'rgba(37, 99, 235, 0.05)',
    dealBadgeBg: '#2563eb',
    dealBadgeColor: '#ffffff',
    footerBg: '#0f172a',
    accentText: '#3b82f6',
    highlightBorder: '#3b82f6'
  },
  burgundy: {
    id: 'burgundy',
    name: 'Royal Wine & Amber',
    badge: 'LIQUOR & BEVERAGE',
    headerBg: 'linear-gradient(135deg, #4c0519 0%, #831843 50%, #9f1239 100%)',
    headerAccent: '#fbbf24',
    cardBorder: '1px solid rgba(244, 63, 94, 0.4)',
    tableHeaderBg: '#831843',
    tableHeaderColor: '#fff1f2',
    altRowBg: 'rgba(159, 18, 57, 0.05)',
    dealBadgeBg: '#be123c',
    dealBadgeColor: '#ffffff',
    footerBg: '#4c0519',
    accentText: '#f43f5e',
    highlightBorder: '#f43f5e'
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight Obsidian',
    badge: 'DARK MODE PRO',
    headerBg: 'linear-gradient(135deg, #09090b 0%, #18181b 50%, #27272a 100%)',
    headerAccent: '#38bdf8',
    cardBorder: '1px solid rgba(255, 255, 255, 0.15)',
    tableHeaderBg: '#18181b',
    tableHeaderColor: '#fafafa',
    altRowBg: 'rgba(255, 255, 255, 0.03)',
    dealBadgeBg: '#3b82f6',
    dealBadgeColor: '#ffffff',
    footerBg: '#09090b',
    accentText: '#38bdf8',
    highlightBorder: '#52525b'
  },
  cleanPrint: {
    id: 'cleanPrint',
    name: 'Crisp Light Print',
    badge: 'HIGH CONTRAST / PAPER',
    headerBg: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)',
    headerAccent: '#f59e0b',
    cardBorder: '1px solid #cbd5e1',
    tableHeaderBg: '#334155',
    tableHeaderColor: '#ffffff',
    altRowBg: '#f8fafc',
    dealBadgeBg: '#0f766e',
    dealBadgeColor: '#ffffff',
    footerBg: '#1e293b',
    accentText: '#0f766e',
    highlightBorder: '#0f766e',
    lightMode: true
  }
};

/* ─── Currency Formatter ───────────────────────────────────────────────────── */
const fmtINR = (val) => {
  const n = parseFloat(val) || 0;
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

const PricelistMaker = () => {
  const { selectedCompany } = useAuth();

  // Filter & Selection State
  const [categories, setCategories] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedManufacturer, setSelectedManufacturer] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingFilters, setLoadingFilters] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [rawItems, setRawItems] = useState([]);

  // Shop Header Branding State
  const [shopHeader, setShopHeader] = useState({
    name: selectedCompany?.name || 'SHUBHAM KRUSHI KENDRA',
    tagline: 'Authorized Wholesale & Retail Distributors',
    address: selectedCompany?.address || 'Main Road, Market Yard',
    phone: '9876543210',
    gstin: selectedCompany?.gstin || '',
    validityNote: 'Valid for Current Booking Season • Immediate Settlement',
    termsText: '1. Cash discount strictly applicable on prompt payment within terms. 2. Rates subject to stock availability and manufacturer revision without prior notice. 3. GST applied as per statutory schedule.',
    customTitle: 'OFFICIAL WHOLESALE PRICELIST & DISCOUNT STRUCTURE',
    seasonTag: 'RABI / KHARIF SPECIAL'
  });

  // Universal Discount Structure Controls
  const [universalPd, setUniversalPd] = useState({ mode: 'pct', value: 5 }); // Product Discount
  const [universalCd, setUniversalCd] = useState({ mode: 'pct', value: 2, terms: 'Prompt Cash / 7 Days' }); // Cash Discount
  const [taxMode, setTaxMode] = useState('inclusive'); // 'inclusive' | 'exclusive' | 'exempt'
  const [selectedTheme, setSelectedTheme] = useState('emerald');

  // Modified / Selected Items State
  // { [itemCode]: { selected: bool, mrp, baseRate, pdMode, pdVal, cdMode, cdVal, unit, note } }
  const [itemOverrides, setItemOverrides] = useState({});

  // Image Generation State
  const [generatingImage, setGeneratingImage] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [savedLists, setSavedLists] = useState([]);
  const [loadingSaved, setLoadingSaved] = useState(false);

  // Hidden / Visible Canvas Ref
  const posterRef = useRef(null);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  /* ── 1. Fetch Categories, Manufacturers & Header Defaults ────────────────── */
  const fetchFilters = async () => {
    setLoadingFilters(true);
    try {
      const res = await fetch(`/api/pricelist/filters`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setCategories(data.categories || []);
        setManufacturers(data.manufacturers || []);
        if (data.shopHeader) {
          setShopHeader(prev => ({
            ...prev,
            name: data.shopHeader.name || prev.name,
            tagline: data.shopHeader.tagline || prev.tagline,
            address: data.shopHeader.address || prev.address,
            gstin: data.shopHeader.gstin || prev.gstin,
            phone: data.shopHeader.phone || prev.phone
          }));
        }
      }
    } catch (err) {
      console.error('Failed to load filters:', err);
      toast.error('Could not load categories or brands');
    } finally {
      setLoadingFilters(false);
    }
  };

  useEffect(() => {
    fetchFilters();
  }, [selectedCompany?.id]);

  /* ── 2. Fetch Items on Category / Manufacturer Change ─────────────────────── */
  const fetchItems = async () => {
    setLoadingItems(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== 'ALL') params.set('category', selectedCategory);
      if (selectedManufacturer !== 'ALL') params.set('manufacturer', selectedManufacturer);
      if (selectedCompany?.id) params.set('companyId', selectedCompany.id);

      const res = await fetch(`/api/pricelist/items?${params.toString()}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && Array.isArray(data.items)) {
        setRawItems(data.items);
        
        // Initialize overrides with smart defaults
        const initialOverrides = {};
        data.items.forEach(it => {
          initialOverrides[it.itemCode] = {
            selected: true,
            unit: it.unit || '1 UNIT',
            mrp: it.mrp || (it.baseRate ? Math.ceil(it.baseRate * 1.15) : 100),
            baseRate: it.baseRate || 0,
            pdMode: 'pct',
            pdVal: universalPd.value || 0,
            cdMode: 'pct',
            cdVal: universalCd.value || 0,
            note: ''
          };
        });
        setItemOverrides(initialOverrides);
      }
    } catch (err) {
      console.error('Failed to load items:', err);
      toast.error('Error fetching items for pricelist');
    } finally {
      setLoadingItems(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [selectedCategory, selectedManufacturer, selectedCompany?.id]);

  /* ── 3. Apply Universal Discounts to Selected Items ──────────────────────── */
  const applyUniversalPd = () => {
    setItemOverrides(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(code => {
        if (next[code]?.selected) {
          next[code] = {
            ...next[code],
            pdMode: universalPd.mode,
            pdVal: parseFloat(universalPd.value) || 0
          };
        }
      });
      return next;
    });
    toast.success(`Applied ${universalPd.value}${universalPd.mode === 'pct' ? '%' : '₹'} Product Discount to all selected items!`);
  };

  const applyUniversalCd = () => {
    setItemOverrides(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(code => {
        if (next[code]?.selected) {
          next[code] = {
            ...next[code],
            cdMode: universalCd.mode,
            cdVal: parseFloat(universalCd.value) || 0
          };
        }
      });
      return next;
    });
    toast.success(`Applied ${universalCd.value}${universalCd.mode === 'pct' ? '%' : '₹'} Cash Discount to all selected items!`);
  };

  /* ── 4. Item Selection Helpers ────────────────────────────────────────────── */
  const toggleItemSelect = (itemCode) => {
    setItemOverrides(prev => ({
      ...prev,
      [itemCode]: {
        ...prev[itemCode],
        selected: !prev[itemCode]?.selected
      }
    }));
  };

  const selectAll = (status) => {
    setItemOverrides(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(code => {
        next[code] = { ...next[code], selected: status };
      });
      return next;
    });
  };

  const updateItemField = (itemCode, field, value) => {
    setItemOverrides(prev => ({
      ...prev,
      [itemCode]: {
        ...prev[itemCode],
        [field]: value
      }
    }));
  };

  /* ── 5. Calculated Items List ─────────────────────────────────────────────── */
  const computedItems = useMemo(() => {
    return rawItems.map(it => {
      const ov = itemOverrides[it.itemCode] || {};
      const isSelected = ov.selected !== false;
      const mrp = parseFloat(ov.mrp !== undefined ? ov.mrp : it.mrp) || 0;
      const baseRate = parseFloat(ov.baseRate !== undefined ? ov.baseRate : it.baseRate) || 0;
      const unit = ov.unit || it.unit || '1 UNIT';

      // Product Discount
      const pdMode = ov.pdMode || universalPd.mode || 'pct';
      const pdVal = parseFloat(ov.pdVal !== undefined ? ov.pdVal : universalPd.value) || 0;
      const pdAmount = pdMode === 'pct' ? (baseRate * (pdVal / 100)) : pdVal;

      const rateAfterPd = Math.max(0, baseRate - pdAmount);

      // Cash Discount
      const cdMode = ov.cdMode || universalCd.mode || 'pct';
      const cdVal = parseFloat(ov.cdVal !== undefined ? ov.cdVal : universalCd.value) || 0;
      const cdAmount = cdMode === 'pct' ? (rateAfterPd * (cdVal / 100)) : cdVal;

      let netDealRate = Math.max(0, rateAfterPd - cdAmount);

      // Tax adjustment if exclusive
      if (taxMode === 'exclusive' && it.taxRate > 0) {
        netDealRate = netDealRate * (1 + it.taxRate / 100);
      }

      // Savings compared to MRP
      const totalSavings = mrp > netDealRate ? mrp - netDealRate : 0;
      const savingsPct = mrp > 0 ? ((totalSavings / mrp) * 100).toFixed(1) : '0';

      return {
        ...it,
        unit,
        isSelected,
        mrp,
        baseRate,
        pdMode,
        pdVal,
        pdAmount,
        cdMode,
        cdVal,
        cdAmount,
        netDealRate: parseFloat(netDealRate.toFixed(2)),
        totalSavings: parseFloat(totalSavings.toFixed(2)),
        savingsPct,
        note: ov.note || ''
      };
    });
  }, [rawItems, itemOverrides, universalPd, universalCd, taxMode]);

  // Filtered by search
  const visibleItems = useMemo(() => {
    if (!searchQuery.trim()) return computedItems;
    const q = searchQuery.toLowerCase().trim();
    return computedItems.filter(i =>
      i.name.toLowerCase().includes(q) ||
      i.itemCode.toLowerCase().includes(q) ||
      (i.category && i.category.toLowerCase().includes(q)) ||
      (i.manufacturer && i.manufacturer.toLowerCase().includes(q))
    );
  }, [computedItems, searchQuery]);

  const activePricelistItems = useMemo(() => {
    return computedItems.filter(i => i.isSelected);
  }, [computedItems]);

  /* ── 6. Metrics Summary ───────────────────────────────────────────────────── */
  const summary = useMemo(() => {
    const list = activePricelistItems;
    const count = list.length;
    if (count === 0) return { count: 0, avgPd: 0, avgCd: 0, totalMrp: 0, totalNet: 0, totalSavings: 0 };

    const totalMrp = list.reduce((sum, i) => sum + i.mrp, 0);
    const totalNet = list.reduce((sum, i) => sum + i.netDealRate, 0);
    const totalSavings = list.reduce((sum, i) => sum + i.totalSavings, 0);
    const avgPd = (list.reduce((sum, i) => sum + (i.pdMode === 'pct' ? i.pdVal : 0), 0) / count).toFixed(1);
    const avgCd = (list.reduce((sum, i) => sum + (i.cdMode === 'pct' ? i.cdVal : 0), 0) / count).toFixed(1);

    return {
      count,
      totalMrp,
      totalNet,
      totalSavings,
      avgPd,
      avgCd
    };
  }, [activePricelistItems]);

  /* ── 7. Generate High-Res Image Poster ────────────────────────────────────── */
  const handleGenerateImage = async () => {
    if (activePricelistItems.length === 0) {
      toast.error('Please select at least 1 item to generate the pricelist image.');
      return;
    }

    setGeneratingImage(true);
    const toastId = toast.loading('Rendering high-resolution pricelist poster card with Shop Header...');
    try {
      if (!posterRef.current) throw new Error('Poster canvas node not found');

      // Scroll to poster and force full visibility for pixel capture
      const canvas = await html2canvas(posterRef.current, {
        scale: 2.2, // 2.2x High-DPI crystal clear typography
        useCORS: true,
        allowTaint: true,
        backgroundColor: null,
        logging: false,
        windowWidth: 1200
      });

      const imageUrl = canvas.toDataURL('image/png');
      setPreviewImageUrl(imageUrl);
      setShowPreviewModal(true);
      toast.success('Pricelist Image Generated Successfully!', { id: toastId });
    } catch (err) {
      console.error('Image generation error:', err);
      toast.error('Failed to generate image: ' + err.message, { id: toastId });
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleDownloadImage = () => {
    if (!previewImageUrl) return;
    const link = document.createElement('a');
    const safeMfg = (selectedManufacturer !== 'ALL' ? selectedManufacturer : 'Pricelist').replace(/[^a-zA-Z0-9]/g, '_');
    link.download = `${safeMfg}_Pricelist_${new Date().toISOString().slice(0, 10)}.png`;
    link.href = previewImageUrl;
    link.click();
    toast.success('Pricelist image downloaded!');
  };

  /* ── 8. Copy Text Table for WhatsApp ───────────────────────────────────────── */
  const handleCopyTextWhatsApp = () => {
    if (activePricelistItems.length === 0) return;

    let text = `🌾 *${shopHeader.name}*\n`;
    if (shopHeader.tagline) text += `_${shopHeader.tagline}_\n`;
    text += `📍 ${shopHeader.address || ''}\n`;
    if (shopHeader.phone) text += `📞 WhatsApp/Call: ${shopHeader.phone}\n`;
    if (shopHeader.gstin) text += `🏛️ GSTIN: ${shopHeader.gstin}\n`;
    text += `─────────────────────────\n`;
    text += `📢 *${shopHeader.customTitle}*\n`;
    if (selectedManufacturer !== 'ALL') text += `🏢 Brand / Mfg: *${selectedManufacturer}*\n`;
    if (selectedCategory !== 'ALL') text += `📦 Category: *${selectedCategory}*\n`;
    text += `🗓️ ${shopHeader.validityNote}\n`;
    text += `─────────────────────────\n\n`;

    activePricelistItems.forEach((it, idx) => {
      text += `*${idx + 1}. ${it.name}* [${it.unit}]\n`;
      text += `   MRP: ~${fmtINR(it.mrp)}~ | *Offer Rate: ${fmtINR(it.netDealRate)}*\n`;
      const schemes = [];
      if (it.pdVal > 0) schemes.push(`Prod Disc: ${it.pdVal}${it.pdMode === 'pct' ? '%' : '₹'}`);
      if (it.cdVal > 0) schemes.push(`Cash Disc: ${it.cdVal}${it.cdMode === 'pct' ? '%' : '₹'}`);
      if (schemes.length > 0) text += `   🎁 ${schemes.join(' + ')}\n`;
      if (it.totalSavings > 0) text += `   ✨ *Save ${fmtINR(it.totalSavings)} (${it.savingsPct}%)*\n`;
      if (it.note) text += `   📌 Note: ${it.note}\n`;
      text += `\n`;
    });

    text += `─────────────────────────\n`;
    text += `💳 *Terms & Schemes:*\n`;
    text += `• Cash Disc Terms: ${universalCd.terms}\n`;
    text += `• ${shopHeader.termsText}\n`;
    text += `\n🚀 _Generated by BusySync ERP Rate Card Studio_`;

    navigator.clipboard.writeText(text);
    toast.success('WhatsApp text price list copied to clipboard!');
  };

  /* ── 9. Save & Load Pricelists ────────────────────────────────────────────── */
  const handleSavePricelist = async () => {
    if (activePricelistItems.length === 0) {
      toast.error('Select items to save pricelist.');
      return;
    }
    const defaultTitle = `${selectedManufacturer !== 'ALL' ? selectedManufacturer : 'Special'} ${selectedCategory !== 'ALL' ? selectedCategory : 'Products'} Pricelist`;
    const title = window.prompt('Enter a name for this pricelist:', defaultTitle);
    if (!title || !title.trim()) return;

    try {
      const payload = {
        title: title.trim(),
        category: selectedCategory,
        manufacturer: selectedManufacturer,
        items: activePricelistItems,
        discountStructure: { universalPd, universalCd, taxMode },
        shopHeader,
        templateTheme: selectedTheme
      };

      const res = await fetch(`/api/pricelist/save`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Saved "${data.pricelist.title}"!`);
      } else {
        throw new Error(data.error);
      }
    } catch (err) {
      toast.error('Failed to save pricelist: ' + err.message);
    }
  };

  const fetchSavedLists = async () => {
    setLoadingSaved(true);
    try {
      const res = await fetch(`/api/pricelist/saved`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setSavedLists(data.pricelists || []);
        setShowSavedModal(true);
      }
    } catch (err) {
      toast.error('Could not load saved pricelists');
    } finally {
      setLoadingSaved(false);
    }
  };

  const handleLoadSaved = (saved) => {
    if (!saved) return;
    if (saved.category) setSelectedCategory(saved.category);
    if (saved.manufacturer) setSelectedManufacturer(saved.manufacturer);
    if (saved.shopHeader) setShopHeader(prev => ({ ...prev, ...saved.shopHeader }));
    if (saved.templateTheme) setSelectedTheme(saved.templateTheme);
    if (saved.discountStructure?.universalPd) setUniversalPd(saved.discountStructure.universalPd);
    if (saved.discountStructure?.universalCd) setUniversalCd(saved.discountStructure.universalCd);
    if (saved.discountStructure?.taxMode) setTaxMode(saved.discountStructure.taxMode);

    if (Array.isArray(saved.items)) {
      const nextOverrides = {};
      saved.items.forEach(it => {
        nextOverrides[it.itemCode] = {
          selected: true,
          unit: it.unit,
          mrp: it.mrp,
          baseRate: it.baseRate,
          pdMode: it.pdMode,
          pdVal: it.pdVal,
          cdMode: it.cdMode,
          cdVal: it.cdVal,
          note: it.note
        };
      });
      setItemOverrides(nextOverrides);
    }
    setShowSavedModal(false);
    toast.success(`Loaded "${saved.title}"!`);
  };

  const theme = POSTER_THEMES[selectedTheme] || POSTER_THEMES.emerald;

  return (
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '4rem' }}>
      {/* ── TOP HEADER / TOOLBAR ── */}
      <div className="page-header" style={{ marginBottom: '1.25rem' }}>
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <div style={{
              width: 38, height: 38, borderRadius: 'var(--radius-md)',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)', flexShrink: 0
            }}>
              <Tag size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h1 className="page-title" style={{ margin: 0 }}>Pricelist &amp; Discount Maker</h1>
                <span className="badge badge-green">LIVE BUSY ERP</span>
                <span className="badge badge-blue">IMAGE POSTER STUDIO</span>
                <span className="badge badge-purple">MULTI-DISCOUNT ENGINE</span>
              </div>
              <p className="page-subtitle" style={{ margin: '0.2rem 0 0' }}>
                Filter products by Manufacturer &amp; Category, configure Cash &amp; Product Discounts, and generate shop-branded image posters for WhatsApp
              </p>
            </div>
          </div>
        </div>

        <div className="page-header-right" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleGenerateImage}
            disabled={generatingImage || activePricelistItems.length === 0}
            className="btn btn-primary"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              border: 'none',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
              fontWeight: 700
            }}
          >
            {generatingImage ? <RefreshCw size={15} className="dpm-spin" /> : <Download size={15} />}
            <span>{generatingImage ? 'Rendering Poster…' : 'Generate Image Poster'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyTextWhatsApp}
            className="btn btn-secondary"
            title="Copy formatted markdown text for instant WhatsApp pasting"
          >
            <Copy size={14} />
            <span>Copy for WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={handleSavePricelist}
            className="btn btn-secondary"
            title="Save current pricelist settings to database"
          >
            <Bookmark size={14} />
            <span>Save List</span>
          </button>

          <button
            type="button"
            onClick={fetchSavedLists}
            className="btn btn-ghost"
            title="Open saved pricelists"
          >
            <Layers size={14} />
            <span>Saved Lists ({savedLists.length || ''})</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-ghost no-print"
            title="Print printable version"
          >
            <Printer size={14} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* ── METRICS KPI BAR ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '0.75rem',
        marginBottom: '1.25rem'
      }}>
        <div className="content-card" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>Selected Items</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--accent-primary)', marginTop: '0.2rem' }}>
            {summary.count} <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>/ {rawItems.length}</span>
          </div>
        </div>

        <div className="content-card" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>Total Offer Value</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--accent-success, #10b981)', marginTop: '0.2rem' }}>
            {fmtINR(summary.totalNet)}
          </div>
        </div>

        <div className="content-card" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>Customer Total Savings</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.2rem' }}>
            {fmtINR(summary.totalSavings)}
          </div>
        </div>

        <div className="content-card" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>Avg Product Disc.</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#a855f7', marginTop: '0.2rem' }}>
            {summary.avgPd}%
          </div>
        </div>

        <div className="content-card" style={{ padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>Avg Cash Disc.</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#38bdf8', marginTop: '0.2rem' }}>
            {summary.avgCd}%
          </div>
        </div>
      </div>

      {/* ── SECTION 1: FILTER CONTROLS & BRAND SELECTION ── */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-header" style={{ padding: '0.85rem 1.25rem' }}>
          <div className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.92rem' }}>
            <Filter size={16} style={{ color: 'var(--accent-primary)' }} />
            <span>1. Choose Category &amp; Manufacturer (Brand)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={fetchFilters}
              disabled={loadingFilters}
              className="btn btn-ghost btn-sm"
              title="Refresh Master Categories &amp; Manufacturers from BUSY"
            >
              <RefreshCw size={13} className={loadingFilters ? 'dpm-spin' : ''} />
              <span>Refresh Masters</span>
            </button>
          </div>
        </div>

        <div className="content-card-body" style={{ padding: '1.2rem 1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.2rem' }}>
            {/* Category Dropdown */}
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Layers size={14} style={{ color: 'var(--accent-primary)' }} />
                <span>Select Category ({categories.length}):</span>
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.85rem',
                  fontSize: '0.85rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  outline: 'none'
                }}
              >
                <option value="ALL">📦 All Categories ({categories.length})</option>
                {categories.map(cat => (
                  <option key={cat} value={cat}>📁 {cat}</option>
                ))}
              </select>

              {/* Popular quick-pill categories */}
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                {categories.slice(0, 6).map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    style={{
                      background: selectedCategory === cat ? 'rgba(59,130,246,0.2)' : 'var(--glass-bg-subtle)',
                      border: `1px solid ${selectedCategory === cat ? 'var(--accent-primary)' : 'var(--glass-border)'}`,
                      color: selectedCategory === cat ? 'var(--accent-primary)' : 'var(--text-tertiary)',
                      borderRadius: '999px',
                      fontSize: '0.68rem',
                      fontWeight: 600,
                      padding: '0.15rem 0.55rem',
                      cursor: 'pointer'
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Manufacturer Dropdown */}
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Building2 size={14} style={{ color: '#10b981' }} />
                <span>Select Manufacturer / Brand ({manufacturers.length}):</span>
              </label>
              <select
                value={selectedManufacturer}
                onChange={(e) => setSelectedManufacturer(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.85rem',
                  fontSize: '0.85rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  outline: 'none'
                }}
              >
                <option value="ALL">🏢 All Manufacturers / Brands ({manufacturers.length})</option>
                {manufacturers.map(mfg => (
                  <option key={mfg} value={mfg}>🏢 {mfg}</option>
                ))}
              </select>

              {/* Popular quick-pill brands */}
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                {manufacturers.slice(0, 6).map(mfg => (
                  <button
                    key={mfg}
                    type="button"
                    onClick={() => setSelectedManufacturer(mfg)}
                    style={{
                      background: selectedManufacturer === mfg ? 'rgba(16,185,129,0.2)' : 'var(--glass-bg-subtle)',
                      border: `1px solid ${selectedManufacturer === mfg ? '#10b981' : 'var(--glass-border)'}`,
                      color: selectedManufacturer === mfg ? '#10b981' : 'var(--text-tertiary)',
                      borderRadius: '999px',
                      fontSize: '0.68rem',
                      fontWeight: 600,
                      padding: '0.15rem 0.55rem',
                      cursor: 'pointer'
                    }}
                  >
                    {mfg}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Search & Item Selection Controls */}
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Search size={14} style={{ color: '#f59e0b' }} />
                <span>Search Products &amp; Bulk Select:</span>
              </label>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, code, packing…"
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.85rem 0.55rem 2.2rem',
                    fontSize: '0.85rem',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.45rem' }}>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                  Showing <strong style={{ color: 'var(--text-primary)' }}>{visibleItems.length}</strong> items &bull; <strong style={{ color: '#10b981' }}>{activePricelistItems.length} included</strong>
                </span>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    onClick={() => selectAll(true)}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem' }}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => selectAll(false)}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem' }}
                  >
                    Clear All
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION 2: DISCOUNT & PRICING STRUCTURE ENGINE ── */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-header" style={{ padding: '0.85rem 1.25rem' }}>
          <div className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.92rem' }}>
            <Percent size={16} style={{ color: '#10b981' }} />
            <span>2. Discount Structure &amp; Header Customization</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Poster Theme:</span>
            <select
              value={selectedTheme}
              onChange={(e) => setSelectedTheme(e.target.value)}
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                borderRadius: '0.4rem',
                fontSize: '0.75rem',
                padding: '0.2rem 0.5rem',
                fontWeight: 600,
                outline: 'none'
              }}
            >
              {Object.values(POSTER_THEMES).map(t => (
                <option key={t.id} value={t.id}>🎨 {t.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="content-card-body" style={{ padding: '1.2rem 1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1.2rem' }}>
            {/* Product Discount (PD) Box */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.85rem 1rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#a855f7', textTransform: 'uppercase' }}>
                  🎁 Product Discount (PD / Scheme)
                </span>
                <div style={{ display: 'flex', background: 'var(--glass-bg-subtle)', borderRadius: '4px', padding: '2px' }}>
                  <button
                    type="button"
                    onClick={() => setUniversalPd({ ...universalPd, mode: 'pct' })}
                    style={{
                      background: universalPd.mode === 'pct' ? '#a855f7' : 'transparent',
                      color: universalPd.mode === 'pct' ? '#fff' : 'var(--text-tertiary)',
                      border: 'none', borderRadius: '3px', fontSize: '0.68rem', padding: '0.15rem 0.4rem', cursor: 'pointer', fontWeight: 700
                    }}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    onClick={() => setUniversalPd({ ...universalPd, mode: 'flat' })}
                    style={{
                      background: universalPd.mode === 'flat' ? '#a855f7' : 'transparent',
                      color: universalPd.mode === 'flat' ? '#fff' : 'var(--text-tertiary)',
                      border: 'none', borderRadius: '3px', fontSize: '0.68rem', padding: '0.15rem 0.4rem', cursor: 'pointer', fontWeight: 700
                    }}
                  >
                    ₹ Flat
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="number"
                  value={universalPd.value}
                  onChange={(e) => setUniversalPd({ ...universalPd, value: parseFloat(e.target.value) || 0 })}
                  style={{
                    width: '80px',
                    padding: '0.35rem 0.5rem',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: '#a855f7',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={applyUniversalPd}
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1, fontSize: '0.74rem' }}
                >
                  Apply to All
                </button>
              </div>

              {/* Fast increment buttons */}
              <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.45rem' }}>
                {[2, 5, 8, 10, 15].map(v => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => { setUniversalPd({ ...universalPd, value: v }); }}
                    style={{
                      background: 'transparent',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-tertiary)',
                      borderRadius: '4px',
                      fontSize: '0.65rem',
                      padding: '0.1rem 0.35rem',
                      cursor: 'pointer'
                    }}
                  >
                    +{v}%
                  </button>
                ))}
              </div>
            </div>

            {/* Cash Discount (CD) Box */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.85rem 1rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase' }}>
                  💳 Cash Discount (CD Structure)
                </span>
                <div style={{ display: 'flex', background: 'var(--glass-bg-subtle)', borderRadius: '4px', padding: '2px' }}>
                  <button
                    type="button"
                    onClick={() => setUniversalCd({ ...universalCd, mode: 'pct' })}
                    style={{
                      background: universalCd.mode === 'pct' ? '#38bdf8' : 'transparent',
                      color: universalCd.mode === 'pct' ? '#000' : 'var(--text-tertiary)',
                      border: 'none', borderRadius: '3px', fontSize: '0.68rem', padding: '0.15rem 0.4rem', cursor: 'pointer', fontWeight: 700
                    }}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    onClick={() => setUniversalCd({ ...universalCd, mode: 'flat' })}
                    style={{
                      background: universalCd.mode === 'flat' ? '#38bdf8' : 'transparent',
                      color: universalCd.mode === 'flat' ? '#000' : 'var(--text-tertiary)',
                      border: 'none', borderRadius: '3px', fontSize: '0.68rem', padding: '0.15rem 0.4rem', cursor: 'pointer', fontWeight: 700
                    }}
                  >
                    ₹ Flat
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="number"
                  value={universalCd.value}
                  onChange={(e) => setUniversalCd({ ...universalCd, value: parseFloat(e.target.value) || 0 })}
                  style={{
                    width: '80px',
                    padding: '0.35rem 0.5rem',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: '#38bdf8',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={applyUniversalCd}
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1, fontSize: '0.74rem' }}
                >
                  Apply to All
                </button>
              </div>

              {/* Fast increment buttons */}
              <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.45rem' }}>
                {[1, 2, 3, 5].map(v => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => { setUniversalCd({ ...universalCd, value: v }); }}
                    style={{
                      background: 'transparent',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-tertiary)',
                      borderRadius: '4px',
                      fontSize: '0.65rem',
                      padding: '0.1rem 0.35rem',
                      cursor: 'pointer'
                    }}
                  >
                    +{v}%
                  </button>
                ))}
              </div>
            </div>

            {/* Tax / GST Structure Box */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.85rem 1rem'
            }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.5rem' }}>
                ⚖️ Tax (GST) Application
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="taxMode"
                    value="inclusive"
                    checked={taxMode === 'inclusive'}
                    onChange={() => setTaxMode('inclusive')}
                  />
                  <span><strong>GST Inclusive</strong> (Rates include tax)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="taxMode"
                    value="exclusive"
                    checked={taxMode === 'exclusive'}
                    onChange={() => setTaxMode('exclusive')}
                  />
                  <span><strong>+ GST Extra</strong> (Add item tax %)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="taxMode"
                    value="exempt"
                    checked={taxMode === 'exempt'}
                    onChange={() => setTaxMode('exempt')}
                  />
                  <span><strong>Nil / Exempt</strong> (0% Excise / Exempt)</span>
                </label>
              </div>
            </div>

            {/* Shop Header Details Configuration */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.85rem 1rem'
            }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', display: 'block', marginBottom: '0.5rem' }}>
                🏪 Shop Header Details
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <input
                  type="text"
                  value={shopHeader.name}
                  onChange={(e) => setShopHeader({ ...shopHeader, name: e.target.value })}
                  placeholder="Store / Shop Name"
                  style={{
                    padding: '0.3rem 0.55rem',
                    fontSize: '0.78rem',
                    borderRadius: '4px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontWeight: 700,
                    outline: 'none'
                  }}
                  title="Shop Name for Header"
                />
                <input
                  type="text"
                  value={shopHeader.phone}
                  onChange={(e) => setShopHeader({ ...shopHeader, phone: e.target.value })}
                  placeholder="WhatsApp / Booking Mobile"
                  style={{
                    padding: '0.3rem 0.55rem',
                    fontSize: '0.78rem',
                    borderRadius: '4px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                  title="Order Booking Phone / WhatsApp"
                />
                <input
                  type="text"
                  value={shopHeader.customTitle}
                  onChange={(e) => setShopHeader({ ...shopHeader, customTitle: e.target.value })}
                  placeholder="Pricelist Header Title"
                  style={{
                    padding: '0.3rem 0.55rem',
                    fontSize: '0.78rem',
                    borderRadius: '4px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                  title="Poster Banner Ribbon Title"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION 3: INTERACTIVE ITEMS TABLE MATRIX ── */}
      <div className="content-card" style={{ marginBottom: '1.75rem' }}>
        <div className="content-card-header" style={{ padding: '0.85rem 1.25rem' }}>
          <div className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.92rem' }}>
            <Sliders size={16} style={{ color: 'var(--accent-primary)' }} />
            <span>3. Configure Product Rates &amp; Individual Item Overrides ({visibleItems.length})</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
              Edit Base Rate, Pack Size or Discounts directly in the table
            </span>
          </div>
        </div>

        <div className="content-card-body no-pad" style={{ overflowX: 'auto' }}>
          {visibleItems.length === 0 ? (
            <div style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
              <Package size={36} style={{ opacity: 0.25, margin: '0 auto 0.75rem' }} />
              <p style={{ margin: 0, fontWeight: 600 }}>No products found for this Category / Manufacturer</p>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
                Try selecting &ldquo;All Categories&rdquo; or &ldquo;All Manufacturers&rdquo; above.
              </p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.75rem 0.75rem', width: '38px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={visibleItems.length > 0 && visibleItems.every(i => i.isSelected)}
                      onChange={(e) => selectAll(e.target.checked)}
                      title="Select/Deselect all visible items"
                    />
                  </th>
                  <th style={{ padding: '0.75rem 0.65rem' }}>Item Description</th>
                  <th style={{ padding: '0.75rem 0.65rem', width: '110px' }}>Pack / Unit</th>
                  <th style={{ padding: '0.75rem 0.65rem', width: '110px' }}>MRP (₹)</th>
                  <th style={{ padding: '0.75rem 0.65rem', width: '120px' }}>Wholesale Rate (₹)</th>
                  <th style={{ padding: '0.75rem 0.65rem', width: '110px' }}>Prod. Disc (PD)</th>
                  <th style={{ padding: '0.75rem 0.65rem', width: '110px' }}>Cash Disc (CD)</th>
                  <th style={{ padding: '0.75rem 0.75rem', width: '130px', textAlign: 'right' }}>Net Offer Rate</th>
                  <th style={{ padding: '0.75rem 0.75rem', width: '130px' }}>Customer Benefit</th>
                  <th style={{ padding: '0.75rem 0.65rem', width: '130px' }}>Scheme / Note</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((it, idx) => {
                  const ov = itemOverrides[it.itemCode] || {};
                  return (
                    <tr
                      key={it.itemCode}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        background: it.isSelected ? 'transparent' : 'rgba(255,255,255,0.01)',
                        opacity: it.isSelected ? 1 : 0.55
                      }}
                    >
                      <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={it.isSelected}
                          onChange={() => toggleItemSelect(it.itemCode)}
                        />
                      </td>

                      <td style={{ padding: '0.65rem 0.65rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{it.name}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', display: 'flex', gap: '0.4rem', marginTop: '0.15rem' }}>
                          <span>{it.manufacturer}</span>
                          <span>&bull;</span>
                          <span>{it.category}</span>
                          {it.taxRate > 0 && (
                            <>
                              <span>&bull;</span>
                              <span style={{ color: '#3b82f6' }}>GST {it.taxRate}%</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '0.65rem 0.65rem' }}>
                        <input
                          type="text"
                          value={it.unit}
                          onChange={(e) => updateItemField(it.itemCode, 'unit', e.target.value)}
                          style={{
                            width: '100%',
                            padding: '0.25rem 0.45rem',
                            fontSize: '0.78rem',
                            borderRadius: '4px',
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                            fontWeight: 600,
                            outline: 'none'
                          }}
                        />
                      </td>

                      <td style={{ padding: '0.65rem 0.65rem' }}>
                        <input
                          type="number"
                          value={it.mrp}
                          onChange={(e) => updateItemField(it.itemCode, 'mrp', parseFloat(e.target.value) || 0)}
                          style={{
                            width: '100%',
                            padding: '0.25rem 0.45rem',
                            fontSize: '0.8rem',
                            borderRadius: '4px',
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                            outline: 'none',
                            fontWeight: 600
                          }}
                        />
                      </td>

                      <td style={{ padding: '0.65rem 0.65rem' }}>
                        <input
                          type="number"
                          value={it.baseRate}
                          onChange={(e) => updateItemField(it.itemCode, 'baseRate', parseFloat(e.target.value) || 0)}
                          style={{
                            width: '100%',
                            padding: '0.25rem 0.45rem',
                            fontSize: '0.8rem',
                            borderRadius: '4px',
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                            outline: 'none',
                            fontWeight: 700
                          }}
                        />
                      </td>

                      <td style={{ padding: '0.65rem 0.65rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                          <input
                            type="number"
                            value={it.pdVal}
                            onChange={(e) => updateItemField(it.itemCode, 'pdVal', parseFloat(e.target.value) || 0)}
                            style={{
                              width: '60px',
                              padding: '0.25rem 0.35rem',
                              fontSize: '0.8rem',
                              borderRadius: '4px',
                              background: 'var(--bg-primary)',
                              border: '1px solid rgba(168,85,247,0.3)',
                              color: '#c084fc',
                              fontWeight: 700,
                              outline: 'none'
                            }}
                          />
                          <span style={{ fontSize: '0.72rem', color: '#c084fc', fontWeight: 700 }}>
                            {it.pdMode === 'pct' ? '%' : '₹'}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '0.65rem 0.65rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                          <input
                            type="number"
                            value={it.cdVal}
                            onChange={(e) => updateItemField(it.itemCode, 'cdVal', parseFloat(e.target.value) || 0)}
                            style={{
                              width: '60px',
                              padding: '0.25rem 0.35rem',
                              fontSize: '0.8rem',
                              borderRadius: '4px',
                              background: 'var(--bg-primary)',
                              border: '1px solid rgba(56,189,248,0.3)',
                              color: '#38bdf8',
                              fontWeight: 700,
                              outline: 'none'
                            }}
                          />
                          <span style={{ fontSize: '0.72rem', color: '#38bdf8', fontWeight: 700 }}>
                            {it.cdMode === 'pct' ? '%' : '₹'}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>
                        <span style={{
                          fontSize: '0.92rem',
                          fontWeight: 800,
                          color: '#10b981',
                          background: 'rgba(16,185,129,0.1)',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '4px',
                          display: 'inline-block'
                        }}>
                          {fmtINR(it.netDealRate)}
                        </span>
                      </td>

                      <td style={{ padding: '0.65rem 0.75rem' }}>
                        {it.totalSavings > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ color: '#f59e0b', fontWeight: 700, fontSize: '0.78rem' }}>
                              Save {fmtINR(it.totalSavings)}
                            </span>
                            <span style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem' }}>
                              ({it.savingsPct}% off MRP)
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.74rem' }}>Standard</span>
                        )}
                      </td>

                      <td style={{ padding: '0.65rem 0.65rem' }}>
                        <input
                          type="text"
                          value={it.note}
                          onChange={(e) => updateItemField(it.itemCode, 'note', e.target.value)}
                          placeholder="e.g. 10+1 Free"
                          style={{
                            width: '100%',
                            padding: '0.25rem 0.45rem',
                            fontSize: '0.74rem',
                            borderRadius: '4px',
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                            outline: 'none'
                          }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── SECTION 4: GRAPHIC PRICELIST IMAGE CANVAS (DOM NODE FOR HTML2CANVAS CAPTURE) ── */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-header" style={{ padding: '0.85rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.92rem' }}>
            <Eye size={16} style={{ color: '#10b981' }} />
            <span>4. Live Poster Preview (Generated Image with Shop Header)</span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={handleGenerateImage}
              disabled={generatingImage || activePricelistItems.length === 0}
              className="btn btn-primary btn-sm"
              style={{ background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none', fontWeight: 700 }}
            >
              <Download size={13} />
              <span>Capture &amp; Download Image</span>
            </button>
            <button
              type="button"
              onClick={handleCopyTextWhatsApp}
              className="btn btn-secondary btn-sm"
            >
              <Copy size={13} />
              <span>Copy Text</span>
            </button>
          </div>
        </div>

        <div className="content-card-body" style={{ padding: '1.5rem', background: 'rgba(0,0,0,0.2)', overflowX: 'auto' }}>
          {/* THE ACTUAL RENDERED POSTER CONTAINER (Target for html2canvas) */}
          <div
            ref={posterRef}
            id="pricelist-poster-canvas"
            style={{
              width: '940px',
              margin: '0 auto',
              background: theme.lightMode ? '#ffffff' : '#0f172a',
              color: theme.lightMode ? '#0f172a' : '#f8fafc',
              border: theme.cardBorder,
              borderRadius: '1.1rem',
              overflow: 'hidden',
              boxShadow: '0 20px 45px rgba(0,0,0,0.45)',
              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
            }}
          >
            {/* ══ POSTER TOP HEADER: SHOP BRANDING ══ */}
            <div style={{
              background: theme.headerBg,
              padding: '1.75rem 2rem 1.5rem',
              color: '#ffffff',
              position: 'relative'
            }}>
              {/* Category / Brand Ribbon */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <span style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  background: 'rgba(255,255,255,0.18)',
                  padding: '0.2rem 0.65rem',
                  borderRadius: '999px',
                  textTransform: 'uppercase',
                  color: theme.headerAccent
                }}>
                  {selectedManufacturer !== 'ALL' ? `OFFICIAL ${selectedManufacturer} CATALOG` : 'OFFICIAL WHOLESALE DEALER'}
                </span>

                <span style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  background: 'rgba(0,0,0,0.3)',
                  padding: '0.2rem 0.65rem',
                  borderRadius: '999px',
                  color: '#e2e8f0'
                }}>
                  📅 {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                </span>
              </div>

              {/* Main Shop Name Heading */}
              <h2 style={{
                margin: 0,
                fontSize: '2.1rem',
                fontWeight: 900,
                letterSpacing: '-0.02em',
                lineHeight: 1.15,
                textTransform: 'uppercase',
                color: '#ffffff',
                textShadow: '0 2px 8px rgba(0,0,0,0.3)'
              }}>
                {shopHeader.name || 'STORE NAME'}
              </h2>

              {/* Tagline */}
              {shopHeader.tagline && (
                <p style={{
                  margin: '0.35rem 0 0',
                  fontSize: '0.92rem',
                  color: theme.headerAccent,
                  fontWeight: 700,
                  letterSpacing: '0.04em'
                }}>
                  {shopHeader.tagline}
                </p>
              )}

              {/* Shop Meta Bar (Address, Phone, GSTIN) */}
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '1.25rem',
                marginTop: '1rem',
                paddingTop: '0.85rem',
                borderTop: '1px solid rgba(255,255,255,0.18)',
                fontSize: '0.8rem',
                color: '#f1f5f9'
              }}>
                {shopHeader.address && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <MapPin size={14} style={{ color: theme.headerAccent }} />
                    <span>{shopHeader.address}</span>
                  </div>
                )}
                {shopHeader.phone && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Phone size={14} style={{ color: theme.headerAccent }} />
                    <span><strong>Order Booking:</strong> {shopHeader.phone}</span>
                  </div>
                )}
                {shopHeader.gstin && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <ShieldCheck size={14} style={{ color: theme.headerAccent }} />
                    <span><strong>GSTIN:</strong> {shopHeader.gstin}</span>
                  </div>
                )}
              </div>
            </div>

            {/* ══ RIBBON BANNER ══ */}
            <div style={{
              background: theme.lightMode ? '#f1f5f9' : '#1e293b',
              padding: '0.75rem 2rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid rgba(255,255,255,0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Sparkles size={16} style={{ color: theme.accentText }} />
                <span style={{ fontWeight: 800, fontSize: '0.88rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {shopHeader.customTitle || 'RATE CARD & DISCOUNT STRUCTURE'}
                </span>
              </div>
              <div style={{ fontSize: '0.78rem', color: theme.accentText, fontWeight: 700 }}>
                {shopHeader.validityNote}
              </div>
            </div>

            {/* ══ POSTER BODY: ITEMS TABLE ══ */}
            <div style={{ padding: '1rem 1.75rem 1.25rem' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: theme.tableHeaderBg, color: theme.tableHeaderColor, textAlign: 'left' }}>
                    <th style={{ padding: '0.65rem 0.6rem', width: '40px', borderRadius: '6px 0 0 6px', textAlign: 'center' }}>Sr</th>
                    <th style={{ padding: '0.65rem 0.75rem' }}>Product Description</th>
                    <th style={{ padding: '0.65rem 0.6rem', width: '95px' }}>Pack Size</th>
                    <th style={{ padding: '0.65rem 0.6rem', width: '90px' }}>MRP</th>
                    <th style={{ padding: '0.65rem 0.6rem', width: '95px' }}>Base Rate</th>
                    <th style={{ padding: '0.65rem 0.6rem', width: '100px' }}>Prod Disc</th>
                    <th style={{ padding: '0.65rem 0.6rem', width: '100px' }}>Cash Disc</th>
                    <th style={{ padding: '0.65rem 0.75rem', width: '125px', textAlign: 'right', borderRadius: '0 6px 6px 0' }}>Offer Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {activePricelistItems.map((it, idx) => (
                    <tr
                      key={it.itemCode}
                      style={{
                        borderBottom: theme.lightMode ? '1px solid #e2e8f0' : '1px solid rgba(255,255,255,0.06)',
                        background: idx % 2 === 1 ? theme.altRowBg : 'transparent'
                      }}
                    >
                      <td style={{ padding: '0.55rem 0.6rem', textAlign: 'center', color: theme.lightMode ? '#64748b' : '#94a3b8', fontWeight: 600 }}>
                        {idx + 1}
                      </td>

                      <td style={{ padding: '0.55rem 0.75rem' }}>
                        <div style={{ fontWeight: 700, color: theme.lightMode ? '#0f172a' : '#f8fafc' }}>
                          {it.name}
                        </div>
                        {it.note && (
                          <div style={{ fontSize: '0.7rem', color: theme.accentText, fontWeight: 600 }}>
                            ★ {it.note}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '0.55rem 0.6rem', fontWeight: 600, color: theme.lightMode ? '#475569' : '#cbd5e1' }}>
                        {it.unit}
                      </td>

                      <td style={{ padding: '0.55rem 0.6rem', color: theme.lightMode ? '#64748b' : '#94a3b8', textDecoration: it.totalSavings > 0 ? 'line-through' : 'none' }}>
                        {it.mrp > 0 ? fmtINR(it.mrp) : '—'}
                      </td>

                      <td style={{ padding: '0.55rem 0.6rem', fontWeight: 600 }}>
                        {it.baseRate > 0 ? fmtINR(it.baseRate) : '—'}
                      </td>

                      <td style={{ padding: '0.55rem 0.6rem', color: '#c084fc', fontWeight: 700 }}>
                        {it.pdVal > 0 ? `${it.pdVal}${it.pdMode === 'pct' ? '%' : '₹'}` : '—'}
                      </td>

                      <td style={{ padding: '0.55rem 0.6rem', color: '#38bdf8', fontWeight: 700 }}>
                        {it.cdVal > 0 ? `${it.cdVal}${it.cdMode === 'pct' ? '%' : '₹'}` : '—'}
                      </td>

                      <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>
                        <span style={{
                          background: theme.dealBadgeBg,
                          color: theme.dealBadgeColor,
                          padding: '0.25rem 0.6rem',
                          borderRadius: '4px',
                          fontWeight: 900,
                          fontSize: '0.92rem',
                          display: 'inline-block'
                        }}>
                          {fmtINR(it.netDealRate)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ══ POSTER FOOTER: TERMS & CONDITIONS ══ */}
            <div style={{
              background: theme.footerBg,
              color: '#cbd5e1',
              padding: '1.25rem 2rem',
              fontSize: '0.74rem',
              borderTop: '1px solid rgba(255,255,255,0.1)'
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                <div>
                  <div style={{ fontWeight: 800, color: '#f8fafc', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                    Payment &amp; Cash Discount Terms:
                  </div>
                  <div style={{ color: theme.headerAccent, fontWeight: 700 }}>
                    ★ Cash Discount Structure: {universalCd.terms}
                  </div>
                  <div style={{ marginTop: '0.25rem', lineHeight: 1.4 }}>
                    {shopHeader.termsText}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 800, color: '#f8fafc', marginBottom: '0.2rem' }}>
                    For Bulk Bookings &amp; Inquiries:
                  </div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 900, color: theme.headerAccent }}>
                    📞 {shopHeader.phone || 'Contact Office'}
                  </div>
                  <div style={{ marginTop: '0.4rem', fontSize: '0.68rem', color: '#94a3b8' }}>
                    Official System Rate Card &bull; Powered by Busy ERP &amp; BusySync
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── MODAL: PREVIEW & DOWNLOAD IMAGE ── */}
      {showPreviewModal && previewImageUrl && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-lg)',
            width: '95vw', maxWidth: '1000px',
            maxHeight: '92vh', display: 'flex', flexDirection: 'column',
            overflow: 'hidden', boxShadow: '0 25px 60px rgba(0,0,0,0.6)'
          }}>
            <div style={{
              padding: '1rem 1.25rem',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.98rem' }}>
                <CheckCircle2 size={18} style={{ color: '#10b981' }} />
                <span>Generated Pricelist Poster Image Ready!</span>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleDownloadImage}
                  className="btn btn-primary btn-sm"
                  style={{ background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none', fontWeight: 700 }}
                >
                  <Download size={14} />
                  <span>Download Image (PNG)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="btn btn-ghost btn-sm"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div style={{ padding: '1.25rem', overflowY: 'auto', textAlign: 'center', flex: 1, background: '#09090b' }}>
              <img
                src={previewImageUrl}
                alt="Generated Pricelist"
                style={{ maxWidth: '100%', height: 'auto', borderRadius: '0.5rem', boxShadow: '0 8px 25px rgba(0,0,0,0.5)' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: SAVED PRICELISTS ── */}
      {showSavedModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '90vw', maxWidth: '650px',
            maxHeight: '80vh', display: 'flex', flexDirection: 'column',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '1rem 1.25rem',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              borderBottom: '1px solid var(--border-subtle)'
            }}>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Bookmark size={16} style={{ color: 'var(--accent-primary)' }} />
                <span>Saved Pricelists ({savedLists.length})</span>
              </div>
              <button onClick={() => setShowSavedModal(false)} className="btn btn-ghost btn-sm">
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '1rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.65rem', flex: 1 }}>
              {savedLists.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  No saved pricelists yet. Click &ldquo;Save List&rdquo; to save your current configuration.
                </div>
              ) : (
                savedLists.map(saved => (
                  <div
                    key={saved.id}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.85rem 1rem',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                        {saved.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                        {saved.totalItems} Items &bull; Brand: {saved.manufacturer || 'All'} &bull; Cat: {saved.category || 'All'} &bull; {new Date(saved.createdAt).toLocaleDateString('en-IN')}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <button
                        type="button"
                        onClick={() => handleLoadSaved(saved)}
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: '0.74rem' }}
                      >
                        Load
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PricelistMaker;

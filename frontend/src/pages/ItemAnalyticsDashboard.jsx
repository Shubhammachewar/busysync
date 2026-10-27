import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { 
  Search, Package, ShoppingCart, IndianRupee, Activity, FileText, 
  ArrowUpRight, TrendingUp, Users, Truck, Building2,
  ChevronRight, Share2, ChevronDown, Check, X
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import ItemLedgerModal from '../components/ItemLedgerModal';
import { useLedger } from '../contexts/LedgerContext';

const GROUP_NAMES = {
  '2268': 'Sundry Debtors',
  '2306': 'Sundry Creditors',
  '2307': 'Sundry Creditors (Others)',
  '112': 'Bank Accounts',
  '113': 'Bank OCC A/c',
  '115': 'Stock in Hand',
  '122': 'Purchase of INS',
  '125': 'Indirect Expenses',
  '104': 'Fixed Assets',
  '101': 'Capital Account',
  '102': 'Current Assets',
  '103': 'Current Liabilities',
  '105': 'Investments',
  '106': 'Loans (Asset)',
  '107': 'Loans (Liability)',
  '108': 'Miscellaneous Expenses',
  '109': 'Reserves & Surplus',
  '110': 'Sales Accounts',
  '111': 'Purchase Accounts',
  '114': 'Cash-in-hand',
  '116': 'Duties & Taxes',
  '117': 'Provisions',
  '118': 'Sundry Debtors',
  '119': 'Sundry Creditors',
  '120': 'Direct Expenses',
  '121': 'Direct Incomes',
  '123': 'Indirect Incomes',
  '124': 'Indirect Expenses'
};

const formatGroup = (groupCode) => {
  if (!groupCode || groupCode === 'Unknown Group' || groupCode === 'N/A') return 'General Account Group';
  if (GROUP_NAMES[groupCode]) return GROUP_NAMES[groupCode];
  if (/^\d+$/.test(groupCode)) return 'General Account Group';
  return groupCode;
};

const ItemAnalyticsDashboard = () => {
  const [searchParams] = useSearchParams();
  const itemCodeParam = searchParams.get('itemCode');
  const { openPartyLedger } = useLedger();

  const [items, setItems] = useState([]);
  const [selectedCode, setSelectedCode] = useState(itemCodeParam || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [duration, setDuration] = useState('ALL');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);
  
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const dashboardRef = useRef(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharePhone, setSharePhone] = useState('');
  const [shareMessage, setShareMessage] = useState('Here is the item analytics report.');
  const [sharing, setSharing] = useState(false);

  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtQty = (v) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Load items directory
  useEffect(() => {
    fetch(`/api/dashboards/items`)
      .then(r => r.json())
      .then(res => {
        setItems(res || []);
      })
      .catch(err => console.error("Error loading items:", err));
  }, []);

  // Sync selected code from URL query param if present
  useEffect(() => {
    if (itemCodeParam) {
      if (items.length > 0) {
        const match = items.find(i => i.itemCode === itemCodeParam);
        if (match) {
          setSelectedCode(match.itemCode);
          setSearchTerm(match.name);
        } else {
          setSelectedCode(itemCodeParam);
        }
      } else {
        setSelectedCode(itemCodeParam);
      }
    }
  }, [itemCodeParam, items]);

  // Fetch analytics data
  useEffect(() => {
    if (!selectedCode) {
      setData(null);
      return;
    }
    if (duration === 'CUSTOM' && (!customStartDate || !customEndDate)) {
      return;
    }

    const abortController = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      let url = `/api/dashboards/item-analytics?itemCode=${encodeURIComponent(selectedCode)}&duration=${duration}`;
      if (duration === 'CUSTOM') {
        url += `&startDate=${customStartDate}&endDate=${customEndDate}`;
      }
      const selectedFyId = localStorage.getItem('selectedFyId');
      if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
        url += `&financialYearId=${selectedFyId}`;
      }

      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token')) : '';
      fetch(url, {
        signal: abortController.signal,
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      })
        .then(async r => {
          const json = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(json.error || "Failed to fetch analytics");
          return json;
        })
        .then(res => {
          setData(res);
          if (res?.item?.name && !searchTerm) {
            setSearchTerm(res.item.name);
          }
          setError(null);
        })
        .catch(err => {
          if (err.name === 'AbortError') return;
          console.error("Failed to load item analytics:", err);
          setError(err.message || "Failed to fetch analytics");
        })
        .finally(() => setLoading(false));
    }, 200);

    return () => {
      clearTimeout(timer);
      abortController.abort();
    };
  }, [selectedCode, duration, customStartDate, customEndDate]);

  const selectedItemObj = items.find(i => i.itemCode === selectedCode);
  const isExactMatchSelected = selectedItemObj && searchTerm === selectedItemObj.name;
  const searchFilterQuery = isExactMatchSelected ? '' : (searchTerm || '').trim().toLowerCase();

  const filteredItems = items.filter(i => {
    if (!searchFilterQuery) return true;
    return (
      (i.name || '').toLowerCase().includes(searchFilterQuery) ||
      (i.itemCode || '').toLowerCase().includes(searchFilterQuery) ||
      (i.mfgData || '').toLowerCase().includes(searchFilterQuery) ||
      (i.parentGrp || '').toLowerCase().includes(searchFilterQuery)
    );
  }).slice(0, 50);

  const handleShare = async () => {
    if (!sharePhone) return toast.error('Phone number required');
    setSharing(true);
    try {
      const canvas = await html2canvas(dashboardRef.current, { scale: 2, useCORS: true });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      let heightLeft = pdfHeight;
      let position = 0;
      
      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
      heightLeft -= pdf.internal.pageSize.getHeight();
      
      while (heightLeft >= 0) {
        position = heightLeft - pdfHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
        heightLeft -= pdf.internal.pageSize.getHeight();
      }

      const pdfBlob = pdf.output('blob');
      const formData = new FormData();
      formData.append('phone', sharePhone);
      formData.append('message', shareMessage);
      formData.append('pdf', pdfBlob, 'item-analytics.pdf');

      const r = await fetch(`/api/crm/whatsapp/send-pdf`, {
        method: 'POST',
        body: formData
      });
      const res = await r.json();
      if (res.error) throw new Error(res.error);
      toast.success('Shared successfully via WhatsApp!');
      setShowShareModal(false);
    } catch (err) {
      console.error(err);
      toast.error('Failed to share: ' + err.message);
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '3rem' }}>
      
      {/* ── Top Page Header ── */}
      <div className="page-header" style={{ marginBottom: '1.25rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '1.6rem' }}>
            <div style={{ padding: '0.5rem', borderRadius: '0.75rem', background: 'rgba(59,130,246,0.15)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={22} />
            </div>
            Item Performance & Movement Intelligence
          </h1>
          <p className="page-subtitle" style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Deep-dive inventory metrics, party distribution, vendor origins, and monthly sales trends
          </p>
        </div>
        
        <div className="page-header-right">
          {data && (
            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
              <button 
                className="btn-secondary" 
                onClick={() => setShowLedgerModal(true)}
                style={{ borderRadius: '0.65rem', fontSize: '0.85rem', padding: '0.55rem 1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              >
                <FileText size={15} color="#3b82f6" /> View Item Ledger
              </button>
              
              <button 
                className="btn-primary" 
                onClick={() => setShowShareModal(true)}
                style={{ borderRadius: '0.65rem', fontSize: '0.85rem', padding: '0.55rem 1rem', background: '#10b981', border: 'none', display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#fff', fontWeight: 600 }}
              >
                <Share2 size={15} /> Share via WhatsApp
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Search & Period Filter Control Card ── */}
      <div 
        className="content-card" 
        style={{ 
          marginBottom: '1.5rem', 
          padding: '1.1rem 1.3rem', 
          display: 'flex', 
          gap: '1.25rem', 
          alignItems: 'center', 
          flexWrap: 'wrap', 
          position: 'relative', 
          zIndex: 100,
          overflow: 'visible',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1rem',
          boxShadow: '0 8px 32px rgba(0,0,0,0.2)'
        }}
      >
        {/* Item Search Autocomplete */}
        <div style={{ flex: '1 1 360px', position: 'relative', zIndex: 101, overflow: 'visible' }} ref={dropdownRef}>
          <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', marginBottom: '0.4rem' }}>
            Select Item to Analyze
          </label>
          <div style={{ position: 'relative' }}>
            <Search size={18} color="var(--text-tertiary)" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              type="text"
              className="search-input"
              placeholder="Search by item name, group, or manufacturer..."
              value={searchTerm}
              onChange={(e) => {
                const val = e.target.value;
                setSearchTerm(val);
                setShowDropdown(true);
                const matchedItem = items.find(i => i.name.toLowerCase() === val.toLowerCase() || i.itemCode.toLowerCase() === val.toLowerCase());
                if (matchedItem) {
                  setSelectedCode(matchedItem.itemCode);
                } else if (!val) {
                  setSelectedCode('');
                }
              }}
              onFocus={(e) => {
                e.target.select();
                setShowDropdown(true);
              }}
              onClick={() => setShowDropdown(true)}
              style={{ width: '100%', paddingLeft: '2.6rem', paddingRight: selectedCode ? '4.5rem' : '2.5rem', height: '42px', borderRadius: '0.6rem', fontSize: '0.9rem' }}
            />

            {/* Clear and Chevron Controls */}
            <div style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {selectedCode && (
                <button
                  type="button"
                  title="Clear selection"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCode('');
                    setSearchTerm('');
                    setShowDropdown(false);
                  }}
                  style={{
                    background: 'transparent', border: 'none', color: 'var(--text-tertiary)',
                    cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center',
                    borderRadius: '50%', transition: 'color 0.15s'
                  }}
                  onMouseEnter={e => e.currentTarget.style.color = '#ef4444'}
                  onMouseLeave={e => e.currentTarget.style.color = 'var(--text-tertiary)'}
                >
                  <X size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDropdown(!showDropdown);
                }}
                style={{
                  background: 'transparent', border: 'none', color: 'var(--text-tertiary)',
                  cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center'
                }}
              >
                <ChevronDown size={18} style={{ transform: showDropdown ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
              </button>
            </div>

            {/* Custom Popover Dropdown displaying Manufactured By */}
            {showDropdown && (
              <div style={{ 
                position: 'absolute', top: 'calc(100% + 6px)', left: 0, width: '100%', 
                background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', 
                borderRadius: '0.75rem', zIndex: 9999, maxHeight: '320px', overflowY: 'auto',
                boxShadow: '0 15px 40px rgba(0,0,0,0.5)', padding: '0.4rem'
              }}>
                {filteredItems.map(item => {
                  const isSelected = item.itemCode === selectedCode;
                  return (
                    <div 
                      key={item.itemCode}
                      onClick={() => {
                        setSelectedCode(item.itemCode);
                        setSearchTerm(item.name);
                        setShowDropdown(false);
                      }}
                      style={{ 
                        padding: '0.65rem 0.9rem', cursor: 'pointer', borderRadius: '0.5rem',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        transition: 'background 0.15s', marginBottom: '2px',
                        background: isSelected ? 'rgba(59,130,246,0.12)' : 'transparent'
                      }}
                      onMouseEnter={e => {
                        if (!isSelected) e.currentTarget.style.background = 'var(--glass-bg-hover)';
                      }}
                      onMouseLeave={e => {
                        if (!isSelected) e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          {item.name}
                          {isSelected && <Check size={14} color="var(--accent-primary)" />}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                          Mfg: <strong style={{ color: 'var(--text-secondary)' }}>{item.mfgData || 'N/A'}</strong>
                        </div>
                      </div>
                      {item.parentGrp && (
                        <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                          {item.parentGrp}
                        </span>
                      )}
                    </div>
                  );
                })}
                {filteredItems.length === 0 && (
                  <div style={{ padding: '1rem', color: 'var(--text-tertiary)', textAlign: 'center', fontSize: '0.85rem' }}>
                    No matching items found
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Period Selector Pills */}
        <div>
          <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', marginBottom: '0.4rem' }}>
            Analysis Timeframe
          </label>
          <div style={{ display: 'flex', gap: '0.35rem', background: 'var(--bg-secondary)', padding: '0.25rem', borderRadius: '0.6rem', border: '1px solid var(--glass-border)' }}>
            {[
              { id: 'ALL', label: 'All Time' },
              { id: 'THIS_FY', label: 'This FY' },
              { id: 'THIS_MONTH', label: 'This Month' },
              { id: 'LAST_MONTH', label: 'Last Month' },
              { id: 'CUSTOM', label: 'Custom' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setDuration(tab.id)}
                style={{
                  background: duration === tab.id ? 'var(--accent-primary)' : 'transparent',
                  color: duration === tab.id ? '#ffffff' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '0.45rem',
                  padding: '0.35rem 0.75rem',
                  fontSize: '0.8rem',
                  fontWeight: duration === tab.id ? 600 : 400,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Inputs */}
        {duration === 'CUSTOM' && (
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '1.25rem' }}>
            <input 
              type="date" 
              className="search-input" 
              value={customStartDate} 
              onChange={e => setCustomStartDate(e.target.value)} 
              style={{ padding: '0.45rem', width: '135px', borderRadius: '0.5rem', fontSize: '0.8rem' }}
            />
            <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>to</span>
            <input 
              type="date" 
              className="search-input" 
              value={customEndDate} 
              onChange={e => setCustomEndDate(e.target.value)} 
              style={{ padding: '0.45rem', width: '135px', borderRadius: '0.5rem', fontSize: '0.8rem' }}
            />
          </div>
        )}
      </div>

      {/* ── Empty & Loading States ── */}
      {!selectedCode && !loading && (
        <div className="content-card" style={{ padding: '4rem 2rem', textAlign: 'center', borderRadius: '1.25rem', background: 'var(--bg-elevated)', border: '1px dashed var(--glass-border)' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(59,130,246,0.1)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
            <Package size={32} />
          </div>
          <h3 style={{ margin: '0 0 0.5rem', color: 'var(--text-primary)', fontSize: '1.25rem' }}>No Item Selected</h3>
          <p style={{ margin: 0, color: 'var(--text-tertiary)', fontSize: '0.9rem', maxWidth: '420px', marginLeft: 'auto', marginRight: 'auto' }}>
            Search and select an item from the dropdown search bar above to view full movement analytics, stock levels, and party distribution.
          </p>
        </div>
      )}

      {loading && (
        <div className="page-loading" style={{ padding: '4rem', textAlign: 'center' }}>
          <div className="loader" style={{ margin: '0 auto 1rem' }} />
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>Generating Analytics & Stock History…</span>
        </div>
      )}

      {error && !loading && (
        <div className="content-card" style={{ padding: '2.5rem', textAlign: 'center', color: '#ef4444', borderRadius: '1rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
          {error}
        </div>
      )}

      {/* ── Main Dashboard Data Area ── */}
      {data && !loading && (
        <div ref={dashboardRef} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* ── ITEM HERO BANNER ── */}
          <div 
            style={{ 
              padding: '1.5rem 1.75rem', 
              borderRadius: '1.25rem', 
              background: 'linear-gradient(135deg, var(--bg-elevated) 0%, var(--bg-secondary) 100%)', 
              border: '1px solid var(--glass-border)', 
              boxShadow: '0 12px 36px rgba(0,0,0,0.3)',
              display: 'flex', 
              justify: 'space-between', 
              alignItems: 'center', 
              flexWrap: 'wrap', 
              gap: '1.25rem' 
            }}
          >
            <div>
              {data.item.parentGrp && (
                <div style={{ marginBottom: '0.4rem' }}>
                  <span style={{ background: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)', padding: '0.2rem 0.6rem', borderRadius: '99px', fontSize: '0.72rem', fontWeight: 600, border: '1px solid var(--glass-border)' }}>
                    {data.item.parentGrp}
                  </span>
                </div>
              )}
              
              <h2 style={{ fontSize: '1.85rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.5rem 0', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Package size={30} style={{ color: 'var(--accent-primary)' }} /> {data.item.name}
              </h2>
              
              {data.item.mfgData && (
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Manufacturer: <strong style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>{data.item.mfgData}</strong>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              {/* Opening Stock Badge */}
              <div style={{ padding: '0.75rem 1.1rem', borderRadius: '0.85rem', background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.25)', textAlign: 'right' }}>
                <div style={{ fontSize: '0.74rem', color: '#a78bfa', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '2px' }}>
                  Opening Stock
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#a78bfa' }}>
                  {fmtQty(data.item.openingStock || data.kpis.openingStock)}
                </div>
              </div>

              {/* Current Stock Badge */}
              <div style={{ padding: '0.75rem 1.1rem', borderRadius: '0.85rem', background: data.kpis.currentStock > 0 ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)', border: `1px solid ${data.kpis.currentStock > 0 ? 'rgba(16,185,129,0.25)' : 'rgba(245,158,11,0.25)'}`, textAlign: 'right' }}>
                <div style={{ fontSize: '0.74rem', color: data.kpis.currentStock > 0 ? '#34d399' : '#fbbf24', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '2px' }}>
                  Current Stock
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: data.kpis.currentStock > 0 ? '#34d399' : '#fbbf24' }}>
                  {fmtQty(data.kpis.currentStock)}
                </div>
              </div>

              {/* Open Ledger Button */}
              <button
                onClick={() => setShowLedgerModal(true)}
                style={{
                  padding: '0.75rem 1.1rem',
                  borderRadius: '0.85rem',
                  background: 'var(--accent-primary)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 4px 14px rgba(59,130,246,0.35)',
                  transition: 'all 0.2s ease'
                }}
              >
                <FileText size={16} /> Open Item Ledger
              </button>
            </div>
          </div>

          {/* ── KPI MATRIX GRID (5 CARDS) ── */}
          <div className="page-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
            
            {/* 1. Sales Revenue */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981' }}>
                <IndianRupee size={22} />
              </div>
              <div className="stat-body">
                <span className="stat-label">Sales Revenue</span>
                <span className="stat-value">{fmt(data.kpis.salesRevenue)}</span>
                <span className="stat-meta positive" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                  <ArrowUpRight size={13} /> Total Revenue
                </span>
              </div>
            </div>

            {/* 2. Sales Volume */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6' }}>
                <ShoppingCart size={22} />
              </div>
              <div className="stat-body">
                <span className="stat-label">Sales Volume</span>
                <span className="stat-value">{fmtQty(data.kpis.salesQty)}</span>
                <span className="stat-meta" style={{ color: 'var(--text-secondary)' }}>Units Sold</span>
              </div>
            </div>

            {/* 3. Purchase Volume */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(139,92,246,0.15)', color: '#8b5cf6' }}>
                <Truck size={22} />
              </div>
              <div className="stat-body">
                <span className="stat-label">Purchase Volume</span>
                <span className="stat-value">{fmtQty(data.kpis.purchaseQty)}</span>
                <span className="stat-meta" style={{ color: 'var(--text-secondary)' }}>Units Purchased</span>
              </div>
            </div>

            {/* 4. Avg Selling Rate */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b' }}>
                <Activity size={22} />
              </div>
              <div className="stat-body">
                <span className="stat-label">Avg Selling Rate</span>
                <span className="stat-value">{fmt(data.kpis.avgSellingPrice)}</span>
                <span className="stat-meta" style={{ color: 'var(--text-secondary)' }}>Per Unit</span>
              </div>
            </div>

          </div>

          {/* ── ACCOUNT GROUP WISE SALES DISTRIBUTION ── */}
          <div className="content-card">
            <div className="content-card-header" style={{ padding: '1.1rem 1.4rem' }}>
              <div className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.05rem' }}>
                <Building2 size={18} style={{ color: 'var(--accent-primary)' }} /> Sales Distribution by Account Group
              </div>
              <span className="badge badge-info">{data.groupSales.length} Active Groups</span>
            </div>
            <div className="content-card-body" style={{ padding: '1.4rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1rem' }}>
                {data.groupSales.length > 0 ? data.groupSales.map((g, i) => {
                  const groupName = formatGroup(g.group);
                  const pct = data.kpis.salesRevenue > 0 ? (g.revenue / data.kpis.salesRevenue) * 100 : 0;
                  return (
                    <div 
                      key={i} 
                      style={{ 
                        padding: '1rem 1.1rem', 
                        background: 'var(--glass-bg-subtle)', 
                        borderRadius: '0.85rem', 
                        border: '1px solid var(--glass-border-subtle)', 
                        display: 'flex', 
                        flexDirection: 'column', 
                        gap: '0.65rem' 
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)', padding: '0.2rem 0.6rem', borderRadius: '0.4rem', display: 'inline-block' }}>
                            {groupName}
                          </span>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
                            Sales Qty: <strong style={{ color: 'var(--text-primary)' }}>{fmtQty(g.qty)}</strong>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1.05rem' }}>
                            {fmt(g.revenue)}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: 600, marginTop: '2px' }}>
                            {pct.toFixed(1)}% Share
                          </div>
                        </div>
                      </div>
                      <div style={{ width: '100%', height: '5px', background: 'var(--glass-border)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: 'linear-gradient(90deg, #3b82f6, #60a5fa)', borderRadius: '3px' }} />
                      </div>
                    </div>
                  );
                }) : (
                  <div style={{ color: 'var(--text-tertiary)', textAlign: 'center', padding: '2rem' }}>
                    No group sales recorded for this item in the selected period
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── TOP BUYERS & TOP SUPPLIERS (SIDE-BY-SIDE GRID) ── */}
          <div className="page-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.25rem' }}>
            
            {/* Top Buyers (Customers) */}
            <div className="content-card">
              <div className="content-card-header" style={{ padding: '1.1rem 1.4rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)' }}>
                <div className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                  <div style={{ padding: '0.4rem', borderRadius: '0.5rem', background: 'rgba(16,185,129,0.15)', display: 'flex' }}>
                    <Users size={18} style={{ color: '#10b981' }} />
                  </div>
                  Top Buyers (Customers)
                </div>
                <span className="badge badge-success" style={{ fontSize: '0.72rem', background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.25)' }}>
                  {data.topBuyers.length} Active Parties
                </span>
              </div>
              <div className="content-card-body" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {data.topBuyers.length > 0 ? data.topBuyers.map((b, i) => {
                    const maxRev = Math.max(...data.topBuyers.map(x => x.revenue || 0));
                    const pct = maxRev > 0 ? (b.revenue / maxRev) * 100 : 0;
                    const groupName = formatGroup(b.group);
                    return (
                      <div 
                        key={i} 
                        onClick={() => openPartyLedger && openPartyLedger(b.accountCode, b.name)}
                        className="hover-row"
                        style={{ 
                          padding: '0.85rem 1rem', 
                          background: 'var(--glass-bg-subtle)', 
                          borderRadius: '0.75rem', 
                          border: '1px solid var(--glass-border-subtle)', 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: '0.5rem',
                          cursor: 'pointer'
                        }}
                        title="Click to view full Customer Ledger"
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              {b.name}
                              <ChevronRight size={13} color="var(--text-tertiary)" />
                            </div>
                            <div style={{ marginTop: '0.25rem' }}>
                              <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem', borderRadius: '0.35rem', background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.22)' }}>
                                {groupName}
                              </span>
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 700, color: '#34d399', fontSize: '0.95rem' }}>{fmt(b.revenue)}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>Qty: {fmtQty(b.qty)}</div>
                          </div>
                        </div>
                        <div style={{ width: '100%', height: '4px', background: 'var(--glass-border)', borderRadius: '2px', overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: '#10b981', borderRadius: '2px' }} />
                        </div>
                      </div>
                    );
                  }) : (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                      No buyers recorded in this period
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Top Suppliers (Vendors) */}
            <div className="content-card">
              <div className="content-card-header" style={{ padding: '1.1rem 1.4rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)' }}>
                <div className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                  <div style={{ padding: '0.4rem', borderRadius: '0.5rem', background: 'rgba(139,92,246,0.15)', display: 'flex' }}>
                    <Truck size={18} style={{ color: '#8b5cf6' }} />
                  </div>
                  Top Suppliers (Vendors)
                </div>
                <span className="badge badge-info" style={{ fontSize: '0.72rem', background: 'rgba(139,92,246,0.12)', color: '#a78bfa', border: '1px solid rgba(139,92,246,0.25)' }}>
                  {data.topSuppliers.length} Active Vendors
                </span>
              </div>
              <div className="content-card-body" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {data.topSuppliers.length > 0 ? data.topSuppliers.map((b, i) => {
                    const maxAmt = Math.max(...data.topSuppliers.map(x => x.amount || 0));
                    const maxQty = Math.max(...data.topSuppliers.map(x => x.qty || 0));
                    const pct = maxAmt > 0 ? (b.amount / maxAmt) * 100 : maxQty > 0 ? (b.qty / maxQty) * 100 : 0;
                    const groupName = formatGroup(b.group);
                    return (
                      <div 
                        key={i} 
                        onClick={() => openPartyLedger && openPartyLedger(b.accountCode, b.name)}
                        className="hover-row"
                        style={{ 
                          padding: '0.85rem 1rem', 
                          background: 'var(--glass-bg-subtle)', 
                          borderRadius: '0.75rem', 
                          border: '1px solid var(--glass-border-subtle)', 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: '0.5rem',
                          cursor: 'pointer'
                        }}
                        title="Click to view full Supplier Ledger"
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              {b.name}
                              <ChevronRight size={13} color="var(--text-tertiary)" />
                            </div>
                            <div style={{ marginTop: '0.25rem' }}>
                              <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem', borderRadius: '0.35rem', background: 'rgba(139,92,246,0.12)', color: '#a78bfa', border: '1px solid rgba(139,92,246,0.22)' }}>
                                {groupName}
                              </span>
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 700, color: '#a78bfa', fontSize: '0.95rem' }}>
                              {b.amount > 0 ? fmt(b.amount) : `Qty: ${fmtQty(b.qty)}`}
                            </div>
                            {b.amount > 0 && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                Total Qty: {fmtQty(b.qty)}
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{ width: '100%', height: '4px', background: 'var(--glass-border)', borderRadius: '2px', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: 'linear-gradient(90deg, #8b5cf6, #c084fc)', borderRadius: '2px' }} />
                        </div>
                      </div>
                    );
                  }) : (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                      No suppliers recorded for this item in the selected period
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>

          {/* ── MONTHLY MOVEMENT TREND ── */}
          {data.trend && data.trend.length > 0 && (
            <div className="content-card">
              <div className="content-card-header" style={{ padding: '1.1rem 1.4rem' }}>
                <div className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.05rem' }}>
                  <TrendingUp size={18} style={{ color: 'var(--accent-primary)' }} /> Monthly Movement Trend
                </div>
              </div>
              <div className="content-card-body" style={{ padding: '1.4rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
                  {data.trend.map((t, idx) => (
                    <div 
                      key={idx} 
                      style={{ 
                        padding: '1rem 1.1rem', 
                        background: 'var(--glass-bg-subtle)', 
                        borderRadius: '0.85rem', 
                        border: '1px solid var(--glass-border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        justify: 'space-between'
                      }}
                    >
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: '0.4rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {t.month}
                      </div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.2rem 0' }}>
                        {fmt(t.revenue)}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                        {fmtQty(t.qty)} Qty Sold
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ── ITEM LEDGER MODAL ── */}
      {showLedgerModal && data && (
        <ItemLedgerModal
          isOpen={showLedgerModal}
          onClose={() => setShowLedgerModal(false)}
          itemCode={selectedCode}
          itemName={data.item.name}
        />
      )}

      {/* ── SHARE MODAL ── */}
      {showShareModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '420px', borderRadius: '1.25rem', overflow: 'hidden' }}>
            <div className="modal-header">
              <h2 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Share2 size={18} color="#10b981" /> Share Item Analytics Report
              </h2>
              <button className="modal-close" onClick={() => setShowShareModal(false)}>×</button>
            </div>
            <div className="modal-body" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                  WhatsApp Mobile Number
                </label>
                <input 
                  type="text" 
                  className="search-input" 
                  style={{ width: '100%', height: '42px', borderRadius: '0.6rem', fontSize: '0.9rem' }}
                  placeholder="e.g. 9876543210" 
                  value={sharePhone}
                  onChange={e => setSharePhone(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                  Message (Optional)
                </label>
                <textarea 
                  className="search-input" 
                  style={{ width: '100%', minHeight: '80px', padding: '0.75rem', borderRadius: '0.6rem', fontSize: '0.85rem' }}
                  value={shareMessage}
                  onChange={e => setShareMessage(e.target.value)}
                />
              </div>
              <button 
                className="btn-primary" 
                style={{ width: '100%', justifyContent: 'center', height: '42px', borderRadius: '0.65rem', background: '#10b981', border: 'none', fontWeight: 600 }}
                onClick={handleShare}
                disabled={sharing}
              >
                {sharing ? 'Generating PDF & Sending...' : 'Send PDF via WhatsApp'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ItemAnalyticsDashboard;

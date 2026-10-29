import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { 
  Building2, Search, Filter, Plus, Trash2, Edit3, Check, X, 
  RotateCcw, Sparkles, Tag, ShieldCheck, Download, Printer,
  Database, Package, Box, Layers, CheckCircle2, AlertCircle,
  ArrowRightLeft, FileSpreadsheet, Copy, ExternalLink, Wand2,
  SlidersHorizontal, ChevronDown, RefreshCw, Zap, Scan, QrCode
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { 
  loadLiquorScmCodes, 
  saveLiquorScmCodes, 
  DEFAULT_BEER_SCM_CODES,
  fetchLiquorSettingsFromDb,
  saveLiquorSettingsToDb,
  loadLiquorItemConfigs,
  saveLiquorItemConfigs
} from '../liquorCategories';

// Trade abbreviations dictionary for phonetic & shorthand matching
const TRADE_ABBREVIATIONS = {
  'TBG': 'TUBORG',
  'KF': 'KINGFISHER',
  'BUD': 'BUDWEISER',
  'VDB': 'VD BLUE',
  'RS': 'ROYAL STAG',
  'IB': 'IMPERIAL BLUE',
  '8PM': '8 PM',
  'BP': 'BLENDERS PRIDE',
  'MCD': 'MCDOWELL',
  'OC': 'OFFICERS CHOICE',
  'OM': 'OLD MONK',
  'MM': 'MAGIC MOMENTS',
  'SNJ': 'SNJ 10000',
  'CRLS': 'CARLSBERG',
  'HNK': 'HEINEKEN',
  'BIRA': 'BIRA 91',
  'STR': 'STERLING RESERVE'
};

function expandBrandTokens(tokens) {
  const expanded = new Set();
  tokens.forEach(tok => {
    expanded.add(tok);
    if (TRADE_ABBREVIATIONS[tok]) {
      expanded.add(TRADE_ABBREVIATIONS[tok]);
      TRADE_ABBREVIATIONS[tok].split(' ').forEach(w => expanded.add(w));
    }
    // Reverse abbreviation check
    Object.entries(TRADE_ABBREVIATIONS).forEach(([abbr, full]) => {
      if (full.includes(tok)) {
        expanded.add(abbr);
      }
    });
  });
  return Array.from(expanded);
}

// ── 1-Click Smart Matching Helper Function with Phonetic / Abbr Matching ──
function getSuggestedBusyItem(scmItem, busyItems, alreadyMappedCodes = new Set()) {
  if (!scmItem || !busyItems || busyItems.length === 0) return null;

  const noiseWords = new Set([
    'SUPER', 'PREMIUM', 'BEER', 'KING', 'OF', '.', '-', 'LTD', 'PVT', 
    'AND', '&', 'THE', 'BREWERY', 'BREWERIES', 'COMPANY', 'CORP'
  ]);
  
  // Extract key brand tokens from SCM item brandName
  const rawBrandTokens = (scmItem.brandName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1 && !noiseWords.has(t));

  const brandTokens = expandBrandTokens(rawBrandTokens);

  // Extract size (e.g. 650, 500, 330, 250, 1000, 1500)
  const sizeNumMatch = (scmItem.size || '').match(/(\d+)\s*(ML|LTR|L)/i);
  const sizeNum = sizeNumMatch ? sizeNumMatch[1] : '';
  const isCan = (scmItem.size || '').toUpperCase().includes('CAN');
  const isDraught = (scmItem.size || '').toUpperCase().includes('LTR') || (scmItem.size || '').toUpperCase().includes('KEG');

  let bestMatch = null;
  let highestScore = 0;

  for (const item of busyItems) {
    const itemNameUpper = (item.name || '').toUpperCase();
    const itemCodeUpper = (item.itemCode || '').toUpperCase();
    const combined = `${itemNameUpper} ${itemCodeUpper}`;

    let score = 0;
    let maxPossible = 0;

    // 1. Brand Tokens Match (expanded with abbreviations)
    if (brandTokens.length > 0) {
      maxPossible += brandTokens.length * 30;
      let matchedTokens = 0;
      for (const token of brandTokens) {
        if (combined.includes(token)) {
          score += 30;
          matchedTokens++;
        }
      }
      if (matchedTokens === 0) continue;
    }

    // 2. Size Number Match
    if (sizeNum) {
      maxPossible += 40;
      if (combined.includes(sizeNum)) {
        score += 40;
      } else {
        const conflictingSizes = ['650', '500', '330', '250', '750', '375', '180', '90'].filter(s => s !== sizeNum);
        if (conflictingSizes.some(s => combined.includes(s))) {
          score -= 50;
        }
      }
    }

    // 3. Packaging Type (CAN vs Bottle)
    if (isCan) {
      maxPossible += 15;
      if (combined.includes('CAN')) {
        score += 15;
      } else {
        score -= 10;
      }
    } else if (combined.includes('CAN') && !isDraught) {
      score -= 10;
    }

    // 4. Draught / Keg
    if (isDraught) {
      maxPossible += 20;
      if (combined.includes('KEG') || combined.includes('DRAUGHT') || combined.includes('LTR')) {
        score += 20;
      }
    }

    if (maxPossible > 0) {
      const percentage = Math.max(0, Math.min(100, Math.round((score / maxPossible) * 100)));
      if (percentage >= 50 && score > highestScore) {
        highestScore = score;
        bestMatch = {
          item,
          score,
          percentage,
          isAlreadyMapped: alreadyMappedCodes.has(item.itemCode)
        };
      }
    }
  }

  return bestMatch;
}

// ── Searchable Autocomplete Combobox Component ──
function BusyItemCombobox({
  value,
  mappedItemName,
  items = [],
  onChange,
  alreadyMappedMap = {},
  currentScmCode
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'BEER'
  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, width: 360 });

  const updatePosition = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const popoverWidth = Math.max(rect.width, 360);
      let left = rect.left;
      if (left + popoverWidth > window.innerWidth - 16) {
        left = window.innerWidth - popoverWidth - 16;
      }
      if (left < 16) left = 16;

      let top = rect.bottom + 4;
      const popoverHeight = 320;
      if (top + popoverHeight > window.innerHeight && rect.top > popoverHeight + 10) {
        top = rect.top - popoverHeight - 4;
      }
      setMenuPosition({ top, left, width: popoverWidth });
    }
  }, []);

  const handleOpen = () => {
    updatePosition();
    setIsOpen(true);
    setQuery('');
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') handleClose();
    };

    const handleClickOutside = (e) => {
      if (triggerRef.current && triggerRef.current.contains(e.target)) return;
      const popoverEl = document.getElementById(`combobox-popover-${currentScmCode}`);
      if (popoverEl && popoverEl.contains(e.target)) return;
      handleClose();
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, currentScmCode, handleClose, updatePosition]);

  // Multi-word search and filter
  const filteredItems = useMemo(() => {
    let list = items;
    if (filterMode === 'BEER') {
      list = list.filter(item => {
        const text = `${item.name || ''} ${item.parentGrp || ''}`.toUpperCase();
        return text.includes('BEER') || text.includes('CAN') || text.includes('LAGER') || text.includes('DRAUGHT');
      });
    }

    if (query.trim()) {
      const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
      list = list.filter(item => {
        const text = `${item.name || ''} ${item.itemCode || ''} ${item.parentGrp || ''}`.toLowerCase();
        return tokens.every(token => text.includes(token));
      });
    }

    return list;
  }, [items, query, filterMode]);

  const selectedItem = useMemo(() => {
    if (!value) return null;
    return items.find(i => String(i.itemCode) === String(value));
  }, [items, value]);

  const displayName = mappedItemName || selectedItem?.name || value;

  return (
    <div style={{ width: '100%' }}>
      {/* Trigger Button */}
      <div ref={triggerRef} style={{ width: '100%' }}>
        {value ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', width: '100%' }}>
            <button
              type="button"
              onClick={handleOpen}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
                padding: '0.35rem 0.55rem',
                borderRadius: '6px',
                border: '1.5px solid #10b981',
                background: 'rgba(16, 185, 129, 0.08)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 600,
                textAlign: 'left',
                cursor: 'pointer',
                minWidth: 0
              }}
              title="Click to search or change mapped Busy item"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0, overflow: 'hidden' }}>
                <CheckCircle2 size={13} color="#10b981" style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {displayName}
                </span>
                <span style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  color: '#059669',
                  background: 'rgba(16, 185, 129, 0.2)',
                  padding: '0.05rem 0.35rem',
                  borderRadius: '4px',
                  flexShrink: 0,
                  fontFamily: 'monospace'
                }}>
                  {value}
                </span>
              </div>
              <ChevronDown size={12} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
            </button>
            <button
              type="button"
              onClick={() => onChange('')}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#ef4444',
                cursor: 'pointer',
                padding: '3px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center'
              }}
              title="Unmap Busy item"
            >
              <X size={14} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleOpen}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.38rem 0.65rem',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-tertiary)',
              color: 'var(--text-secondary)',
              fontSize: '0.78rem',
              textAlign: 'left',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            title="Click to search & select Busy ERP item"
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-tertiary)' }}>
              <Search size={12} />
              <span>Search or select Busy item...</span>
            </span>
            <ChevronDown size={12} color="var(--text-tertiary)" />
          </button>
        )}
      </div>

      {/* Floating Popover Portal */}
      {isOpen && createPortal(
        <div
          id={`combobox-popover-${currentScmCode}`}
          style={{
            position: 'fixed',
            top: `${menuPosition.top}px`,
            left: `${menuPosition.left}px`,
            width: `${menuPosition.width}px`,
            zIndex: 99999,
            background: 'var(--bg-secondary, #1e293b)',
            border: '1.5px solid #f59e0b',
            borderRadius: '10px',
            boxShadow: '0 12px 36px rgba(0, 0, 0, 0.45), 0 3px 12px rgba(245, 158, 11, 0.25)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: '330px'
          }}
        >
          {/* Popover Header: Search Input */}
          <div style={{
            padding: '0.6rem 0.75rem',
            background: 'var(--bg-tertiary)',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.45rem'
          }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.65rem', color: '#f59e0b' }} />
              <input
                ref={inputRef}
                type="text"
                placeholder="Type name or code (e.g. bud mag, kf 650)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.4rem 2rem 0.4rem 2rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-primary, #0f172a)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  outline: 'none'
                }}
              />
              {query && (
                <X
                  size={13}
                  onClick={() => setQuery('')}
                  style={{ position: 'absolute', right: '0.65rem', cursor: 'pointer', color: 'var(--text-tertiary)' }}
                />
              )}
            </div>

            {/* Quick Filter Mode Pills & Count */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setFilterMode('ALL')}
                  style={{
                    padding: '0.15rem 0.45rem',
                    borderRadius: '4px',
                    fontSize: '0.68rem',
                    fontWeight: filterMode === 'ALL' ? 700 : 500,
                    background: filterMode === 'ALL' ? '#f59e0b' : 'transparent',
                    color: filterMode === 'ALL' ? '#ffffff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  All ({items.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('BEER')}
                  style={{
                    padding: '0.15rem 0.45rem',
                    borderRadius: '4px',
                    fontSize: '0.68rem',
                    fontWeight: filterMode === 'BEER' ? 700 : 500,
                    background: filterMode === 'BEER' ? '#f59e0b' : 'transparent',
                    color: filterMode === 'BEER' ? '#ffffff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  Beer Only
                </button>
              </div>

              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                {filteredItems.length} match{filteredItems.length !== 1 ? 'es' : ''}
              </span>
            </div>
          </div>

          {/* Scrollable Item Options List */}
          <div style={{ overflowY: 'auto', flex: 1, maxHeight: '230px' }}>
            {filteredItems.length === 0 ? (
              <div style={{ padding: '1.5rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                No Busy items found matching &quot;{query}&quot;
              </div>
            ) : (
              filteredItems.slice(0, 40).map((item) => {
                const isSelected = String(item.itemCode) === String(value);
                const mappedToScm = alreadyMappedMap[item.itemCode];
                const isMappedToOther = mappedToScm && mappedToScm !== currentScmCode;

                return (
                  <div
                    key={item.itemCode}
                    onClick={() => {
                      onChange(item.itemCode);
                      handleClose();
                    }}
                    style={{
                      padding: '0.5rem 0.75rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      borderBottom: '1px solid var(--border-subtle)',
                      background: isSelected ? 'rgba(16, 185, 129, 0.14)' : 'transparent',
                      transition: 'background 0.12s ease'
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.background = 'var(--bg-tertiary)';
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                          {item.name}
                        </span>
                        {isSelected && (
                          <Check size={12} color="#10b981" strokeWidth={3} />
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', color: 'var(--text-tertiary)', flexWrap: 'wrap' }}>
                        <span style={{
                          background: 'var(--bg-tertiary)',
                          padding: '0.05rem 0.35rem',
                          borderRadius: '4px',
                          fontFamily: 'monospace',
                          fontWeight: 700,
                          color: 'var(--text-secondary)'
                        }}>
                          Code: {item.itemCode}
                        </span>
                        {item.parentGrp && (
                          <span>• {item.parentGrp}</span>
                        )}
                        {item.openingStock !== undefined && (
                          <span style={{ color: '#10b981' }}>• Stock: {item.openingStock}</span>
                        )}
                        {isMappedToOther && (
                          <span style={{
                            color: '#b45309',
                            background: 'rgba(245, 158, 11, 0.15)',
                            padding: '0.05rem 0.35rem',
                            borderRadius: '4px',
                            fontWeight: 600
                          }}>
                            Mapped to {mappedToScm}
                          </span>
                        )}
                      </div>
                    </div>

                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: isSelected ? '#10b981' : 'var(--text-secondary)',
                      background: isSelected ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-tertiary)',
                      padding: '0.15rem 0.45rem',
                      borderRadius: '4px',
                      flexShrink: 0
                    }}>
                      {isSelected ? 'Selected' : 'Select'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default function ScmCodeMappingComponent() {
  const { selectedCompany, token } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';
  const establishmentName = selectedCompany?.name || 'RETAIL LIQUOR STORE';

  // Data states
  const [scmList, setScmList] = useState([]);
  const [busyItems, setBusyItems] = useState([]);
  const [loadingBusyItems, setLoadingBusyItems] = useState(false);
  const [autoMapping, setAutoMapping] = useState(false);
  const [dbStatus, setDbStatus] = useState('Syncing with Database...');
  const [lastSaved, setLastSaved] = useState(null);

  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('Beer');
  const [filterSubcategory, setFilterSubcategory] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL'); // 'ALL', 'MAPPED', 'UNMAPPED'
  const [filterSize, setFilterSize] = useState('ALL');

  // Fast Barcode Scanner state
  const [barcodeQuery, setBarcodeInput] = useState('');
  const barcodeInputRef = useRef(null);

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [newScmForm, setNewScmForm] = useState({
    scmCode: '',
    brandName: '',
    size: '650 ML',
    category: 'Beer',
    subcategory: 'Fermented Beer',
    inCase: 12
  });

  const [editingItem, setEditingItem] = useState(null);

  // 1. Load SCM Codes from local cache & hydrate from backend SQLite DB
  useEffect(() => {
    // Initial local cache
    const initial = loadLiquorScmCodes(companyKey);
    setScmList(initial && initial.length > 0 ? initial : DEFAULT_BEER_SCM_CODES);

    // Backend hydration
    let isMounted = true;
    fetchLiquorSettingsFromDb(companyKey).then((data) => {
      if (!isMounted || !data) return;
      if (data.scmCodes && Array.isArray(data.scmCodes) && data.scmCodes.length > 0) {
        setScmList(data.scmCodes);
      }
      setDbStatus('Synced with Database');
      setLastSaved(data.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : new Date().toLocaleTimeString());
    });

    const handleScmUpdate = (e) => {
      if (e.detail?.scmCodes) {
        setScmList(e.detail.scmCodes);
      }
    };
    window.addEventListener('liquor_scm_codes_updated', handleScmUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('liquor_scm_codes_updated', handleScmUpdate);
    };
  }, [companyKey]);

  // 2. Fetch Busy ERP Items from /api/dashboards/items
  const loadBusyItems = useCallback(async () => {
    setLoadingBusyItems(true);
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    try {
      const res = await fetch(`/api/dashboards/items?companyId=${encodeURIComponent(companyKey)}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setBusyItems(data);
        }
      }
    } catch (err) {
      console.warn('Error fetching Busy ERP items:', err);
    } finally {
      setLoadingBusyItems(false);
    }
  }, [companyKey, token]);

  useEffect(() => {
    loadBusyItems();
  }, [loadBusyItems]);

  // 3. Save SCM codes state to cache & permanent SQLite Database
  const persistScmList = (updated) => {
    setScmList(updated);
    saveLiquorScmCodes(companyKey, updated);
    setDbStatus('Synced with Database');
    setLastSaved(new Date().toLocaleTimeString());
  };

  // 4. One-Click Intelligent Auto-Mapping
  const handleAutoMap = async () => {
    setAutoMapping(true);
    const toastId = toast.loading('Intelligently matching SCM codes with Busy ERP items...');
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };
      const res = await fetch('/api/industries/liquor/scm-codes/auto-map', {
        method: 'POST',
        headers,
        body: JSON.stringify({ companyId: companyKey, scmCodes: scmList })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.scmCodes)) {
          persistScmList(data.scmCodes);
          toast.success(data.message || `Auto-mapped ${data.mappedCount} SCM codes!`, { id: toastId });
        } else {
          toast.error('Auto-mapping did not find new matches.', { id: toastId });
        }
      } else {
        toast.error('Failed to run auto-mapping on backend.', { id: toastId });
      }
    } catch (e) {
      console.error('Auto-mapping error:', e);
      toast.error('Error running auto-mapping', { id: toastId });
    } finally {
      setAutoMapping(false);
    }
  };

  // 5. In-line manual mapping change + Two-way sync to Item Master
  const handleMapChange = (scmCode, busyItemCode) => {
    const selectedItem = busyItems.find(b => b.itemCode === busyItemCode);
    const updated = scmList.map(item => {
      if (item.scmCode === scmCode) {
        if (!busyItemCode) {
          const { mappedItemCode, mappedItemName, mappedAt, ...rest } = item;
          return rest;
        }
        return {
          ...item,
          mappedItemCode: busyItemCode,
          mappedItemName: selectedItem ? selectedItem.name : busyItemCode,
          mappedAt: new Date().toISOString()
        };
      }
      return item;
    });

    persistScmList(updated);

    // Two-way sync to liquor itemConfigs so Item Master & registers immediately reflect official SCM code!
    try {
      const currentConfigs = loadLiquorItemConfigs(companyKey) || {};
      const targetItem = scmList.find(s => s.scmCode === scmCode);
      if (busyItemCode && targetItem) {
        const existing = currentConfigs[busyItemCode] || {};
        const updatedConfigs = {
          ...currentConfigs,
          [busyItemCode]: {
            ...existing,
            localItemCode: scmCode,
            brand: existing.brand || targetItem.brandName,
            category: existing.category || targetItem.category,
            subcategory: existing.subcategory || targetItem.subcategory,
            bottleSize: existing.bottleSize || targetItem.size,
            inCase: existing.inCase || targetItem.inCase
          }
        };
        saveLiquorItemConfigs(companyKey, updatedConfigs);
      }
    } catch (e) {
      console.warn('Error syncing to itemConfigs:', e);
    }

    if (busyItemCode) {
      toast.success(`Mapped ${scmCode} to ${selectedItem ? selectedItem.name : busyItemCode}`);
    } else {
      toast.success(`Cleared mapping for ${scmCode}`);
    }
  };

  // Quick lookup of already mapped Busy item codes to their SCM Code
  const alreadyMappedMap = useMemo(() => {
    const map = {};
    for (const item of scmList) {
      if (item.mappedItemCode) {
        map[item.mappedItemCode] = item.scmCode;
      }
    }
    return map;
  }, [scmList]);

  // Unmapped Fast-Movers Alert: items with stock/sales in Busy ERP not linked to SCM
  const unmappedFastMovers = useMemo(() => {
    const mappedItemCodes = new Set(scmList.map(s => s.mappedItemCode).filter(Boolean));
    return busyItems
      .filter(b => !mappedItemCodes.has(b.itemCode) && ((b.openingStock && b.openingStock > 0) || (b.salesQty && b.salesQty > 0)))
      .sort((a, b) => ((b.salesQty || b.openingStock || 0) - (a.salesQty || a.openingStock || 0)))
      .slice(0, 5);
  }, [busyItems, scmList]);

  // USB / Bluetooth Barcode Scanner Handler
  const handleBarcodeScan = (e) => {
    if (e.key === 'Enter' || e.keyCode === 13) {
      e.preventDefault();
      const code = barcodeQuery.trim().toUpperCase();
      if (!code) return;

      const matchedBusyItem = busyItems.find(b => 
        (b.barcode && b.barcode.toUpperCase() === code) ||
        (b.itemCode && b.itemCode.toUpperCase() === code) ||
        (b.name && b.name.toUpperCase().includes(code))
      );

      const matchedScm = scmList.find(s => 
        (s.scmCode && s.scmCode.toUpperCase() === code) ||
        (s.barcode && s.barcode.toUpperCase() === code)
      );

      if (matchedBusyItem && matchedScm) {
        handleMapChange(matchedScm.scmCode, matchedBusyItem.itemCode);
        toast.success(`⚡ Barcode Fast Linked: ${matchedScm.brandName} ➔ ${matchedBusyItem.name}`);
        setBarcodeInput('');
      } else if (matchedBusyItem) {
        const bestScm = scmList.find(s => !s.mappedItemCode && s.brandName && matchedBusyItem.name.toUpperCase().includes(s.brandName.toUpperCase().split(' ')[0]));
        if (bestScm) {
          handleMapChange(bestScm.scmCode, matchedBusyItem.itemCode);
          toast.success(`⚡ Auto-linked by Barcode: ${bestScm.brandName} ➔ ${matchedBusyItem.name}`);
        } else {
          setSearchTerm(matchedBusyItem.name);
          toast.success(`Found item: ${matchedBusyItem.name}. Showing SCM options below.`);
        }
        setBarcodeInput('');
      } else if (matchedScm) {
        setSearchTerm(matchedScm.scmCode);
        toast.success(`Found SCM code: ${matchedScm.scmCode}`);
        setBarcodeInput('');
      } else {
        toast.error(`Barcode "${code}" not matched to any inventory item.`);
      }
    }
  };

  // Pre-calculate fuzzy suggestions for all unmapped items
  const suggestionsMap = useMemo(() => {
    const map = new Map();
    const alreadyMapped = new Set(scmList.filter(s => s.mappedItemCode).map(s => s.mappedItemCode));

    for (const scm of scmList) {
      if (!scm.mappedItemCode) {
        const match = getSuggestedBusyItem(scm, busyItems, alreadyMapped);
        if (match && match.percentage >= 50) {
          map.set(scm.scmCode, match);
        }
      }
    }
    return map;
  }, [scmList, busyItems]);

  // List of high-confidence suggestions for 1-click batch accept
  const highConfidenceSuggestions = useMemo(() => {
    const list = [];
    const usedCodes = new Set(scmList.filter(s => s.mappedItemCode).map(s => s.mappedItemCode));

    for (const scm of scmList) {
      if (!scm.mappedItemCode) {
        const match = suggestionsMap.get(scm.scmCode);
        if (match && match.percentage >= 70 && !usedCodes.has(match.item.itemCode)) {
          list.push({
            scmCode: scm.scmCode,
            itemCode: match.item.itemCode,
            itemName: match.item.name,
            percentage: match.percentage
          });
          usedCodes.add(match.item.itemCode);
        }
      }
    }
    return list;
  }, [scmList, suggestionsMap]);

  // Batch 1-Click Accept All High-Confidence Suggestions
  const handleAcceptAllSuggestions = () => {
    if (highConfidenceSuggestions.length === 0) {
      toast.error('No high-confidence (>=70%) suggestions found to auto-map.');
      return;
    }

    const matchLookup = new Map(highConfidenceSuggestions.map(h => [h.scmCode, h]));
    const updated = scmList.map(item => {
      if (matchLookup.has(item.scmCode)) {
        const m = matchLookup.get(item.scmCode);
        return {
          ...item,
          mappedItemCode: m.itemCode,
          mappedItemName: m.itemName,
          mappedAt: new Date().toISOString()
        };
      }
      return item;
    });

    persistScmList(updated);

    // Sync to itemConfigs as well
    try {
      const currentConfigs = loadLiquorItemConfigs(companyKey) || {};
      let updatedConfigs = { ...currentConfigs };
      for (const m of highConfidenceSuggestions) {
        const scm = scmList.find(s => s.scmCode === m.scmCode);
        const existing = updatedConfigs[m.itemCode] || {};
        updatedConfigs[m.itemCode] = {
          ...existing,
          localItemCode: m.scmCode,
          brand: existing.brand || scm?.brandName,
          category: existing.category || scm?.category,
          bottleSize: existing.bottleSize || scm?.size,
          inCase: existing.inCase || scm?.inCase
        };
      }
      saveLiquorItemConfigs(companyKey, updatedConfigs);
    } catch (e) {
      console.warn('Sync to itemConfigs warning:', e);
    }

    toast.success(`⚡ Automatically mapped ${highConfidenceSuggestions.length} items using Smart Suggestions!`);
  };

  // 6. Add Custom SCM Code
  const handleAddScm = (e) => {
    e.preventDefault();
    const code = newScmForm.scmCode.trim().toUpperCase();
    if (!code) {
      toast.error('Please enter a valid SCM Code');
      return;
    }
    if (scmList.some(s => s.scmCode.toUpperCase() === code)) {
      toast.error(`SCM Code "${code}" already exists in the master!`);
      return;
    }

    const newEntry = {
      scmCode: code,
      brandName: newScmForm.brandName.trim() || code,
      size: newScmForm.size,
      category: newScmForm.category,
      subcategory: newScmForm.subcategory,
      inCase: Number(newScmForm.inCase) || 12
    };

    const updated = [newEntry, ...scmList];
    persistScmList(updated);
    toast.success(`Added SCM Code "${code}" to master.`);
    setShowAddModal(false);
    setNewScmForm({
      scmCode: '',
      brandName: '',
      size: '650 ML',
      category: 'Beer',
      subcategory: 'Fermented Beer',
      inCase: 12
    });
  };

  // 7. Edit SCM Code
  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingItem) return;

    const updated = scmList.map(item => {
      if (item.scmCode === editingItem.originalCode) {
        return {
          ...item,
          scmCode: editingItem.scmCode.trim().toUpperCase(),
          brandName: editingItem.brandName.trim(),
          size: editingItem.size,
          category: editingItem.category,
          subcategory: editingItem.subcategory,
          inCase: Number(editingItem.inCase) || 12
        };
      }
      return item;
    });

    persistScmList(updated);
    toast.success(`Updated SCM Code "${editingItem.scmCode}".`);
    setEditingItem(null);
  };

  // 8. Delete SCM Code
  const handleDeleteScm = (code) => {
    if (!window.confirm(`Are you sure you want to delete SCM Code "${code}"?`)) return;
    const updated = scmList.filter(item => item.scmCode !== code);
    persistScmList(updated);
    toast.success(`Deleted SCM Code "${code}".`);
  };

  // 9. Reset to default Beer SCM codes
  const handleResetDefaults = () => {
    if (!window.confirm('Reset SCM master to the standard 56 Beer SCM Codes? Any custom codes will be overwritten.')) return;
    persistScmList(DEFAULT_BEER_SCM_CODES);
    toast.success('Reset SCM master to standard 56 Beer items.');
  };

  // 10. Copy SCM Code to clipboard
  const handleCopyCode = (code) => {
    navigator.clipboard.writeText(code);
    toast.success(`Copied "${code}" to clipboard!`, { duration: 1500 });
  };

  // 11. Filtered and Searched SCM Records
  const filteredRecords = useMemo(() => {
    let result = scmList;

    if (filterCategory !== 'ALL') {
      result = result.filter(r => (r.category || '').toLowerCase() === filterCategory.toLowerCase());
    }

    if (filterSubcategory !== 'ALL') {
      result = result.filter(r => (r.subcategory || '').toLowerCase() === filterSubcategory.toLowerCase());
    }

    if (filterStatus === 'MAPPED') {
      result = result.filter(r => r.mappedItemCode);
    } else if (filterStatus === 'UNMAPPED') {
      result = result.filter(r => !r.mappedItemCode);
    }

    if (filterSize !== 'ALL') {
      result = result.filter(r => (r.size || '').includes(filterSize));
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(r => 
        (r.scmCode || '').toLowerCase().includes(q) ||
        (r.brandName || '').toLowerCase().includes(q) ||
        (r.size || '').toLowerCase().includes(q) ||
        (r.mappedItemCode || '').toLowerCase().includes(q) ||
        (r.mappedItemName || '').toLowerCase().includes(q)
      );
    }

    return result;
  }, [scmList, filterCategory, filterSubcategory, filterStatus, filterSize, searchTerm]);

  // Statistics
  const stats = useMemo(() => {
    const total = scmList.length;
    const mapped = scmList.filter(s => s.mappedItemCode).length;
    const unmapped = total - mapped;
    const percentage = total > 0 ? Math.round((mapped / total) * 100) : 0;
    return { total, mapped, unmapped, percentage };
  }, [scmList]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['Sr No', 'Local Item Code (SCM Code)', 'Brand Name', 'Size', 'Category', 'Subcategory', 'In Case', 'Mapped Busy Item Code', 'Mapped Busy Item Name', 'Status'];
    const rows = filteredRecords.map((r, i) => [
      i + 1,
      `"${r.scmCode}"`,
      `"${r.brandName}"`,
      `"${r.size}"`,
      `"${r.category}"`,
      `"${r.subcategory || ''}"`,
      r.inCase,
      `"${r.mappedItemCode || ''}"`,
      `"${r.mappedItemName || ''}"`,
      r.mappedItemCode ? 'MAPPED' : 'UNMAPPED'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `State_Excise_SCM_Code_Mapping_${companyKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('SCM Code Mappings exported to CSV!');
  };

  return (
    <div className="scm-mapping-workspace" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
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
              background: 'var(--badge-amber-bg)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.35rem',
              color: 'var(--badge-amber-text)'
            }}>
              🏛️
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  State Excise SCM Code Mapping Master
                </h3>
                <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                  BEER SCM PORTAL
                </span>
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  <Database size={11} /> {dbStatus} {lastSaved && `(${lastSaved})`}
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Official State Excise Supply Chain Management (SCM) item codes mapped to Busy ERP items for automated TP inward matching & sales reconciliation.
              </p>
            </div>
          </div>

          {/* Global Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {highConfidenceSuggestions.length > 0 && (
              <button
                onClick={handleAcceptAllSuggestions}
                className="btn btn-warning btn-sm"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontWeight: 700
                }}
                title={`Accept all ${highConfidenceSuggestions.length} smart suggested matches with 1-click`}
              >
                <Sparkles size={14} />
                Accept All Suggestions ({highConfidenceSuggestions.length})
              </button>
            )}

            <button
              onClick={handleAutoMap}
              disabled={autoMapping || busyItems.length === 0}
              className="btn btn-primary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontWeight: 700
              }}
              title="Automatically match SCM codes with Busy items by brand and size"
            >
              <Wand2 size={14} className={autoMapping ? 'animate-spin' : ''} />
              {autoMapping ? 'Matching...' : 'Auto-Match with Busy'}
            </button>

            <button
              onClick={() => setShowAddModal(true)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Plus size={14} /> Add SCM Code
            </button>

            <button
              onClick={loadBusyItems}
              disabled={loadingBusyItems}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              title="Refresh Busy ERP items list"
            >
              <RefreshCw size={14} className={loadingBusyItems ? 'animate-spin' : ''} />
              {loadingBusyItems ? 'Loading...' : `Busy Items (${busyItems.length})`}
            </button>

            <button
              onClick={handleExportCSV}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Download size={14} /> Export CSV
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

      {/* ── USB / Bluetooth Barcode Scanner Fast Mapping Bar ── */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1.5px solid #3b82f6',
        borderRadius: '0.85rem',
        padding: '0.75rem 1.25rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        boxShadow: '0 2px 8px rgba(59, 130, 246, 0.08)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div style={{
            width: 32,
            height: 32,
            borderRadius: '6px',
            background: 'rgba(59, 130, 246, 0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#3b82f6'
          }}>
            <Scan size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
              ⚡ USB / Bluetooth Barcode Scanner Fast-Link
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
              Scan bottle barcode (EAN-13 / UPC / Item Code) with handheld scanner to immediately map
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1', maxWidth: 420 }}>
          <input
            ref={barcodeInputRef}
            type="text"
            placeholder="Scan bottle barcode & press Enter..."
            value={barcodeQuery}
            onChange={(e) => setBarcodeInput(e.target.value)}
            onKeyDown={handleBarcodeScan}
            style={{
              width: '100%',
              padding: '0.45rem 0.75rem',
              borderRadius: '6px',
              border: '1.5px solid #3b82f6',
              background: 'var(--bg-primary)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 700,
              outline: 'none',
              fontFamily: 'monospace'
            }}
          />
          {barcodeQuery && (
            <button
              onClick={() => handleBarcodeScan({ key: 'Enter', preventDefault: () => {} })}
              className="btn btn-primary btn-sm"
              style={{ fontSize: '0.75rem', padding: '0.45rem 0.75rem', fontWeight: 800 }}
            >
              Match
            </button>
          )}
        </div>
      </div>

      {/* ── Unmapped Fast-Mover Alert Banner ── */}
      {unmappedFastMovers.length > 0 && (
        <div style={{
          background: 'rgba(245, 158, 11, 0.08)',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          borderRadius: '0.85rem',
          padding: '0.75rem 1.15rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Zap size={18} color="#f59e0b" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#f59e0b' }}>
                ⚡ Unmapped High-Velocity Items Detected ({unmappedFastMovers.length} fast movers)
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                These Busy ERP items have stock or sales but are not yet linked to an excise SCM code:
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {unmappedFastMovers.map(item => (
              <button
                key={item.itemCode}
                type="button"
                onClick={() => setSearchTerm(item.name)}
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid #f59e0b',
                  color: '#b45309',
                  borderRadius: '999px',
                  padding: '0.2rem 0.65rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
                title={`Click to search & map ${item.name}`}
              >
                {item.name} ({item.openingStock || 0} pcs) ➔
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── KPI Stat Cards ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '0.9rem'
      }}>
        {/* KPI 1: Total SCM Master Items */}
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
              SCM Master Codes
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', fontSize: '0.75rem' }}>
              🏛️
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#f59e0b' }}>
            {stats.total} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Codes</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Official government excise items
          </span>
        </div>

        {/* KPI 2: Mapped Items */}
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
              Mapped to Busy ERP
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.75rem' }}>
              <CheckCircle2 size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#10b981' }}>
            {stats.mapped} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>({stats.percentage}%)</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Connected with active Busy inventory
          </span>
        </div>

        {/* KPI 3: Unmapped Pending */}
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
              Pending Mapping
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: stats.unmapped > 0 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)', color: stats.unmapped > 0 ? '#ef4444' : '#10b981', fontSize: '0.75rem' }}>
              <AlertCircle size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: stats.unmapped > 0 ? '#ef4444' : '#10b981' }}>
            {stats.unmapped} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Unmapped</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            {stats.unmapped === 0 ? 'All codes mapped!' : 'Use Auto-Match or select item below'}
          </span>
        </div>

        {/* KPI 4: Busy Items in Store */}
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
              Busy ERP Master Items
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', fontSize: '0.75rem' }}>
              <Package size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#3b82f6' }}>
            {busyItems.length} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Items</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Available in {establishmentName}
          </span>
        </div>
      </div>

      {/* ── Filters & Search Toolbar ── */}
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
        {/* Status Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          {[
            { id: 'ALL', label: `All Codes (${scmList.length})` },
            { id: 'MAPPED', label: `✅ Mapped (${stats.mapped})` },
            { id: 'UNMAPPED', label: `⚠️ Unmapped (${stats.unmapped})` }
          ].map(tab => {
            const isActive = filterStatus === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id)}
                style={{
                  padding: '0.4rem 0.8rem',
                  borderRadius: '6px',
                  border: isActive ? '1px solid #f59e0b' : '1px solid var(--border-subtle)',
                  background: isActive ? '#f59e0b' : 'var(--bg-tertiary)',
                  color: isActive ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: isActive ? 700 : 500,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search & Fast Filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {/* Size Filter Dropdown */}
          <select
            value={filterSize}
            onChange={(e) => setFilterSize(e.target.value)}
            style={{
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '6px',
              padding: '0.35rem 0.65rem',
              fontSize: '0.78rem',
              color: 'var(--text-primary)',
              outline: 'none'
            }}
          >
            <option value="ALL">All Pack Sizes</option>
            <option value="650">650 ML</option>
            <option value="500">500 ML (CAN / 12)</option>
            <option value="330">330 ML (Bottle & CAN)</option>
            <option value="250">250 ML (CAN)</option>
            <option value="1000">1000 ML (12)</option>
            <option value="1500">1500 ML (9)</option>
            <option value="Ltr">Draught Kegs (15L / 20L / 30L / 50L)</option>
          </select>

          {/* Search Input */}
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              placeholder="Search SCM code, brand, busy item..."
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
                width: '240px'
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

          <button
            onClick={handleResetDefaults}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', borderRadius: '6px' }}
            title="Reset master to default 56 Beer SCM Codes"
          >
            <RotateCcw size={12} /> Reset 56 Beer Codes
          </button>
        </div>
      </div>

      {/* ── SCM Code Mapping Table ── */}
      <div className="card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.85rem',
        overflow: 'hidden',
        boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.8rem',
            textAlign: 'left'
          }}>
            <thead>
              <tr style={{
                background: 'var(--bg-tertiary)',
                borderBottom: '2px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                fontSize: '0.74rem',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                <th style={{ padding: '0.75rem 0.85rem', width: '45px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '150px' }}>Local Item Code (SCM)</th>
                <th style={{ padding: '0.75rem 0.85rem' }}>Brand Name & Packaging Spec</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '130px', textAlign: 'center' }}>Size & Pack</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '100px', textAlign: 'center' }}>In Case</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '320px', background: 'rgba(245, 158, 11, 0.08)' }}>
                  🔗 Mapped Busy ERP Item
                </th>
                <th style={{ padding: '0.75rem 0.85rem', width: '110px', textAlign: 'center' }}>Status</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '80px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-tertiary)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                      <Package size={36} strokeWidth={1.5} color="var(--text-tertiary)" />
                      <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        No SCM Code records match your filters
                      </span>
                      <span style={{ fontSize: '0.78rem' }}>
                        Try clearing search terms or resetting filters.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((row, idx) => {
                  const isMapped = Boolean(row.mappedItemCode);
                  return (
                    <tr 
                      key={row.scmCode}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        background: isMapped ? 'transparent' : 'rgba(239, 68, 68, 0.02)',
                        transition: 'background 0.15s ease'
                      }}
                      className="hover-row"
                    >
                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                        {idx + 1}
                      </td>

                      {/* SCM Code Column with Copy Button */}
                      <td style={{ padding: '0.65rem 0.85rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            fontSize: '0.82rem',
                            background: 'rgba(245, 158, 11, 0.15)',
                            color: '#b45309',
                            border: '1px solid rgba(245, 158, 11, 0.3)',
                            padding: '0.2rem 0.45rem',
                            borderRadius: '5px',
                            letterSpacing: '0.5px'
                          }}>
                            {row.scmCode}
                          </span>
                          <button
                            onClick={() => handleCopyCode(row.scmCode)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--text-tertiary)',
                              cursor: 'pointer',
                              padding: '2px',
                              display: 'flex',
                              alignItems: 'center'
                            }}
                            title="Copy SCM Code"
                          >
                            <Copy size={12} />
                          </button>
                        </div>
                      </td>

                      {/* Brand Name */}
                      <td style={{ padding: '0.65rem 0.85rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <span style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                            {row.brandName}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              background: 'rgba(59, 130, 246, 0.1)',
                              color: '#3b82f6',
                              padding: '0.05rem 0.35rem',
                              borderRadius: '4px'
                            }}>
                              {row.category}
                            </span>
                            {row.subcategory && (
                              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                                • {row.subcategory}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Size */}
                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                        <span style={{
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          background: row.size.includes('CAN') ? 'rgba(139, 92, 246, 0.15)' : (row.size.includes('Ltr') ? 'rgba(236, 72, 153, 0.15)' : 'rgba(59, 130, 246, 0.12)'),
                          color: row.size.includes('CAN') ? '#8b5cf6' : (row.size.includes('Ltr') ? '#ec4899' : '#3b82f6'),
                          padding: '0.2rem 0.5rem',
                          borderRadius: '6px',
                          whiteSpace: 'nowrap'
                        }}>
                          {row.size}
                        </span>
                      </td>

                      {/* In Case */}
                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        <strong>{row.inCase}</strong> Pcs/Case
                      </td>

                      {/* Searchable Autocomplete Combobox + 1-Click Smart Matching Suggestion */}
                      <td style={{ padding: '0.65rem 0.85rem', background: 'rgba(245, 158, 11, 0.04)', minWidth: '320px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          {/* Searchable Autocomplete Combobox */}
                          <BusyItemCombobox
                            value={row.mappedItemCode || ''}
                            mappedItemName={row.mappedItemName || ''}
                            items={busyItems}
                            onChange={(newCode) => handleMapChange(row.scmCode, newCode)}
                            alreadyMappedMap={alreadyMappedMap}
                            currentScmCode={row.scmCode}
                          />

                          {/* 1-Click Smart Matching Suggestion Chip */}
                          {!isMapped && suggestionsMap.has(row.scmCode) && (
                            (() => {
                              const suggestion = suggestionsMap.get(row.scmCode);
                              if (!suggestion) return null;
                              return (
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.4rem',
                                  padding: '0.25rem 0.5rem',
                                  borderRadius: '6px',
                                  background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(217, 119, 6, 0.05) 100%)',
                                  border: '1px dashed rgba(245, 158, 11, 0.45)'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
                                    <Sparkles size={12} color="#f59e0b" style={{ flexShrink: 0 }} />
                                    <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                      Suggested:
                                    </span>
                                    <span 
                                      style={{
                                        fontSize: '0.72rem',
                                        fontWeight: 700,
                                        color: '#b45309',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap'
                                      }}
                                      title={suggestion.item.name}
                                    >
                                      {suggestion.item.name}
                                    </span>
                                    <span style={{
                                      fontSize: '0.64rem',
                                      fontWeight: 800,
                                      background: suggestion.percentage >= 80 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.2)',
                                      color: suggestion.percentage >= 80 ? '#10b981' : '#b45309',
                                      padding: '0.05rem 0.3rem',
                                      borderRadius: '4px',
                                      flexShrink: 0
                                    }}>
                                      {suggestion.percentage}% Match
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleMapChange(row.scmCode, suggestion.item.itemCode)}
                                    style={{
                                      padding: '0.2rem 0.55rem',
                                      borderRadius: '5px',
                                      background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                                      color: '#ffffff',
                                      border: 'none',
                                      fontSize: '0.68rem',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.25rem',
                                      flexShrink: 0,
                                      boxShadow: '0 1px 4px rgba(245, 158, 11, 0.3)'
                                    }}
                                    title={`Click to accept match: ${suggestion.item.name} [${suggestion.item.itemCode}]`}
                                  >
                                    <Check size={11} strokeWidth={3} /> Accept
                                  </button>
                                </div>
                              );
                            })()
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                        {isMapped ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            background: 'rgba(16, 185, 129, 0.15)',
                            color: '#10b981',
                            padding: '0.15rem 0.45rem',
                            borderRadius: '999px',
                            border: '1px solid rgba(16, 185, 129, 0.3)'
                          }}>
                            <Check size={11} strokeWidth={3} /> MAPPED
                          </span>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            background: 'rgba(239, 68, 68, 0.12)',
                            color: '#ef4444',
                            padding: '0.15rem 0.45rem',
                            borderRadius: '999px',
                            border: '1px solid rgba(239, 68, 68, 0.3)'
                          }}>
                            UNMAPPED
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                          <button
                            onClick={() => setEditingItem({
                              originalCode: row.scmCode,
                              scmCode: row.scmCode,
                              brandName: row.brandName,
                              size: row.size,
                              category: row.category,
                              subcategory: row.subcategory || 'Fermented Beer',
                              inCase: row.inCase
                            })}
                            style={{
                              background: 'var(--bg-tertiary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '4px',
                              padding: '3px 6px',
                              cursor: 'pointer',
                              color: 'var(--text-secondary)'
                            }}
                            title="Edit SCM Code details"
                          >
                            <Edit3 size={12} />
                          </button>

                          <button
                            onClick={() => handleDeleteScm(row.scmCode)}
                            style={{
                              background: 'var(--bg-tertiary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '4px',
                              padding: '3px 6px',
                              cursor: 'pointer',
                              color: '#ef4444'
                            }}
                            title="Delete SCM Code"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Add SCM Code Modal ── */}
      {showAddModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-primary)',
            border: '1.5px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: '520px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            <div style={{
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.05) 100%)',
              borderBottom: '1px solid var(--border-subtle)',
              padding: '1.1rem 1.4rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ fontSize: '1.3rem' }}>🏛️</span>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  Add State Excise SCM Code
                </h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddScm} style={{ padding: '1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                  Local Item Code / SCM Code *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SCMBR0099999"
                  value={newScmForm.scmCode}
                  onChange={(e) => setNewScmForm({ ...newScmForm, scmCode: e.target.value.toUpperCase() })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    fontFamily: 'monospace'
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                  Brand Name & Specification *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Budweiser Magnum Super Premium Beer ."
                  value={newScmForm.brandName}
                  onChange={(e) => setNewScmForm({ ...newScmForm, brandName: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Bottle Size / Packaging Spec
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 650 ML, 500 ML (CAN), 20 Ltr"
                    value={newScmForm.size}
                    onChange={(e) => setNewScmForm({ ...newScmForm, size: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem'
                    }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Pcs Per Case (inCase)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newScmForm.inCase}
                    onChange={(e) => setNewScmForm({ ...newScmForm, inCase: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      fontWeight: 700
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Category
                  </label>
                  <select
                    value={newScmForm.category}
                    onChange={(e) => setNewScmForm({ ...newScmForm, category: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem'
                    }}
                  >
                    <option value="Beer">Beer</option>
                    <option value="Country Liquor (C.L.)">Country Liquor (C.L.)</option>
                    <option value="IMFL (Foreign Liquor)">IMFL (Foreign Liquor)</option>
                    <option value="Wine">Wine</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Subcategory
                  </label>
                  <input
                    type="text"
                    value={newScmForm.subcategory}
                    onChange={(e) => setNewScmForm({ ...newScmForm, subcategory: e.target.value })}
                    placeholder="e.g. Fermented Beer, Mild Beer"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn btn-secondary btn-sm"
                  style={{ borderRadius: '6px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ background: '#f59e0b', border: 'none', color: '#fff', fontWeight: 700, borderRadius: '6px' }}
                >
                  Add SCM Code
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Edit SCM Code Modal ── */}
      {editingItem && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-primary)',
            border: '1.5px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: '520px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            <div style={{
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(37, 99, 235, 0.05) 100%)',
              borderBottom: '1px solid var(--border-subtle)',
              padding: '1.1rem 1.4rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Edit3 size={18} color="#3b82f6" />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  Edit SCM Code Details
                </h3>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: '1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                  SCM Code *
                </label>
                <input
                  type="text"
                  required
                  value={editingItem.scmCode}
                  onChange={(e) => setEditingItem({ ...editingItem, scmCode: e.target.value.toUpperCase() })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    fontFamily: 'monospace'
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                  Brand Name & Specification *
                </label>
                <input
                  type="text"
                  required
                  value={editingItem.brandName}
                  onChange={(e) => setEditingItem({ ...editingItem, brandName: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Bottle Size / Spec
                  </label>
                  <input
                    type="text"
                    required
                    value={editingItem.size}
                    onChange={(e) => setEditingItem({ ...editingItem, size: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem'
                    }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Pcs Per Case (inCase)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editingItem.inCase}
                    onChange={(e) => setEditingItem({ ...editingItem, inCase: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      fontWeight: 700
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="btn btn-secondary btn-sm"
                  style={{ borderRadius: '6px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ borderRadius: '6px' }}
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

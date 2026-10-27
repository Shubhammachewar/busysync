/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  ClipboardPaste, FileText, CheckCircle2, AlertCircle, X,
  Printer, Copy, Package, Calendar, Hash, Building2,
  Tag, Edit3, Check, Info, Layers,
  ArrowRight, Sparkles, RotateCcw, Send,
  FileSpreadsheet, Search, ShieldCheck, ChevronDown,
  BookmarkCheck, Zap, AlertTriangle, UserCheck, Trash2, Truck,
  Percent, Calculator, Plus, Minus, ArrowDownRight, ArrowUpRight
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import {
  loadLiquorScmCodes,
  saveLiquorScmCodes,
  fetchLiquorSettingsFromDb
} from '../liquorCategories';

/* ── Standard BUSY Purchase Tax Types (NILL RATED as Default for Excise Liquor) ─ */
const DEFAULT_PURCHASE_TYPES = [
  { code: 1402, name: 'NILL RATED',     desc: '0% Nil Rated Excise Liquor (Default)' },
  { code: 1242, name: 'Local-Nil Rated',desc: 'Local Nil Rated Inward' },
  { code: 1301, name: 'L/GST-ItemWise', desc: 'Local GST Item-Wise Rate' },
  { code: 1302, name: 'L/GST-Exempt',   desc: 'Liquor / Exempted 0% Tax' },
  { code: 1303, name: 'L/GST-TaxIncl.', desc: 'Tax Inclusive Purchase' },
  { code: 1304, name: 'L/GST-MultiRate',desc: 'Multi-Rate GST Inward' },
  { code: 1305, name: 'L/GST-18%',      desc: 'Local GST 18%' },
  { code: 1306, name: 'Composition',    desc: 'Composition Supplier Inward' },
  { code: 1307, name: 'Local Tax Paid', desc: 'Tax Paid Inward Purchase' },
  { code: 1308, name: 'I/GST-ItemWise', desc: 'Interstate GST Item-Wise' },
  { code: 1309, name: 'I/GST-Exempt',   desc: 'Interstate Exempted Inward' },
];

/* ── Date Helpers ─────────────────────────────────────────────────────────── */
function getTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function parseExciseDateToIso(dateStr) {
  if (!dateStr) return getTodayIso();
  const months = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12 };
  const s = String(dateStr).trim();
  const mdy = s.match(/(\d{1,2})[-/]([A-Za-z]{3,})[-/](\d{4})/);
  if (mdy) {
    const mon = months[mdy[2].toLowerCase().slice(0,3)];
    if (mon) return `${mdy[3]}-${String(mon).padStart(2,'0')}-${String(mdy[1]).padStart(2,'0')}`;
  }
  const dmy = s.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) return `${dmy[3]}-${String(dmy[2]).padStart(2,'0')}-${String(dmy[1]).padStart(2,'0')}`;
  return getTodayIso();
}

function formatDisplayDate(isoStr) {
  if (!isoStr) return '—';
  try { return new Date(isoStr).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }); }
  catch { return isoStr; }
}

function extractScmCode(text) {
  const m = String(text).match(/SCM\s*Code\s*[:=]?\s*(SCM\w+)/i);
  return m ? m[1].toUpperCase() : '';
}

function cleanItemName(raw) {
  return String(raw)
    .replace(/SCM\s*Code\s*[:=]?\s*\S+/gi, '')
    .replace(/\.\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ── Searchable Combobox for BUSY Party Selection (Received From) ────────── */
function BusyPartySelectCombobox({
  value,
  partyCode,
  parties = [],
  onChange,
  rawExciseParty = '',
  receivedFrom = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState('CREDITORS'); // 'CREDITORS' | 'ALL'
  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, width: 380 });

  const updatePosition = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const popoverWidth = Math.max(rect.width, 380);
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
    }, 40);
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
      const pop = document.getElementById('busy-party-popover');
      if (pop && pop.contains(e.target)) return;
      handleClose();
    };
    const handleScrollOrResize = () => updatePosition();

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
  }, [isOpen, handleClose, updatePosition]);

  const filteredParties = useMemo(() => {
    let list = parties;
    if (filterMode === 'CREDITORS') {
      const creds = list.filter(p => {
        const grp = (p.parentGrp || '').toLowerCase();
        return grp.includes('creditor') || grp.includes('supplier') || grp.includes('vendor');
      });
      if (creds.length > 0) list = creds;
    }
    if (!query.trim()) return list.slice(0, 45);
    const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return list.filter(p => {
      const text = `${p.name || ''} ${p.masterCode || ''} ${p.parentGrp || ''} ${p.mobileNo || ''} ${p.address || ''}`.toLowerCase();
      return tokens.every(t => text.includes(t));
    }).slice(0, 50);
  }, [parties, query, filterMode]);

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {/* Trigger Button */}
      <div ref={triggerRef} style={{ width: '100%' }}>
        <button
          type="button"
          onClick={handleOpen}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            padding: '0.55rem 0.85rem',
            borderRadius: 'var(--radius-md)',
            border: value ? '1px solid var(--accent-success)' : '1px dashed var(--accent-warning)',
            background: value ? 'var(--badge-green-bg)' : 'var(--badge-amber-bg)',
            color: 'var(--text-primary)',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer',
            textAlign: 'left',
            boxSizing: 'border-box',
            transition: 'border-color var(--transition-fast), background var(--transition-fast)'
          }}
          title={value ? `Selected BUSY Party: ${value}` : 'Choose Party / Supplier from BUSY ERP'}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, overflow: 'hidden' }}>
            <Building2 size={16} color={value ? 'var(--accent-success)' : 'var(--accent-warning)'} style={{ flexShrink: 0 }} />
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ color: value ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: value ? 700 : 500 }}>
                {value || 'Click to Choose Party from BUSY...'}
              </span>
              {partyCode && (
                <span style={{ marginLeft: '0.45rem', fontSize: '0.72rem', color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                  (Code: {partyCode})
                </span>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
            {value ? (
              <span className="badge badge-green" style={{ fontSize: '0.66rem' }}>
                ✓ Linked
              </span>
            ) : (
              <span className="badge badge-amber" style={{ fontSize: '0.66rem' }}>
                Choose
              </span>
            )}
            <ChevronDown size={14} style={{ opacity: 0.6 }} />
          </div>
        </button>
      </div>

      {/* Popover Portal */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          id="busy-party-popover"
          style={{
            position: 'fixed',
            top: menuPosition.top,
            left: menuPosition.left,
            width: menuPosition.width,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-lg)',
            zIndex: 999999,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}
        >
          {/* Search Header */}
          <div style={{ padding: '0.75rem 0.85rem', borderBottom: '1px solid var(--border-subtle)', background: 'var(--glass-bg-subtle)' }}>
            <div style={{ position: 'relative', marginBottom: '0.5rem' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                ref={inputRef}
                type="text"
                placeholder="Search party by name, code, station, mobile..."
                value={query}
                onChange={e => setQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 0.65rem 0.45rem 2rem',
                  fontSize: '0.8rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  className={filterMode === 'CREDITORS' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  onClick={() => setFilterMode('CREDITORS')}
                  style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}
                >
                  Creditors / Suppliers
                </button>
                <button
                  type="button"
                  className={filterMode === 'ALL' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  onClick={() => setFilterMode('ALL')}
                  style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}
                >
                  All Accounts ({parties.length})
                </button>
              </div>

              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                {filteredParties.length} matches
              </span>
            </div>
          </div>

          {/* Quick Option to use Raw Excise Party */}
          {rawExciseParty && (
            <div
              onClick={() => {
                onChange({ name: rawExciseParty, masterCode: '' });
                handleClose();
              }}
              style={{
                padding: '0.5rem 0.85rem',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--badge-amber-bg)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                Use Excise Party Name: <strong>{rawExciseParty}</strong>
                {receivedFrom && <span style={{ color: 'var(--text-tertiary)', marginLeft: '0.35rem' }}>({receivedFrom})</span>}
              </div>
              <span className="badge badge-amber" style={{ fontSize: '0.65rem' }}>As Text</span>
            </div>
          )}

          {/* Accounts List */}
          <div style={{ maxHeight: 240, overflowY: 'auto' }}>
            {filteredParties.length === 0 ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                No BUSY accounts found matching &quot;{query}&quot;
              </div>
            ) : (
              filteredParties.map(p => {
                const isSelected = String(p.masterCode) === String(partyCode) || p.name === value;
                return (
                  <div
                    key={p.masterCode || p.id || p.name}
                    onClick={() => {
                      onChange(p);
                      handleClose();
                    }}
                    style={{
                      padding: '0.55rem 0.85rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      cursor: 'pointer',
                      borderBottom: '1px solid var(--border-subtle)',
                      background: isSelected ? 'var(--badge-green-bg)' : 'transparent',
                      transition: 'background var(--transition-fast)'
                    }}
                    onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--glass-bg-hover)'; }}
                    onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.name}
                      </div>
                      <div style={{ display: 'flex', gap: '0.6rem', fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                        <span>{p.parentGrp || 'Account'}</span>
                        {p.masterCode && <span>Code: {p.masterCode}</span>}
                        {p.mobileNo && <span>Ph: {p.mobileNo}</span>}
                        {p.address && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140 }}>{p.address}</span>}
                      </div>
                    </div>
                    {isSelected && (
                      <span className="badge badge-green" style={{ fontSize: '0.66rem', flexShrink: 0 }}>
                        Selected
                      </span>
                    )}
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

/* ── Searchable Combobox for BUSY Item Selection (Dropdown) ──────────────── */
function BusyItemSelectCombobox({
  value,
  itemCode,
  items = [],
  onChange,
  onSaveScmMapping,
  scmCode,
  matchType = 'NONE'
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, width: 340 });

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
      const popoverHeight = 280;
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
    }, 40);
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
      const pop = document.getElementById(`busy-combobox-${scmCode || 'row'}`);
      if (pop && pop.contains(e.target)) return;
      handleClose();
    };
    const handleScrollOrResize = () => updatePosition();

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
  }, [isOpen, scmCode, handleClose, updatePosition]);

  const filteredItems = useMemo(() => {
    if (!query.trim()) return items.slice(0, 50);
    const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return items.filter(it => {
      const text = `${it.name || ''} ${it.itemCode || ''} ${it.parentGrp || ''}`.toLowerCase();
      return tokens.every(t => text.includes(t));
    }).slice(0, 60);
  }, [items, query]);

  const displayName = value || (itemCode ? `Item #${itemCode}` : '');

  return (
    <div style={{ position: 'relative', width: '100%', minWidth: 200 }}>
      {/* Trigger */}
      <div ref={triggerRef} style={{ width: '100%' }}>
        <button
          type="button"
          onClick={handleOpen}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.45rem',
            padding: '0.4rem 0.65rem',
            borderRadius: 'var(--radius-md)',
            border: displayName
              ? matchType === 'SCM'
                ? '1px solid var(--accent-success)'
                : '1px solid var(--accent-primary)'
              : '1px dashed var(--accent-warning)',
            background: displayName
              ? matchType === 'SCM'
                ? 'var(--badge-green-bg)'
                : 'var(--badge-blue-bg)'
              : 'var(--badge-amber-bg)',
            color: displayName ? 'var(--text-primary)' : 'var(--text-tertiary)',
            fontSize: '0.8rem',
            fontWeight: 600,
            cursor: 'pointer',
            textAlign: 'left',
            boxSizing: 'border-box',
            transition: 'border-color var(--transition-fast), background var(--transition-fast)'
          }}
          title={displayName ? `Selected BUSY Item: ${displayName}` : 'Click to select BUSY ERP item'}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, overflow: 'hidden' }}>
            {matchType === 'SCM' ? (
              <CheckCircle2 size={14} color="var(--accent-success)" style={{ flexShrink: 0 }} />
            ) : displayName ? (
              <Package size={14} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
            ) : (
              <AlertTriangle size={14} color="var(--accent-warning)" style={{ flexShrink: 0 }} />
            )}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: displayName ? 700 : 500 }}>
              {displayName || 'Select BUSY item...'}
            </span>
          </div>
          <ChevronDown size={12} style={{ flexShrink: 0, opacity: 0.6 }} />
        </button>
      </div>

      {/* Popover Portal */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          id={`busy-combobox-${scmCode || 'row'}`}
          style={{
            position: 'fixed',
            top: menuPosition.top,
            left: menuPosition.left,
            width: menuPosition.width,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-lg)',
            zIndex: 999999,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}
        >
          {/* Search Input Header */}
          <div style={{ padding: '0.65rem 0.75rem', borderBottom: '1px solid var(--border-subtle)', background: 'var(--glass-bg-subtle)' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                ref={inputRef}
                type="text"
                placeholder="Search BUSY items by name or code..."
                value={query}
                onChange={e => setQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.4rem 0.65rem 0.4rem 2rem',
                  fontSize: '0.8rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.4rem', padding: '0 0.2rem' }}>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                {filteredItems.length} match{filteredItems.length !== 1 ? 'es' : ''} (from {items.length} BUSY items)
              </span>
              {scmCode && (
                <span className="badge badge-purple" style={{ fontSize: '0.65rem', fontFamily: 'monospace' }}>
                  SCM: {scmCode}
                </span>
              )}
            </div>
          </div>

          {/* List */}
          <div style={{ maxHeight: 240, overflowY: 'auto' }}>
            {filteredItems.length === 0 ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                No BUSY items found matching &quot;{query}&quot;
              </div>
            ) : (
              filteredItems.map(item => {
                const isSelected = String(item.itemCode) === String(itemCode) || item.name === value;
                return (
                  <div
                    key={item.itemCode || item.name}
                    onClick={() => {
                      onChange(item);
                      handleClose();
                    }}
                    style={{
                      padding: '0.55rem 0.8rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      cursor: 'pointer',
                      borderBottom: '1px solid var(--border-subtle)',
                      background: isSelected ? 'var(--badge-green-bg)' : 'transparent',
                      transition: 'background var(--transition-fast)'
                    }}
                    onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--glass-bg-hover)'; }}
                    onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.name}
                      </div>
                      <div style={{ display: 'flex', gap: '0.6rem', fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                        {item.parentGrp && <span>{item.parentGrp}</span>}
                        {item.purchasePrice ? <span>Pur: ₹{item.purchasePrice}</span> : null}
                      </div>
                    </div>
                    {isSelected && (
                      <span className="badge badge-green" style={{ fontSize: '0.66rem', flexShrink: 0 }}>
                        Selected
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer with SCM link action */}
          {scmCode && displayName && onSaveScmMapping && (
            <div style={{ padding: '0.55rem 0.85rem', background: 'var(--badge-purple-bg)', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--badge-purple-text)', fontWeight: 600 }}>
                Remember SCM ↔ Item link:
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  onSaveScmMapping(scmCode, itemCode, value);
                  handleClose();
                }}
                style={{ fontSize: '0.72rem', padding: '0.25rem 0.6rem' }}
              >
                Save for Future TPs
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}

/* ── Excise TP Parser ─────────────────────────────────────────────────────── */
function parseExcisePastedText(rawText) {
  // 1. Separate Header text and Items Table text
  let headerText = rawText;
  let tableText = '';

  const tableStartPatterns = [
    /SCM\s*Code\s*Display/i,
    /SrNo[\s\t]+ItemName/i,
    /Sr\.?\s*No[\s\t]+Item/i
  ];

  let splitIdx = -1;
  for (const pat of tableStartPatterns) {
    const match = rawText.search(pat);
    if (match !== -1) {
      splitIdx = match;
      break;
    }
  }

  if (splitIdx !== -1) {
    headerText = rawText.slice(0, splitIdx);
    tableText = rawText.slice(splitIdx);
  } else {
    // If no explicit table header, find first line that looks like: 1 \t SANTRA ...
    const firstRowMatch = rawText.search(/\n\s*1\s+[\s\S]+?SCM/i);
    if (firstRowMatch !== -1) {
      headerText = rawText.slice(0, firstRowMatch);
      tableText = rawText.slice(firstRowMatch);
    }
  }

  const headerLines = headerText.split('\n').map(l => l.trim()).filter(Boolean);
  const fullHeaderText = headerLines.join(' ');

  const header = {
    receivedDate: '',
    tpNoAuto: '',
    tpNoManual: '',
    tpDate: '',
    receivedFrom: '',
    district: '',
    party: '',
    partyCode: '',
    validity: '',
    validityVerified: true
  };

  // Helper to extract field value either on same line or next line
  const extractFieldValue = (labelRegex, fallbackRegex) => {
    if (fallbackRegex) {
      const m = fullHeaderText.match(fallbackRegex);
      if (m && m[1] && !/submit/i.test(m[1])) return m[1].trim();
    }
    for (let i = 0; i < headerLines.length; i++) {
      const line = headerLines[i];
      if (labelRegex.test(line)) {
        const afterColon = line.replace(labelRegex, '').replace(/submit/i, '').trim();
        if (afterColon) return afterColon;
        if (i + 1 < headerLines.length && !headerLines[i + 1].includes(':')) {
          return headerLines[i + 1].replace(/submit/i, '').trim();
        }
      }
    }
    return '';
  };

  // 1. Received Date (Voucher Date in BUSY)
  const rdRaw = extractFieldValue(/Received\s*Date\s*:/i, /Received\s*Date\s*[:\t]*\s*([\d]{1,2}[-/][A-Za-z\d]{2,}[-/][\d]{4})/i);
  header.receivedDate = parseExciseDateToIso(rdRaw);

  // 2. Auto T. P. No
  header.tpNoAuto = extractFieldValue(/Auto\s*T\.?\s*P\.?\s*No\.?\s*:/i, /Auto\s*T\.?\s*P\.?\s*No\.?\s*[:\t]*\s*([A-Za-z0-9/-]+)/i);

  // 3. T. P. No(Manual) -> maps directly to BUSY Optional Field 1
  header.tpNoManual = extractFieldValue(/T\.?\s*P\.?\s*No\.?\s*\(\s*Manual\s*\)\s*:/i, /T\.?\s*P\.?\s*No\.?\s*\(\s*Manual\s*\)\s*[:\t]*\s*([A-Za-z0-9/-]+)/i);
  if (!header.tpNoManual) {
    header.tpNoManual = extractFieldValue(/Manual\s*T\.?\s*P\.?\s*No\.?\s*:/i, /Manual\s*T\.?\s*P\.?\s*No\.?\s*[:\t]*\s*([A-Za-z0-9/-]+)/i);
  }

  // 4. T.P. Date
  const tpdRaw = extractFieldValue(/T\.?\s*P\.?\s*Date\s*:/i, /T\.?\s*P\.?\s*Date\s*[:\t]*\s*([\d]{1,2}[-/][A-Za-z\d]{2,}[-/][\d]{4})/i);
  header.tpDate = parseExciseDateToIso(tpdRaw);

  // 5. Received From (e.g. Civilian)
  header.receivedFrom = extractFieldValue(/Received\s*From\s*:/i, /Received\s*From\s*[:\t]*\s*([A-Za-z0-9 ]+?)(?:\s{2,}|District|Party|Validity|T\.?P|Submit|$)/i);

  // 6. District (e.g. Bhandara)
  header.district = extractFieldValue(/District\s*:/i, /District\s*[:\t]*\s*([A-Za-z0-9 ]+?)(?:\s{2,}|Party|Validity|T\.?P|Received|Submit|$)/i);

  // 7. Party (e.g. LAKXMI AGENCY-725)
  header.party = extractFieldValue(/Party\s*:/i, /Party\s*[:\t]*\s*([A-Za-z0-9 &./-]+?)(?:\s{2,}|Validity|District|Submit|$)/i);

  // 8. Validity (e.g. 14-Oct-2026)
  const valRaw = extractFieldValue(/Validity\s*:/i, /Validity\s*[:\t]*\s*([\d]{1,2}[-/][A-Za-z\d]{2,}[-/][\d]{4})/i);
  header.validity = parseExciseDateToIso(valRaw);

  // Fallback defaults if not found
  if (!header.receivedDate) header.receivedDate = getTodayIso();
  if (!header.tpDate) header.tpDate = header.receivedDate;
  if (!header.receivedFrom) header.receivedFrom = 'Civilian';
  if (!header.district) header.district = 'Bhandara';

  // Validity check: is validity date >= receivedDate?
  if (header.validity && header.receivedDate) {
    header.validityVerified = new Date(header.validity) >= new Date(header.receivedDate);
  } else {
    header.validityVerified = true;
  }

  // Parse Items from tableText ONLY
  const items = [];
  const targetText = tableText || rawText;
  const numRe = /^\d+(?:\.\d+)?$/;

  // Header column detection for tab-separated portal tables
  let headerBatchColIdx = -1;
  let headerMfgColIdx = -1;
  let headerTotBottColIdx = -1;

  const headerLinesCheck = targetText.split('\n');
  for (const line of headerLinesCheck) {
    if (/Batch\s*No/i.test(line) && /Mfg/i.test(line)) {
      const cols = line.split('\t').map(c => c.trim().toLowerCase());
      headerBatchColIdx = cols.findIndex(c => c.includes('batch') && !c.includes('auto'));
      headerMfgColIdx = cols.findIndex(c => c.includes('mfg'));
      headerTotBottColIdx = cols.findIndex(c => c.includes('tot') && c.includes('bott'));
      break;
    }
  }

  // Split targetText by row delimiter: a newline followed by row number (1-4 digits) and either tab or space
  const rawRows = targetText.split(/\n(?=\s*\d{1,4}(?:[\t\s]+[A-Za-z]))/);

  for (const rawRow of rawRows) {
    const trimmed = rawRow.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(\d{1,4})[\t\s]+([\s\S]+)$/);
    if (!match) continue;

    const srNo = parseInt(match[1], 10);
    const rawContent = match[2];
    const rowContent = rawContent.replace(/\s+/g, ' ').trim();
    if (/ItemName|SrNo|SCM Code Display/i.test(rowContent)) continue;
    if (rowContent.includes('T.P.Date') || rowContent.includes('Received From') || rowContent.includes('District')) continue;

    const scmCode = extractScmCode(rowContent);
    const sizePat = /(\d+(?:\.\d+)?\s*ML(?:\s*\(Pet\))?(?:-\d+)?|\d+\s*LTR)/i;
    const sizeIdx = rowContent.search(sizePat);
    let rawItemName = rowContent, size = '', rest = '';

    if (sizeIdx > 0) {
      rawItemName = rowContent.slice(0, sizeIdx).trim();
      const afterName = rowContent.slice(sizeIdx).trim();
      const sizeM = afterName.match(sizePat);
      size = sizeM ? sizeM[0] : '';
      rest = afterName.slice(size.length).trim();
    }

    const itemName = cleanItemName(rawItemName);
    if (!itemName || itemName.length < 2) continue;

    let batchNo = '', mfgMonth = '', totBott = 0;

    // 1. Try Tab splitting if the row has tabs and header was detected
    if (rawContent.includes('\t') && (headerBatchColIdx !== -1 || headerMfgColIdx !== -1)) {
      const oneLine = rawContent.replace(/\r?\n/g, ' ');
      const tabs = oneLine.split('\t').map(t => t.trim());
      if (headerBatchColIdx > 0 && tabs[headerBatchColIdx - 1]) batchNo = tabs[headerBatchColIdx - 1];
      if (headerMfgColIdx > 0 && tabs[headerMfgColIdx - 1]) mfgMonth = tabs[headerMfgColIdx - 1];
      if (headerTotBottColIdx > 0 && tabs[headerTotBottColIdx - 1]) totBott = parseFloat(tabs[headerTotBottColIdx - 1]) || 0;
    }

    // 2. Token fallback & regex matching
    const tokens = rest.split(/\s+/).filter(Boolean);
    const mfgRegex = /^(?:[A-Za-z]{3,9}[-\/]\d{2,4}|\d{1,2}[-\/]\d{2,4})$/i;
    const monthIdx = tokens.findIndex(t => mfgRegex.test(t));

    if (monthIdx !== -1) {
      if (!mfgMonth) mfgMonth = tokens[monthIdx];
      if (!batchNo) {
        if (monthIdx >= 2 && !/^\d+\.\d+$/.test(tokens[monthIdx - 2])) {
          batchNo = tokens[monthIdx - 2];
        } else if (monthIdx >= 1) {
          batchNo = tokens[monthIdx - 1];
        }
      }
    } else if (!batchNo && tokens.length >= 3) {
      batchNo = tokens[2];
      if (!mfgMonth) mfgMonth = tokens[4] || '';
    }

    // Tot. Bott. fallback: last numeric column in the row
    if (!totBott) {
      for (let i = tokens.length - 1; i >= 0; i--) {
        if (numRe.test(tokens[i])) {
          totBott = parseFloat(tokens[i]) || 0;
          break;
        }
      }
    }

    if (srNo && itemName) {
      items.push({
        id: srNo,
        srNo,
        itemName,
        scmCode,
        batchNo,
        mfgMonth,
        totBott: totBott || 1, // Quantity strictly from Tot. Bott.
        unit: 'PCS',           // Default unit always PCS
        busyItemName: '',
        itemCode: '',
        purchaseRate: 0,
        amount: 0,
        selected: true,
        matchType: 'UNMAPPED'
      });
    }
  }

  return { header, items };
}

/* ── Sample Excise Portal Data ────────────────────────────────────────────── */
const SAMPLE = `Received Date :	
13-Oct-2026
Submit 	 	Auto T. P. No:	
CL219774-131026/277
T. P. No(Manual):	
277
T.P.Date:	
13-Oct-2026
Received From :	
Civilian

District :	
Bhandara

Party :	
LAKXMI AGENCY-725

Validity :	
14-Oct-2026
SrNo	ItemName	Size	Qty (Cases)	Qty (Bottles)	Batch No	Auto Batch	Mfg. Month	MRP	B.L.	V/v (%)	Tot. Bott.
1	SANTRA .
SCM Code:SCMCL0012913	90 ML (Pet)-100	10.00	0	277	BTC20-050926/277	Sep-2026	40.00	90.00	42.8	1000
2	Somras Souaf No. 1 .
SCM Code:SCMCL0017673	180 ML	40.00	0	115	BTC21-091026/113	Oct-2026	80.00	345.60	42.8	1920
3	Premium Gold .
SCM Code:SCMCL0017679	90 ML (Pet)-100	20.00	0	116	BTC21-101026/114	Oct-2026	40.00	180.00	42.8	2000
4	Premium Gold .
SCM Code:SCMCL0017679	90 ML (Pet)-100	20.00	0	111	BTC21-011026/109	Oct-2026	40.00	180.00	42.8	2000`;

/* ── Main Component ───────────────────────────────────────────────────────── */
export default function ExcisePurchaseImport() {
  const { selectedCompany, companies, setSelectedCompany, token } = useAuth();

  // Explicit target company code for Excise Purchase module (defaults to COMP0002 for Liquor, or selectedCompany)
  const [targetCompanyCode, setTargetCompanyCode] = useState(() => {
    if (selectedCompany?.companyCode && selectedCompany.companyCode !== 'COMP0001') {
      return selectedCompany.companyCode;
    }
    return 'COMP0002';
  });

  const activeCompany = (companies || []).find(c => (c.companyCode || c.code) === targetCompanyCode) 
    || (selectedCompany && (selectedCompany.companyCode === targetCompanyCode ? selectedCompany : null))
    || { companyCode: targetCompanyCode, name: targetCompanyCode === 'COMP0002' ? 'G AND COUNTRY LIQUAR' : targetCompanyCode };

  const compCode = activeCompany?.companyCode || targetCompanyCode || 'COMP0002';
  const companyKey = activeCompany?.id || compCode;

  const handleCompanyChange = (newCode) => {
    setTargetCompanyCode(newCode);
    const found = companies?.find(c => (c.companyCode || c.code) === newCode);
    if (found && setSelectedCompany) {
      setSelectedCompany(found);
    }
    // Re-default to NILL RATED on company switch
    setTaxType('NILL RATED');
    toast.success(`Target BUSY Company set to: ${newCode} - ${found?.name || ''}`);
  };

  const pasteRef = useRef(null);
  const [rawPaste, setRawPaste] = useState('');
  const [parsed, setParsed] = useState(null);
  const [parseError, setParseError] = useState('');
  const [editingHeader, setEditingHeader] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [pushing, setPushing] = useState(false);
  const [pushedBill, setPushedBill] = useState(null);

  // ── Always Shown Tax Type (Purchase Type) - Default to NILL RATED ──
  const [taxType, setTaxType] = useState('NILL RATED');
  const [purchaseTypesList, setPurchaseTypesList] = useState(DEFAULT_PURCHASE_TYPES);

  // ── Bill Sundries State (Discount, TCS 2%, Round Off, Custom Sundries) ──
  const [busySundries, setBusySundries] = useState([]);
  const [discountMode, setDiscountMode] = useState('PERCENT'); // 'PERCENT' | 'AMOUNT'
  const [discountRate, setDiscountRate] = useState('');
  const [discountAmt, setDiscountAmt] = useState('');

  const [tcsMode, setTcsMode] = useState('PERCENT'); // 'PERCENT' | 'AMOUNT'
  const [tcsRate, setTcsRate] = useState('2'); // Default 2% Excise TCS under IT Sec 206C
  const [tcsAmt, setTcsAmt] = useState('');

  const [autoRoundOff, setAutoRoundOff] = useState(true);
  const [manualRoundOff, setManualRoundOff] = useState('');
  const [additionalSundries, setAdditionalSundries] = useState([]);
  const [selectedExtraSundry, setSelectedExtraSundry] = useState('');

  // ── BUSY ERP Accounts & SCM Masters ──
  const [busyAccounts, setBusyAccounts] = useState([]);
  const [selectedBusyParty, setSelectedBusyParty] = useState(null);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [scmList, setScmList] = useState([]);
  const [busyItems, setBusyItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // 1. Fetch Purchase Types from BUSY BDS & Set NILL RATED as Default
  useEffect(() => {
    let isMounted = true;
    const fetchPurchaseTypes = async () => {
      try {
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`/api/busy-web/purchase-types?companyCode=${encodeURIComponent(compCode)}`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && Array.isArray(data.purchaseTypes) && data.purchaseTypes.length > 0) {
            if (isMounted) {
              setPurchaseTypesList(data.purchaseTypes);
              // Find and auto-set NILL RATED
              const nilRated = data.purchaseTypes.find(p => p.name?.trim().toUpperCase() === 'NILL RATED')
                || data.purchaseTypes.find(p => p.name?.toUpperCase().includes('NIL RATED'))
                || data.purchaseTypes.find(p => p.name?.toUpperCase().includes('NILL'))
                || data.purchaseTypes.find(p => p.name?.toUpperCase().includes('NIL'));
              if (nilRated) {
                setTaxType(nilRated.name);
              }
            }
          }
        }
      } catch (_) {}
    };
    fetchPurchaseTypes();
    return () => { isMounted = false; };
  }, [compCode, token]);

  // 1.1 Fetch Bill Sundries from BUSY BDS
  useEffect(() => {
    let isMounted = true;
    const fetchSundries = async () => {
      try {
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`/api/busy-web/bill-sundries?companyCode=${encodeURIComponent(compCode)}`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && Array.isArray(data.billSundries)) {
            if (isMounted) setBusySundries(data.billSundries);
          }
        }
      } catch (_) {}
    };
    fetchSundries();
    return () => { isMounted = false; };
  }, [compCode, token]);

  // 2. Fetch BUSY Accounts (for Party / Supplier / Received From)
  useEffect(() => {
    let isMounted = true;
    setLoadingAccounts(true);
    const fetchAccounts = async () => {
      try {
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`/api/busy-web/accounts?limit=1500&companyCode=${encodeURIComponent(compCode)}`, { headers });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (data.accounts || []);
          if (isMounted && list.length > 0) {
            setBusyAccounts(list);
            setLoadingAccounts(false);
            return;
          }
        }
        // Fallback: /api/dashboards/parties
        const res2 = await fetch(`/api/dashboards/parties?companyId=${encodeURIComponent(companyKey)}`, { headers });
        if (res2.ok) {
          const data2 = await res2.json();
          if (isMounted && Array.isArray(data2)) {
            setBusyAccounts(data2.map(p => ({
              id: p.id,
              masterCode: p.masterCode || String(p.id),
              name: p.name,
              parentGrp: p.parentGrp || 'Sundry Creditors',
              mobileNo: p.mobileNo,
              address: p.address
            })));
          }
        }
      } catch (err) {
        console.warn('Error fetching Busy accounts:', err);
      } finally {
        if (isMounted) setLoadingAccounts(false);
      }
    };
    fetchAccounts();
    return () => { isMounted = false; };
  }, [compCode, companyKey, token]);

  // 3. Load SCM Codes from local cache & hydrate from DB
  useEffect(() => {
    const initial = loadLiquorScmCodes(companyKey);
    setScmList(initial && initial.length > 0 ? initial : []);

    let isMounted = true;
    fetchLiquorSettingsFromDb(companyKey).then((data) => {
      if (!isMounted || !data) return;
      if (data.scmCodes && Array.isArray(data.scmCodes) && data.scmCodes.length > 0) {
        setScmList(data.scmCodes);
      }
    });

    const handleScmUpdate = (e) => {
      if (e.detail?.scmCodes) setScmList(e.detail.scmCodes);
    };
    window.addEventListener('liquor_scm_codes_updated', handleScmUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('liquor_scm_codes_updated', handleScmUpdate);
    };
  }, [companyKey]);

  // 4. Fetch BUSY ERP items
  useEffect(() => {
    let isMounted = true;
    setLoadingItems(true);
    const fetchItems = async () => {
      try {
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`/api/busy-web/items?limit=2500&companyCode=${encodeURIComponent(compCode)}`, { headers });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (data.items || []);
          if (isMounted && list.length > 0) {
            setBusyItems(list);
            setLoadingItems(false);
            return;
          }
        }
        const res2 = await fetch(`/api/dashboards/items?companyId=${encodeURIComponent(companyKey)}`, { headers });
        if (res2.ok) {
          const data2 = await res2.json();
          if (isMounted && Array.isArray(data2)) {
            setBusyItems(data2);
          }
        }
      } catch (err) {
        console.warn('Error fetching Busy items for mapping:', err);
      } finally {
        if (isMounted) setLoadingItems(false);
      }
    };
    fetchItems();
    return () => { isMounted = false; };
  }, [compCode, companyKey, token]);

  // 5. Smart Matching Helper for SCM Code
  const matchItem = useCallback((scmCode, exciseName) => {
    if (scmCode && scmList.length > 0) {
      const cleanCode = scmCode.trim().toUpperCase();
      const mapped = scmList.find(s => s.scmCode && s.scmCode.trim().toUpperCase() === cleanCode && (s.mappedItemName || s.mappedItemCode));
      if (mapped) {
        const busyIt = busyItems.find(b => String(b.itemCode) === String(mapped.mappedItemCode) || (b.name && b.name.toUpperCase() === (mapped.mappedItemName || '').toUpperCase()));
        return {
          busyItemName: mapped.mappedItemName || busyIt?.name || '',
          itemCode: mapped.mappedItemCode || busyIt?.itemCode || '',
          purchaseRate: parseFloat(busyIt?.purchasePrice) || 0,
          matchType: 'SCM'
        };
      }
    }

    if (exciseName && busyItems.length > 0) {
      const cleanN = exciseName.trim().toUpperCase();
      const exact = busyItems.find(b => (b.name || '').trim().toUpperCase() === cleanN || (b.alias || '').trim().toUpperCase() === cleanN);
      if (exact) {
        return {
          busyItemName: exact.name,
          itemCode: exact.itemCode,
          purchaseRate: parseFloat(exact.purchasePrice) || 0,
          matchType: 'NAME'
        };
      }
      const tokens = cleanN.split(/\s+/).filter(t => t.length > 2);
      if (tokens.length > 0) {
        const partial = busyItems.find(b => {
          const bName = (b.name || '').toUpperCase();
          return tokens.every(t => bName.includes(t));
        });
        if (partial) {
          return {
            busyItemName: partial.name,
            itemCode: partial.itemCode,
            purchaseRate: parseFloat(partial.purchasePrice) || 0,
            matchType: 'NAME'
          };
        }
      }
    }

    return {
      busyItemName: '',
      itemCode: '',
      purchaseRate: 0,
      matchType: 'UNMAPPED'
    };
  }, [scmList, busyItems]);

  // 6. Match BUSY Party from Excise Header (Party / Received From)
  const matchParty = useCallback((partyName, receivedFrom) => {
    if (!busyAccounts || busyAccounts.length === 0) return null;
    const target = (partyName || '').trim().toUpperCase();
    if (!target) return null;

    // Exact match
    const exact = busyAccounts.find(a => (a.name || '').trim().toUpperCase() === target);
    if (exact) return exact;

    // Partial tokens match
    const tokens = target.split(/[\s-]+/).filter(t => t.length > 2 && !/AGENCY|PVT|LTD/i.test(t));
    if (tokens.length > 0) {
      const partial = busyAccounts.find(a => {
        const aName = (a.name || '').toUpperCase();
        return tokens.some(t => aName.includes(t));
      });
      if (partial) return partial;
    }

    // Try receivedFrom if provided
    if (receivedFrom && receivedFrom.length > 2) {
      const rfTarget = receivedFrom.trim().toUpperCase();
      const rfMatch = busyAccounts.find(a => (a.name || '').toUpperCase().includes(rfTarget));
      if (rfMatch) return rfMatch;
    }

    return null;
  }, [busyAccounts]);

  // Handle Parse Button
  const handleParse = useCallback(() => {
    if (!rawPaste.trim()) { toast.error('Paste the excise TP data first'); return; }
    try {
      const result = parseExcisePastedText(rawPaste);
      if (!result.items.length) {
        setParseError('No item rows detected. Please copy the full TP page from the excise portal including the item table.');
        setParsed(null);
        return;
      }

      // Auto-match items using SCM codes & busyItems
      const matchedItems = result.items.map(it => {
        const matched = matchItem(it.scmCode, it.itemName);
        const rate = matched.purchaseRate || 0;
        const qty = parseFloat(it.totBott) || 1;
        return {
          ...it,
          busyItemName: matched.busyItemName || '',
          itemCode: matched.itemCode || '',
          purchaseRate: rate,
          amount: rate * qty,
          matchType: matched.matchType
        };
      });

      // Auto-match BUSY Party
      const matchedParty = matchParty(result.header.party, result.header.receivedFrom);
      if (matchedParty) {
        setSelectedBusyParty(matchedParty);
        result.header.partyCode = matchedParty.masterCode;
        result.header.party = matchedParty.name;
      } else {
        setSelectedBusyParty(null);
      }

      const matchedCount = matchedItems.filter(i => i.busyItemName).length;
      setParsed({ ...result, items: matchedItems });
      setParseError('');
      setPushedBill(null);

      toast.success(
        `Parsed TP #${result.header.tpNoManual || result.header.tpNoAuto || 'N/A'}: ${result.items.length} items (${matchedCount} matched)${matchedParty ? ` | Party: ${matchedParty.name}` : ''}`,
        { icon: '📥' }
      );
    } catch (err) {
      setParseError('Parse failed: ' + (err?.message || 'Unknown error'));
      setParsed(null);
    }
  }, [rawPaste, matchItem, matchParty]);

  const handleReset = useCallback(() => {
    setRawPaste(''); setParsed(null); setParseError(''); setSearchQ(''); setEditingHeader(false); setPushedBill(null); setSelectedBusyParty(null);
  }, []);

  const handleLoadSample = useCallback(() => {
    setRawPaste(SAMPLE); setParsed(null); setParseError(''); setPushedBill(null);
    toast('Sample Excise TP loaded — click Parse TP Data to process', { icon: 'ℹ️' });
  }, []);

  const deleteItem = useCallback((id) => {
    setParsed(prev => {
      if (!prev) return prev;
      const remaining = prev.items.filter(it => it.id !== id);
      return {
        ...prev,
        items: remaining.map((it, idx) => ({ ...it, srNo: idx + 1 }))
      };
    });
    toast.success('Row removed');
  }, []);

  const updateItem = useCallback((id, field, value) =>
    setParsed(prev => ({
      ...prev,
      items: prev.items.map(it => {
        if (it.id !== id) return it;
        const u = { ...it, [field]: value };
        if (field === 'amount') {
          if (value === '') {
            u.amount = '';
            u.purchaseRate = '';
          } else {
            const amt = parseFloat(value);
            const qty = parseFloat(u.totBott) || 0;
            if (!isNaN(amt) && qty > 0) {
              u.purchaseRate = Number((amt / qty).toFixed(2));
            } else if (isNaN(amt) || amt === 0) {
              u.purchaseRate = 0;
            }
          }
        } else if (field === 'purchaseRate') {
          if (value === '') {
            u.purchaseRate = '';
            u.amount = '';
          } else {
            const rate = parseFloat(value);
            const qty = parseFloat(u.totBott) || 0;
            if (!isNaN(rate)) {
              u.amount = Number((rate * qty).toFixed(2));
            }
          }
        } else if (field === 'totBott') {
          const qty = parseFloat(value) || 0;
          const rate = parseFloat(u.purchaseRate);
          const amt = parseFloat(u.amount);
          if (!isNaN(rate) && rate > 0) {
            u.amount = Number((rate * qty).toFixed(2));
          } else if (!isNaN(amt) && amt > 0 && qty > 0) {
            u.purchaseRate = Number((amt / qty).toFixed(2));
          }
        }
        return u;
      })
    })), []);

  const handleSelectBusyItem = useCallback((id, busyItem) => {
    setParsed(prev => ({
      ...prev,
      items: prev.items.map(it => {
        if (it.id !== id) return it;
        const rate = parseFloat(busyItem.purchasePrice) || parseFloat(it.purchaseRate) || 0;
        const qty = parseFloat(it.totBott) || 1;
        return {
          ...it,
          busyItemName: busyItem.name,
          itemCode: busyItem.itemCode,
          purchaseRate: rate,
          amount: rate * qty,
          matchType: 'MANUAL'
        };
      })
    }));
  }, []);

  // Save SCM Code ↔ BUSY Item mapping for future TPs
  const handleSaveScmMapping = useCallback((scmCode, itemCode, itemName) => {
    if (!scmCode || !itemName) return;
    const cleanCode = scmCode.trim().toUpperCase();
    const updated = [...scmList];
    const idx = updated.findIndex(s => s.scmCode && s.scmCode.toUpperCase() === cleanCode);
    if (idx >= 0) {
      updated[idx] = { ...updated[idx], mappedItemCode: itemCode, mappedItemName: itemName };
    } else {
      updated.push({
        scmCode: cleanCode,
        brandName: itemName,
        mappedItemCode: itemCode,
        mappedItemName: itemName,
        size: 'Bottle',
        category: 'Country Liquor (C.L.)',
        inCase: 1
      });
    }
    setScmList(updated);
    saveLiquorScmCodes(companyKey, updated);

    // Also auto-update any other rows with same SCM code in current parsed list
    setParsed(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map(it => {
          if (it.scmCode && it.scmCode.toUpperCase() === cleanCode) {
            return {
              ...it,
              busyItemName: itemName,
              itemCode: itemCode,
              matchType: 'SCM'
            };
          }
          return it;
        })
      };
    });

    toast.success(`Linked SCM ${cleanCode} → "${itemName}" for all future imports!`, { icon: '💾' });
  }, [scmList, companyKey]);

  const updateHeader = useCallback((field, value) =>
    setParsed(prev => ({ ...prev, header: { ...prev.header, [field]: value } })), []);

  const handleSelectPartyFromBusy = useCallback((party) => {
    setSelectedBusyParty(party);
    setParsed(prev => ({
      ...prev,
      header: {
        ...prev.header,
        party: party.name,
        partyCode: party.masterCode || ''
      }
    }));
    toast.success(`BUSY Party selected: ${party.name}`, { icon: '🏢' });
  }, []);

  const toggleValidityVerified = useCallback(() => {
    setParsed(prev => ({
      ...prev,
      header: {
        ...prev.header,
        validityVerified: !prev.header.validityVerified
      }
    }));
  }, []);

  const filteredItems = useMemo(() => {
    if (!parsed) return [];
    const q = searchQ.trim().toLowerCase();
    if (!q) return parsed.items;
    return parsed.items.filter(it =>
      it.itemName.toLowerCase().includes(q) ||
      (it.busyItemName || '').toLowerCase().includes(q) ||
      it.scmCode.toLowerCase().includes(q) ||
      it.batchNo.toLowerCase().includes(q)
    );
  }, [parsed, searchQ]);

  // KPI Summary (ignoring cases, mrp, bl, vv)
  const summary = useMemo(() => {
    if (!parsed) return null;
    const items = parsed.items || [];
    const matchedCount = items.filter(it => it.busyItemName).length;
    return {
      totalItems: items.length,
      totalBottles: items.reduce((s, it) => s + (parseFloat(it.totBott) || 0), 0),
      totalAmount: items.reduce((s, it) => s + (parseFloat(it.amount) || 0), 0),
      matchedCount,
      allMatched: items.length > 0 && matchedCount === items.length
    };
  }, [parsed]);

  // ── Live Bill Sundry Calculations (Discount, TCS, Round Off) ──
  const sundryCalculations = useMemo(() => {
    const itemsSubtotal = summary ? summary.totalAmount : 0;

    // 1. Discount
    let calcDiscount = 0;
    if (discountMode === 'PERCENT') {
      const r = parseFloat(discountRate) || 0;
      calcDiscount = r > 0 ? (itemsSubtotal * r) / 100 : 0;
    } else {
      calcDiscount = parseFloat(discountAmt) || 0;
    }
    calcDiscount = Math.round(calcDiscount * 100) / 100;

    // 2. Taxable Subtotal
    const taxableSubtotal = Math.max(0, itemsSubtotal - calcDiscount);

    // 3. TCS (applied on Taxable Subtotal)
    let calcTcs = 0;
    if (tcsMode === 'PERCENT') {
      const r = parseFloat(tcsRate) || 0;
      calcTcs = r > 0 ? (taxableSubtotal * r) / 100 : 0;
    } else {
      calcTcs = parseFloat(tcsAmt) || 0;
    }
    calcTcs = Math.round(calcTcs * 100) / 100;

    // 4. Additional Custom Sundries
    let extraAdd = 0;
    let extraDed = 0;
    const computedExtras = (additionalSundries || []).map(s => {
      let amt = 0;
      if (s.mode === 'PERCENT') {
        const r = parseFloat(s.rate) || 0;
        amt = r > 0 ? (taxableSubtotal * r) / 100 : 0;
      } else {
        amt = parseFloat(s.amount) || 0;
      }
      amt = Math.round(amt * 100) / 100;
      if (s.isAddition) extraAdd += amt;
      else extraDed += amt;
      return { ...s, computedAmount: amt };
    });

    // 5. Total before Round Off
    const totalBeforeRound = taxableSubtotal + calcTcs + extraAdd - extraDed;

    // 6. Round Off
    let calcRoundOff = 0;
    if (autoRoundOff) {
      calcRoundOff = Math.round((Math.round(totalBeforeRound) - totalBeforeRound) * 100) / 100;
    } else {
      calcRoundOff = parseFloat(manualRoundOff) || 0;
    }

    // 7. Net Payable
    const netPayable = Math.round((totalBeforeRound + calcRoundOff) * 100) / 100;

    return {
      itemsSubtotal,
      discountAmount: calcDiscount,
      taxableSubtotal,
      tcsAmount: calcTcs,
      computedExtras,
      totalBeforeRound,
      roundOffAmount: calcRoundOff,
      netPayable
    };
  }, [summary, discountMode, discountRate, discountAmt, tcsMode, tcsRate, tcsAmt, autoRoundOff, manualRoundOff, additionalSundries]);

  // Handlers for Additional Sundries
  const handleAddCustomSundry = () => {
    if (!selectedExtraSundry) return;
    const found = busySundries.find(b => String(b.code) === String(selectedExtraSundry));
    if (!found) return;

    if (additionalSundries.some(s => s.code === found.code)) {
      toast.error(`${found.name} is already added in Bill Sundries`);
      return;
    }

    setAdditionalSundries(prev => [
      ...prev,
      {
        id: `extra-${Date.now()}`,
        code: found.code,
        name: found.name,
        mode: found.defaultRate > 0 ? 'PERCENT' : 'AMOUNT',
        rate: found.defaultRate > 0 ? String(found.defaultRate) : '',
        amount: '',
        isAddition: found.isAddition
      }
    ]);
    setSelectedExtraSundry('');
    toast.success(`Added ${found.name} to Bill Sundries`);
  };

  const handleRemoveCustomSundry = (id) => {
    setAdditionalSundries(prev => prev.filter(s => s.id !== id));
  };

  const handleUpdateCustomSundry = (id, field, value) => {
    setAdditionalSundries(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  /* ── 1-Click Push to BUSY ERP ────────────────────────────────────────────── */
  const handlePushToBusy = async () => {
    if (!parsed || !summary) return;
    const items = parsed.items || [];
    if (items.length === 0) {
      toast.error('No items found to push to BUSY');
      return;
    }

    const unmapped = items.filter(it => !it.busyItemName);
    if (unmapped.length > 0) {
      toast.error(`Please select BUSY Item Name for all ${unmapped.length} unmapped item(s) first.`);
      return;
    }

    setPushing(true);
    const toastId = toast.loading('Posting Purchase Bill to BUSY ERP & WebImport...');

    try {
      const h = parsed.header;
      const partyNameFinal = selectedBusyParty?.name || h.party || 'STATE EXCISE PURCHASE';
      const partyCodeFinal = selectedBusyParty?.masterCode || h.partyCode || '';

      // Prepare Bill Sundries payload for BUSY BDS
      const billSundriesPayload = [];

      // 1. Discount (Deduction)
      if (sundryCalculations.discountAmount > 0) {
        billSundriesPayload.push({
          name: 'Discount',
          code: 1197,
          rate: discountMode === 'PERCENT' ? (parseFloat(discountRate) || 0) : 0,
          baseAmount: sundryCalculations.itemsSubtotal,
          amount: sundryCalculations.discountAmount,
          isAddition: false,
          isDeduction: true
        });
      }

      // 2. TCS (Addition, standard Code 1209 / Account 1183)
      if (sundryCalculations.tcsAmount > 0) {
        billSundriesPayload.push({
          name: 'Tax Collected at Source',
          code: 1209,
          rate: tcsMode === 'PERCENT' ? (parseFloat(tcsRate) || 0) : 0,
          baseAmount: sundryCalculations.taxableSubtotal,
          amount: sundryCalculations.tcsAmount,
          isAddition: true
        });
      }

      // 3. Round Off
      if (Math.abs(sundryCalculations.roundOffAmount) >= 0.01) {
        const isPos = sundryCalculations.roundOffAmount > 0;
        billSundriesPayload.push({
          name: isPos ? 'Rounded Off (+)' : 'Rounded Off (-)',
          code: isPos ? 1194 : 1195,
          rate: 0,
          baseAmount: 0,
          amount: Math.abs(sundryCalculations.roundOffAmount),
          isAddition: isPos,
          isDeduction: !isPos
        });
      }

      // 4. Extra custom sundries
      for (const ex of sundryCalculations.computedExtras) {
        if (ex.computedAmount > 0) {
          billSundriesPayload.push({
            name: ex.name,
            code: ex.code,
            rate: parseFloat(ex.rate) || 0,
            baseAmount: sundryCalculations.taxableSubtotal,
            amount: ex.computedAmount,
            isAddition: ex.isAddition,
            isDeduction: !ex.isAddition
          });
        }
      }

      const payload = {
        partyName: partyNameFinal,
        partyCode: partyCodeFinal,
        billNo: h.tpNoAuto || (h.tpNoManual ? `TP-${h.tpNoManual}` : ''),
        billDate: h.tpDate || h.receivedDate,
        date: h.receivedDate || getTodayIso(),
        tpNoManual: h.tpNoManual || '', // Parsed to BUSY Optional Field 1
        taxType: taxType,               // Always selected Tax Type (NILL RATED by default)
        purchaseTypeName: taxType,
        totalAmt: sundryCalculations.netPayable,
        billSundries: billSundriesPayload,
        narration: `Excise TP #${h.tpNoManual || ''} | TP Date: ${formatDisplayDate(h.tpDate)} | Tax: ${taxType}${sundryCalculations.tcsAmount > 0 ? ` | TCS: ₹${sundryCalculations.tcsAmount}` : ''}${sundryCalculations.discountAmount > 0 ? ` | Disc: ₹${sundryCalculations.discountAmount}` : ''}`,
        items: items.map(it => ({
          itemCode: it.itemCode || '',
          name: it.busyItemName || it.itemName,
          qty: parseFloat(it.totBott) || 1, // Quantity from Tot. Bott.
          unit: 'PCS',                      // Default unit PCS always
          price: parseFloat(it.purchaseRate) || 0,
          amount: parseFloat(it.amount) || 0,
          batchNo: it.batchNo || '',        // Batch number from parse data
          mfgMonth: it.mfgMonth || ''       // Mfg month for batch entry
        })),
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/purchase-bill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
          'X-Company-Code': compCode
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data && data.success) {
        if (data.bdsSynced === false && data.bdsError) {
          toast.error(`BUSY BDS write error: ${data.bdsError}`, { id: toastId, duration: 8000 });
        } else {
          toast.success(`Purchase Bill #${data.vchNo} recorded in BUSY ERP successfully!`, { id: toastId });
        }
        setPushedBill({
          vchNo: data.vchNo,
          totalAmt: data.totalAmt || sundryCalculations.netPayable,
          tpNoManual: h.tpNoManual,
          receivedDate: h.receivedDate,
          party: partyNameFinal,
          itemCount: items.length,
          taxType: taxType,
          discountAmount: sundryCalculations.discountAmount,
          tcsAmount: sundryCalculations.tcsAmount,
          roundOffAmount: sundryCalculations.roundOffAmount
        });
      } else {
        toast.error(data?.error || data?.bdsError || 'Failed to push purchase bill to BUSY', { id: toastId });
      }
    } catch (err) {
      toast.error(`Push error: ${err.message}`, { id: toastId });
    } finally {
      setPushing(false);
    }
  };

  /* ── Copy for BUSY (Grid Paste Format) ─────────────────────────────────── */
  const handleCopyForBusy = useCallback(() => {
    if (!parsed || !summary) return;
    const items = parsed.items || [];
    const h = parsed.header;
    const partyNameFinal = selectedBusyParty?.name || h.party;

    const lines = [
      '=== BUSY PURCHASE INWARD ENTRY ===',
      `Voucher Date (Received Date): ${formatDisplayDate(h.receivedDate)}`,
      `BUSY Optional Field 1 (TP No Manual): ${h.tpNoManual || '—'}`,
      `Tax Type / Purchase Type: ${taxType}`,
      `Party / Supplier (BUSY): ${partyNameFinal}${selectedBusyParty?.masterCode ? ` (Code: ${selectedBusyParty.masterCode})` : ''}`,
      `T.P. Date: ${formatDisplayDate(h.tpDate)}`,
      '',
      'SR\tBUSY ITEM NAME\tSCM CODE\tBATCH NO\tMFG MONTH\tQTY (PCS)\tUNIT\tPURCH. RATE\tAMOUNT',
      ...items.map(it => `${it.srNo}\t${it.busyItemName || it.itemName}\t${it.scmCode}\t${it.batchNo}\t${it.mfgMonth}\t${it.totBott}\tPCS\t${it.purchaseRate}\t${Number(it.amount).toFixed(2)}`),
      '',
      `ITEMS SUBTOTAL: ₹${sundryCalculations.itemsSubtotal.toFixed(2)}`,
      `DISCOUNT: -₹${sundryCalculations.discountAmount.toFixed(2)}`,
      `TAXABLE AMOUNT: ₹${sundryCalculations.taxableSubtotal.toFixed(2)}`,
      `TCS (${tcsRate}%): +₹${sundryCalculations.tcsAmount.toFixed(2)}`,
      `ROUND OFF: ${sundryCalculations.roundOffAmount >= 0 ? '+' : ''}₹${sundryCalculations.roundOffAmount.toFixed(2)}`,
      `FINAL NET PAYABLE: ₹${sundryCalculations.netPayable.toFixed(2)}`
    ];
    navigator.clipboard.writeText(lines.join('\n')).then(() => toast.success('Copied for BUSY with Bill Sundries & Net Payable!'));
  }, [parsed, summary, taxType, selectedBusyParty, sundryCalculations, tcsRate]);

  /* ── Export Clean Excel ─────────────────────────────────────────────────── */
  const handleExportExcel = useCallback(async () => {
    if (!parsed || !summary) return;
    try {
      const XLSX = await import('xlsx');
      const h = parsed.header;
      const items = parsed.items || [];
      const partyNameFinal = selectedBusyParty?.name || h.party;

      const wsData = [
        ['EXCISE PURCHASE IMPORT — BUSY ERP ENTRY'],
        [
          `Received Date (Vch Date): ${formatDisplayDate(h.receivedDate)}`,
          `TP No (Manual) [BUSY OF1]: ${h.tpNoManual || '—'}`,
          `Tax Type: ${taxType}`,
          `Party in BUSY: ${partyNameFinal}`,
          `T.P. Date: ${formatDisplayDate(h.tpDate)}`
        ],
        [],
        ['Sr.', 'BUSY Item Name', 'SCM Code', 'Batch No', 'Mfg Month', 'Qty (Bottles)', 'Unit', 'Purch. Rate (₹)', 'Amount (₹)'],
        ...items.map(it => [
          it.srNo,
          it.busyItemName || it.itemName,
          it.scmCode,
          it.batchNo,
          it.mfgMonth,
          parseFloat(it.totBott) || 0,
          'PCS',
          parseFloat(it.purchaseRate) || 0,
          parseFloat(Number(it.amount).toFixed(2))
        ]),
        [],
        ['TOTAL', '', '', '', '', summary.totalBottles, 'PCS', '', summary.totalAmount.toFixed(2)]
      ];
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = [{wch:5},{wch:32},{wch:18},{wch:16},{wch:14},{wch:14},{wch:8},{wch:14},{wch:16}];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Purchase Entry');
      XLSX.writeFile(wb, `TP_${h.tpNoManual || 'purchase'}_${h.receivedDate || getTodayIso()}.xlsx`);
      toast.success('Clean Excel exported!');
    } catch { toast.error('Export failed — xlsx library not available'); }
  }, [parsed, summary, taxType, selectedBusyParty]);

  const inputSt = {
    background: 'var(--bg-primary)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 'var(--radius-md)',
    padding: '0.4rem 0.65rem',
    fontSize: '0.82rem',
    color: 'var(--text-primary)',
    outline: 'none',
    boxSizing: 'border-box'
  };

  return (
    <div className="page-wrapper animate-fade-in">

      {/* ── 1. UNIFIED PAGE HEADER ── */}
      <div className="page-header">
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: 'var(--radius-sm)',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.35)',
              flexShrink: 0
            }}>
              <Truck size={17} />
            </div>
            <h1 className="page-title">Excise Purchase Inward</h1>
            <span className="badge badge-green">DIRECT BDS WRITE</span>
            <span className="badge badge-blue">PCS UNIT</span>
            <span className="badge badge-purple">{compCode}</span>
          </div>
          <p className="page-subtitle">
            Maharashtra State Excise Transit Pass (TP) import &amp; direct BUSY BDS purchase invoice generator
          </p>
        </div>

        <div className="page-header-right">
          {parsed && (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handlePushToBusy}
                disabled={pushing}
                style={{
                  background: 'linear-gradient(135deg,#10b981,#059669)',
                  border: 'none',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.35)'
                }}
              >
                <Send size={14} /> {pushing ? 'Pushing...' : '⚡ Push to BUSY'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleCopyForBusy}>
                <Copy size={14} /> Copy for BUSY
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleExportExcel}>
                <FileSpreadsheet size={14} /> Export Excel
              </button>
              <button type="button" className="btn btn-ghost no-print" onClick={() => window.print()}>
                <Printer size={14} /> Print
              </button>
            </>
          )}
          <button type="button" className="btn btn-ghost" onClick={handleReset}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {/* ── 2. UNIFIED CONTROLS RIBBON (COMPANY + TAX TYPE + DATABASE PATH) ── */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-body" style={{ padding: '0.85rem 1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            
            {/* Company Selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent-primary)' }}>
                <Building2 size={16} />
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Target Company:
                </label>
              </div>
              <select
                value={targetCompanyCode}
                onChange={e => handleCompanyChange(e.target.value)}
                style={{
                  minWidth: 260,
                  fontWeight: 600,
                  borderColor: 'var(--border-strong)',
                  fontSize: '0.82rem'
                }}
              >
                {(companies && companies.length > 0 ? companies : [
                  { companyCode: 'COMP0002', name: 'G AND COUNTRY LIQUAR', industryType: 'LIQUOR' },
                  { companyCode: 'COMP0003', name: 'G AND COUNTRY LIQUAR -NEW', industryType: 'LIQUOR' },
                  { companyCode: 'COMP0001', name: 'SHUBHAM KRUSHI KENDRA', industryType: 'AGRI' },
                  { companyCode: 'COMP0005', name: 'HRUTUJA AGRO TECH', industryType: 'AGRI' }
                ]).map(c => (
                  <option key={c.id || c.companyCode} value={c.companyCode}>
                    {c.companyCode} — {c.name || c.printName} {c.industryType ? `[${c.industryType}]` : ''}
                  </option>
                ))}
              </select>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                📁 C:\Busy Data\{compCode}\db12026.bds
              </span>
            </div>

            {/* Tax Type / Purchase Type Selector - Defaulted to NILL RATED */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent-success)' }}>
                <Tag size={16} />
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Tax Type:
                </label>
              </div>
              <select
                value={taxType}
                onChange={e => setTaxType(e.target.value)}
                style={{
                  minWidth: 200,
                  fontWeight: 600,
                  borderColor: taxType?.toUpperCase().includes('NIL') ? 'var(--accent-success)' : 'var(--accent-warning)',
                  fontSize: '0.82rem'
                }}
              >
                {purchaseTypesList.map(pt => (
                  <option key={pt.code || pt.name} value={pt.name}>
                    {pt.name} {pt.name?.toUpperCase().includes('NIL') ? '★ [Default]' : ''}
                  </option>
                ))}
              </select>
              {taxType?.toUpperCase().includes('NIL') ? (
                <span className="badge badge-green">
                  ✓ Nil Rated Default
                </span>
              ) : (
                <span className="badge badge-amber">
                  Custom
                </span>
              )}
            </div>

          </div>
        </div>
      </div>

      {/* ── Success Banner if Pushed ── */}
      {pushedBill && (
        <div className="content-card" style={{
          marginBottom: '1.25rem',
          borderLeft: '4px solid var(--accent-success)',
          background: 'var(--badge-green-bg)'
        }}>
          <div className="content-card-body" style={{
            padding: '1.1rem 1.35rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <div style={{
                width: 42,
                height: 42,
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-success)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                flexShrink: 0
              }}>
                <CheckCircle2 size={24} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Purchase Bill #{pushedBill.vchNo} Recorded in BUSY!
                  </h4>
                  <span className="badge badge-green">Queued for Port 981 &amp; WebImport</span>
                </div>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Party: <strong>{pushedBill.party}</strong> &bull; Optional Field 1 (TP No): <strong>{pushedBill.tpNoManual || 'N/A'}</strong> &bull; Total: <strong>₹{Number(pushedBill.totalAmt).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong> &bull; Date: <strong>{formatDisplayDate(pushedBill.receivedDate)}</strong> &bull; Tax: <strong>{pushedBill.taxType}</strong>
                </p>
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPushedBill(null)}>Dismiss</button>
          </div>
        </div>
      )}

      {/* Paste area */}
      {!parsed && (
        <div className="content-card" style={{ marginBottom: '1.25rem' }}>
          <div className="content-card-header">
            <div className="content-card-title">
              <ClipboardPaste size={16} style={{ color: 'var(--accent-primary)' }} />
              <span>Paste Excise Portal Transit Pass (TP) Data</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLoadSample}
            >
              <Sparkles size={13} /> Load Sample TP
            </button>
          </div>

          <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{
              background: 'var(--badge-blue-bg)',
              border: '1px solid rgba(37, 99, 235, 0.25)',
              borderRadius: 'var(--radius-md)',
              padding: '0.85rem 1.15rem',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              gap: '0.75rem',
              alignItems: 'flex-start'
            }}>
              <Info size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>Rules &amp; Automation Applied:</strong>
                <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem', lineHeight: 1.6 }}>
                  <li><strong>Received Date:</strong> Used as the BUSY purchase voucher date.</li>
                  <li><strong>T. P. No (Manual):</strong> Automatically parsed to <strong>BUSY Optional Field 1</strong>.</li>
                  <li><strong>Party Selection:</strong> Option to choose and link the Party directly from BUSY accounts.</li>
                  <li><strong>Tax Type:</strong> Defaulted to <strong>NILL RATED</strong> (0% Excise Liquor) with active selector.</li>
                  <li><strong>Item Name:</strong> Auto-matched using SCM Code + searchable dropdown menu of BUSY items.</li>
                  <li><strong>Quantity:</strong> Strictly taken from <strong>Tot. Bott.</strong> in <strong>PCS</strong> (default unit always).</li>
                  <li><strong>Batch Entry:</strong> Uses <strong>Batch No</strong> and <strong>Mfg. Month</strong>.</li>
                  <li><strong>Omitted fields:</strong> District, Received From, TP Validity, Auto TP, Size, Cases, Bottles, Auto Batch, MRP, B.L., and V/v (%) are completely omitted.</li>
                </ul>
              </div>
            </div>

            <textarea
              ref={pasteRef}
              value={rawPaste}
              onChange={e => setRawPaste(e.target.value)}
              placeholder={`Paste your excise portal TP text here (Ctrl+V)...\n\nExample:\nReceived Date :\t13-Oct-2026\nAuto T. P. No:\tCL219774-131026/277\nT. P. No(Manual):\t277\nT.P.Date:\t13-Oct-2026\nReceived From :\tCivilian\nDistrict :\tBhandara\nParty :\tLAKXMI AGENCY-725\nValidity :\t14-Oct-2026\n...\n1\tSANTRA .\nSCM Code:SCMCL0012913\t90 ML (Pet)-100\t10.00\t0\t277\tBTC20-050926/277\tSep-2026\t40.00\t90.00\t42.8\t1000`}
              style={{
                width: '100%',
                minHeight: 280,
                fontFamily: 'monospace',
                fontSize: '0.8rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0.85rem 1rem',
                color: 'var(--text-primary)',
                resize: 'vertical',
                outline: 'none',
                lineHeight: 1.6,
                boxSizing: 'border-box'
              }}
            />

            {parseError && (
              <div style={{ background: 'var(--badge-red-bg)', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem', fontSize: '0.82rem', color: 'var(--accent-danger)', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} /> {parseError}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={handleParse}
                disabled={!rawPaste.trim()}
              >
                <ArrowRight size={15} /> Parse TP Data
              </button>
              {rawPaste && (
                <button type="button" className="btn btn-secondary btn-lg" onClick={() => setRawPaste('')}>
                  <X size={14} /> Clear
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Parsed result */}
      {parsed && (<>

        {/* ── TP Inward Details Card ── */}
        <div className="content-card" style={{ marginBottom: '1.25rem' }}>
          <div className="content-card-header">
            <div className="content-card-title">
              <FileText size={16} style={{ color: 'var(--accent-primary)' }} />
              <span>Transit Pass &amp; Inward Header Details</span>
              <span className="badge badge-green">✓ Parsed</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditingHeader(v => !v)}
            >
              <Edit3 size={13} /> {editingHeader ? 'Done Editing' : 'Edit Header'}
            </button>
          </div>

          <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            {/* Dedicated: Choose Party from BUSY */}
            <div style={{
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.95rem 1.15rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Building2 size={16} color="var(--accent-primary)" />
                  <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Party Selection: Choose Party from BUSY ERP
                  </span>
                  <span className="badge badge-blue">
                    Supplier Account
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  {parsed.header.party && <span>Excise TP Party: <strong>{parsed.header.party}</strong></span>}
                </div>
              </div>

              <BusyPartySelectCombobox
                value={selectedBusyParty?.name || parsed.header.party}
                partyCode={selectedBusyParty?.masterCode || parsed.header.partyCode}
                parties={busyAccounts}
                onChange={handleSelectPartyFromBusy}
                rawExciseParty={parsed.header.party}
                receivedFrom={parsed.header.receivedFrom}
              />
            </div>

            {/* Grid of TP Header Details */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
              {/* 1. Received Date */}
              <div style={{ background: 'var(--badge-green-bg)', border: '1px solid var(--accent-success)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--accent-success)' }}>
                    <Calendar size={14} />
                    <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase' }}>Received Date</span>
                  </div>
                  <span className="badge badge-green" style={{ fontSize: '0.62rem' }}>
                    Voucher Date
                  </span>
                </div>
                {editingHeader ? (
                  <input type="date" value={parsed.header.receivedDate || ''} onChange={e => updateHeader('receivedDate', e.target.value)} style={{ ...inputSt, width: '100%' }} />
                ) : (
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {formatDisplayDate(parsed.header.receivedDate)}
                  </div>
                )}
              </div>

              {/* 2. T.P. No (Manual) -> BUSY OF1 */}
              <div style={{ background: 'var(--badge-amber-bg)', border: '1px solid var(--accent-warning)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--accent-warning)' }}>
                    <Hash size={14} />
                    <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase' }}>T.P. No (Manual)</span>
                  </div>
                  <span className="badge badge-amber" style={{ fontSize: '0.62rem' }}>
                    BUSY Optional Field 1
                  </span>
                </div>
                {editingHeader ? (
                  <input type="text" value={parsed.header.tpNoManual || ''} onChange={e => updateHeader('tpNoManual', e.target.value)} style={{ ...inputSt, width: '100%' }} />
                ) : (
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--accent-warning)', fontFamily: 'monospace' }}>
                    {parsed.header.tpNoManual || <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic', fontWeight: 400 }}>Not detected</span>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── KPI STATS ROW (Unified Design System) ── */}
        {summary && (
          <div className="page-grid" style={{ marginBottom: '1.25rem' }}>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon purple">
                  <Layers size={22} />
                </div>
                <div className="stat-body">
                  <div className="stat-label">Line Items</div>
                  <div className="stat-value">{summary.totalItems}</div>
                  <div className="stat-meta">Total TP Inward Rows</div>
                </div>
              </div>
            </div>

            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon sky">
                  <Package size={22} />
                </div>
                <div className="stat-body">
                  <div className="stat-label">Total Quantity</div>
                  <div className="stat-value">
                    {summary.totalBottles.toLocaleString('en-IN')}{' '}
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--accent-info)' }}>PCS</span>
                  </div>
                  <div className="stat-meta">Total Bottles (Tot. Bott.)</div>
                </div>
              </div>
            </div>

            <div className="pg-3">
              <div className="stat-card">
                <div className={`stat-icon ${summary.allMatched ? 'green' : 'amber'}`}>
                  <BookmarkCheck size={22} />
                </div>
                <div className="stat-body">
                  <div className="stat-label">BUSY Mapped</div>
                  <div className="stat-value">{summary.matchedCount} / {summary.totalItems}</div>
                  <div className={`stat-meta ${summary.allMatched ? 'positive' : 'warning'}`}>
                    {summary.allMatched ? 'All items matched ✓' : 'Mapping needed'}
                  </div>
                </div>
              </div>
            </div>

            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon green">
                  <ShieldCheck size={22} />
                </div>
                <div className="stat-body">
                  <div className="stat-label">Purchase Value</div>
                  <div className="stat-value">₹{summary.totalAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
                  <div className="stat-meta positive">Tot. Bott × Purch Rate</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── CLEAN ITEMS TABLE (UNIFIED .page-table INSIDE .content-card) ── */}
        <div className="content-card" style={{ marginBottom: '1.25rem' }}>
          <div className="content-card-header">
            <div className="content-card-title">
              <Package size={16} style={{ color: 'var(--accent-primary)' }} />
              <span>Purchase Line Items ({parsed.items.length})</span>
              <span className="badge badge-blue">
                Unit: Always PCS
              </span>
              <span className="badge badge-sky">
                Qty: Tot. Bott.
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Filter items or SCM..."
                  value={searchQ}
                  onChange={e => setSearchQ(e.target.value)}
                  style={{ ...inputSt, paddingLeft: '2rem', width: 210 }}
                />
              </div>

              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowRaw(v => !v)}>
                <FileText size={13} /> {showRaw ? 'Hide Raw' : 'Show Raw'}
              </button>
            </div>
          </div>

          {showRaw && (
            <div style={{ padding: '0.85rem 1.25rem', background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-subtle)', maxHeight: 200, overflow: 'auto' }}>
              <pre style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>{rawPaste}</pre>
            </div>
          )}

          <div className="content-card-body no-pad">
            <div className="table-responsive">
              <table className="page-table">
                <thead>
                  <tr>
                    {['#', 'Excise Item Name', 'BUSY Item Name (Dropdown)', 'Batch No', 'Mfg. Month', 'Qty (Bottles)', 'Unit', 'Purch. Rate (₹/PC)', 'Total Amount (₹)', 'Action'].map(h => (
                      <th
                        key={h}
                        className={['Qty (Bottles)', 'Purch. Rate (₹/PC)', 'Total Amount (₹)'].includes(h) ? 'text-right' : ['#', 'Unit', 'Action'].includes(h) ? 'text-center' : ''}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map(it => (
                    <tr key={it.id}>
                      {/* SrNo */}
                      <td className="text-center muted" style={{ fontWeight: 700 }}>
                        {it.srNo}
                      </td>

                      {/* Raw Excise Item Name with SCM Code below in small font */}
                      <td style={{ minWidth: 170 }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.86rem', lineHeight: 1.3 }}>
                          {it.itemName}
                        </div>
                        {it.scmCode ? (
                          <div style={{
                            fontSize: '0.68rem',
                            color: 'var(--accent-primary)',
                            fontFamily: 'monospace',
                            fontWeight: 600,
                            marginTop: '0.2rem',
                            letterSpacing: '0.02em',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            background: 'var(--badge-blue-bg)',
                            padding: '0.08rem 0.35rem',
                            borderRadius: 'var(--radius-sm)'
                          }}>
                            <span>SCM:</span> {it.scmCode}
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                            —
                          </div>
                        )}
                      </td>

                      {/* BUSY Item Name (Searchable Dropdown Combobox) */}
                      <td style={{ minWidth: 230 }}>
                        <BusyItemSelectCombobox
                          value={it.busyItemName}
                          itemCode={it.itemCode}
                          items={busyItems}
                          onChange={(bItem) => handleSelectBusyItem(it.id, bItem)}
                          onSaveScmMapping={handleSaveScmMapping}
                          scmCode={it.scmCode}
                          matchType={it.matchType}
                        />
                      </td>

                      {/* Batch No (from parse data, for batch entry) */}
                      <td style={{ minWidth: 100 }}>
                        <input
                          type="text"
                          value={it.batchNo || ''}
                          onChange={e => updateItem(it.id, 'batchNo', e.target.value)}
                          placeholder="Batch..."
                          style={{ ...inputSt, width: 100, fontFamily: 'monospace', fontWeight: 600 }}
                        />
                      </td>

                      {/* Mfg. Month (from parse data, for batch entry) */}
                      <td style={{ minWidth: 100 }}>
                        <input
                          type="text"
                          value={it.mfgMonth || ''}
                          onChange={e => updateItem(it.id, 'mfgMonth', e.target.value)}
                          placeholder="e.g. Sep-2026"
                          style={{ ...inputSt, width: 100 }}
                        />
                      </td>

                      {/* Quantity: from Tot. Bott. */}
                      <td className="text-right">
                        <input
                          type="number"
                          value={it.totBott || ''}
                          onChange={e => updateItem(it.id, 'totBott', e.target.value)}
                          style={{ width: 85, ...inputSt, color: 'var(--accent-info)', fontWeight: 800, textAlign: 'right' }}
                        />
                      </td>

                      {/* Unit: Always PCS */}
                      <td className="text-center">
                        <span className="badge badge-blue">
                          PCS
                        </span>
                      </td>

                      {/* Purchase Rate (Per PC Cost = Total Amount / Qty) */}
                      <td className="text-right">
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                          <input
                            type="number"
                            step="0.01"
                            value={it.purchaseRate ?? ''}
                            onChange={e => updateItem(it.id, 'purchaseRate', e.target.value)}
                            placeholder="0.00"
                            style={{ width: 85, ...inputSt, color: 'var(--accent-success)', fontWeight: 700, textAlign: 'right' }}
                            title="Per PC Cost (₹) = Total Amount ÷ Qty"
                          />
                          <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                            ₹ / PC
                          </span>
                        </div>
                      </td>

                      {/* Total Amount (Editable: Put Total Amount of Item to calculate Per PC Cost) */}
                      <td className="text-right">
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                          <input
                            type="number"
                            step="0.01"
                            value={it.amount ?? ''}
                            onChange={e => updateItem(it.id, 'amount', e.target.value)}
                            placeholder="0.00"
                            style={{
                              width: 105,
                              ...inputSt,
                              color: 'var(--accent-primary)',
                              fontWeight: 800,
                              textAlign: 'right',
                              background: 'var(--badge-blue-bg)',
                              borderColor: 'var(--accent-primary)'
                            }}
                            title="Put Total Amount of Item → Auto calculates Per PC Cost (Total Amount ÷ Qty)"
                          />
                          <span style={{ fontSize: '0.65rem', color: 'var(--accent-primary)', fontWeight: 600, marginTop: '0.15rem' }}>
                            Total Item ₹
                          </span>
                        </div>
                      </td>

                      {/* Action: Delete Row */}
                      <td className="text-center">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => deleteItem(it.id)}
                          title="Remove row from inward entry"
                          style={{ color: 'var(--accent-danger)', padding: '0.25rem' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {summary && (
                  <tfoot>
                    <tr style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--border-strong)' }}>
                      <td colSpan={5} style={{ padding: '0.75rem 1rem', fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                        TOTAL ({summary.totalItems} Items &bull; {summary.matchedCount} Mapped)
                      </td>
                      <td className="text-right" style={{ padding: '0.75rem 1rem', fontWeight: 900, color: 'var(--accent-info)', fontSize: '0.88rem' }}>
                        {summary.totalBottles.toLocaleString('en-IN')}
                      </td>
                      <td className="text-center" style={{ padding: '0.75rem 1rem' }}>
                        <span className="badge badge-blue">PCS</span>
                      </td>
                      <td />
                      <td className="text-right" style={{ padding: '0.75rem 1rem', fontWeight: 900, color: 'var(--accent-success)', fontSize: '0.92rem' }}>
                        ₹{summary.totalAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>

        {/* ── Bill Sundry Card (Discount, TCS 2%, Round Off, Custom Sundries) ── */}
        <div className="content-card" style={{ marginBottom: '1.25rem' }}>
          <div className="content-card-header">
            <div className="content-card-title">
              <Calculator size={16} style={{ color: 'var(--accent-primary)' }} />
              <span>Bill Sundries (Discounts, TCS &amp; Round Off)</span>
              <span className="badge badge-info">Excise Liquor TCS (Sec 206C): 2.0%</span>
              <span className="badge badge-green">Tax Type: {taxType}</span>
            </div>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
              Directly posted to BUSY BDS Voucher Sundry Lines (RecType = 3)
            </span>
          </div>

          <div className="content-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
              
              {/* Left Column: Interactive Sundry Controls */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                
                {/* 1. DISCOUNT */}
                <div style={{
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.95rem 1.15rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <ArrowDownRight size={16} color="var(--accent-danger)" />
                      <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        Discount (Deduction)
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Code: 1197</span>
                    </div>

                    {/* Mode Toggle: % vs ₹ */}
                    <div style={{ display: 'inline-flex', background: 'var(--bg-secondary)', padding: '2px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                      <button
                        type="button"
                        onClick={() => setDiscountMode('PERCENT')}
                        className={discountMode === 'PERCENT' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                        style={{ padding: '0.15rem 0.55rem', fontSize: '0.72rem' }}
                      >
                        Rate %
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscountMode('AMOUNT')}
                        className={discountMode === 'AMOUNT' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                        style={{ padding: '0.15rem 0.55rem', fontSize: '0.72rem' }}
                      >
                        Flat ₹
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', width: 140 }}>
                      <input
                        type="number"
                        step={discountMode === 'PERCENT' ? '0.1' : '1'}
                        min="0"
                        value={discountMode === 'PERCENT' ? discountRate : discountAmt}
                        onChange={e => {
                          if (discountMode === 'PERCENT') setDiscountRate(e.target.value);
                          else setDiscountAmt(e.target.value);
                        }}
                        placeholder={discountMode === 'PERCENT' ? 'e.g. 2' : '₹ 0.00'}
                        style={{ ...inputSt, width: '100%', fontWeight: 700 }}
                      />
                      <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 800 }}>
                        {discountMode === 'PERCENT' ? '%' : '₹'}
                      </span>
                    </div>

                    {/* Preset quick buttons */}
                    {discountMode === 'PERCENT' && (
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {['0', '1', '2', '3', '5'].map(p => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setDiscountRate(p === '0' ? '' : p)}
                            className={discountRate === p ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                            style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                          >
                            {p}%
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Discount Value:</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--accent-danger)' }}>
                        - ₹{sundryCalculations.discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. TCS (TAX COLLECTED AT SOURCE) */}
                <div style={{
                  background: 'var(--badge-green-bg)',
                  border: '1px solid var(--accent-success)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.95rem 1.15rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <ArrowUpRight size={16} color="var(--accent-success)" />
                      <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        TCS (Tax Collected at Source)
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Code: 1209 (A/c: 1183)</span>
                    </div>

                    {/* Mode Toggle: % vs ₹ */}
                    <div style={{ display: 'inline-flex', background: 'var(--bg-secondary)', padding: '2px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                      <button
                        type="button"
                        onClick={() => setTcsMode('PERCENT')}
                        className={tcsMode === 'PERCENT' ? 'btn btn-success btn-sm' : 'btn btn-ghost btn-sm'}
                        style={{ padding: '0.15rem 0.55rem', fontSize: '0.72rem' }}
                      >
                        Rate %
                      </button>
                      <button
                        type="button"
                        onClick={() => setTcsMode('AMOUNT')}
                        className={tcsMode === 'AMOUNT' ? 'btn btn-success btn-sm' : 'btn btn-ghost btn-sm'}
                        style={{ padding: '0.15rem 0.55rem', fontSize: '0.72rem' }}
                      >
                        Flat ₹
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', width: 140 }}>
                      <input
                        type="number"
                        step={tcsMode === 'PERCENT' ? '0.1' : '1'}
                        min="0"
                        value={tcsMode === 'PERCENT' ? tcsRate : tcsAmt}
                        onChange={e => {
                          if (tcsMode === 'PERCENT') setTcsRate(e.target.value);
                          else setTcsAmt(e.target.value);
                        }}
                        placeholder={tcsMode === 'PERCENT' ? '2.0' : '₹ 0.00'}
                        style={{ ...inputSt, width: '100%', borderColor: 'var(--accent-success)', color: 'var(--accent-success)', fontWeight: 800 }}
                      />
                      <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', color: 'var(--accent-success)', fontWeight: 800 }}>
                        {tcsMode === 'PERCENT' ? '%' : '₹'}
                      </span>
                    </div>

                    {/* Preset quick buttons */}
                    {tcsMode === 'PERCENT' && (
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {[
                          { label: '0%', val: '0' },
                          { label: '1%', val: '1' },
                          { label: '2% (Standard)', val: '2' }
                        ].map(p => (
                          <button
                            key={p.val}
                            type="button"
                            onClick={() => setTcsRate(p.val === '0' ? '' : p.val)}
                            className={tcsRate === p.val ? 'btn btn-success btn-sm' : 'btn btn-secondary btn-sm'}
                            style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>TCS Value:</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--accent-success)' }}>
                        + ₹{sundryCalculations.tcsAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. ROUND OFF & OTHER SUNDRIES */}
                <div style={{
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.95rem 1.15rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <input
                        type="checkbox"
                        checked={autoRoundOff}
                        onChange={e => setAutoRoundOff(e.target.checked)}
                        style={{ cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                      />
                      <span>Auto Round Off (Nearest ₹1)</span>
                    </label>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Code: 1194/1195</span>
                  </div>

                  {!autoRoundOff ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <input
                        type="number"
                        step="0.01"
                        value={manualRoundOff}
                        onChange={e => setManualRoundOff(e.target.value)}
                        placeholder="e.g. 0.35 or -0.65"
                        style={{ width: 110, ...inputSt, fontWeight: 700 }}
                      />
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: sundryCalculations.roundOffAmount >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                      {sundryCalculations.roundOffAmount >= 0 ? '+' : ''}₹{sundryCalculations.roundOffAmount.toFixed(2)}
                    </div>
                  )}
                </div>

                {/* 4. OPTION TO ADD ANY OTHER BUSY SUNDRY */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <select
                    value={selectedExtraSundry}
                    onChange={e => setSelectedExtraSundry(e.target.value)}
                    style={{
                      flex: 1,
                      fontSize: '0.8rem',
                      fontWeight: 500
                    }}
                  >
                    <option value="">+ Add Another Bill Sundry (Freight, Packaging, etc.)...</option>
                    {busySundries
                      .filter(s => ![1194, 1195, 1197, 1209].includes(s.code))
                      .map(s => (
                        <option key={s.code} value={s.code}>
                          {s.name} ({s.isAddition ? '+ Addition' : '- Deduction'})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddCustomSundry}
                    disabled={!selectedExtraSundry}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem' }}
                  >
                    <Plus size={14} /> Add Sundry
                  </button>
                </div>

                {/* Render Any Added Custom Sundries */}
                {additionalSundries.map(s => (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', padding: '0.6rem 0.85rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>{s.name}</div>
                      <div style={{ fontSize: '0.7rem', color: s.isAddition ? 'var(--accent-success)' : 'var(--accent-danger)' }}>{s.isAddition ? '(+) Addition' : '(-) Deduction'}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <input
                        type="number"
                        value={s.amount || ''}
                        onChange={e => handleUpdateCustomSundry(s.id, 'amount', e.target.value)}
                        placeholder="₹ Amount"
                        style={{ width: 105, ...inputSt, fontWeight: 700 }}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomSundry(s.id)}
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--accent-danger)', padding: '0.2rem' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}

              </div>

              {/* Right Column: Live Net Payable Summary Breakdown */}
              <div style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.35rem',
                boxShadow: 'var(--shadow-sm)'
              }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem' }}>
                  Invoice Summary &amp; Ledger Balancing
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  
                  {/* 1. Items Subtotal */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Items Subtotal ({summary?.totalItems || 0} items &bull; {summary?.totalBottles || 0} PCS):
                    </span>
                    <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                      ₹{sundryCalculations.itemsSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* 2. (-) Discount */}
                  {sundryCalculations.discountAmount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--accent-danger)' }}>
                        (-) Discount {discountMode === 'PERCENT' ? `(${discountRate}%)` : ''}:
                      </span>
                      <span style={{ fontWeight: 800, color: 'var(--accent-danger)' }}>
                        - ₹{sundryCalculations.discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}

                  {/* 3. Taxable Subtotal */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', paddingTop: '0.4rem', borderTop: '1px dashed var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Taxable Purchase Amount:</span>
                    <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                      ₹{sundryCalculations.taxableSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* 4. (+) TCS */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
                    <span style={{ color: 'var(--accent-success)' }}>
                      (+) TCS {tcsMode === 'PERCENT' ? `(${tcsRate}%)` : ''}:
                    </span>
                    <span style={{ fontWeight: 800, color: 'var(--accent-success)' }}>
                      + ₹{sundryCalculations.tcsAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* Extra custom sundries */}
                  {sundryCalculations.computedExtras.map(ex => (
                    <div key={ex.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                      <span style={{ color: ex.isAddition ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                        {ex.isAddition ? '(+) ' : '(-) '}{ex.name}:
                      </span>
                      <span style={{ fontWeight: 700, color: ex.isAddition ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                        {ex.isAddition ? '+' : '-'} ₹{ex.computedAmount.toFixed(2)}
                      </span>
                    </div>
                  ))}

                  {/* 5. (+/-) Round Off */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Round Off:</span>
                    <span style={{ fontWeight: 700, color: sundryCalculations.roundOffAmount >= 0 ? 'var(--text-secondary)' : 'var(--accent-danger)' }}>
                      {sundryCalculations.roundOffAmount >= 0 ? '+' : ''}₹{sundryCalculations.roundOffAmount.toFixed(2)}
                    </span>
                  </div>

                  {/* Final Net Payable */}
                  <div style={{
                    marginTop: '0.75rem',
                    paddingTop: '0.95rem',
                    borderTop: '2px solid var(--border-strong)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline'
                  }}>
                    <div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--accent-success)', fontWeight: 800, textTransform: 'uppercase' }}>
                        Final Total Payable
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        Supplier / Creditor Credit
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--accent-success)', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                        ₹{sundryCalculations.netPayable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                        Inward via Tax Type: <strong>{taxType}</strong>
                      </div>
                    </div>
                  </div>

                </div>
              </div>

            </div>
          </div>
        </div>

        {/* ── Action & Instructions Card ── */}
        <div className="content-card" style={{ marginBottom: '1.25rem' }}>
          <div className="content-card-header">
            <div className="content-card-title">
              <ShieldCheck size={16} style={{ color: 'var(--accent-success)' }} />
              <span>Inward Entry Checklist &amp; Final Voucher Generation</span>
            </div>
          </div>

          <div className="content-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
              {[
                {
                  step: '1',
                  title: 'Received Date → Voucher Date',
                  desc: `Purchase Date is set to Received Date: ${formatDisplayDate(parsed.header.receivedDate)}.`,
                  color: 'var(--accent-primary)'
                },
                {
                  step: '2',
                  title: 'T.P. No (Manual) → Optional Field',
                  desc: `T. P. No: ${parsed.header.tpNoManual || 'N/A'} is mapped directly to BUSY Optional Field 1 (OF1).`,
                  color: 'var(--badge-purple-text)'
                },
                {
                  step: '3',
                  title: 'Party & Supplier Account',
                  desc: `Party: ${selectedBusyParty?.name || parsed.header.party} (${selectedBusyParty?.masterCode ? `Code ${selectedBusyParty.masterCode}` : 'BUSY Linked'}).`,
                  color: 'var(--accent-info)'
                },
                {
                  step: '4',
                  title: 'Tax Type: NILL RATED & PCS Unit',
                  desc: `Tax Type is set to "${taxType}" (Defaulted to Nil Rated). Unit is PCS for every row.`,
                  color: 'var(--accent-success)'
                },
                {
                  step: '5',
                  title: 'Bill Sundries: TCS & Discount',
                  desc: `TCS: ₹${sundryCalculations.tcsAmount} | Discount: ₹${sundryCalculations.discountAmount} | Net Payable: ₹${sundryCalculations.netPayable.toLocaleString('en-IN')}.`,
                  color: 'var(--accent-warning)'
                },
              ].map(s => (
                <div
                  key={s.step}
                  style={{
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    borderLeft: `3px solid ${s.color}`,
                    borderRadius: 'var(--radius-md)',
                    padding: '0.85rem 1rem',
                    display: 'flex',
                    gap: '0.75rem',
                    alignItems: 'flex-start'
                  }}
                >
                  <div style={{ width: 24, height: 24, borderRadius: '50%', background: s.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.72rem', fontWeight: 900, flexShrink: 0 }}>
                    {s.step}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.2rem', fontSize: '0.82rem' }}>{s.title}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{s.desc}</div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: '1.5rem', display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={handlePushToBusy}
                disabled={pushing}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontWeight: 800,
                  background: 'linear-gradient(135deg,#10b981,#059669)',
                  border: 'none',
                  boxShadow: '0 4px 14px rgba(16,185,129,0.35)'
                }}
              >
                <Send size={16} /> {pushing ? 'Recording in BUSY...' : `⚡ Push to BUSY (Record Purchase Bill — ₹${sundryCalculations.netPayable.toLocaleString('en-IN')})`}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={handleCopyForBusy}
                style={{ fontWeight: 600 }}
              >
                <Copy size={15} /> Copy for BUSY (Grid Paste)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={handleExportExcel}
              >
                <FileSpreadsheet size={15} /> Export Clean Excel
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-lg"
                onClick={() => { setParsed(null); setParseError(''); setPushedBill(null); }}
              >
                <RotateCcw size={15} /> Parse Another TP
              </button>
            </div>
          </div>
        </div>

      </>)}
    </div>
  );
}

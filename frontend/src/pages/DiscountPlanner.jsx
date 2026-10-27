/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  Percent, Plus, Trash2, Edit3, Save, X, RefreshCw,
  ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, Clock,
  Package, CreditCard, BarChart2, ArrowRight, Zap, Search,
  Users, Tag, Building2, RotateCcw, Sliders, DollarSign,
  TrendingUp, Layers, Calendar, Award, Gift, FileText, Check, Bookmark,
  Bell, Copy, Send
} from 'lucide-react';

/* ─── Constants ────────────────────────────────────────────────────────────── */
const STORAGE_KEY = 'discountPlannerRules_v3';
const HOST = window.location.hostname;
const BASE = `http://${HOST}:3001`;

/* ─── Formatters ───────────────────────────────────────────────────────────── */
const fmtINR = v =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
const fmtQty = v =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);

/* ─── Theme tokens (BusySync System Unified) ────────────────────────────────── */
const C = {
  accent:       'var(--accent-primary, #3b82f6)',
  accentHover:  'var(--accent-primary-hover, #2563eb)',
  success:      'var(--accent-success, #10b981)',
  warning:      'var(--accent-warning, #f59e0b)',
  danger:       'var(--accent-danger, #ef4444)',
  teal:         'var(--accent-info, #38bdf8)',
  purple:       '#a855f7',
  border:       'var(--border-subtle, rgba(255,255,255,0.07))',
  borderStrong: 'var(--border-strong, rgba(255,255,255,0.13))',
  bgPrimary:    'var(--bg-primary, #09090b)',
  bgSecondary:  'var(--bg-secondary, #18181b)',
  bgTertiary:   'var(--bg-tertiary, #27272a)',
  text:         'var(--text-primary, #f4f4f5)',
  sub:          'var(--text-secondary, #a1a1aa)',
  tert:         'var(--text-tertiary, #71717a)',
  glassBg:      'var(--bg-secondary, #18181b)',
  glassBgSubtle:'var(--glass-bg-subtle, rgba(255,255,255,0.02))',
  glassBgHover: 'var(--glass-bg-hover, rgba(255,255,255,0.04))',
};

/* ─── Shared Styles (Unified with design-system.css) ───────────────────────── */
const S = {
  input: {
    width: '100%',
    padding: '0.5rem 0.75rem',
    background: 'var(--bg-primary, #09090b)',
    border: 'var(--border-subtle, 1px solid rgba(255,255,255,0.08))',
    borderRadius: 'var(--radius-md, 8px)',
    color: 'var(--text-primary, #f4f4f5)',
    fontSize: '0.84rem',
    outline: 'none',
    fontFamily: 'var(--font-body, inherit)',
    boxSizing: 'border-box',
    transition: 'border-color var(--transition-fast), box-shadow var(--transition-fast)',
  },
  label: {
    display: 'block',
    fontSize: '0.7rem',
    fontWeight: 600,
    color: 'var(--text-secondary, #a1a1aa)',
    marginBottom: '0.35rem',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  card: {
    background: 'var(--bg-secondary, #18181b)',
    border: 'var(--border-subtle, 1px solid rgba(255,255,255,0.07))',
    borderRadius: 'var(--radius-lg, 12px)',
    padding: '1.25rem',
    boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.4))',
  },
  chip: (color, bg) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    padding: '0.2rem 0.6rem',
    borderRadius: '999px',
    fontSize: '0.72rem',
    fontWeight: 600,
    color,
    background: bg || `${color}15`,
    border: `1px solid ${color}30`,
  }),
  iconBtn: {
    background: 'var(--bg-tertiary, #27272a)',
    border: 'var(--border-subtle, 1px solid rgba(255,255,255,0.08))',
    borderRadius: 'var(--radius-md, 8px)',
    padding: '0.45rem',
    cursor: 'pointer',
    color: 'var(--text-secondary, #a1a1aa)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all var(--transition-fast)',
  },
};

/* ─── Seasonal Date Presets & Custom Schemes ─────────────────────────────── */
export function getCurrentPeriodDefaults() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-12 (Jan=1, Dec=12)

  // Indian Financial Year: April 1 to March 31
  const fyStartYear = month >= 4 ? year : year - 1;
  const fyEndYear = fyStartYear + 1;
  const currentFyStart = `${fyStartYear}-04-01`;
  const currentFyEnd = `${fyEndYear}-03-31`;
  const fyLabel = `FY ${String(fyStartYear).slice(-2)}-${String(fyEndYear).slice(-2)}`;

  // Season: Kharif is April 1 to Sept 30. Rabi is Oct 1 to March 31.
  const isKharif = month >= 4 && month <= 9;
  const currentSeasonStart = isKharif ? `${fyStartYear}-04-01` : `${fyStartYear}-10-01`;
  const currentSeasonEnd = isKharif ? `${fyStartYear}-09-30` : `${fyEndYear}-03-31`;
  const seasonName = isKharif ? `Kharif ${fyStartYear}` : `Rabi ${fyStartYear}-${String(fyEndYear).slice(-2)}`;

  return {
    fyStartYear,
    fyEndYear,
    currentFyStart,
    currentFyEnd,
    fyLabel,
    currentSeasonStart,
    currentSeasonEnd,
    seasonName,
    isKharif,
  };
}

const _pDef = getCurrentPeriodDefaults();

const DATE_PRESETS = [
  {
    id: 'current_season',
    label: `🌿 Current Season (${_pDef.seasonName})`,
    getDates: () => {
      const p = getCurrentPeriodDefaults();
      return { start: p.currentSeasonStart, end: p.currentSeasonEnd };
    },
  },
  {
    id: 'current_fy',
    label: `📅 Current Year (${_pDef.fyLabel})`,
    getDates: () => {
      const p = getCurrentPeriodDefaults();
      return { start: p.currentFyStart, end: p.currentFyEnd };
    },
  },
  {
    id: 'all',
    label: 'All Time',
    getDates: () => ({ start: '', end: '' }),
  },
  {
    id: 'kharif_curr',
    label: `Kharif ${_pDef.fyStartYear}`,
    getDates: () => {
      const p = getCurrentPeriodDefaults();
      return { start: `${p.fyStartYear}-04-01`, end: `${p.fyStartYear}-09-30` };
    },
  },
  {
    id: 'rabi_curr',
    label: `Rabi ${_pDef.fyStartYear}-${String(_pDef.fyEndYear).slice(-2)}`,
    getDates: () => {
      const p = getCurrentPeriodDefaults();
      return { start: `${p.fyStartYear}-10-01`, end: `${p.fyEndYear}-03-31` };
    },
  },
  {
    id: 'this_month',
    label: 'This Month',
    getDates: () => {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
      return { start: `${y}-${m}-01`, end: `${y}-${m}-${String(lastDay).padStart(2, '0')}` };
    },
  },
];

const OTHER_DISCOUNT_TYPES = [
  { id: 'flat_amount', label: '₹ Flat Lump-sum (e.g. Early Bird / Season Bonus)', unit: '₹' },
  { id: 'per_packet', label: '₹ per Net Sales Unit (Retail Push)', unit: '₹/unit' },
  { id: 'per_purchase_packet', label: '₹ per Net Purchase Unit (Freight / Seed Subsidy)', unit: '₹/unit' },
  { id: 'percentage_turnover', label: '% of Net Sales Turnover (TOD)', unit: '%' },
  { id: 'percentage_purchase', label: '% of Net Purchase Value', unit: '%' },
];

/* ─── Empty Rule Template ──────────────────────────────────────────────────── */
const EMPTY_RULE = {
  id: null,
  partyNames: [],            // array of { masterCode, name }
  
  // Date period (optional default period for rule)
  startDate: '',
  endDate: '',

  // Advance Booking (ABS)
  advanceBookingAmt: 0,      // Pre-season / ABS advance payment
  advanceIncentiveType: 'per_packet', // 'per_packet' | 'percentage'
  advanceIncentiveRate: 0,   // ₹ per packet/unit OR % on advance amount

  // Cash Discount
  cashDiscountMode: 'flat', // 'flat' | 'date_wise'
  cashDiscountPct: 7,
  paymentDueDay: 20,
  dateWiseCashDiscounts: [], // array of { id, startDate, endDate, discountPct, label }

  // Product / Volume Discount & Quantity Slabs (Disabled by default, only active when client adds it)
  volumeDiscountMode: 'none', // 'none' (disabled) | 'single' (minQty threshold) | 'slabs' (tiered slabs)
  productDiscountPerUnit: 0,
  productDiscountMinQty: 0,
  quantitySlabs: [],         // array of { id, minQty, maxQty, discountPerUnit }

  // Other Discount Creator (dynamic custom discounts)
  otherDiscounts: [],        // array of { id, name, type, value, conditionMinQty, conditionMinValue, notes }

  // Scope
  eligibilityType: 'all', // 'all' (entire supplier) | 'manufacturer' | 'category' | 'item'
  manufacturer: '',
  category: '',
  selectedItems: [],         // array of { itemCode, name }
  notes: '',

  // Account Opening Balance option
  includeOpeningBalance: true,
  openingBalanceAmt: 0,
};

/* ─── Helper: Get Cash Discount Rate for a Specific Date based on Rule ─────── */
const getCashDiscountRateForDate = (rule, paymentDateStr) => {
  if (!rule) return { rate: 0, label: 'No Rule' };
  const fallbackPct = Number(rule.cashDiscountPct) || 0;
  if (rule.cashDiscountMode !== 'date_wise' || !Array.isArray(rule.dateWiseCashDiscounts) || rule.dateWiseCashDiscounts.length === 0) {
    return { rate: fallbackPct, label: `${fallbackPct}% (Flat)` };
  }

  if (!paymentDateStr) {
    return { rate: fallbackPct, label: `${fallbackPct}% (Default)` };
  }

  const pDate = new Date(paymentDateStr);
  if (isNaN(pDate.getTime())) {
    return { rate: fallbackPct, label: `${fallbackPct}% (Default)` };
  }

  // Check matching date slabs
  for (const slab of rule.dateWiseCashDiscounts) {
    const sDate = slab.startDate ? new Date(slab.startDate) : null;
    const eDate = slab.endDate ? new Date(slab.endDate) : null;

    let matchStart = true;
    if (sDate && !isNaN(sDate.getTime())) {
      const sStart = new Date(sDate);
      sStart.setHours(0, 0, 0, 0);
      matchStart = pDate >= sStart;
    }

    let matchEnd = true;
    if (eDate && !isNaN(eDate.getTime())) {
      const eEnd = new Date(eDate);
      eEnd.setHours(23, 59, 59, 999);
      matchEnd = pDate <= eEnd;
    }

    if (matchStart && matchEnd) {
      const rate = Number(slab.discountPct) || 0;
      return {
        rate,
        label: slab.label || `Up to ${slab.endDate ? new Date(slab.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Date'} (${rate}%)`,
        slabId: slab.id,
      };
    }
  }

  return { rate: fallbackPct, label: `${fallbackPct}% (Default fallback)` };
};

/* ─── Helper: Compute Cash Discount Deadlines & Expiry Alert ──────────────── */
const computeCashDiscountAlert = (rule, closingBal, customDateStr = null) => {
  if (!rule) return null;
  const balance = Math.max(0, Number(closingBal) || 0);

  const now = customDateStr ? new Date(customDateStr) : new Date();
  now.setHours(0, 0, 0, 0);

  // If date_wise mode:
  if (rule.cashDiscountMode === 'date_wise' && Array.isArray(rule.dateWiseCashDiscounts) && rule.dateWiseCashDiscounts.length > 0) {
    const validSlabs = rule.dateWiseCashDiscounts
      .filter(s => s && s.endDate && !isNaN(new Date(s.endDate).getTime()))
      .sort((a, b) => new Date(a.endDate) - new Date(b.endDate));

    if (validSlabs.length === 0) return null;

    let activeSlab = null;
    let nextSlab = null;
    let activeIdx = -1;

    for (let i = 0; i < validSlabs.length; i++) {
      const s = validSlabs[i];
      const sEnd = new Date(s.endDate);
      sEnd.setHours(23, 59, 59, 999);

      if (now <= sEnd) {
        activeSlab = s;
        activeIdx = i;
        nextSlab = validSlabs[i + 1] || null;
        break;
      }
    }

    // All slabs expired
    if (!activeSlab) {
      const lastSlab = validSlabs[validSlabs.length - 1];
      const fallbackPct = Number(rule.cashDiscountPct) || 0;
      return {
        status: 'expired',
        isExpired: true,
        urgency: 'expired',
        currentPct: fallbackPct,
        activeSlabLabel: 'Expired Slabs',
        deadlineStr: lastSlab.endDate,
        allSlabs: validSlabs,
        savingsNow: Math.round(balance * (fallbackPct / 100) * 100) / 100,
        lossIfDelayed: 0,
        daysLeft: 0,
        dropLoss: 0,
      };
    }

    // Active slab found
    const deadline = new Date(activeSlab.endDate);
    deadline.setHours(23, 59, 59, 999);
    const msDiff = deadline.getTime() - now.getTime();
    const daysLeft = Math.max(0, Math.ceil(msDiff / (1000 * 60 * 60 * 24)));

    const currentPct = Number(activeSlab.discountPct) || 0;
    const nextPct = nextSlab ? (Number(nextSlab.discountPct) || 0) : (Number(rule.cashDiscountPct) || 0);

    const savingsNow = Math.round(balance * (currentPct / 100) * 100) / 100;
    const savingsNext = Math.round(balance * (nextPct / 100) * 100) / 100;
    const dropLoss = Math.max(0, savingsNow - savingsNext);

    let urgency = 'normal';
    if (daysLeft <= 3) urgency = 'critical';
    else if (daysLeft <= 7) urgency = 'warning';

    return {
      status: 'active',
      isExpired: false,
      urgency,
      daysLeft,
      deadlineStr: activeSlab.endDate,
      currentPct,
      nextPct,
      savingsNow,
      savingsNext,
      dropLoss,
      activeSlab,
      nextSlab,
      allSlabs: validSlabs,
      activeIdx,
    };
  }

  // Flat mode with paymentDueDay
  const fallbackPct = Number(rule.cashDiscountPct) || 0;
  if (fallbackPct <= 0) return null;

  const dueDay = parseInt(rule.paymentDueDay, 10) || 20;
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDay = now.getDate();

  let targetYear = currentYear;
  let targetMonth = currentMonth;
  let isPastThisMonth = false;

  if (currentDay <= dueDay) {
    targetYear = currentYear;
    targetMonth = currentMonth;
  } else {
    isPastThisMonth = true;
    targetMonth = currentMonth + 1;
    if (targetMonth > 11) {
      targetMonth = 0;
      targetYear++;
    }
  }

  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const effectiveDueDay = Math.min(dueDay, lastDayOfTargetMonth);
  const targetDate = new Date(targetYear, targetMonth, effectiveDueDay, 23, 59, 59, 999);

  const msDiff = targetDate.getTime() - now.getTime();
  const daysLeft = Math.max(0, Math.ceil(msDiff / (1000 * 60 * 60 * 24)));

  const savingsNow = Math.round(balance * (fallbackPct / 100) * 100) / 100;
  const dropLoss = savingsNow;

  let urgency = 'normal';
  if (daysLeft <= 3) urgency = 'critical';
  else if (daysLeft <= 7) urgency = 'warning';

  return {
    status: 'active',
    isFlat: true,
    isExpired: false,
    urgency,
    daysLeft,
    dueDay,
    deadlineStr: `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(effectiveDueDay).padStart(2, '0')}`,
    currentPct: fallbackPct,
    nextPct: 0,
    savingsNow,
    savingsNext: 0,
    dropLoss,
    isPastThisMonth,
  };
};

/* ════════════════════════════════════════════════════════════════════════════
   REUSABLE: Multi-Select Picker
   ════════════════════════════════════════════════════════════════════════════ */
const MultiPicker = ({
  label, icon, placeholder,
  selected, onToggle, onRemove,
  options, loading: optLoading,
  searchValue, onSearchChange,
  displayKey = 'name', valueKey = 'masterCode',
  subKey = null, maxDropdown = 2500,
  onRefresh = null,
}) => {
  const [open, setOpen] = useState(false);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'suppliers' | 'creditors'
  const ref = useRef(null);

  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const suppliersCount = options.filter(o => o.purchaseCount > 0 && !o.isAll).length;
  const creditorsCount = options.filter(o => o.isSupplier && !o.isAll).length;

  const baseOptions = options.filter(o => {
    if (o.isAll) return true;
    if (filterMode === 'suppliers') return o.purchaseCount > 0;
    if (filterMode === 'creditors') return o.isSupplier;
    return true;
  });

  const filtered = baseOptions.filter(o => {
    const term = (searchValue || '').toLowerCase();
    if (!term) return true;
    const nameMatch = (o[displayKey] || '').toLowerCase().includes(term);
    const subMatch = subKey && (o[subKey] || '').toLowerCase().includes(term);
    return nameMatch || subMatch;
  }).slice(0, maxDropdown);

  const isSelected = o => selected.some(s => s[valueKey] === o[valueKey]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {label && <label style={S.label}>{icon && <span style={{ marginRight: 4 }}>{icon}</span>}{label}</label>}

      {/* Selected chips */}
      {selected.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}>
          {selected.map(s => {
            const isAll = s.isAll || s[valueKey] === 'ALL' || (s[displayKey] || '').toLowerCase() === 'all suppliers';
            return (
              <span key={s[valueKey]} style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                padding: '0.22rem 0.55rem 0.22rem 0.65rem', borderRadius: '999px',
                background: isAll ? 'rgba(99,102,241,0.25)' : 'rgba(129,140,248,0.15)',
                border: isAll ? '1px solid rgba(99,102,241,0.6)' : '1px solid rgba(129,140,248,0.35)',
                fontSize: '0.75rem', fontWeight: 600, color: isAll ? '#a5b4fc' : C.accent,
              }}>
                {isAll && '🌐 '}
                {s[displayKey]}
                <button onClick={() => onRemove(s)} style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: C.sub, padding: 0, display: 'flex', lineHeight: 1,
                }}><X size={11} /></button>
              </span>
            );
          })}
        </div>
      )}

      {/* Search input */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Search size={13} style={{ position: 'absolute', left: 10, color: C.tert, pointerEvents: 'none' }} />
        <input
          type="text"
          placeholder={placeholder || `Search from ${options.length} accounts...`}
          value={searchValue || ''}
          onChange={e => { onSearchChange(e.target.value); if (!open) setOpen(true); }}
          onFocus={() => setOpen(true)}
          style={{ ...S.input, paddingLeft: '2rem', paddingRight: onRefresh ? '4rem' : '2.2rem' }}
        />
        <div style={{ position: 'absolute', right: 8, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          {onRefresh && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); onRefresh(); }}
              style={{
                background: 'none', border: 'none', cursor: 'pointer', color: C.sub,
                display: 'flex', alignItems: 'center', padding: '0.2rem',
              }}
              title="Refresh Accounts from Server"
            >
              <RefreshCw size={13} />
            </button>
          )}
          <button onClick={() => setOpen(v => !v)} style={{
            background: 'none', border: 'none', cursor: 'pointer', color: C.tert, display: 'flex',
          }}>
            {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {/* Dropdown */}
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 200,
          background: 'var(--bg-secondary, #0f172a)', border: `1px solid ${C.border}`,
          borderRadius: '0.6rem', marginTop: 4, maxHeight: 320, overflowY: 'auto',
          boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
        }}>
          {/* Quick Filter Tabs if options have suppliers/creditors */}
          {suppliersCount > 0 && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.65rem',
              borderBottom: `1px solid ${C.border}`, background: 'rgba(255,255,255,0.04)',
              fontSize: '0.72rem', flexWrap: 'wrap', position: 'sticky', top: 0, zIndex: 10,
              backdropFilter: 'blur(8px)',
            }}>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                style={{
                  padding: '0.18rem 0.55rem', borderRadius: '4px', border: 'none', cursor: 'pointer',
                  background: filterMode === 'all' ? C.accent : 'rgba(255,255,255,0.06)',
                  color: filterMode === 'all' ? '#fff' : C.sub,
                  fontSize: '0.7rem', fontWeight: filterMode === 'all' ? 700 : 500,
                }}>
                All ({options.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('suppliers')}
                style={{
                  padding: '0.18rem 0.55rem', borderRadius: '4px', border: 'none', cursor: 'pointer',
                  background: filterMode === 'suppliers' ? '#22c55e' : 'rgba(34,197,94,0.12)',
                  color: filterMode === 'suppliers' ? '#000' : '#4ade80',
                  fontSize: '0.7rem', fontWeight: filterMode === 'suppliers' ? 700 : 500,
                }}>
                ⚡ Suppliers ({suppliersCount})
              </button>
              {creditorsCount > suppliersCount && (
                <button
                  type="button"
                  onClick={() => setFilterMode('creditors')}
                  style={{
                    padding: '0.18rem 0.55rem', borderRadius: '4px', border: 'none', cursor: 'pointer',
                    background: filterMode === 'creditors' ? '#a855f7' : 'rgba(168,85,247,0.12)',
                    color: filterMode === 'creditors' ? '#fff' : '#c084fc',
                    fontSize: '0.7rem', fontWeight: filterMode === 'creditors' ? 700 : 500,
                  }}>
                  Creditors ({creditorsCount})
                </button>
              )}
              <span style={{ marginLeft: 'auto', fontSize: '0.67rem', color: C.tert }}>
                Showing {filtered.length} of {baseOptions.length}
              </span>
            </div>
          )}

          {optLoading ? (
            <div style={{ padding: '1rem', textAlign: 'center', color: C.sub, fontSize: '0.78rem' }}>Loading accounts…</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '1rem', textAlign: 'center', color: C.tert, fontSize: '0.78rem' }}>
              {searchValue ? `No matches found for "${searchValue}"` : 'No accounts available'}
            </div>
          ) : (
            filtered.map(o => {
              const sel = isSelected(o);
              const isAll = o.isAll || o[valueKey] === 'ALL';
              return (
                <button key={o[valueKey]} onClick={() => { onToggle(o); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.6rem',
                    width: '100%', textAlign: 'left', padding: '0.55rem 0.85rem',
                    background: sel ? 'rgba(129,140,248,0.1)' : isAll ? 'rgba(99,102,241,0.06)' : 'none',
                    border: 'none',
                    borderBottom: `1px solid ${C.border}40`, cursor: 'pointer',
                    color: C.text, fontSize: '0.82rem',
                  }}
                  onMouseOver={e => { if (!sel) e.currentTarget.style.background = isAll ? 'rgba(99,102,241,0.12)' : 'rgba(255,255,255,0.04)'; }}
                  onMouseOut={e => { if (!sel) e.currentTarget.style.background = isAll ? 'rgba(99,102,241,0.06)' : 'none'; }}
                >
                  <div style={{
                    width: 16, height: 16, borderRadius: '0.3rem', flexShrink: 0,
                    border: `2px solid ${sel ? '#818cf8' : C.border}`,
                    background: sel ? '#818cf8' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {sel && <CheckCircle2 size={10} color="#fff" />}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span style={{
                        fontWeight: isAll ? 700 : (sel ? 700 : 500),
                        color: isAll ? '#a5b4fc' : (sel ? C.accent : C.text),
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                      }}>
                        {isAll && '🌐 '}{o[displayKey]}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                        {isAll && (
                          <span style={{ fontSize: '0.62rem', padding: '0.1rem 0.4rem', borderRadius: '4px', background: 'rgba(99,102,241,0.25)', color: '#818cf8', fontWeight: 700 }}>
                            UNIVERSAL
                          </span>
                        )}
                        {o.purchaseCount > 0 && !isAll && (
                          <span style={{ fontSize: '0.62rem', padding: '0.1rem 0.4rem', borderRadius: '4px', background: 'rgba(34,197,94,0.15)', color: '#4ade80', fontWeight: 600 }}>
                            {o.purchaseCount} purchases
                          </span>
                        )}
                      </div>
                    </div>
                    {subKey && o[subKey] && (
                      <div style={{ fontSize: '0.67rem', color: isAll ? '#818cf899' : C.tert }}>{o[subKey]}</div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ════════════════════════════════════════════════════════════════════════════ */
const DiscountPlanner = () => {

  /* ── State ─────────────────────────────────────────────────────────────── */
  const [activeTab, setActiveTab] = useState('calculator');
  const [rules, setRules] = useState([]);
  const [editingRule, setEditingRule] = useState(null);
  const [ruleForm, setRuleForm] = useState({ ...EMPTY_RULE });

  // Calculator
  const [selectedRuleId, setSelectedRuleId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState('');
  const [isSyncingBusy, setIsSyncingBusy] = useState(false);
  const [syncProgressMsg, setSyncProgressMsg] = useState('');
  const [refreshSuccessMsg, setRefreshSuccessMsg] = useState('');
  const [summary, setSummary] = useState(null);
  const [calcError, setCalcError] = useState('');

  // Ref to allow saveRule and other callbacks to trigger calculation without circular hook dependency
  const runCalculationRef = useRef(null);

  // Date filter state (Default period is Current Season & Current Year)
  const defaultPeriod = useMemo(() => getCurrentPeriodDefaults(), []);
  const [startDate, setStartDate]   = useState(defaultPeriod.currentSeasonStart);
  const [endDate, setEndDate]       = useState(defaultPeriod.currentSeasonEnd);
  const [datePreset, setDatePreset] = useState('current_season');

  // Advance booking & incentive simulation
  const [customAdvanceBooking, setCustomAdvanceBooking] = useState(0);
  const [advanceIncentiveRate, setAdvanceIncentiveRate] = useState(0);
  const [advanceIncentiveType, setAdvanceIncentiveType] = useState('per_packet');
  const [plannedPayment, setPlannedPayment]             = useState(''); // optional custom payment simulation
  const [includeBookingInTotal, setIncludeBookingInTotal] = useState(true); // toggle whether booking discount is added to total discount KPI
  const [paymentSettings, setPaymentSettings]           = useState({}); // { [voucherKey]: { mode: 'full'|'partial'|'exclude', customAmount, customPct } }
  const [simulatedPaymentDate, setSimulatedPaymentDate] = useState(() => new Date().toISOString().slice(0, 10)); // target payment date for CD slab evaluation
  const [copyFeedback, setCopyFeedback]                 = useState(''); // temporary feedback for reminder copy

  // Supplier Account Opening Balance simulation
  const [includeOpeningBal, setIncludeOpeningBal]       = useState(true); // default to true so Busy opening balance is included in discount calculations
  const [customOpeningBal, setCustomOpeningBal]         = useState(''); // custom override for opening balance (empty uses Busy ERP balance)
  const [openingBalUsage, setOpeningBalUsage]           = useState({
    mode: 'none', // 'none' (standard ledger due) | 'abs' (use in Advance Booking Scheme) | 'cd' (use in Cash Discount) | 'split' (split between ABS and CD)
    absAmount: '',
    cdAmount: '',
    customCdPct: '',
  });

  // Database Persistence: Saved Calculations
  const [savedCalculations, setSavedCalculations]       = useState([]);
  const [savedCalcLoading, setSavedCalcLoading]         = useState(false);
  const [showSaveModal, setShowSaveModal]               = useState(false);
  const [saveForm, setSaveForm]                         = useState({ title: '', notes: '', status: 'SAVED' });
  const [isSavingCalc, setIsSavingCalc]                 = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg]             = useState('');
  const [viewingSavedCalc, setViewingSavedCalc]         = useState(null);
  const [savedCalcSearch, setSavedCalcSearch]           = useState('');
  const [savedCalcStatusFilter, setSavedCalcStatusFilter] = useState('ALL');

  // Meta lists (loaded once)
  const [allParties, setAllParties]       = useState([]);
  const [allManufacturers, setAllManufacturers] = useState([]);
  const [allCategories, setAllCategories] = useState([]);
  const [allItems, setAllItems]           = useState([]);
  const [metaLoading, setMetaLoading]     = useState(false);
  const [metaError, setMetaError]         = useState('');
  const [metaLoadCount, setMetaLoadCount] = useState(0); // bump to retry

  // Search strings for pickers
  const [partySearch, setPartySearch]   = useState('');
  const [itemSearch, setItemSearch]     = useState('');

  // UI collapse
  const [showItemBreakdown, setShowItemBreakdown] = useState(true);
  const [showPaymentLog, setShowPaymentLog]       = useState(true);
  const [showReturnsLog, setShowReturnsLog]       = useState(false);
  const [_showPurchasesLog, _setShowPurchasesLog]   = useState(false);

  /* ── Party normalization helper ────────────────────────────────────────── */
  const getRulePartyNames = useCallback(rule => {
    if (!rule) return [];
    if (Array.isArray(rule.partyNames) && rule.partyNames.length > 0) {
      return rule.partyNames.map(p => (typeof p === 'string' ? p : p.name)).filter(Boolean);
    }
    if (rule.partyName) return [rule.partyName];
    return [];
  }, []);

  /* ── Load rules (Database backed with localStorage cache) ──────────────── */
  const loadRulesFromDb = useCallback(async () => {
    try {
      const res = await fetch(`${BASE}/api/discount-planner/rules?_t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const dbRules = await res.json();
        if (Array.isArray(dbRules) && dbRules.length > 0) {
          const cleaned = dbRules.map(r => {
            if (r.openingBalanceAmt && r.advanceBookingAmt && Number(r.openingBalanceAmt) === Number(r.advanceBookingAmt)) {
              return { ...r, openingBalanceAmt: 0 };
            }
            return r;
          });
          setRules(cleaned);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
          setSelectedRuleId(prev => prev || cleaned[0].id);
          return cleaned;
        }
      }
    } catch  {}

    // Fallback to localStorage and sync to DB
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const normalized = (parsed || []).map(r => {
          let item = { ...r };
          if ((!item.partyNames || item.partyNames.length === 0) && item.partyName) {
            item.partyNames = [{ masterCode: item.partyMasterCode || '', name: item.partyName }];
          }
          if (item.openingBalanceAmt && item.advanceBookingAmt && Number(item.openingBalanceAmt) === Number(item.advanceBookingAmt)) {
            item.openingBalanceAmt = 0;
          }
          return item;
        });
        setRules(normalized);
        if (normalized.length > 0) {
          setSelectedRuleId(prev => prev || normalized[0].id);
        }
        normalized.forEach(r => {
          fetch(`${BASE}/api/discount-planner/rules`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(r),
          }).catch(() => {});
        });
        return normalized;
      }
    } catch  {}
    return [];
  }, []);

  useEffect(() => {
    loadRulesFromDb();
  }, [loadRulesFromDb]);

  const persistRules = updated => {
    setRules(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  /* ── Load meta (parties, manufacturers, categories, items) ─────────────── */
  useEffect(() => {
    const load = async () => {
      setMetaLoading(true);
      setMetaError('');
      try {
        const ts = Date.now();
        const [pRes, mRes, cRes, iRes] = await Promise.all([
          fetch(`${BASE}/api/discount-planner/parties?_t=${ts}`),
          fetch(`${BASE}/api/discount-planner/manufacturers?_t=${ts}`),
          fetch(`${BASE}/api/discount-planner/categories?_t=${ts}`),
          fetch(`${BASE}/api/discount-planner/items?_t=${ts}`),
        ]);
        if (pRes.ok) setAllParties(await pRes.json());
        else setMetaError(`Parties API error: ${pRes.status}`);
        if (mRes.ok) setAllManufacturers(await mRes.json());
        if (cRes.ok) setAllCategories(await cRes.json());
        if (iRes.ok) setAllItems(await iRes.json());
      } catch (err) {
        setMetaError(`Cannot connect to backend (${err.message}). Make sure the BusySync server is running.`);
      }
      setMetaLoading(false);
    };
    load();
  }, [metaLoadCount]);

  /* ── Item list filtered by current mfg / category selection ────────────── */
  const filteredItems = useMemo(() => {
    let list = allItems;
    if (ruleForm.eligibilityType === 'manufacturer' && ruleForm.manufacturer) {
      list = list.filter(i => (i.mfgData || '').toLowerCase().includes(ruleForm.manufacturer.toLowerCase()));
    }
    if (ruleForm.eligibilityType === 'category' && ruleForm.category) {
      list = list.filter(i => (i.parentGrp || '').toLowerCase().includes(ruleForm.category.toLowerCase()));
    }
    if (itemSearch) {
      const t = itemSearch.toLowerCase();
      list = list.filter(i => (i.name || '').toLowerCase().includes(t) || (i.itemCode || '').toLowerCase().includes(t));
    }
    return list.slice(0, 1500);
  }, [allItems, ruleForm.eligibilityType, ruleForm.manufacturer, ruleForm.category, itemSearch]);

  /* ── Rule CRUD ──────────────────────────────────────────────────────────── */
  const startNewRule = () => {
    setEditingRule('new');
    setRuleForm({ ...EMPTY_RULE, id: Date.now().toString() });
    setPartySearch('');
    setItemSearch('');
    setMetaLoadCount(c => c + 1);
  };

  const startEditRule = rule => {
    setEditingRule(rule.id);
    setRuleForm({ ...rule });
    setPartySearch('');
    setItemSearch('');
    setMetaLoadCount(c => c + 1);
  };

  const cancelEdit = () => { setEditingRule(null); };

  const saveRule = () => {
    if (!ruleForm.partyNames || ruleForm.partyNames.length === 0)
      return toast.error('Please select at least one supplier / party.');
    const isNew = editingRule === 'new';
    const updated = isNew
      ? [...rules, ruleForm]
      : rules.map(r => r.id === editingRule ? ruleForm : r);
    persistRules(updated);
    // Also sync rule to database
    fetch(`${BASE}/api/discount-planner/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ruleForm),
    }).catch(err => console.error('Failed to sync rule to DB:', err));
    setEditingRule(null);

    // Immediately select and re-calculate with the freshly saved rule
    setSelectedRuleId(ruleForm.id);
    if (runCalculationRef.current) {
      runCalculationRef.current(
        ruleForm.advanceBookingAmt,
        { startDate: ruleForm.startDate || '', endDate: ruleForm.endDate || '' },
        ruleForm,
        true
      );
    }
  };

  const deleteRule = id => {
    if (!window.confirm('Delete this discount rule?')) return;
    persistRules(rules.filter(r => r.id !== id));
    fetch(`${BASE}/api/discount-planner/rules/${id}`, { method: 'DELETE' }).catch(() => {});
    if (selectedRuleId === id) { setSelectedRuleId(null); setSummary(null); }
  };

  /* ── Calculations Database Persistence ─────────────────────────────────── */
  const loadSavedCalculations = useCallback(async () => {
    setSavedCalcLoading(true);
    try {
      const res = await fetch(`${BASE}/api/discount-planner/calculations`);
      if (res.ok) {
        const data = await res.json();
        setSavedCalculations(data || []);
      }
    } catch (err) {
      console.error('Failed to load calculations from database:', err);
    } finally {
      setSavedCalcLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSavedCalculations();
  }, [loadSavedCalculations]);

  const handleSaveCalculation = async e => {
    if (e) e.preventDefault();
    if (!summary || !discountResult || !selectedRule) return;
    setIsSavingCalc(true);
    try {
      const dr = discountResult;
      const payload = {
        title: saveForm.title || `${getRulePartyNames(selectedRule).join(', ')} - Discount Plan`,
        partyNames: getRulePartyNames(selectedRule),
        ruleId: selectedRule.id ? String(selectedRule.id) : null,
        ruleName: getRulePartyNames(selectedRule).join(' + '),
        startDate: startDate || null,
        endDate: endDate || null,
        datePreset: datePreset || null,

        grossPurchaseValue: dr.grossPurchaseValue,
        purchaseReturnValue: dr.purchaseReturnValue,
        netPurchaseValue: dr.netPurchaseValue,
        totalPurchaseQty: dr.totalPurchaseQty,
        grossSalesQty: dr.grossSalesQty,
        salesReturnQty: dr.salesReturnQty,
        totalSalesQty: dr.totalSalesQty,
        totalPaymentsMade: dr.actualPayments,
        advanceBookingAmt: dr.advancePaid,
        closingBalance: dr.closingBal,
        openingBalanceAmt: dr.effectiveOpeningBal || 0,
        includeOpeningBalance: Boolean(dr.includeOpeningBal),

        advanceIncentiveEarned: dr.advanceIncentiveEarned,
        plannedPaymentAmt: dr.simulatedPaymentAmt,
        remainingBalance: dr.remainingBalanceAfterPayment,
        netCashNeeded: dr.netCashNeededForPayment,

        cashDiscountPct: dr.cashDiscountPct,
        cashDiscountFromPayments: dr.totalCashDiscountFromPayments,
        cashDiscountOnClosing: dr.cashDiscountEarnedOnPayment,
        combinedCashDiscount: dr.combinedCashDiscountEarned,
        volumeDiscountEarned: dr.productDiscountEarned,
        otherDiscountsEarned: dr.totalOtherDiscountsEarned,
        totalDiscountEarned: dr.simulatedTotalDiscount,
        includeBookingInTotal: Boolean(dr.includeBookingInTotal),

        evaluatedPayments: dr.evaluatedPayments,
        itemsBreakdown: dr.itemsWithDiscounts,
        ruleSnapshot: selectedRule,
        paymentSettings: {
          ...paymentSettings,
          _openingBalUsage: openingBalUsage,
        },

        notes: saveForm.notes || '',
        status: saveForm.status || 'SAVED',
      };

      const res = await fetch(`${BASE}/api/discount-planner/calculations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Server error: ${res.status}`);
      }

      const created = await res.json();
      setShowSaveModal(false);
      setSaveSuccessMsg(`Calculation "${created.title}" saved to database successfully!`);
      setTimeout(() => setSaveSuccessMsg(''), 4500);
      loadSavedCalculations();
    } catch (err) {
      toast.error(`Error saving calculation: ${err.message}`);
    } finally {
      setIsSavingCalc(false);
    }
  };

  const handleDeleteCalculation = async (id, title) => {
    if (!window.confirm(`Delete saved calculation "${title || id}" from database?`)) return;
    try {
      const res = await fetch(`${BASE}/api/discount-planner/calculations/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSavedCalculations(prev => prev.filter(c => c.id !== id));
        if (viewingSavedCalc && viewingSavedCalc.id === id) setViewingSavedCalc(null);
      } else {
        toast.error('Failed to delete calculation from database');
      }
    } catch (err) {
      toast.error(`Error deleting calculation: ${err.message}`);
    }
  };

  const handleUpdateCalculationStatus = async (id, newStatus) => {
    try {
      const res = await fetch(`${BASE}/api/discount-planner/calculations/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setSavedCalculations(prev => prev.map(c => c.id === id ? { ...c, status: newStatus } : c));
        if (viewingSavedCalc && viewingSavedCalc.id === id) {
          setViewingSavedCalc(v => ({ ...v, status: newStatus }));
        }
      }
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleViewCalculationDetails = async id => {
    try {
      const res = await fetch(`${BASE}/api/discount-planner/calculations/${id}`);
      if (res.ok) {
        const full = await res.json();
        setViewingSavedCalc(full);
      } else {
        toast.error('Could not fetch calculation details');
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    }
  };

  const handleLoadSavedCalculation = async calcItem => {
    try {
      const res = await fetch(`${BASE}/api/discount-planner/calculations/${calcItem.id}`);
      if (!res.ok) throw new Error('Could not fetch calculation details');
      const fullCalc = await res.json();

      if (fullCalc.ruleId && rules.some(r => String(r.id) === String(fullCalc.ruleId))) {
        setSelectedRuleId(fullCalc.ruleId);
      } else if (fullCalc.ruleSnapshot && fullCalc.ruleSnapshot.id) {
        const snapshotRule = { ...fullCalc.ruleSnapshot, id: fullCalc.ruleSnapshot.id || 'snapshot_' + fullCalc.id };
        setRules(prev => (prev.some(r => r.id === snapshotRule.id) ? prev : [snapshotRule, ...prev]));
        setSelectedRuleId(snapshotRule.id);
      }

      if (fullCalc.startDate !== undefined) setStartDate(fullCalc.startDate || '');
      if (fullCalc.endDate !== undefined) setEndDate(fullCalc.endDate || '');
      if (fullCalc.datePreset) setDatePreset(fullCalc.datePreset);
      if (fullCalc.advanceBookingAmt !== undefined) setCustomAdvanceBooking(fullCalc.advanceBookingAmt);
      if (fullCalc.plannedPaymentAmt !== null && fullCalc.plannedPaymentAmt !== undefined) {
        setPlannedPayment(fullCalc.plannedPaymentAmt.toString());
      }
      if (fullCalc.paymentSettings && typeof fullCalc.paymentSettings === 'object') {
        const { _openingBalUsage, ...pureSettings } = fullCalc.paymentSettings;
        setPaymentSettings(pureSettings);
        if (_openingBalUsage && typeof _openingBalUsage === 'object') {
          setOpeningBalUsage(_openingBalUsage);
        }
      }
      if (fullCalc.includeBookingInTotal !== undefined) {
        setIncludeBookingInTotal(fullCalc.includeBookingInTotal);
      }
      if (fullCalc.includeOpeningBalance !== undefined) {
        setIncludeOpeningBal(Boolean(fullCalc.includeOpeningBalance));
      }
      if (fullCalc.openingBalanceAmt !== undefined && fullCalc.openingBalanceAmt !== null) {
        setCustomOpeningBal(fullCalc.openingBalanceAmt > 0 ? fullCalc.openingBalanceAmt.toString() : '');
      }

      setViewingSavedCalc(null);
      setActiveTab('calculator');
    } catch (err) {
      toast.error(`Failed to load calculation: ${err.message}`);
    }
  };

  /* ── Party picker helpers ────────────────────────────────────────────────── */
  const toggleParty = party => {
    const cur = ruleForm.partyNames || [];
    const exists = cur.some(p => p.masterCode === party.masterCode);
    setRuleForm(f => ({
      ...f,
      partyNames: exists
        ? cur.filter(p => p.masterCode !== party.masterCode)
        : [...cur, { masterCode: party.masterCode, name: party.name }],
    }));
  };
  const removeParty = party =>
    setRuleForm(f => ({ ...f, partyNames: (f.partyNames || []).filter(p => p.masterCode !== party.masterCode) }));

  /* ── Item picker helpers ─────────────────────────────────────────────────── */
  const toggleItem = item => {
    const cur = ruleForm.selectedItems || [];
    const exists = cur.some(i => i.itemCode === item.itemCode);
    setRuleForm(f => ({
      ...f,
      selectedItems: exists
        ? cur.filter(i => i.itemCode !== item.itemCode)
        : [...cur, { itemCode: item.itemCode, name: item.name }],
    }));
  };
  const removeItem = item =>
    setRuleForm(f => ({ ...f, selectedItems: (f.selectedItems || []).filter(i => i.itemCode !== item.itemCode) }));

  /* ── Calculator ──────────────────────────────────────────────────────────── */
  const selectedRule = useMemo(() => rules.find(r => r.id === selectedRuleId), [rules, selectedRuleId]);

  const runCalculation = useCallback(async (overrideAdv, overrideDates, overrideRule, forceBustCache = false, overrideCustomOpeningBal = undefined) => {
    // Sanitize parameters: ignore click event objects
    const effectiveAdv = typeof overrideAdv === 'number' ? overrideAdv : customAdvanceBooking;

    const cleanDates = (overrideDates && typeof overrideDates === 'object' && !('preventDefault' in overrideDates))
      ? overrideDates
      : { startDate, endDate };

    const targetRule = (overrideRule && typeof overrideRule === 'object' && !('preventDefault' in overrideRule))
      ? overrideRule
      : selectedRule;

    if (!targetRule) return;

    if (!summary) {
      setLoading(true);
    }
    setIsRefreshing(true);
    setCalcError('');

    try {
      const params = new URLSearchParams();

      // Multiple party names (pipe-delimited to handle party names that have commas)
      const partyNames = getRulePartyNames(targetRule);
      if (partyNames.length > 0) params.append('partyNames', partyNames.join('||'));

      if (targetRule.eligibilityType === 'manufacturer' && targetRule.manufacturer)
        params.append('manufacturer', targetRule.manufacturer);
      else if (targetRule.eligibilityType === 'category' && targetRule.category)
        params.append('category', targetRule.category);
      else if (targetRule.eligibilityType === 'item' && (targetRule.selectedItems || []).length > 0)
        params.append('itemCodes', targetRule.selectedItems.map(i => i.itemCode).join(','));

      if (effectiveAdv > 0) params.append('advanceBooking', effectiveAdv.toString());

      if (cleanDates.startDate) params.append('startDate', cleanDates.startDate);
      if (cleanDates.endDate) params.append('endDate', cleanDates.endDate);

      params.append('includeOpeningBal', includeOpeningBal ? 'true' : 'false');
      const effectiveCustomOpeningBal = overrideCustomOpeningBal !== undefined ? overrideCustomOpeningBal : customOpeningBal;
      if (effectiveCustomOpeningBal) params.append('customOpeningBal', effectiveCustomOpeningBal);

      // Cache buster: always get fresh data
      params.append('_t', Date.now().toString());

      const res = await fetch(`${BASE}/api/discount-planner/summary?${params.toString()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache, no-store', 'Pragma': 'no-cache' },
      });

      if (!res.ok) {
        let errMsg = `Server error: ${res.status}`;
        try {
          const errData = await res.json();
          if (errData && errData.error) errMsg = `Server error (${res.status}): ${errData.error}`;
        } catch  {}
        throw new Error(errMsg);
      }
      const data = await res.json();
      setSummary(data);
      const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastRefreshed(timeStr);
    } catch (err) {
      setCalcError(err.message);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedRule, getRulePartyNames, customAdvanceBooking, startDate, endDate, includeOpeningBal, customOpeningBal, summary]);

  runCalculationRef.current = runCalculation;

  const handleRefreshAll = useCallback(async () => {
    setIsRefreshing(true);
    setCalcError('');
    try {
      await Promise.all([
        loadRulesFromDb(),
        (async () => setMetaLoadCount(c => c + 1))(),
      ]);
      await runCalculation(undefined, undefined, undefined, true);
      const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setRefreshSuccessMsg(`✓ Data & calculations refreshed (${nowStr})`);
      setTimeout(() => setRefreshSuccessMsg(''), 4500);
    } catch (err) {
      console.error('Refresh failed:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, [loadRulesFromDb, runCalculation]);

  const handleTriggerBusySync = async () => {
    if (isSyncingBusy) return;
    setIsSyncingBusy(true);
    setSyncProgressMsg('Connecting to Busy ERP…');

    try {
      let es;
      try {
        es = new EventSource(`${BASE}/api/dashboards/settings/sync-progress`);
        es.onmessage = e => {
          try {
            const data = JSON.parse(e.data);
            if (data && typeof data.progress === 'number') {
              if (data.progress >= 1 && data.progress < 100) {
                setSyncProgressMsg(`Syncing Busy ERP: ${data.progress}% (${data.message || ''})`);
              } else if (data.progress === 100) {
                setSyncProgressMsg('Sync complete! Loading fresh vouchers…');
                if (es) es.close();
                setTimeout(() => {
                  handleRefreshAll();
                  setIsSyncingBusy(false);
                  setSyncProgressMsg('');
                  setRefreshSuccessMsg('✓ Synced with Busy ERP! Calculations updated.');
                  setTimeout(() => setRefreshSuccessMsg(''), 5000);
                }, 800);
              } else if (data.progress === -1) {
                setIsSyncingBusy(false);
                setSyncProgressMsg('');
                toast.error(`Busy Sync Notice: ${data.message || 'Sync failed'}`);
                if (es) es.close();
              }
            }
          } catch  {}
        };
      } catch  {}

      const res = await fetch(`${BASE}/api/dashboards/settings/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'incremental' }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        if (res.status === 409) {
          setSyncProgressMsg('Sync already running in background… awaiting finish');
          setTimeout(() => {
            handleRefreshAll();
            setIsSyncingBusy(false);
            setSyncProgressMsg('');
          }, 5000);
          return;
        }
        throw new Error(errJson.error || 'Failed to start sync');
      }
    } catch (err) {
      setIsSyncingBusy(false);
      setSyncProgressMsg('');
      toast.error(`Sync Error: ${err.message}`);
    }
  };

  const handleDatePreset = presetId => {
    setDatePreset(presetId);
    const preset = DATE_PRESETS.find(p => p.id === presetId);
    if (preset) {
      const { start, end } = preset.getDates();
      setStartDate(start);
      setEndDate(end);
      // Period changed: reset custom override so live period opening balance from Busy ERP is used
      setCustomOpeningBal('');
      runCalculation(undefined, { startDate: start, endDate: end }, undefined, true, '');
    }
  };

  const handleStartDateChange = newStart => {
    setDatePreset('custom');
    setStartDate(newStart);
    setCustomOpeningBal('');
    runCalculation(undefined, { startDate: newStart, endDate }, undefined, true, '');
  };

  const handleEndDateChange = newEnd => {
    setDatePreset('custom');
    setEndDate(newEnd);
    setCustomOpeningBal('');
    runCalculation(undefined, { startDate, endDate: newEnd }, undefined, true, '');
  };

  // Sync advance booking, date period, and incentive settings from selected rule & trigger calculation
  useEffect(() => {
    if (!selectedRule) {
      setSummary(null);
      return;
    }
    const ruleAdv = selectedRule.advanceBookingAmt || 0;
    setCustomAdvanceBooking(ruleAdv);
    setAdvanceIncentiveRate(selectedRule.advanceIncentiveRate !== undefined ? selectedRule.advanceIncentiveRate : 0);
    setAdvanceIncentiveType(selectedRule.advanceIncentiveType || 'per_packet');
    setPlannedPayment('');
    setIncludeOpeningBal(selectedRule.includeOpeningBalance !== undefined ? Boolean(selectedRule.includeOpeningBalance) : true);
    const isAdvDuplicate = selectedRule.openingBalanceAmt && selectedRule.advanceBookingAmt && Number(selectedRule.openingBalanceAmt) === Number(selectedRule.advanceBookingAmt);
    const resolvedCustomOb = (selectedRule.openingBalanceAmt && !isAdvDuplicate && Number(selectedRule.openingBalanceAmt) > 0)
      ? selectedRule.openingBalanceAmt.toString()
      : '';
    setCustomOpeningBal(resolvedCustomOb);

    let targetDates = { startDate: '', endDate: '' };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    if (selectedRule.startDate || selectedRule.endDate) {
      targetDates = { startDate: selectedRule.startDate || '', endDate: selectedRule.endDate || '' };
      setStartDate(targetDates.startDate);
      setEndDate(targetDates.endDate);
      setDatePreset('custom');
    } else {
      // Default period time is Current Year and Current Season
      const def = getCurrentPeriodDefaults();
      targetDates = { startDate: def.currentSeasonStart, endDate: def.currentSeasonEnd };
      setStartDate(def.currentSeasonStart);
      setEndDate(def.currentSeasonEnd);
      setDatePreset('current_season');
    }

    runCalculation(ruleAdv, targetDates, selectedRule, true, resolvedCustomOb);
  }, [selectedRuleId, rules]);

  /* ── Discount math & Simulation ─────────────────────────────────────────── */
  const discountResult = useMemo(() => {
    if (!summary || !selectedRule) return null;
    const { totals } = summary;

    // Purchases
    const netPurchaseValue = totals.totalPurchaseValue || 0;
    const grossPurchaseValue = totals.totalGrossPurchaseValue || totals.totalPurchaseValue || 0;
    const purchaseReturnValue = totals.totalPurchaseReturnValue || 0;
    const totalPurchaseQty = totals.totalPurchaseQty || 0;

    // Opening Balance (from Busy ERP Account master)
    const accountOpeningBal = totals.openingBalance || summary.openingBalance || 0;
    const effectiveOpeningBal = customOpeningBal !== '' && !isNaN(parseFloat(customOpeningBal))
      ? Math.max(0, parseFloat(customOpeningBal))
      : accountOpeningBal;
    const openingBalToAdd = includeOpeningBal ? effectiveOpeningBal : 0;
    const totalPayableWithOpening = netPurchaseValue + openingBalToAdd;

    // ── Opening Balance Usage in ABS and/or Cash Discount ──
    const obMode = openingBalUsage.mode || 'none';
    let openingBalAbsAmt = 0;
    let openingBalCdAmt = 0;

    if (effectiveOpeningBal > 0) {
      if (obMode === 'abs') {
        openingBalAbsAmt = openingBalUsage.absAmount !== '' && !isNaN(parseFloat(openingBalUsage.absAmount))
          ? Math.min(effectiveOpeningBal, Math.max(0, parseFloat(openingBalUsage.absAmount)))
          : effectiveOpeningBal;
      } else if (obMode === 'cd') {
        openingBalCdAmt = openingBalUsage.cdAmount !== '' && !isNaN(parseFloat(openingBalUsage.cdAmount))
          ? Math.min(effectiveOpeningBal, Math.max(0, parseFloat(openingBalUsage.cdAmount)))
          : effectiveOpeningBal;
      } else if (obMode === 'split') {
        const pAbs = parseFloat(openingBalUsage.absAmount) || 0;
        const pCd = parseFloat(openingBalUsage.cdAmount) || 0;
        openingBalAbsAmt = Math.min(effectiveOpeningBal, Math.max(0, pAbs));
        openingBalCdAmt = Math.min(Math.max(0, effectiveOpeningBal - openingBalAbsAmt), Math.max(0, pCd));
      }
    }

    // Rate for Cash Discount on Opening Balance:
    // Default to rate for period start date (e.g. earliest slab rate), or user override
    const obDateStr = summary.periodStartDate || selectedRule.startDate || '2026-04-01';
    const obDateRateInfo = getCashDiscountRateForDate(selectedRule, obDateStr);
    const openingBalCdPct = openingBalUsage.customCdPct !== '' && !isNaN(parseFloat(openingBalUsage.customCdPct))
      ? Math.max(0, parseFloat(openingBalUsage.customCdPct))
      : obDateRateInfo.rate;

    const openingBalCdEarned = Math.round(openingBalCdAmt * (openingBalCdPct / 100) * 100) / 100;

    // Payments: Actual recorded in Busy + Opening Balance
    const actualPayments = totals.totalPaymentsMade || 0;
    const totalPaymentsWithOpening = Math.round((actualPayments + effectiveOpeningBal) * 100) / 100;
    const baseAdvancePaid = Math.max(0, Number(customAdvanceBooking) || 0);
    const totalAdvancePaid = baseAdvancePaid + openingBalAbsAmt;
    const advancePaid = totalAdvancePaid;
    const effectivePayments = actualPayments;

    // Advance Booking Incentive
    const activeAdvIncentiveType = advanceIncentiveType || selectedRule.advanceIncentiveType || 'per_packet';
    const activeAdvIncentiveRate = Number(advanceIncentiveRate !== undefined ? advanceIncentiveRate : selectedRule.advanceIncentiveRate) || 0;
    let advanceIncentiveEarned = 0;
    if (advancePaid > 0 && activeAdvIncentiveRate > 0) {
      if (activeAdvIncentiveType === 'per_packet') {
        advanceIncentiveEarned = Math.round(totalPurchaseQty * activeAdvIncentiveRate * 100) / 100;
      } else {
        advanceIncentiveEarned = Math.round(advancePaid * (activeAdvIncentiveRate / 100) * 100) / 100;
      }
    }
    const openingBalAbsIncentive = (openingBalAbsAmt > 0 && activeAdvIncentiveRate > 0 && activeAdvIncentiveType === 'percentage')
      ? Math.round(openingBalAbsAmt * (activeAdvIncentiveRate / 100) * 100) / 100
      : 0;

    // Net closing due from Busy:
    // When includeOpeningBal is true: totalPayableWithOpening - actualPayments
    // When includeOpeningBal is false: netPurchaseValue - actualPayments
    const closingBal = Math.max(0, (includeOpeningBal ? totalPayableWithOpening : netPurchaseValue) - actualPayments);
    const ledgerBalance = closingBal;

    // ── Payment-wise Cash Discount Evaluation (Full or Partial amount with Date-wise rates) ──
    const evaluatedRegularPayments = (summary.recentPayments || []).map((p, idx) => {
      const pKey = p.id ? `id_${p.id}` : (p.vchNo ? `vch_${p.vchNo}` : `idx_${idx}`);
      const setting = paymentSettings[pKey] || {};

      // Auto-compute discount rate from date-wise rule or fallback
      const dateRateInfo = getCashDiscountRateForDate(selectedRule, p.date);
      const activePct = typeof setting.customPct === 'number' && !isNaN(setting.customPct)
        ? setting.customPct
        : dateRateInfo.rate;

      const mode = setting.mode || 'full';
      const originalAmt = Math.max(0, p.amount || 0);

      let consideredAmt = 0;
      if (mode === 'full') {
        consideredAmt = originalAmt;
      } else if (mode === 'partial') {
        const rawCustom = typeof setting.customAmount === 'number' && !isNaN(setting.customAmount) ? setting.customAmount : originalAmt;
        consideredAmt = Math.min(originalAmt, Math.max(0, rawCustom));
      } else {
        consideredAmt = 0; // excluded
      }

      const cdEarned = Math.round(consideredAmt * (activePct / 100) * 100) / 100;
      const netPayment = Math.max(0, originalAmt - cdEarned);

      return {
        ...p,
        pKey,
        mode,
        originalAmt,
        consideredAmt,
        activePct,
        dateRateInfo,
        cdEarned,
        netPayment,
        isCustom: setting.customPct !== undefined || setting.customAmount !== undefined || (setting.mode && setting.mode !== 'full'),
      };
    });

    // Opening balance payment voucher item
    const openingBalPaymentItem = {
      id: 'OPENING_BAL',
      pKey: 'OPENING_BAL',
      isOpeningBal: true,
      date: obDateStr,
      vchNo: 'OPENING',
      narration: `Busy ERP Account Opening Balance (${summary.periodStartDate ? `as of ${new Date(summary.periodStartDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}` : 'FY Initial'})`,
      amount: effectiveOpeningBal,
      originalAmt: effectiveOpeningBal,
      usageMode: obMode,
      absAmt: openingBalAbsAmt,
      cdAmt: openingBalCdAmt,
      cdPct: openingBalCdPct,
      cdEarned: openingBalCdEarned,
      absIncentiveEarned: openingBalAbsIncentive,
    };

    // Prepend Opening Balance item to evaluated payments list if effectiveOpeningBal > 0
    const evaluatedPayments = effectiveOpeningBal > 0
      ? [openingBalPaymentItem, ...evaluatedRegularPayments]
      : evaluatedRegularPayments;

    const regularPaymentsCdEarned = evaluatedRegularPayments.reduce((sum, p) => sum + p.cdEarned, 0);
    const totalCashDiscountFromPayments = regularPaymentsCdEarned + openingBalCdEarned;
    const totalPaymentsConsideredForCD = evaluatedRegularPayments.reduce((sum, p) => sum + p.consideredAmt, 0) + openingBalCdAmt;

    // Cash discount rate on remaining closing balance based on simulated payment date (or fallback rule rate)
    const paymentDateRateInfo = getCashDiscountRateForDate(selectedRule, simulatedPaymentDate);
    const cashDiscountPct = paymentDateRateInfo.rate;
    // Potential cash discount applies to remaining closing balance
    const potentialCashDiscount = Math.round(closingBal * (cashDiscountPct / 100) * 100) / 100;
    const cdAlert = computeCashDiscountAlert(selectedRule, closingBal, simulatedPaymentDate);

    // Planned payment simulation (if user entered an amount or clicked quick buttons; default is full closing balance)
    const simulatedPaymentAmt = plannedPayment !== '' && !isNaN(parseFloat(plannedPayment))
      ? Math.max(0, parseFloat(plannedPayment))
      : null;
    const activePaymentForDiscount = simulatedPaymentAmt !== null ? simulatedPaymentAmt : closingBal;
    const cashDiscountEarnedOnPayment = Math.round(activePaymentForDiscount * (cashDiscountPct / 100) * 100) / 100;
    const netCashNeededForPayment = Math.max(0, activePaymentForDiscount - cashDiscountEarnedOnPayment);
    const remainingBalanceAfterPayment = Math.max(0, closingBal - activePaymentForDiscount);

    // Combined Cash Discount (Earned on Busy Payments + Simulated on Closing Balance)
    const combinedPotentialCashDiscount = totalCashDiscountFromPayments + potentialCashDiscount;
    const combinedCashDiscountEarned = totalCashDiscountFromPayments + cashDiscountEarnedOnPayment;

    // Sales volume discount & Quantity Slabs
    const totalSalesQty = totals.totalSalesQty || 0;
    const grossSalesQty = totals.totalGrossSalesQty || totals.totalSalesQty || 0;
    const salesReturnQty = totals.totalSalesReturnQty || 0;

    // Sales volume discount & Quantity Slabs (ONLY active if client added/configured it)
    const hasSlabsConfigured = selectedRule.volumeDiscountMode === 'slabs' &&
      Array.isArray(selectedRule.quantitySlabs) &&
      selectedRule.quantitySlabs.length > 0 &&
      selectedRule.quantitySlabs.some(s => Number(s.discountPerUnit) > 0);

    const hasSingleConfigured = selectedRule.volumeDiscountMode === 'single' &&
      Number(selectedRule.productDiscountPerUnit) > 0 &&
      Number(selectedRule.productDiscountMinQty) > 0;

    const hasVolumeDiscount = hasSlabsConfigured || hasSingleConfigured;
    const isSlabMode = hasSlabsConfigured;
    
    let productDiscountEarned = 0;
    let productDiscountShortfall = 0;
    let productDiscountMet = false;
    let activeSlab = null;
    let nextSlab = null;
    let activePerUnit = hasSingleConfigured ? (Number(selectedRule.productDiscountPerUnit) || 0) : 0;
    let activeMinQty = hasSingleConfigured ? (Number(selectedRule.productDiscountMinQty) || 0) : 0;

    if (hasVolumeDiscount) {
      if (isSlabMode) {
        const sortedSlabs = [...selectedRule.quantitySlabs]
          .map(s => ({
            ...s,
            minQty: Number(s.minQty) || 0,
            maxQty: s.maxQty ? Number(s.maxQty) : Infinity,
            discountPerUnit: Number(s.discountPerUnit) || 0,
          }))
          .sort((a, b) => a.minQty - b.minQty);

        const achievedSlabs = sortedSlabs.filter(s => totalSalesQty >= s.minQty);
        if (achievedSlabs.length > 0) {
          activeSlab = achievedSlabs[achievedSlabs.length - 1];
          activePerUnit = activeSlab.discountPerUnit;
          activeMinQty = activeSlab.minQty;
          productDiscountEarned = Math.round(totalSalesQty * activePerUnit * 100) / 100;
          productDiscountMet = true;
        }
        nextSlab = sortedSlabs.find(s => totalSalesQty < s.minQty) || null;
        if (nextSlab) {
          productDiscountShortfall = Math.max(0, nextSlab.minQty - totalSalesQty);
        }
      } else {
        productDiscountMet = totalSalesQty >= activeMinQty;
        productDiscountEarned = productDiscountMet ? Math.round(totalSalesQty * activePerUnit * 100) / 100 : 0;
        productDiscountShortfall = totalSalesQty < activeMinQty ? activeMinQty - totalSalesQty : 0;
      }
    }

    // Other dynamic custom discounts
    const evaluatedOtherDiscounts = (selectedRule.otherDiscounts || []).map(disc => {
      const val = Number(disc.value) || 0;
      const cMinQty = Number(disc.conditionMinQty) || 0;
      const cMinValue = Number(disc.conditionMinValue) || 0;
      
      let isQtyMet = true;
      if (cMinQty > 0) {
        if (disc.type === 'per_purchase_packet' || disc.type === 'percentage_purchase') {
          isQtyMet = totalPurchaseQty >= cMinQty;
        } else {
          isQtyMet = totalSalesQty >= cMinQty;
        }
      }
      let isValueMet = true;
      if (cMinValue > 0) {
        isValueMet = netPurchaseValue >= cMinValue;
      }
      const isQualified = isQtyMet && isValueMet;

      let earned = 0;
      if (isQualified && val > 0) {
        if (disc.type === 'flat_amount') {
          earned = val;
        } else if (disc.type === 'per_packet') {
          earned = totalSalesQty * val;
        } else if (disc.type === 'per_purchase_packet') {
          earned = totalPurchaseQty * val;
        } else if (disc.type === 'percentage_turnover') {
          earned = netPurchaseValue * (val / 100);
        } else if (disc.type === 'percentage_purchase') {
          earned = netPurchaseValue * (val / 100);
        }
      }
      return {
        ...disc,
        isQualified,
        earnedAmount: Math.round(earned * 100) / 100,
        conditionProgress: {
          qtyActual: (disc.type === 'per_purchase_packet' || disc.type === 'percentage_purchase') ? totalPurchaseQty : totalSalesQty,
          qtyTarget: cMinQty,
          valueActual: netPurchaseValue,
          valueTarget: cMinValue,
        }
      };
    });

    const totalOtherDiscountsEarned = evaluatedOtherDiscounts.reduce((sum, d) => sum + (d.isQualified ? d.earnedAmount : 0), 0);

    const now = new Date();
    const dueDay = selectedRule.paymentDueDay || 20;
    const dueDate = new Date(now.getFullYear(), now.getMonth(), dueDay);
    if (dueDate < now) dueDate.setMonth(dueDate.getMonth() + 1);
    const daysLeft = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));

    // Totals
    const bookingDiscountAdded = includeBookingInTotal ? advanceIncentiveEarned : 0;
    const totalDiscountPotential = combinedPotentialCashDiscount + productDiscountEarned + bookingDiscountAdded + totalOtherDiscountsEarned;
    const simulatedTotalDiscount = combinedCashDiscountEarned + productDiscountEarned + bookingDiscountAdded + totalOtherDiscountsEarned;

    // ── Item-level Discounts Calculation ──
    const itemsWithDiscounts = (summary.items || []).map(item => {
      const pVal = item.purchaseValue || 0;
      const pQty = item.purchaseQty || 0;
      const sQty = item.salesQty || 0;
      const cBal = item.closingBalance > 0 ? item.closingBalance : pVal;

      // 1. Cash discount on item: applies to item closing balance (advance booking not deducted)
      const itemCashDiscount = Math.round(cBal * (cashDiscountPct / 100) * 100) / 100;

      // 2. Volume / slab discount on item:
      const itemVolumeDiscount = (hasVolumeDiscount && productDiscountMet) ? Math.round(sQty * activePerUnit * 100) / 100 : 0;

      // 3. Booking discount on item:
      let itemBookingDiscount = 0;
      if (advancePaid > 0 && activeAdvIncentiveRate > 0) {
        if (activeAdvIncentiveType === 'per_packet') {
          itemBookingDiscount = Math.round(pQty * activeAdvIncentiveRate * 100) / 100;
        } else {
          itemBookingDiscount = netPurchaseValue > 0
            ? Math.round(advanceIncentiveEarned * (pVal / netPurchaseValue) * 100) / 100
            : 0;
        }
      }

      // 4. Other discounts on item:
      let itemOtherDiscount = 0;
      if (totalOtherDiscountsEarned > 0 && netPurchaseValue > 0) {
        itemOtherDiscount = Math.round(totalOtherDiscountsEarned * (pVal / netPurchaseValue) * 100) / 100;
      }

      // 5. Total discount on item:
      const itemTotalDiscount = Math.round((itemCashDiscount + itemVolumeDiscount + itemBookingDiscount + itemOtherDiscount) * 100) / 100;

      // 6. Net effective item cost:
      const itemEffectiveCost = Math.max(0, pVal - itemTotalDiscount);
      const itemEffectiveRatePerUnit = pQty > 0 ? Math.round((itemEffectiveCost / pQty) * 100) / 100 : 0;

      return {
        ...item,
        itemCashDiscount,
        itemVolumeDiscount,
        itemBookingDiscount,
        itemOtherDiscount,
        itemTotalDiscount,
        itemEffectiveCost,
        itemEffectiveRatePerUnit,
      };
    });

    return {
      netPurchaseValue,
      grossPurchaseValue,
      purchaseReturnValue,
      totalPurchaseQty,
      actualPayments,
      advancePaid,
      activeAdvIncentiveType,
      activeAdvIncentiveRate,
      advanceIncentiveEarned,
      bookingDiscountAdded,
      includeBookingInTotal,
      isBookDiscountEligible: advancePaid > 0 && activeAdvIncentiveRate > 0,
      effectivePayments,
      ledgerBalance,
      closingBal,
      accountOpeningBal,
      effectiveOpeningBal,
      includeOpeningBal,
      openingBalToAdd,
      totalPayableWithOpening,
      simulatedPaymentAmt,
      activePaymentForDiscount,
      cashDiscountEarnedOnPayment,
      netCashNeededForPayment,
      remainingBalanceAfterPayment,
      cashDiscountPct,
      potentialCashDiscount,
      evaluatedPayments,
      totalCashDiscountFromPayments,
      totalPaymentsConsideredForCD,
      combinedPotentialCashDiscount,
      combinedCashDiscountEarned,
      totalSalesQty,
      grossSalesQty,
      salesReturnQty,
      hasVolumeDiscount,
      isSlabMode,
      activeSlab,
      nextSlab,
      minQty: activeMinQty,
      perUnit: activePerUnit,
      productDiscountEarned,
      productDiscountShortfall,
      productDiscountMet,
      evaluatedOtherDiscounts,
      totalOtherDiscountsEarned,
      totalDiscountPotential,
      simulatedTotalDiscount,
      itemsWithDiscounts,
      dueDate,
      daysLeft,
      effectiveCost: ledgerBalance - potentialCashDiscount,
      paymentDateRateInfo,
      cdAlert,
      openingBalUsage,
      openingBalAbsAmt,
      openingBalCdAmt,
      openingBalCdPct,
      openingBalCdEarned,
      openingBalAbsIncentive,
      openingBalPaymentItem,
      baseAdvancePaid,
      totalAdvancePaid,
      totalPaymentsWithOpening,
    };
  }, [summary, selectedRule, customAdvanceBooking, advanceIncentiveRate, advanceIncentiveType, plannedPayment, includeBookingInTotal, paymentSettings, includeOpeningBal, customOpeningBal, simulatedPaymentDate, openingBalUsage]);

  /* ════════════════════════════════════════════════════════════════════════
     RULE EDITOR MODAL
     ════════════════════════════════════════════════════════════════════════ */
  const renderRuleEditor = () => (
    <div className="modal-overlay animate-fade-in" style={{ padding: '1rem' }}>
      <div className="modal-content" style={{ maxWidth: 660, width: '100%', maxHeight: '90vh' }}>
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div className="stat-icon blue" style={{ width: 38, height: 38, minWidth: 38, borderRadius: 'var(--radius-md)' }}>
              <Percent size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                {editingRule === 'new' ? 'New Discount Rule' : 'Edit Discount Rule'}
              </h2>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Configure supplier discount terms</div>
            </div>
          </div>
          <button onClick={cancelEdit} className="modal-close" title="Close">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div style={{ overflowY: 'auto', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>

          {/* ── SECTION: Party Multi-Select ── */}
          <div style={{ ...S.card, background: 'rgba(129,140,248,0.05)', borderColor: 'rgba(129,140,248,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: C.accent, textTransform: 'uppercase', letterSpacing: '0.08em', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Users size={12} color={C.accent} /> Supplier / Party Name(s)
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    const allOpt = allParties.find(p => p.isAll || p.masterCode === 'ALL') || { masterCode: 'ALL', name: 'All Suppliers', isAll: true };
                    setRuleForm(f => ({ ...f, partyNames: [allOpt] }));
                  }}
                  style={{
                    padding: '0.22rem 0.6rem', borderRadius: '4px',
                    border: '1px solid rgba(99,102,241,0.4)',
                    background: 'rgba(99,102,241,0.15)', color: '#a5b4fc', cursor: 'pointer',
                    fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem',
                  }}
                  title="Apply rule globally across all suppliers"
                >
                  🌐 All Suppliers (Global)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const suppliers = allParties.filter(p => !p.isAll && p.purchaseCount > 0);
                    setRuleForm(f => ({
                      ...f,
                      partyNames: suppliers.map(p => ({ masterCode: p.masterCode, name: p.name })),
                    }));
                  }}
                  style={{
                    padding: '0.22rem 0.6rem', borderRadius: '4px',
                    border: '1px solid rgba(34,197,94,0.4)',
                    background: 'rgba(34,197,94,0.15)', color: '#4ade80', cursor: 'pointer',
                    fontSize: '0.72rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.3rem',
                  }}
                  title="Select all suppliers that have purchase records"
                >
                  ⚡ All Purchase Suppliers ({allParties.filter(p => !p.isAll && p.purchaseCount > 0).length})
                </button>
                {(ruleForm.partyNames || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRuleForm(f => ({ ...f, partyNames: [] }))}
                    style={{
                      padding: '0.22rem 0.6rem', borderRadius: '4px',
                      border: '1px solid rgba(239,68,68,0.3)',
                      background: 'rgba(239,68,68,0.1)', color: '#f87171', cursor: 'pointer',
                      fontSize: '0.72rem', fontWeight: 600,
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.72rem' }}>
              <span style={{ color: '#4ade80', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                <CheckCircle2 size={12} /> {allParties.length} accounts available ({allParties.filter(p => p.purchaseCount > 0 && !p.isAll).length} active suppliers)
              </span>
              <button
                type="button"
                onClick={() => setMetaLoadCount(c => c + 1)}
                style={{
                  background: 'none', border: 'none', color: C.accent, cursor: 'pointer',
                  fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: 4, padding: 0
                }}
                title="Force refresh accounts list from server"
              >
                <RefreshCw size={11} /> Refresh list
              </button>
            </div>

            <MultiPicker
              placeholder={`Search from ${allParties.length} accounts (e.g. All Suppliers, Rallis, Mahyco, Bayer)...`}
              selected={ruleForm.partyNames || []}
              onToggle={toggleParty}
              onRemove={removeParty}
              options={allParties}
              loading={metaLoading}
              searchValue={partySearch}
              onSearchChange={setPartySearch}
              displayKey="name"
              valueKey="masterCode"
              subKey="parentGrp"
              maxDropdown={2500}
              onRefresh={() => setMetaLoadCount(c => c + 1)}
            />
            {(ruleForm.partyNames || []).length === 0 && (
              <div style={{ fontSize: '0.7rem', color: C.tert, marginTop: '0.4rem' }}>
                Select one or more suppliers, or click <strong>&ldquo;🌐 All Suppliers (Global)&rdquo;</strong> to apply this discount to all suppliers.
              </div>
            )}
          </div>

          {/* ── SECTION: Cash Discount ── */}
          <div style={{ ...S.card, background: 'rgba(34,197,94,0.05)', borderColor: 'rgba(34,197,94,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.4rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: C.success, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                💚 Cash Discount Rule
              </div>
              <div style={{ display: 'flex', gap: '0.3rem', background: 'rgba(255,255,255,0.05)', padding: '0.2rem', borderRadius: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setRuleForm(f => ({ ...f, cashDiscountMode: 'flat' }))}
                  style={{
                    padding: '0.25rem 0.65rem', borderRadius: '0.35rem', border: 'none', cursor: 'pointer',
                    fontSize: '0.72rem', fontWeight: 600,
                    background: ruleForm.cashDiscountMode !== 'date_wise' ? C.success : 'transparent',
                    color: ruleForm.cashDiscountMode !== 'date_wise' ? '#000' : C.sub
                  }}>
                  Flat %
                </button>
                <button
                  type="button"
                  onClick={() => setRuleForm(f => ({
                    ...f,
                    cashDiscountMode: 'date_wise',
                    dateWiseCashDiscounts: (f.dateWiseCashDiscounts && f.dateWiseCashDiscounts.length > 0)
                      ? f.dateWiseCashDiscounts
                      : [
                          { id: '1', startDate: '2026-04-01', endDate: '2026-07-15', discountPct: 7, label: 'Early Settlement (7%)' },
                          { id: '2', startDate: '2026-07-16', endDate: '2026-08-31', discountPct: 5, label: 'Mid-Season (5%)' },
                        ]
                  }))}
                  style={{
                    padding: '0.25rem 0.65rem', borderRadius: '0.35rem', border: 'none', cursor: 'pointer',
                    fontSize: '0.72rem', fontWeight: 600,
                    background: ruleForm.cashDiscountMode === 'date_wise' ? C.success : 'transparent',
                    color: ruleForm.cashDiscountMode === 'date_wise' ? '#000' : C.sub
                  }}>
                  <Calendar size={11} style={{ display: 'inline', marginRight: 3 }} /> Date-Wise Slabs
                </button>
              </div>
            </div>

            {ruleForm.cashDiscountMode !== 'date_wise' ? (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={S.label}>Cash Discount %</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <input type="number" min={0} max={100} step={0.5}
                        value={ruleForm.cashDiscountPct}
                        onChange={e => setRuleForm(f => ({ ...f, cashDiscountPct: parseFloat(e.target.value) || 0 }))}
                        style={{ ...S.input, width: 90 }} />
                      <span style={{ color: C.sub, fontSize: '0.85rem' }}>%</span>
                    </div>
                  </div>
                  <div>
                    <label style={S.label}>Pay By (Day of Month)</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <input type="number" min={1} max={31}
                        value={ruleForm.paymentDueDay}
                        onChange={e => setRuleForm(f => ({ ...f, paymentDueDay: parseInt(e.target.value) || 20 }))}
                        style={{ ...S.input, width: 90 }} />
                      <span style={{ color: C.sub, fontSize: '0.85rem' }}>th</span>
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: '0.7rem', color: C.sub, marginTop: '0.4rem' }}>
                  Earn {ruleForm.cashDiscountPct}% on closing balance / payment if paid by {ruleForm.paymentDueDay}th of the month.
                </div>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: '0.72rem', color: C.sub, marginBottom: '0.65rem' }}>
                  Define date-wise cash discount slabs. Payments made on dates matching these periods will automatically qualify for that discount % (e.g. ₹200,000 paid on 01.07.2026 eligible for 7%).
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.65rem' }}>
                  {(ruleForm.dateWiseCashDiscounts || []).map((slab, sIdx) => (
                    <div key={slab.id || sIdx} style={{
                      display: 'grid', gridTemplateColumns: '1.1fr 1.1fr 0.9fr 1.5fr auto', gap: '0.45rem', alignItems: 'center',
                      background: 'rgba(255,255,255,0.03)', padding: '0.5rem', borderRadius: '0.5rem', border: `1px solid ${C.border}`
                    }}>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>From Date</label>
                        <input type="date" value={slab.startDate || ''}
                          onChange={e => {
                            const val = e.target.value;
                            setRuleForm(f => ({
                              ...f,
                              dateWiseCashDiscounts: f.dateWiseCashDiscounts.map((s, idx) => idx === sIdx ? { ...s, startDate: val } : s)
                            }));
                          }}
                          style={{ ...S.input, padding: '0.25rem 0.4rem', fontSize: '0.72rem' }} />
                      </div>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>To / Pay By Date</label>
                        <input type="date" value={slab.endDate || ''}
                          onChange={e => {
                            const val = e.target.value;
                            setRuleForm(f => ({
                              ...f,
                              dateWiseCashDiscounts: f.dateWiseCashDiscounts.map((s, idx) => idx === sIdx ? { ...s, endDate: val } : s)
                            }));
                          }}
                          style={{ ...S.input, padding: '0.25rem 0.4rem', fontSize: '0.72rem' }} />
                      </div>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>Discount %</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                          <input type="number" min={0} max={100} step={0.5} value={slab.discountPct}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setRuleForm(f => ({
                                ...f,
                                dateWiseCashDiscounts: f.dateWiseCashDiscounts.map((s, idx) => idx === sIdx ? { ...s, discountPct: val } : s)
                              }));
                            }}
                            placeholder="7" style={{ ...S.input, padding: '0.25rem 0.4rem', fontSize: '0.72rem' }} />
                          <span style={{ fontSize: '0.75rem', color: C.sub }}>%</span>
                        </div>
                      </div>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>Slab Name / Scheme</label>
                        <input type="text" value={slab.label || ''}
                          onChange={e => {
                            const val = e.target.value;
                            setRuleForm(f => ({
                              ...f,
                              dateWiseCashDiscounts: f.dateWiseCashDiscounts.map((s, idx) => idx === sIdx ? { ...s, label: val } : s)
                            }));
                          }}
                          placeholder="e.g. Early Settlement" style={{ ...S.input, padding: '0.25rem 0.4rem', fontSize: '0.72rem' }} />
                      </div>
                      <div style={{ paddingTop: 14 }}>
                        <button type="button"
                          onClick={() => setRuleForm(f => ({
                            ...f,
                            dateWiseCashDiscounts: f.dateWiseCashDiscounts.filter((_, idx) => idx !== sIdx)
                          }))}
                          style={{ ...S.iconBtn, color: C.danger }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <button type="button"
                    onClick={() => setRuleForm(f => ({
                      ...f,
                      dateWiseCashDiscounts: [
                        ...(f.dateWiseCashDiscounts || []),
                        { id: Date.now().toString(), startDate: '', endDate: '', discountPct: 5, label: '' }
                      ]
                    }))}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.35rem',
                      background: 'none', border: `1px dashed ${C.border}`, borderRadius: '0.4rem',
                      color: C.accent, padding: '0.3rem 0.75rem', fontSize: '0.74rem', cursor: 'pointer'
                    }}>
                    <Plus size={12} /> Add Date Slab
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.7rem', color: C.sub }}>Default / Fallback CD:</span>
                    <input type="number" min={0} max={100} step={0.5} value={ruleForm.cashDiscountPct}
                      onChange={e => setRuleForm(f => ({ ...f, cashDiscountPct: parseFloat(e.target.value) || 0 }))}
                      style={{ ...S.input, width: 60, padding: '0.2rem 0.35rem', fontSize: '0.72rem' }} />
                    <span style={{ fontSize: '0.72rem', color: C.sub }}>%</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ── SECTION: Validity / Season Period ── */}
          <div style={{ ...S.card, background: 'rgba(99,102,241,0.05)', borderColor: 'rgba(99,102,241,0.2)' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: C.accent, textTransform: 'uppercase',
              letterSpacing: '0.08em', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Calendar size={13} /> Validity / Scheme Season Period (Optional)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={S.label}>Start Date</label>
                <input type="date" value={ruleForm.startDate || ''}
                  onChange={e => setRuleForm(f => ({ ...f, startDate: e.target.value }))}
                  style={S.input} />
              </div>
              <div>
                <label style={S.label}>End Date</label>
                <input type="date" value={ruleForm.endDate || ''}
                  onChange={e => setRuleForm(f => ({ ...f, endDate: e.target.value }))}
                  style={S.input} />
              </div>
            </div>
            <div style={{ fontSize: '0.7rem', color: C.sub, marginTop: '0.4rem' }}>
              Used to filter transactions in this scheme season (e.g. Kharif: Apr–Sep or Rabi: Oct–Mar).
            </div>
          </div>

          {/* ── SECTION: Advance Booking Payment & Incentive ── */}
          <div style={{ ...S.card, background: 'rgba(6,182,212,0.05)', borderColor: 'rgba(6,182,212,0.2)' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: C.teal, textTransform: 'uppercase',
              letterSpacing: '0.08em', marginBottom: '0.75rem' }}>🔷 Advance Booking (ABS) &amp; Booking Incentive</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div>
                <label style={S.label}>Default Advance Booking (₹)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <input type="number" min={0} step={5000}
                    value={ruleForm.advanceBookingAmt || 0}
                    onChange={e => setRuleForm(f => ({ ...f, advanceBookingAmt: parseFloat(e.target.value) || 0 }))}
                    style={S.input} />
                  <span style={{ color: C.sub, fontSize: '0.85rem' }}>₹</span>
                </div>
              </div>
              <div>
                <label style={S.label}>Incentive Calculation Type</label>
                <select
                  value={ruleForm.advanceIncentiveType || 'per_packet'}
                  onChange={e => setRuleForm(f => ({ ...f, advanceIncentiveType: e.target.value }))}
                  style={S.input}>
                  <option value="per_packet">₹ per Packet / Unit Purchased</option>
                  <option value="percentage">% on Advance Booking Amount</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', alignItems: 'center' }}>
              <div>
                <label style={S.label}>
                  {ruleForm.advanceIncentiveType === 'percentage' ? 'Incentive Rate (%)' : 'Incentive Rate (₹ / Unit)'}
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <input type="number" min={0} step={0.5}
                    value={ruleForm.advanceIncentiveRate || 0}
                    onChange={e => setRuleForm(f => ({ ...f, advanceIncentiveRate: parseFloat(e.target.value) || 0 }))}
                    style={S.input} />
                  <span style={{ color: C.sub, fontSize: '0.85rem' }}>
                    {ruleForm.advanceIncentiveType === 'percentage' ? '%' : '₹/pkt'}
                  </span>
                </div>
              </div>
              <div style={{ fontSize: '0.71rem', color: C.sub, paddingTop: '0.75rem' }}>
                {ruleForm.advanceIncentiveType === 'percentage'
                  ? `Earn ${ruleForm.advanceIncentiveRate || 0}% on pre-season advance payment.`
                  : `Earn ₹${ruleForm.advanceIncentiveRate || 0} per unit purchased when booking is deposited.`}
              </div>
            </div>
          </div>

          {/* ── SECTION: Account Opening Balance ── */}
          <div style={{ ...S.card, background: 'rgba(249,115,22,0.05)', borderColor: 'rgba(249,115,22,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.4rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#f97316', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                📙 Account Opening Balance
              </div>
              <label style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer',
                fontSize: '0.74rem', color: ruleForm.includeOpeningBalance ? '#fb923c' : C.sub, fontWeight: 700, userSelect: 'none'
              }}>
                <input
                  type="checkbox"
                  checked={Boolean(ruleForm.includeOpeningBalance)}
                  onChange={e => setRuleForm(f => ({ ...f, includeOpeningBalance: e.target.checked }))}
                  style={{ cursor: 'pointer', accentColor: '#f97316' }}
                />
                Include Opening Balance in Net Due &amp; Cash Discount
              </label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', alignItems: 'center' }}>
              <div>
                <label style={S.label}>Custom Opening Balance Override (₹)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    placeholder="Auto from Busy (0)"
                    value={ruleForm.openingBalanceAmt || ''}
                    onChange={e => setRuleForm(f => ({ ...f, openingBalanceAmt: parseFloat(e.target.value) || 0 }))}
                    style={S.input}
                  />
                  <span style={{ color: C.sub, fontSize: '0.85rem' }}>₹</span>
                </div>
              </div>
              <div style={{ fontSize: '0.71rem', color: C.sub, paddingTop: '0.75rem' }}>
                {ruleForm.includeOpeningBalance
                  ? '✓ Supplier opening balance from Busy ERP will be added to Total Gross Payable and considered for Cash Discount.'
                  : 'Opening balance will remain excluded from discount calculations unless enabled.'}
              </div>
            </div>
          </div>

          {/* ── SECTION: Product Discount & Quantity Slabs ── */}
          <div style={{ ...S.card, background: 'rgba(245,158,11,0.05)', borderColor: 'rgba(245,158,11,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.4rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: C.warning, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                🟡 Volume / Quantity Slabs Discount Rule
              </div>
              <div style={{ display: 'flex', gap: '0.3rem', background: 'rgba(255,255,255,0.05)', padding: '0.2rem', borderRadius: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setRuleForm(f => ({ ...f, volumeDiscountMode: 'none', productDiscountPerUnit: 0, productDiscountMinQty: 0, quantitySlabs: [] }))}
                  style={{
                    padding: '0.25rem 0.65rem', borderRadius: '0.35rem', border: 'none', cursor: 'pointer',
                    fontSize: '0.72rem', fontWeight: 600,
                    background: (!ruleForm.volumeDiscountMode || ruleForm.volumeDiscountMode === 'none') ? C.warning : 'transparent',
                    color: (!ruleForm.volumeDiscountMode || ruleForm.volumeDiscountMode === 'none') ? '#000' : C.sub
                  }}>
                  🚫 None
                </button>
                <button
                  type="button"
                  onClick={() => setRuleForm(f => ({ ...f, volumeDiscountMode: 'single' }))}
                  style={{
                    padding: '0.25rem 0.65rem', borderRadius: '0.35rem', border: 'none', cursor: 'pointer',
                    fontSize: '0.72rem', fontWeight: 600,
                    background: ruleForm.volumeDiscountMode === 'single' ? C.warning : 'transparent',
                    color: ruleForm.volumeDiscountMode === 'single' ? '#000' : C.sub
                  }}>
                  🎯 Single Target
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRuleForm(f => ({
                      ...f,
                      volumeDiscountMode: 'slabs',
                      quantitySlabs: Array.isArray(f.quantitySlabs) ? f.quantitySlabs : []
                    }));
                  }}
                  style={{
                    padding: '0.25rem 0.65rem', borderRadius: '0.35rem', border: 'none', cursor: 'pointer',
                    fontSize: '0.72rem', fontWeight: 600,
                    background: ruleForm.volumeDiscountMode === 'slabs' ? C.warning : 'transparent',
                    color: ruleForm.volumeDiscountMode === 'slabs' ? '#000' : C.sub
                  }}>
                  <Layers size={11} style={{ display: 'inline', marginRight: 3 }} /> Tiered Slabs
                </button>
              </div>
            </div>

            {(!ruleForm.volumeDiscountMode || ruleForm.volumeDiscountMode === 'none') ? (
              <div style={{ padding: '0.65rem 0.85rem', borderRadius: '0.45rem', background: 'rgba(255,255,255,0.02)', border: `1px dashed ${C.border}`, fontSize: '0.74rem', color: C.sub, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>🚫</span>
                <span>No volume discount applied. Click <strong>Single Target</strong> or <strong>Tiered Slabs</strong> above only if this supplier offers volume rebates.</span>
              </div>
            ) : ruleForm.volumeDiscountMode === 'single' ? (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={S.label}>Discount per Unit (₹)</label>
                    <input type="number" min={0}
                      value={ruleForm.productDiscountPerUnit || ''}
                      placeholder="e.g. 30"
                      onChange={e => setRuleForm(f => ({ ...f, productDiscountPerUnit: parseFloat(e.target.value) || 0 }))}
                      style={S.input} />
                  </div>
                  <div>
                    <label style={S.label}>Min. Qty Threshold</label>
                    <input type="number" min={0}
                      value={ruleForm.productDiscountMinQty || ''}
                      placeholder="e.g. 1000"
                      onChange={e => setRuleForm(f => ({ ...f, productDiscountMinQty: parseFloat(e.target.value) || 0 }))}
                      style={S.input} />
                  </div>
                </div>
                {ruleForm.productDiscountPerUnit > 0 && ruleForm.productDiscountMinQty > 0 ? (
                  <div style={{ fontSize: '0.7rem', color: C.sub, marginTop: '0.4rem' }}>
                    Earn ₹{ruleForm.productDiscountPerUnit}/unit when you sell ≥ {fmtQty(ruleForm.productDiscountMinQty)} eligible units.
                  </div>
                ) : (
                  <div style={{ fontSize: '0.7rem', color: C.tert, marginTop: '0.4rem' }}>
                    Enter both discount rate and minimum quantity to enable single target volume discount.
                  </div>
                )}
              </div>
            ) : (
              <div>
                {(!ruleForm.quantitySlabs || ruleForm.quantitySlabs.length === 0) ? (
                  <div style={{ padding: '0.65rem 0.85rem', borderRadius: '0.45rem', background: 'rgba(255,255,255,0.02)', border: `1px dashed ${C.border}`, fontSize: '0.74rem', color: C.sub, marginBottom: '0.6rem' }}>
                    No slab tiers added yet. Click <strong>+ Add Slab Tier</strong> below to configure tier brackets.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.6rem' }}>
                    {(ruleForm.quantitySlabs || []).map((slab, sIdx) => (
                      <div key={slab.id || sIdx} style={{
                        display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 1.2fr auto', gap: '0.5rem', alignItems: 'center',
                        background: 'rgba(255,255,255,0.03)', padding: '0.5rem', borderRadius: '0.5rem', border: `1px solid ${C.border}`
                      }}>
                        <div>
                          <label style={{ ...S.label, marginBottom: 2 }}>Min Qty</label>
                          <input type="number" min={0} value={slab.minQty ?? ''}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setRuleForm(f => ({
                                ...f,
                                quantitySlabs: f.quantitySlabs.map((s, idx) => idx === sIdx ? { ...s, minQty: val } : s)
                              }));
                            }}
                            placeholder="e.g. 500" style={S.input} />
                        </div>
                        <div>
                          <label style={{ ...S.label, marginBottom: 2 }}>Max Qty (optional)</label>
                          <input type="number" min={0} value={slab.maxQty ?? ''}
                            onChange={e => {
                              const val = e.target.value === '' ? '' : parseFloat(e.target.value) || 0;
                              setRuleForm(f => ({
                                ...f,
                                quantitySlabs: f.quantitySlabs.map((s, idx) => idx === sIdx ? { ...s, maxQty: val } : s)
                              }));
                            }}
                            placeholder="∞" style={S.input} />
                        </div>
                        <div>
                          <label style={{ ...S.label, marginBottom: 2 }}>Discount ₹/unit</label>
                          <input type="number" min={0} value={slab.discountPerUnit ?? ''}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setRuleForm(f => ({
                                ...f,
                                quantitySlabs: f.quantitySlabs.map((s, idx) => idx === sIdx ? { ...s, discountPerUnit: val } : s)
                              }));
                            }}
                            placeholder="₹ / unit" style={S.input} />
                        </div>
                        <div style={{ paddingTop: 14 }}>
                          <button type="button"
                            onClick={() => setRuleForm(f => ({
                              ...f,
                              quantitySlabs: f.quantitySlabs.filter((_, idx) => idx !== sIdx)
                            }))}
                            style={{ ...S.iconBtn, color: C.danger }}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <button type="button"
                  onClick={() => {
                    const lastSlab = ruleForm.quantitySlabs?.[ruleForm.quantitySlabs.length - 1];
                    const newMin = lastSlab ? (Number(lastSlab.maxQty) ? Number(lastSlab.maxQty) + 1 : Number(lastSlab.minQty) + 500) : 500;
                    setRuleForm(f => ({
                      ...f,
                      quantitySlabs: [
                        ...(f.quantitySlabs || []),
                        { id: Date.now().toString(), minQty: newMin, maxQty: '', discountPerUnit: '' }
                      ]
                    }));
                  }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.35rem',
                    padding: '0.35rem 0.75rem', borderRadius: '0.4rem', border: `1px dashed ${C.warning}`,
                    background: 'rgba(245,158,11,0.08)', color: C.warning, cursor: 'pointer', fontSize: '0.74rem', fontWeight: 600
                  }}>
                  <Plus size={13} /> Add Slab Tier
                </button>
              </div>
            )}
          </div>

          {/* ── SECTION: Other Custom Discounts Creator ── */}
          <div style={{ ...S.card, background: 'rgba(168,85,247,0.05)', borderColor: 'rgba(168,85,247,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.4rem' }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#c084fc', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  🎁 Other Custom Discounts &amp; Scheme Creator
                </div>
                <div style={{ fontSize: '0.68rem', color: C.sub, marginTop: 2 }}>
                  Add custom schemes like TOD, Freight subsidy, Target Bonus, or Pre-season push
                </div>
              </div>
              <button type="button"
                onClick={() => {
                  setRuleForm(f => ({
                    ...f,
                    otherDiscounts: [
                      ...(f.otherDiscounts || []),
                      {
                        id: Date.now().toString(),
                        name: 'Turnover Discount (TOD)',
                        type: 'percentage_turnover',
                        value: 2,
                        conditionMinQty: 0,
                        conditionMinValue: 0,
                        notes: ''
                      }
                    ]
                  }));
                }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.35rem',
                  padding: '0.35rem 0.75rem', borderRadius: '0.4rem', border: 'none',
                  background: 'rgba(168,85,247,0.2)', color: '#c084fc', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 600
                }}>
                <Plus size={13} /> Add Scheme
              </button>
            </div>

            {(ruleForm.otherDiscounts || []).length === 0 ? (
              <div style={{ fontSize: '0.73rem', color: C.tert, fontStyle: 'italic', padding: '0.4rem 0' }}>
                No other custom schemes added. Click "+ Add Scheme" to create arbitrary incentives.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {ruleForm.otherDiscounts.map((disc, dIdx) => (
                  <div key={disc.id || dIdx} style={{
                    padding: '0.75rem', borderRadius: '0.5rem', background: 'rgba(255,255,255,0.03)', border: `1px solid ${C.border}`,
                    display: 'flex', flexDirection: 'column', gap: '0.5rem'
                  }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1.5fr auto', gap: '0.5rem', alignItems: 'center' }}>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>Scheme Name</label>
                        <input type="text" value={disc.name}
                          onChange={e => {
                            const val = e.target.value;
                            setRuleForm(f => ({
                              ...f,
                              otherDiscounts: f.otherDiscounts.map((d, idx) => idx === dIdx ? { ...d, name: val } : d)
                            }));
                          }}
                          placeholder="e.g. TOD, Seed Subsidy..." style={S.input} />
                      </div>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>Discount Type</label>
                        <select value={disc.type}
                          onChange={e => {
                            const val = e.target.value;
                            setRuleForm(f => ({
                              ...f,
                              otherDiscounts: f.otherDiscounts.map((d, idx) => idx === dIdx ? { ...d, type: val } : d)
                            }));
                          }}
                          style={S.input}>
                          {OTHER_DISCOUNT_TYPES.map(t => (
                            <option key={t.id} value={t.id}>{t.label}</option>
                          ))}
                        </select>
                      </div>
                      <div style={{ paddingTop: 14 }}>
                        <button type="button"
                          onClick={() => setRuleForm(f => ({
                            ...f,
                            otherDiscounts: f.otherDiscounts.filter((_, idx) => idx !== dIdx)
                          }))}
                          style={{ ...S.iconBtn, color: C.danger }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>
                          Rate / Amount ({OTHER_DISCOUNT_TYPES.find(t => t.id === disc.type)?.unit || '₹'})
                        </label>
                        <input type="number" min={0} step={disc.type.includes('percentage') ? 0.1 : 1}
                          value={disc.value}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setRuleForm(f => ({
                              ...f,
                              otherDiscounts: f.otherDiscounts.map((d, idx) => idx === dIdx ? { ...d, value: val } : d)
                            }));
                          }}
                          style={S.input} />
                      </div>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>Min Qty Target (Opt)</label>
                        <input type="number" min={0}
                          value={disc.conditionMinQty || ''}
                          onChange={e => {
                            const val = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                            setRuleForm(f => ({
                              ...f,
                              otherDiscounts: f.otherDiscounts.map((d, idx) => idx === dIdx ? { ...d, conditionMinQty: val } : d)
                            }));
                          }}
                          placeholder="e.g. 1000 units" style={S.input} />
                      </div>
                      <div>
                        <label style={{ ...S.label, marginBottom: 2 }}>Min Value Target (Opt)</label>
                        <input type="number" min={0} step={5000}
                          value={disc.conditionMinValue || ''}
                          onChange={e => {
                            const val = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                            setRuleForm(f => ({
                              ...f,
                              otherDiscounts: f.otherDiscounts.map((d, idx) => idx === dIdx ? { ...d, conditionMinValue: val } : d)
                            }));
                          }}
                          placeholder="e.g. ₹5,00,000" style={S.input} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── SECTION: Eligibility Scope ── */}
          <div>
            <label style={S.label}>Eligible Items — Scope</label>

            {/* Scope toggle buttons */}
            <div style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.9rem', flexWrap: 'wrap' }}>
              {[
                { id: 'all',          label: '🌐 All Items (Entire Supplier)' },
                { id: 'manufacturer', label: '🏭 Manufacturer' },
                { id: 'category',     label: '📦 Category' },
                { id: 'item',         label: '🔖 Specific Items' },
              ].map(t => (
                <button key={t.id} onClick={() => setRuleForm(f => ({ ...f, eligibilityType: t.id, selectedItems: [] }))}
                  style={{
                    padding: '0.38rem 0.9rem', borderRadius: '999px', fontSize: '0.78rem',
                    fontWeight: 600, cursor: 'pointer', border: '1px solid',
                    background: (ruleForm.eligibilityType || 'all') === t.id ? C.accent : 'transparent',
                    borderColor: (ruleForm.eligibilityType || 'all') === t.id ? C.accent : C.border,
                    color: (ruleForm.eligibilityType || 'all') === t.id ? '#fff' : C.sub, transition: 'all 0.15s',
                  }}>{t.label}</button>
              ))}
            </div>

            {/* All items notice */}
            {(!ruleForm.eligibilityType || ruleForm.eligibilityType === 'all') && (
              <div style={{ fontSize: '0.75rem', color: '#4ade80', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', padding: '0.6rem 0.85rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                <CheckCircle2 size={13} color="#4ade80" />
                <span><strong>All Items from this Supplier:</strong> All purchases across every item and variety from this supplier are eligible for discounts.</span>
              </div>
            )}

            {/* Manufacturer dropdown */}
            {ruleForm.eligibilityType === 'manufacturer' && (
              <div>
                <label style={S.label}>Manufacturer Name</label>
                <select value={ruleForm.manufacturer}
                  onChange={e => setRuleForm(f => ({ ...f, manufacturer: e.target.value }))}
                  style={S.input}>
                  <option value="">— Select manufacturer —</option>
                  {allManufacturers.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                {!ruleForm.manufacturer && allManufacturers.length === 0 && (
                  <div style={{ fontSize: '0.68rem', color: C.tert, marginTop: '0.3rem' }}>
                    No mfgData found — check that items have manufacturer data in Busy.
                  </div>
                )}
              </div>
            )}

            {/* Category dropdown */}
            {ruleForm.eligibilityType === 'category' && (
              <div>
                <label style={S.label}>Item Category / Group</label>
                <select value={ruleForm.category}
                  onChange={e => setRuleForm(f => ({ ...f, category: e.target.value }))}
                  style={S.input}>
                  <option value="">— Select category —</option>
                  {allCategories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            )}

            {/* Item multi-select by name */}
            {ruleForm.eligibilityType === 'item' && (
              <div>
                <MultiPicker
                  label="Select Items (by Name)"
                  icon={<Package size={11} />}
                  placeholder={`Search items by name (${allItems.length} items)...`}
                  selected={ruleForm.selectedItems || []}
                  onToggle={toggleItem}
                  onRemove={removeItem}
                  options={filteredItems}
                  loading={metaLoading}
                  searchValue={itemSearch}
                  onSearchChange={setItemSearch}
                  displayKey="name"
                  valueKey="itemCode"
                  subKey="mfgData"
                />
                <div style={{ fontSize: '0.68rem', color: C.tert, marginTop: '0.4rem' }}>
                  {(ruleForm.selectedItems || []).length} item(s) selected.
                </div>
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label style={S.label}>Notes (optional)</label>
            <textarea rows={2} placeholder="Any additional context or conditions..."
              value={ruleForm.notes}
              onChange={e => setRuleForm(f => ({ ...f, notes: e.target.value }))}
              style={{ ...S.input, resize: 'vertical', fontFamily: 'inherit' }} />
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button onClick={saveRule} className="btn btn-primary" style={{ flex: 1, padding: '0.65rem' }}>
              <Save size={16} /> Save Rule
            </button>
            <button onClick={cancelEdit} className="btn btn-secondary" style={{ padding: '0.65rem 1.25rem' }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  /* ════════════════════════════════════════════════════════════════════════
     RULES TAB
     ════════════════════════════════════════════════════════════════════════ */
  const renderRulesTab = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Supplier Discount Rules</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Configured per-supplier discount terms &amp; volume slabs</div>
        </div>
        <button onClick={startNewRule} className="btn btn-primary">
          <Plus size={15} /> New Rule
        </button>
      </div>

      {rules.length === 0 ? (
        <div className="content-card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <div className="stat-icon blue" style={{ width: 52, height: 52, borderRadius: 'var(--radius-lg)' }}>
            <Layers size={28} />
          </div>
          <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>No Rules Configured</div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: 440 }}>
            Click "New Rule" to configure supplier cash discount dates, volume slabs, or advance booking incentives.
          </div>
          <button onClick={startNewRule} className="btn btn-primary" style={{ marginTop: '0.5rem' }}>
            <Plus size={15} /> Create First Rule
          </button>
        </div>
      ) : (
        rules.map(rule => {
          const partyLabels = getRulePartyNames(rule).join(', ') || '—';
          const scopeLabel = rule.eligibilityType === 'manufacturer' ? `🏭 ${rule.manufacturer || '?'}`
            : rule.eligibilityType === 'category' ? `📦 ${rule.category || '?'}`
            : rule.eligibilityType === 'item' ? `🔖 ${(rule.selectedItems || []).length} item(s)`
            : '🌐 All Supplier Items';

          return (
            <div key={rule.id} className="content-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
              <div className="content-card-body" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 260 }}>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Building2 size={18} color="var(--accent-primary)" />
                    {partyLabels}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                    {rule.cashDiscountMode === 'date_wise' && (rule.dateWiseCashDiscounts || []).length > 0 ? (
                      <span className="badge badge-green">
                        📅 {rule.dateWiseCashDiscounts.length} Date Slabs ({rule.dateWiseCashDiscounts.map(s => `${s.discountPct}%`).join(', ')})
                      </span>
                    ) : (
                      <span className="badge badge-green">
                        💚 {rule.cashDiscountPct}% by {rule.paymentDueDay}th
                      </span>
                    )}
                    {rule.volumeDiscountMode === 'slabs' && (rule.quantitySlabs || []).length > 0 && (rule.quantitySlabs || []).some(s => Number(s.discountPerUnit) > 0) ? (
                      <span className="badge badge-amber">
                        <Layers size={11} /> {(rule.quantitySlabs || []).length} Quantity Slabs
                      </span>
                    ) : rule.volumeDiscountMode === 'single' && Number(rule.productDiscountPerUnit) > 0 && Number(rule.productDiscountMinQty) > 0 ? (
                      <span className="badge badge-amber">
                        🟡 ₹{rule.productDiscountPerUnit}/unit ≥{fmtQty(rule.productDiscountMinQty)}
                      </span>
                    ) : null}
                    {rule.advanceBookingAmt > 0 && (
                      <span className="badge badge-sky">
                        🔷 Adv {fmtINR(rule.advanceBookingAmt)}
                        {rule.advanceIncentiveRate > 0 && ` (+${rule.advanceIncentiveType === 'percentage' ? `${rule.advanceIncentiveRate}%` : `₹${rule.advanceIncentiveRate}/pkt`})`}
                      </span>
                    )}
                    {rule.includeOpeningBalance && (
                      <span className="badge badge-amber">
                        📙 Inc. Opening Bal
                      </span>
                    )}
                    {(rule.startDate || rule.endDate) && (
                      <span className="badge badge-blue">
                        <Calendar size={11} /> {rule.startDate || 'Start'} to {rule.endDate || 'End'}
                      </span>
                    )}
                    {(rule.otherDiscounts || []).length > 0 && (
                      <span className="badge badge-purple">
                        <Gift size={11} /> {rule.otherDiscounts.length} Scheme(s)
                      </span>
                    )}
                    <span className="badge badge-sky">{scopeLabel}</span>
                    <span className="badge" style={{ background: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)' }}>
                      <Users size={11} /> {getRulePartyNames(rule).length} party(s)
                    </span>
                  </div>
                  {rule.notes && (
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.45rem', fontStyle: 'italic' }}>
                      {rule.notes}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', flexShrink: 0, alignItems: 'center' }}>
                  <button onClick={() => {
                    setSelectedRuleId(rule.id);
                    setActiveTab('calculator');
                  }} className="btn btn-secondary btn-sm">
                    Open in Calculator →
                  </button>
                  <button onClick={() => startEditRule(rule)} className="btn btn-ghost btn-sm" title="Edit Rule">
                    <Edit3 size={14} color="var(--accent-primary)" />
                  </button>
                  <button onClick={() => deleteRule(rule.id)} className="btn btn-ghost btn-sm" title="Delete Rule">
                    <Trash2 size={14} color="var(--accent-danger)" />
                  </button>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );

  /* ════════════════════════════════════════════════════════════════════════
     SAVE CALCULATION MODAL
     ════════════════════════════════════════════════════════════════════════ */
  const renderSaveModal = () => {
    if (!showSaveModal || !discountResult || !summary) return null;
    const dr = discountResult;
    const partyNamesStr = getRulePartyNames(selectedRule).join(', ');

    return (
      <div className="modal-overlay animate-fade-in" style={{ padding: '1rem' }}>
        <div className="modal-content" style={{ maxWidth: 580, width: '100%', maxHeight: '90vh' }}>
          {/* Header */}
          <div className="modal-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="stat-icon green" style={{ width: 38, height: 38, minWidth: 38, borderRadius: 'var(--radius-md)' }}>
                <Save size={18} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Save Calculation to Database</h2>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Permanently store this finalized or simulated plan in SQLite</div>
              </div>
            </div>
            <button onClick={() => setShowSaveModal(false)} className="modal-close" title="Close"><X size={18} /></button>
          </div>

          <div style={{ padding: '1.25rem', overflowY: 'auto' }}>
            <form onSubmit={handleSaveCalculation} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={S.label}>Plan / Calculation Title *</label>
                <input
                  type="text"
                  required
                  value={saveForm.title}
                  onChange={e => setSaveForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Mahyco Seeds - Kharif 2026 Settlement"
                  style={{ ...S.input, fontWeight: 700 }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={S.label}>Status</label>
                  <select
                    value={saveForm.status}
                    onChange={e => setSaveForm(f => ({ ...f, status: e.target.value }))}
                    style={S.input}>
                    <option value="SAVED">💾 Saved (Active Proposal)</option>
                    <option value="SETTLED">✅ Settled (Finalized with Supplier)</option>
                    <option value="DRAFT">📝 Draft Simulation</option>
                    <option value="ARCHIVED">📦 Archived</option>
                  </select>
                </div>
                <div>
                  <label style={S.label}>Party / Supplier</label>
                  <div style={{ ...S.input, background: 'rgba(255,255,255,0.02)', color: C.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={partyNamesStr}>
                    {partyNamesStr || 'No party'}
                  </div>
                </div>
              </div>

              <div>
                <label style={S.label}>Notes &amp; Remarks (Optional)</label>
                <textarea
                  rows={2}
                  value={saveForm.notes}
                  onChange={e => setSaveForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="e.g. 7% early payment cash discount agreed upon for payments made before 15 July..."
                  style={{ ...S.input, resize: 'vertical' }}
                />
              </div>

              {/* Snapshot Summary Preview Box */}
              <div style={{
                padding: '0.85rem', borderRadius: '0.6rem',
                background: 'rgba(255,255,255,0.03)', border: `1px solid ${C.border}`,
                display: 'flex', flexDirection: 'column', gap: '0.45rem'
              }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: C.text, textTransform: 'uppercase', marginBottom: 2 }}>
                  📊 Calculation Summary Snapshot
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem', fontSize: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: C.sub }}>
                    <span>Net Purchases:</span>
                    <span style={{ color: C.text, fontWeight: 700 }}>{fmtINR(dr.netPurchaseValue)}</span>
                  </div>
                  {dr.includeOpeningBal && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: C.sub }}>
                      <span>Opening Balance:</span>
                      <span style={{ color: '#fb923c', fontWeight: 700 }}>+{fmtINR(dr.openingBalToAdd)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: C.sub }}>
                    <span>Total Payments:</span>
                    <span style={{ color: C.text, fontWeight: 700 }}>{fmtINR(dr.totalPaymentsWithOpening)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: C.sub }}>
                    <span>Cash Discount:</span>
                    <span style={{ color: C.success, fontWeight: 700 }}>+{fmtINR(dr.combinedCashDiscountEarned)}</span>
                  </div>
                  {dr.hasVolumeDiscount && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: C.sub }}>
                      <span>Volume Discount:</span>
                      <span style={{ color: C.warning, fontWeight: 700 }}>+{fmtINR(dr.productDiscountEarned)}</span>
                    </div>
                  )}
                  {dr.advanceIncentiveEarned > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: C.sub }}>
                      <span>Booking Incentive:</span>
                      <span style={{ color: C.teal, fontWeight: 700 }}>+{fmtINR(dr.advanceIncentiveEarned)}</span>
                    </div>
                  )}
                  {dr.totalOtherDiscountsEarned > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: C.sub }}>
                      <span>Other Schemes:</span>
                      <span style={{ color: '#c084fc', fontWeight: 700 }}>+{fmtINR(dr.totalOtherDiscountsEarned)}</span>
                    </div>
                  )}
                </div>

                <div style={{
                  marginTop: '0.4rem', paddingTop: '0.45rem', borderTop: `1px solid ${C.border}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: C.text }}>Total Discounts Earned:</span>
                  <span style={{ fontSize: '1.05rem', fontWeight: 900, color: C.success }}>{fmtINR(dr.simulatedTotalDiscount)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: C.sub }}>
                  <span>Remaining Net Outflow Needed:</span>
                  <span style={{ fontWeight: 700, color: C.accent }}>{fmtINR(dr.netCashNeededForPayment)}</span>
                </div>
                <div style={{ fontSize: '0.67rem', color: C.tert, marginTop: 2 }}>
                  ✓ Storing snapshot of {dr.evaluatedPayments.length} payment vouchers &amp; {summary.items?.length || 0} item calculations.
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.6rem' }}>
                <button
                  type="button"
                  onClick={() => setShowSaveModal(false)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCalc}
                  className="btn btn-primary btn-sm"
                >
                  <Save size={14} /> {isSavingCalc ? 'Saving to DB…' : 'Confirm Save to Database'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  };

  /* ════════════════════════════════════════════════════════════════════════
     VIEW SAVED CALCULATION DETAILS MODAL
     ════════════════════════════════════════════════════════════════════════ */
  const renderViewingSavedCalcModal = () => {
    if (!viewingSavedCalc) return null;
    const c = viewingSavedCalc;
    const partyLabels = Array.isArray(c.partyNames)
      ? c.partyNames.map(p => (typeof p === 'string' ? p : p.name)).join(', ')
      : c.partyNames || '—';

    return (
      <div className="modal-overlay animate-fade-in" style={{ padding: '1rem' }}>
        <div className="modal-content" style={{ maxWidth: 860, width: '100%', maxHeight: '90vh' }}>
          {/* Header */}
          <div className="modal-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <span className={`badge ${c.status === 'SETTLED' ? 'badge-green' : c.status === 'DRAFT' ? 'badge-amber' : 'badge-blue'}`}>
                  {c.status}
                </span>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{c.title}</h2>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
                🏢 {partyLabels} · 🕒 Saved {new Date(c.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} at {new Date(c.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
            <button onClick={() => setViewingSavedCalc(null)} className="modal-close" title="Close"><X size={18} /></button>
          </div>

          <div style={{ padding: '1.25rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            {c.notes && (
              <div style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', fontSize: '0.8rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                💬 {c.notes}
              </div>
            )}

            {/* KPI Summary Strip */}
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem'
            }}>
              <div style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Net Purchases</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>{fmtINR(c.netPurchaseValue)}</div>
              </div>
              {c.includeOpeningBalance && (
                <div style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: 'rgba(249,115,22,0.08)', border: '1px solid rgba(249,115,22,0.25)' }}>
                  <div style={{ fontSize: '0.7rem', color: '#f97316', textTransform: 'uppercase', fontWeight: 600 }}>Opening Bal (Included)</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#fb923c' }}>+{fmtINR(c.openingBalanceAmt)}</div>
                </div>
              )}
              <div style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Payments Made</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-warning)' }}>{fmtINR(c.totalPaymentsMade)}</div>
              </div>
              <div style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--accent-success)', textTransform: 'uppercase', fontWeight: 600 }}>Total Discount</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-success)' }}>{fmtINR(c.totalDiscountEarned)}</div>
              </div>
              <div style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Remaining Due</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: c.remainingBalance > 0 ? 'var(--accent-danger)' : 'var(--accent-success)' }}>{fmtINR(c.remainingBalance)}</div>
              </div>
            </div>

            {/* Evaluated Payments Snapshot */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <CreditCard size={15} color="var(--accent-success)" /> Evaluated Busy Payment Vouchers ({c.evaluatedPayments?.length || 0})
              </div>
              {(!c.evaluatedPayments || c.evaluatedPayments.length === 0) ? (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', padding: '0.75rem', background: 'var(--glass-bg-subtle)', borderRadius: 'var(--radius-md)' }}>
                  No payment vouchers evaluated in this calculation.
                </div>
              ) : (
                <div style={{ maxHeight: 220, overflowY: 'auto', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
                  <table className="page-table" style={{ fontSize: '0.78rem' }}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Vch No</th>
                        <th className="text-right">Busy Amount</th>
                        <th>Mode</th>
                        <th className="text-right">Considered</th>
                        <th className="text-right">Rate</th>
                        <th className="text-right">CD Earned</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.evaluatedPayments.map((p, idx) => {
                        const dateObj = new Date(p.date);
                        const dStr = !isNaN(dateObj.getTime())
                          ? dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.')
                          : p.date;
                        return (
                          <tr key={idx}>
                            <td style={{ fontWeight: 600 }}>{dStr}</td>
                            <td className="muted">{p.vchNo || '—'}</td>
                            <td className="text-right" style={{ fontWeight: 600 }}>{fmtINR(p.originalAmt || p.amount)}</td>
                            <td>
                              <span className={`badge ${p.mode === 'exclude' ? 'badge-red' : p.mode === 'partial' ? 'badge-blue' : 'badge-green'}`}>
                                {p.mode || 'full'}
                              </span>
                            </td>
                            <td className="text-right" style={{ fontWeight: 600 }}>{fmtINR(p.consideredAmt)}</td>
                            <td className="text-right" style={{ color: 'var(--accent-success)', fontWeight: 600 }}>{p.activePct}%</td>
                            <td className="text-right accent">+{fmtINR(p.cdEarned)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Item Breakdown Snapshot (Collapsible preview) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Package size={15} color="var(--accent-primary)" /> Item-Level Discounts Snapshot ({c.itemsBreakdown?.length || 0})
              </div>
              {(!c.itemsBreakdown || c.itemsBreakdown.length === 0) ? (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', padding: '0.75rem', background: 'var(--glass-bg-subtle)', borderRadius: 'var(--radius-md)' }}>
                  No item-level details in this calculation.
                </div>
              ) : (
                <div style={{ maxHeight: 200, overflowY: 'auto', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
                  <table className="page-table" style={{ fontSize: '0.76rem' }}>
                    <thead>
                      <tr>
                        <th>Item Name</th>
                        <th className="text-right">Purchase Qty</th>
                        <th className="text-right">Purchase Value</th>
                        <th className="text-right">Total Discount</th>
                        <th className="text-right">Net Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.itemsBreakdown.slice(0, 50).map((it, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 600 }}>{it.name}</td>
                          <td className="text-right muted">{fmtQty(it.purchaseQty)}</td>
                          <td className="text-right" style={{ fontWeight: 600 }}>{fmtINR(it.purchaseValue)}</td>
                          <td className="text-right accent">+{fmtINR(it.itemTotalDiscount)}</td>
                          <td className="text-right accent-blue">{fmtINR(it.itemEffectiveCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div style={{ padding: '0.85rem 1.25rem', borderTop: 'var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', background: 'var(--glass-bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Change Status:</span>
              <button
                onClick={() => handleUpdateCalculationStatus(c.id, c.status === 'SETTLED' ? 'SAVED' : 'SETTLED')}
                className={`btn btn-sm ${c.status === 'SETTLED' ? 'btn-ghost' : 'btn-secondary'}`}
                style={{ fontSize: '0.75rem' }}
              >
                {c.status === 'SETTLED' ? '↩ Revert to Saved' : '✅ Mark as Settled'}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                onClick={() => handleLoadSavedCalculation(c)}
                className="btn btn-primary btn-sm"
              >
                📥 Load into Calculator
              </button>
              <button
                onClick={() => setViewingSavedCalc(null)}
                className="btn btn-secondary btn-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  /* ════════════════════════════════════════════════════════════════════════
     SAVED CALCULATIONS TAB
     ════════════════════════════════════════════════════════════════════════ */
  const renderSavedCalculationsTab = () => {
    const filtered = savedCalculations.filter(c => {
      if (savedCalcStatusFilter !== 'ALL' && c.status !== savedCalcStatusFilter) return false;
      if (savedCalcSearch) {
        const q = savedCalcSearch.toLowerCase();
        const matchTitle = (c.title || '').toLowerCase().includes(q);
        const matchParty = (c.partyNames || '').toLowerCase().includes(q);
        return matchTitle || matchParty;
      }
      return true;
    });

    const totalDiscountsStored = savedCalculations.reduce((sum, c) => sum + (c.totalDiscountEarned || 0), 0);
    const totalPurchasesStored = savedCalculations.reduce((sum, c) => sum + (c.netPurchaseValue || 0), 0);
    const settledCount = savedCalculations.filter(c => c.status === 'SETTLED').length;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Header KPI Strip */}
        <div className="page-grid" style={{ marginBottom: 0 }}>
          {[
            { label: 'Saved Calculations', value: savedCalculations.length, sub: 'Stored in Database', iconClass: 'blue', accent: 'var(--accent-primary)', icon: <Bookmark size={20} /> },
            { label: 'Cumulative Discounts', value: fmtINR(totalDiscountsStored), sub: 'Across all saved plans', iconClass: 'green', accent: 'var(--accent-success)', icon: <Percent size={20} /> },
            { label: 'Covered Purchases', value: fmtINR(totalPurchasesStored), sub: 'Supplier purchase volume', iconClass: 'sky', accent: 'var(--accent-info)', icon: <Building2 size={20} /> },
            { label: 'Settled Deals', value: settledCount, sub: `${savedCalculations.length - settledCount} pending settlement`, iconClass: 'amber', accent: 'var(--accent-warning)', icon: <CheckCircle2 size={20} /> },
          ].map(k => (
            <div key={k.label} className="pg-3">
              <div className="stat-card" style={{ borderLeft: `4px solid ${k.accent}` }}>
                <div className={`stat-icon ${k.iconClass}`}>
                  {k.icon}
                </div>
                <div className="stat-body">
                  <span className="stat-label">{k.label}</span>
                  <span className="stat-value" style={{ color: k.accent }}>{k.value}</span>
                  <span className="stat-meta">{k.sub}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Filter & Search Bar */}
        <div className="content-card">
          <div className="content-card-body" style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexWrap: 'wrap', gap: '0.75rem', padding: '0.85rem 1.25rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: 260 }}>
              <div style={{ position: 'relative', width: '100%', maxWidth: 360 }}>
                <Search size={15} color="var(--text-tertiary)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  value={savedCalcSearch}
                  onChange={e => setSavedCalcSearch(e.target.value)}
                  placeholder="Search by party or plan title…"
                  style={{
                    background: 'var(--bg-primary)', border: '1px solid var(--glass-border)',
                    color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', padding: '0.4rem 0.75rem 0.4rem 2.2rem',
                    fontSize: '0.82rem', width: '100%', outline: 'none'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              {['ALL', 'SAVED', 'SETTLED', 'DRAFT'].map(st => (
                <button
                  key={st}
                  onClick={() => setSavedCalcStatusFilter(st)}
                  style={{
                    padding: '0.3rem 0.75rem', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 700,
                    cursor: 'pointer',
                    border: savedCalcStatusFilter === st ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                    background: savedCalcStatusFilter === st ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
                    color: savedCalcStatusFilter === st ? '#fff' : 'var(--text-secondary)',
                    transition: 'all var(--transition-fast)'
                  }}>
                  {st === 'ALL' ? `All (${savedCalculations.length})` : st}
                </button>
              ))}

              <button
                onClick={loadSavedCalculations}
                title="Refresh saved calculations"
                className="btn btn-secondary btn-sm">
                <RefreshCw size={13} /> Refresh
              </button>
            </div>
          </div>
        </div>

        {/* List of Saved Calculations */}
        {savedCalcLoading ? (
          <div className="content-card" style={{ textAlign: 'center', padding: '3rem' }}>
            <div className="loader" style={{ margin: '0 auto 0.75rem', width: 28, height: 28 }} />
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Loading saved calculations from database…</div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="content-card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
            <div className="stat-icon blue" style={{ width: 52, height: 52, borderRadius: 'var(--radius-lg)' }}>
              <Bookmark size={28} />
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>No Saved Calculations Found</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: 440 }}>
              {savedCalcSearch || savedCalcStatusFilter !== 'ALL'
                ? 'No calculations match your search criteria. Try clearing filters.'
                : 'Run a calculation in the Calculator tab and click "Save Calculation" to record settlement proposals and plans permanently in the database.'}
            </div>
            <button
              onClick={() => setActiveTab('calculator')}
              className="btn btn-primary"
              style={{ marginTop: '0.5rem' }}>
              Go to Calculator →
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {filtered.map(c => {
              const partyLabels = Array.isArray(c.partyNames)
                ? c.partyNames.map(p => (typeof p === 'string' ? p : p.name)).join(', ')
                : c.partyNames || '—';

              const isSettled = c.status === 'SETTLED';
              const isDraft = c.status === 'DRAFT';

              return (
                <div key={c.id} className="content-card" style={{
                  borderLeft: `4px solid ${isSettled ? 'var(--accent-success)' : isDraft ? 'var(--accent-warning)' : 'var(--accent-primary)'}`,
                  display: 'flex', flexDirection: 'column'
                }}>
                  <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Row 1: Title, Status, Meta, Date */}
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <div style={{ flex: 1, minWidth: 260 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                          <span className={`badge ${isSettled ? 'badge-green' : isDraft ? 'badge-amber' : 'badge-blue'}`}>
                            {c.status}
                          </span>
                          <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>{c.title}</div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          <span className="badge badge-blue">
                            🏢 {partyLabels}
                          </span>
                          {(c.startDate || c.endDate) && (
                            <span className="badge" style={{ background: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)' }}>
                              📅 {c.startDate || 'Start'} → {c.endDate || 'End'}
                            </span>
                          )}
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                            Saved {new Date(c.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <button
                          onClick={() => handleViewCalculationDetails(c.id)}
                          className="btn btn-secondary btn-sm">
                          <FileText size={13} color="var(--accent-primary)" /> View Details
                        </button>

                        <button
                          onClick={() => handleLoadSavedCalculation(c)}
                          className="btn btn-primary btn-sm">
                          📥 Load
                        </button>

                        <button
                          onClick={() => handleUpdateCalculationStatus(c.id, isSettled ? 'SAVED' : 'SETTLED')}
                          title={isSettled ? 'Revert to Saved' : 'Mark as Settled'}
                          className="btn btn-ghost btn-sm"
                          style={{ color: isSettled ? 'var(--accent-warning)' : 'var(--accent-success)' }}>
                          <Check size={14} />
                        </button>

                        <button
                          onClick={() => handleDeleteCalculation(c.id, c.title)}
                          title="Delete calculation"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-danger)' }}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {c.notes && (
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontStyle: 'italic', background: 'var(--glass-bg-subtle)', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-sm)', border: 'var(--border-subtle)' }}>
                        💬 {c.notes}
                      </div>
                    )}

                    {/* Financial KPI Numbers Strip */}
                    <div style={{
                      display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem',
                      paddingTop: '0.75rem', borderTop: 'var(--border-subtle)'
                    }}>
                      <div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 700 }}>Net Purchases</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>{fmtINR(c.netPurchaseValue)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 700 }}>Payments Made</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--accent-warning)' }}>{fmtINR(c.totalPaymentsMade)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--accent-success)', textTransform: 'uppercase', fontWeight: 700 }}>Total Discount</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--accent-success)' }}>+{fmtINR(c.totalDiscountEarned)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.68rem', color: c.remainingBalance > 0 ? 'var(--accent-danger)' : 'var(--accent-success)', textTransform: 'uppercase', fontWeight: 700 }}>Remaining Due</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: c.remainingBalance > 0 ? 'var(--accent-danger)' : 'var(--accent-success)' }}>{fmtINR(c.remainingBalance)}</div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  /* ── Cash Discount Payment Due & Expiry Alert Handlers ─────────────────── */
  const handleCopyPaymentReminder = useCallback((dr, rule) => {
    if (!dr || !rule || !dr.cdAlert) return;
    const alert = dr.cdAlert;
    const partyName = getRulePartyNames(rule).join(' + ') || 'Supplier';
    const dueFormatted = alert.deadlineStr
      ? new Date(alert.deadlineStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : `${rule.paymentDueDay || 20}th of the month`;

    const lines = [
      `*⏰ CASH DISCOUNT PAYMENT DUE ALERT*`,
      `*Supplier:* ${partyName}`,
      `*Pending Closing Balance:* ${fmtINR(dr.closingBal)}`,
      `*Eligible Cash Discount:* ${alert.currentPct}% (Save ${fmtINR(alert.savingsNow)})`,
      `*Payment Due Date:* ${dueFormatted} (${alert.daysLeft === 0 ? 'TODAY!' : `${alert.daysLeft} days left`})`,
    ];

    if (alert.dropLoss > 0) {
      lines.push(`*Risk on Delay:* Discount drops to ${alert.nextPct}% (Direct Loss: -${fmtINR(alert.dropLoss)})`);
    }
    lines.push(`*Net Cash Needed:* ${fmtINR(Math.max(0, dr.closingBal - alert.savingsNow))}`);
    lines.push(`----------------------------------------`);
    lines.push(`_Please process RTGS/NEFT before ${dueFormatted} to secure maximum cash discount._`);

    const text = lines.join('\n');
    navigator.clipboard.writeText(text).then(() => {
      setCopyFeedback('✓ Reminder copied to clipboard!');
      setTimeout(() => setCopyFeedback(''), 3500);
    }).catch(() => {
      toast.error('Could not copy to clipboard');
    });
  }, [getRulePartyNames]);

  const handleShareWhatsAppReminder = useCallback((dr, rule) => {
    if (!dr || !rule || !dr.cdAlert) return;
    const alert = dr.cdAlert;
    const partyName = getRulePartyNames(rule).join(' + ') || 'Supplier';
    const dueFormatted = alert.deadlineStr
      ? new Date(alert.deadlineStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : `${rule.paymentDueDay || 20}th of the month`;

    const lines = [
      `*⏰ CASH DISCOUNT PAYMENT DUE ALERT*`,
      `*Supplier:* ${partyName}`,
      `*Pending Closing Balance:* ${fmtINR(dr.closingBal)}`,
      `*Eligible Cash Discount:* ${alert.currentPct}% (Save ${fmtINR(alert.savingsNow)})`,
      `*Payment Due Date:* ${dueFormatted} (${alert.daysLeft === 0 ? 'TODAY!' : `${alert.daysLeft} days left`})`,
    ];

    if (alert.dropLoss > 0) {
      lines.push(`*Risk on Delay:* Discount drops to ${alert.nextPct}% (Direct Loss: -${fmtINR(alert.dropLoss)})`);
    }
    lines.push(`*Net Cash Needed:* ${fmtINR(Math.max(0, dr.closingBal - alert.savingsNow))}`);
    lines.push(`----------------------------------------`);
    lines.push(`_Please process RTGS/NEFT before ${dueFormatted} to secure maximum cash discount._`);

    const text = encodeURIComponent(lines.join('\n'));
    window.open(`https://wa.me/?text=${text}`, '_blank');
  }, [getRulePartyNames]);

  const renderCashDiscountAlertBanner = (dr, rule) => {
    if (!dr || !rule) return null;
    const alert = dr.cdAlert;
    if (!alert) return null;

    const isSettled = dr.closingBal <= 0;
    const isCritical = alert.urgency === 'critical';
    const isWarning = alert.urgency === 'warning';
    const isExpired = alert.isExpired;

    const accentColor = isSettled
      ? 'var(--accent-success, #10b981)'
      : isExpired
      ? '#71717a'
      : isCritical
      ? 'var(--accent-danger, #ef4444)'
      : isWarning
      ? 'var(--accent-warning, #f59e0b)'
      : 'var(--accent-success, #10b981)';

    const gradientBg = isSettled
      ? 'linear-gradient(135deg, rgba(16,185,129,0.08) 0%, rgba(24,24,27,0.95) 100%)'
      : isExpired
      ? 'linear-gradient(135deg, rgba(113,113,122,0.08) 0%, rgba(24,24,27,0.95) 100%)'
      : isCritical
      ? 'linear-gradient(135deg, rgba(239,68,68,0.12) 0%, rgba(24,24,27,0.95) 100%)'
      : isWarning
      ? 'linear-gradient(135deg, rgba(245,158,11,0.12) 0%, rgba(24,24,27,0.95) 100%)'
      : 'linear-gradient(135deg, rgba(16,185,129,0.1) 0%, rgba(24,24,27,0.95) 100%)';

    const deadlineFormatted = alert.deadlineStr
      ? new Date(alert.deadlineStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : `${rule.paymentDueDay || 20}th of the month`;

    const partyName = getRulePartyNames(rule).join(' + ') || 'Supplier';

    return (
      <div className="content-card" style={{
        background: gradientBg,
        border: `1px solid ${accentColor}40`,
        borderLeft: `5px solid ${accentColor}`,
        borderRadius: 'var(--radius-lg, 12px)',
        padding: '1.15rem 1.25rem',
        marginBottom: '1.25rem',
        boxShadow: isCritical ? '0 4px 20px rgba(239,68,68,0.18)' : 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.9rem',
      }}>
        {/* Top Alert Header Row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem', flex: 1, minWidth: 280 }}>
            <div style={{
              width: 42, height: 42, borderRadius: '10px',
              background: `${accentColor}20`,
              border: `1px solid ${accentColor}50`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
              color: accentColor,
            }}>
              {isSettled ? (
                <CheckCircle2 size={22} />
              ) : isCritical ? (
                <span style={{ display: 'inline-flex', animation: 'pulse 1.5s infinite' }}>
                  <Bell size={22} />
                </span>
              ) : isWarning ? (
                <Clock size={22} />
              ) : isExpired ? (
                <AlertTriangle size={22} />
              ) : (
                <Award size={22} />
              )}
            </div>

            <div>
              {isSettled ? (
                <div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    ✅ All Dues Settled With {partyName}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                    Outstanding balance is ₹0. No pending payments or cash discount deadlines.
                  </div>
                </div>
              ) : isExpired ? (
                <div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    ⚠️ Cash Discount Cutoff Expired
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                    Slab cutoff passed on <strong>{deadlineFormatted}</strong>. Fallback rate of <strong>{alert.currentPct}%</strong> applies to outstanding {fmtINR(dr.closingBal)}.
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span>
                      Pay <span style={{ color: 'var(--accent-warning)', fontWeight: 800 }}>{fmtINR(dr.closingBal)}</span> before <span style={{ color: accentColor, textDecoration: 'underline' }}>{deadlineFormatted}</span> to lock <span style={{ color: 'var(--accent-success)' }}>{alert.currentPct}% Cash Discount</span>
                    </span>
                    <span className="badge badge-green" style={{ fontSize: '0.78rem', padding: '0.2rem 0.6rem' }}>
                      Save {fmtINR(alert.savingsNow)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    {alert.nextSlab ? (
                      <span>
                        ⚠️ If paid after {deadlineFormatted}, discount drops to <strong>{alert.nextPct}%</strong> (Potential direct loss: <strong style={{ color: 'var(--accent-danger)' }}>-{fmtINR(alert.dropLoss)}</strong>).
                      </span>
                    ) : (
                      <span>
                        ⚠️ Payments after {deadlineFormatted} forfeit cash discount (Potential direct loss: <strong style={{ color: 'var(--accent-danger)' }}>-{fmtINR(alert.dropLoss)}</strong>).
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Countdown / Urgency Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {!isSettled && (
              <div style={{
                padding: '0.35rem 0.85rem', borderRadius: '999px',
                background: isCritical ? 'rgba(239,68,68,0.2)' : isWarning ? 'rgba(245,158,11,0.2)' : isExpired ? 'rgba(113,113,122,0.2)' : 'rgba(16,185,129,0.2)',
                border: `1px solid ${accentColor}`,
                color: accentColor,
                fontWeight: 800,
                fontSize: '0.82rem',
                display: 'flex', alignItems: 'center', gap: '0.35rem',
              }}>
                {isExpired ? (
                  <>⚠️ Expired</>
                ) : alert.daysLeft === 0 ? (
                  <>🚨 Due Today!</>
                ) : (
                  <>⏳ {alert.daysLeft} Day{alert.daysLeft > 1 ? 's' : ''} Left</>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Middle: Visual Slabs Timeline Bar */}
        {!isSettled && alert.allSlabs && alert.allSlabs.length > 0 && (
          <div style={{
            background: 'var(--glass-bg-subtle, rgba(255,255,255,0.03))',
            borderRadius: 'var(--radius-md, 8px)',
            border: 'var(--border-subtle, 1px solid rgba(255,255,255,0.06))',
            padding: '0.75rem',
          }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.06em', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Calendar size={12} /> Cash Discount Slabs Timeline ({alert.allSlabs.length} Tiers)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem', overflowX: 'auto' }}>
              {alert.allSlabs.map((slab, sIdx) => {
                const isCurrent = alert.activeSlab && alert.activeSlab.id === slab.id;
                const isPassed = new Date(slab.endDate).setHours(23, 59, 59, 999) < new Date(simulatedPaymentDate).setHours(0, 0, 0, 0);
                const sEndStr = new Date(slab.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
                const slabSavings = Math.round(dr.closingBal * (slab.discountPct / 100));

                return (
                  <button
                    key={slab.id || sIdx}
                    type="button"
                    onClick={() => {
                      if (slab.endDate) {
                        setSimulatedPaymentDate(slab.endDate);
                      }
                    }}
                    style={{
                      padding: '0.5rem 0.65rem',
                      borderRadius: 'var(--radius-md, 6px)',
                      border: isCurrent ? '2px solid var(--accent-success)' : isPassed ? '1px solid rgba(255,255,255,0.07)' : '1px dashed rgba(255,255,255,0.18)',
                      background: isCurrent ? 'rgba(16,185,129,0.12)' : isPassed ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.04)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                    title={`Click to simulate paying by ${slab.endDate}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                      <span style={{
                        fontSize: '0.85rem', fontWeight: 800,
                        color: isCurrent ? 'var(--accent-success)' : isPassed ? 'var(--text-tertiary)' : 'var(--text-primary)'
                      }}>
                        {slab.discountPct}% CD
                      </span>
                      <span style={{
                        fontSize: '0.65rem', fontWeight: 700,
                        color: isCurrent ? 'var(--accent-success)' : isPassed ? 'var(--text-tertiary)' : 'var(--accent-warning)',
                        textTransform: 'uppercase'
                      }}>
                        {isCurrent ? '● Active' : isPassed ? 'Passed' : 'Next'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.7rem', color: isCurrent ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                      Up to {sEndStr}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: isCurrent ? 'var(--accent-success)' : 'var(--text-tertiary)', fontWeight: 600, marginTop: 2 }}>
                      Save {fmtINR(slabSavings)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Interactive Toolbar */}
        {!isSettled && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexWrap: 'wrap', gap: '0.75rem',
            paddingTop: '0.5rem', borderTop: 'var(--border-subtle, 1px solid rgba(255,255,255,0.06))'
          }}>
            {/* Left: What-if payment date picker */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Clock size={13} color="var(--accent-primary)" /> Simulate Payment Date:
              </span>
              <input
                type="date"
                value={simulatedPaymentDate}
                onChange={e => setSimulatedPaymentDate(e.target.value)}
                style={{
                  padding: '0.25rem 0.55rem',
                  fontSize: '0.76rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: 'var(--radius-md, 6px)',
                  color: 'var(--text-primary)',
                  outline: 'none',
                }}
                title="Change date to simulate cash discount eligibility"
              />
              {simulatedPaymentDate !== new Date().toISOString().slice(0, 10) && (
                <button
                  type="button"
                  onClick={() => setSimulatedPaymentDate(new Date().toISOString().slice(0, 10))}
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem' }}
                >
                  Reset Today
                </button>
              )}
            </div>

            {/* Right: Quick Actions (Simulate, Copy, WhatsApp) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setPlannedPayment(dr.closingBal.toString())}
                className="btn btn-primary btn-sm"
                style={{ fontSize: '0.75rem' }}
                title="Fill full closing due into the simulator below"
              >
                <Zap size={13} /> Simulate Full Pay ({fmtINR(dr.closingBal)})
              </button>

              <button
                type="button"
                onClick={() => handleCopyPaymentReminder(dr, rule)}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem' }}
                title="Copy ready-to-paste payment due notice"
              >
                <Copy size={13} /> Copy Reminder
              </button>

              <button
                type="button"
                onClick={() => handleShareWhatsAppReminder(dr, rule)}
                className="btn btn-sm"
                style={{
                  fontSize: '0.75rem',
                  background: '#25D366',
                  color: '#000',
                  fontWeight: 700,
                  border: 'none',
                }}
                title="Send reminder via WhatsApp to ASM / Accounts"
              >
                <Send size={13} /> WhatsApp ASM
              </button>

              {copyFeedback && (
                <span style={{ fontSize: '0.74rem', color: 'var(--accent-success)', fontWeight: 700 }}>
                  {copyFeedback}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  /* ════════════════════════════════════════════════════════════════════════
     CALCULATOR TAB
     ════════════════════════════════════════════════════════════════════════ */
  const renderCalculatorTab = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

      {/* Rule Selector */}
      <div className="content-card">
        <div className="content-card-header">
          <div className="content-card-title">
            <Layers size={16} color="var(--accent-primary)" />
            <span>Select Supplier Rule to Analyze</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button onClick={startNewRule} className="btn btn-primary btn-sm">
              <Plus size={13} /> New Rule
            </button>
            {selectedRule && (
              <button onClick={() => startEditRule(selectedRule)} className="btn btn-secondary btn-sm" style={{ color: 'var(--accent-primary)' }}>
                <Edit3 size={13} /> Edit Rule
              </button>
            )}
          </div>
        </div>
        <div className="content-card-body">
          {rules.length === 0 ? (
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', textAlign: 'center', padding: '1.25rem' }}>
              No rules yet.{' '}
              <button onClick={() => setActiveTab('rules')} style={{ color: 'var(--accent-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                Create one →
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
              {rules.map(rule => {
                const label = getRulePartyNames(rule).join(' + ') || '(unnamed)';
                const active = selectedRuleId === rule.id;
                return (
                  <button key={rule.id} onClick={() => {
                    if (selectedRuleId === rule.id) {
                      runCalculation(undefined, undefined, rule, true);
                    } else {
                      setSelectedRuleId(rule.id);
                    }
                  }}
                    style={{
                      padding: '0.45rem 1rem', borderRadius: '999px', fontSize: '0.8rem',
                      fontWeight: active ? 700 : 500, cursor: 'pointer',
                      border: active ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                      background: active ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                      boxShadow: active ? '0 2px 8px rgba(59,130,246,0.3)' : 'none',
                      transition: 'all var(--transition-fast)',
                    }}>
                    {active ? `✓ ${label}` : label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Date Filter Bar */}
      {selectedRuleId && (
        <div className="content-card">
          <div className="content-card-header" style={{ padding: '0.75rem 1.25rem' }}>
            <div className="content-card-title">
              <Calendar size={15} color="var(--accent-primary)" />
              <span style={{ fontSize: '0.82rem' }}>Period Filter (Purchases, Returns &amp; Sales)</span>
            </div>
            {(startDate || endDate) && (
              <span className="badge badge-blue">
                Active: {startDate || 'Start'} → {endDate || 'End'}
              </span>
            )}
          </div>

          <div className="content-card-body" style={{ padding: '0.85rem 1.25rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
              {DATE_PRESETS.map(preset => {
                const isActive = datePreset === preset.id;
                return (
                  <button key={preset.id} onClick={() => handleDatePreset(preset.id)}
                    style={{
                      padding: '0.3rem 0.8rem', borderRadius: '999px', fontSize: '0.74rem',
                      fontWeight: isActive ? 700 : 500, cursor: 'pointer',
                      border: isActive ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                      background: isActive ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
                      color: isActive ? '#fff' : 'var(--text-secondary)',
                      transition: 'all var(--transition-fast)',
                    }}>
                    {preset.label}
                  </button>
                );
              })}

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginLeft: 'auto', flexWrap: 'wrap' }}>
                <input type="date" value={startDate}
                  onChange={e => handleStartDateChange(e.target.value)}
                  style={{
                    background: 'var(--bg-primary)', border: '1px solid var(--glass-border)',
                    color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', padding: '0.3rem 0.55rem',
                    fontSize: '0.76rem', outline: 'none'
                  }}
                  title="Start Date"
                />
                <span style={{ color: 'var(--text-tertiary)', fontSize: '0.76rem' }}>to</span>
                <input type="date" value={endDate}
                  onChange={e => handleEndDateChange(e.target.value)}
                  style={{
                    background: 'var(--bg-primary)', border: '1px solid var(--glass-border)',
                    color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', padding: '0.3rem 0.55rem',
                    fontSize: '0.76rem', outline: 'none'
                  }}
                  title="End Date"
                />
                <button onClick={() => {
                  setCustomOpeningBal('');
                  runCalculation(undefined, { startDate, endDate }, undefined, true, '');
                }}
                  className="btn btn-primary btn-sm">
                  Apply
                </button>
                {(startDate || endDate) && (
                  <button onClick={() => handleDatePreset('current_season')}
                    className="btn btn-ghost btn-sm"
                    title="Reset to default Current Season">
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {loading && (
        <div style={{ ...S.card, textAlign: 'center', padding: '2.5rem' }}>
          <div style={{ display: 'inline-block', animation: 'spin 1s linear infinite', marginBottom: '0.5rem' }}>
            <RefreshCw size={24} color={C.accent} />
          </div>
          <div style={{ color: C.sub, fontSize: '0.85rem' }}>Calculating discounts…</div>
        </div>
      )}

      {calcError && (
        <div style={{ ...S.card, borderColor: C.danger, background: 'rgba(239,68,68,0.08)',
          color: C.danger, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={15} /> {calcError}
        </div>
      )}

      {summary && discountResult && !loading && (() => {
        const { totals, items } = summary;
        const dr = discountResult;

        return (
          <>
            {/* Party Header Banner */}
            <div className="content-card" style={{ marginBottom: '1.25rem', borderLeft: '4px solid var(--accent-primary)' }}>
              <div className="content-card-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem' }}>
                <div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Building2 size={20} color="var(--accent-primary)" />
                    {getRulePartyNames(selectedRule).join(' + ')}
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="badge badge-blue">
                      {selectedRule.eligibilityType === 'manufacturer' ? `🏭 ${selectedRule.manufacturer || 'Manufacturer'}` :
                       selectedRule.eligibilityType === 'category'     ? `📦 ${selectedRule.category || 'Category'}` :
                       selectedRule.eligibilityType === 'item'         ? `🔖 ${(selectedRule.selectedItems || []).length} items` :
                       '🌐 All Supplier Items'}
                    </span>
                    <span className="badge badge-neutral">{totals.eligibleItemCount} eligible items</span>
                    {selectedRule.includeOpeningBalance && (
                      <span className="badge badge-amber">📙 Inc. Opening Bal</span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      const pNames = getRulePartyNames(selectedRule).join(', ');
                      const dateSuffix = startDate || endDate ? ` (${startDate || ''} to ${endDate || ''})` : '';
                      setSaveForm({
                        title: `${pNames} - Discount Plan${dateSuffix}`,
                        notes: '',
                        status: 'SAVED',
                      });
                      setShowSaveModal(true);
                    }}
                    className="btn btn-success btn-sm"
                  >
                    <Save size={14} /> Save Calculation
                  </button>
                  <button onClick={() => startEditRule(selectedRule)} className="btn btn-ghost btn-sm" style={{ border: '1px solid var(--border-strong)', color: 'var(--accent-primary)' }}>
                    <Edit3 size={13} /> Edit Rule
                  </button>
                  <button onClick={handleRefreshAll} disabled={isRefreshing} className="btn btn-ghost btn-sm" title="Recalculate with fresh database records">
                    <span style={{ display: 'inline-block', animation: isRefreshing ? 'spin 1s linear infinite' : 'none' }}>
                      <RefreshCw size={13} />
                    </span>
                    {isRefreshing ? 'Refreshing…' : 'Refresh'}
                  </button>
                  <button onClick={handleTriggerBusySync} disabled={isSyncingBusy} className="btn btn-primary btn-sm" title="Sync new vouchers & payments directly from Busy ERP database">
                    <span style={{ display: 'inline-block', animation: isSyncingBusy ? 'spin 1s linear infinite' : 'none' }}>
                      {isSyncingBusy ? <RefreshCw size={13} /> : <Zap size={13} />}
                    </span>
                    {isSyncingBusy ? (syncProgressMsg || 'Syncing Busy…') : 'Sync Busy ERP'}
                  </button>
                </div>
              </div>
            </div>

            {/* Save Success Banner */}
            {saveSuccessMsg && (
              <div style={{
                padding: '0.65rem 1rem', borderRadius: '0.5rem',
                background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.4)',
                color: C.success, fontSize: '0.8rem', fontWeight: 700,
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                marginBottom: '1.25rem',
              }}>
                <CheckCircle2 size={16} /> {saveSuccessMsg}
              </div>
            )}

            {/* ── Cash Discount Expiry & Payment Due Date Alert Banner ── */}
            {renderCashDiscountAlertBanner(dr, selectedRule)}

            {/* System Unified 6-Card KPI Grid */}
            <div className="page-grid" style={{ marginBottom: '1.25rem' }}>
              {[
                {
                  label: 'Total Discount Potential',
                  value: fmtINR(dr.simulatedTotalDiscount),
                  sub: (() => {
                    const parts = ['Cash'];
                    if (dr.hasVolumeDiscount) parts.push('Volume');
                    if (dr.includeBookingInTotal && dr.advanceIncentiveEarned > 0) parts.push('Booking');
                    if (dr.totalOtherDiscountsEarned > 0) parts.push('Schemes');
                    return parts.join(' + ') + ' discounts';
                  })(),
                  accent: 'var(--accent-success)',
                  iconClass: 'green',
                  icon: <Award size={22} />,
                  metaClass: 'positive',
                },
                {
                  label: 'Booking Discount',
                  value: fmtINR(dr.advanceIncentiveEarned),
                  sub: dr.isBookDiscountEligible
                    ? (dr.activeAdvIncentiveType === 'percentage'
                        ? `${dr.activeAdvIncentiveRate}% on advance`
                        : `₹${dr.activeAdvIncentiveRate}/pkt (${fmtQty(dr.totalPurchaseQty)} pkts)`)
                    : 'Eligible booking incentive',
                  accent: 'var(--accent-info)',
                  iconClass: 'sky',
                  icon: <Tag size={22} />,
                  metaClass: '',
                },
                {
                  label: 'Net Purchases',
                  value: fmtINR(dr.netPurchaseValue),
                  sub: dr.purchaseReturnValue > 0
                    ? `Gross ${fmtINR(dr.grossPurchaseValue)} · Ret -${fmtINR(dr.purchaseReturnValue)}`
                    : 'All items from party(s)',
                  accent: 'var(--accent-primary)',
                  iconClass: 'blue',
                  icon: <Package size={22} />,
                  metaClass: '',
                },
                {
                  label: 'Net Closing Due',
                  value: fmtINR(dr.closingBal),
                  sub: dr.includeOpeningBal
                    ? `Includes ${fmtINR(dr.openingBalToAdd)} Opening Bal`
                    : (dr.effectiveOpeningBal > 0
                        ? `Excludes ${fmtINR(dr.effectiveOpeningBal)} Opening Bal`
                        : (dr.advancePaid > 0 ? 'Net due after all payments' : 'Vendor balance due')),
                  accent: dr.closingBal > 0 ? 'var(--accent-danger)' : 'var(--accent-success)',
                  iconClass: dr.closingBal > 0 ? 'red' : 'green',
                  icon: <CreditCard size={22} />,
                  metaClass: dr.closingBal > 0 ? 'negative' : 'positive',
                },
                {
                  label: 'Net Sales Qty',
                  value: fmtQty(dr.totalSalesQty),
                  sub: dr.salesReturnQty > 0
                    ? `Gross ${fmtQty(dr.grossSalesQty)} · Ret -${fmtQty(dr.salesReturnQty)}`
                    : 'Eligible items sold',
                  accent: '#a855f7',
                  iconClass: 'purple',
                  icon: <TrendingUp size={22} />,
                  metaClass: '',
                },
                {
                  label: 'Total Payments',
                  value: fmtINR(dr.totalPaymentsWithOpening),
                  sub: dr.effectiveOpeningBal > 0
                    ? `Vouchers: ${fmtINR(dr.actualPayments)} + Opening: ${fmtINR(dr.effectiveOpeningBal)}`
                    : (dr.advancePaid > 0 ? `Includes ${fmtINR(dr.advancePaid)} advance booking` : 'Actual vouchers in Busy'),
                  accent: 'var(--accent-warning)',
                  iconClass: 'amber',
                  icon: <DollarSign size={22} />,
                  metaClass: 'warning',
                },
              ].map(kpi => (
                <div key={kpi.label} className="pg-4" style={{ gridColumn: 'span 4' }}>
                  <div className="stat-card" style={{ borderLeft: `4px solid ${kpi.accent}` }}>
                    <div className={`stat-icon ${kpi.iconClass}`}>
                      {kpi.icon}
                    </div>
                    <div className="stat-body">
                      <span className="stat-label">{kpi.label}</span>
                      <span className="stat-value" style={{ color: kpi.accent }}>{kpi.value}</span>
                      <span className={`stat-meta ${kpi.metaClass}`}>{kpi.sub}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* ── Advance Booking & Payment Simulator ── */}
            <div className="content-card" style={{ borderLeft: '4px solid var(--accent-info)' }}>
              <div className="content-card-header">
                <div className="content-card-title">
                  <Sliders size={18} color="var(--accent-info)" />
                  <div>
                    <div>Advance Booking &amp; Payment Simulator</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                      Adjust advance booking or simulate target payment to view real-time cash discount &amp; remaining balance
                    </div>
                  </div>
                </div>
                <span className="badge badge-sky">
                  <Zap size={11} /> Live What-If Calculator
                </span>
              </div>

              <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Interactive Controls Row */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                  
                  {/* 1. Advance Booking Control */}
                  <div style={{
                    padding: '1rem', borderRadius: 'var(--radius-md)',
                    background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <label style={{ ...S.label, marginBottom: 0, color: 'var(--accent-info)' }}>🔷 Advance Booking Paid (₹)</label>
                      {selectedRule.advanceBookingAmt > 0 && customAdvanceBooking !== selectedRule.advanceBookingAmt && (
                        <button onClick={() => setCustomAdvanceBooking(selectedRule.advanceBookingAmt || 0)}
                          style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 600 }}>
                          Reset to Rule ({fmtINR(selectedRule.advanceBookingAmt)})
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 700 }}>₹</span>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={customAdvanceBooking}
                        onChange={e => setCustomAdvanceBooking(parseFloat(e.target.value) || 0)}
                        placeholder="0"
                        style={{ ...S.input, fontWeight: 700, fontSize: '0.95rem', color: 'var(--accent-info)' }}
                      />
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem', marginBottom: '0.5rem' }}>
                      ℹ️ Advance booking payment is already included in payments recorded in Busy (not added twice).
                    </div>
                    {dr.openingBalAbsAmt > 0 && (
                      <div style={{
                        padding: '0.4rem 0.65rem', borderRadius: 'var(--radius-sm)',
                        background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)',
                        fontSize: '0.73rem', color: 'var(--accent-info)', marginBottom: '0.6rem',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                      }}>
                        <span>Includes from Opening Balance (ABS):</span>
                        <span style={{ fontWeight: 800 }}>+{fmtINR(dr.openingBalAbsAmt)} (Total: {fmtINR(dr.totalAdvancePaid)})</span>
                      </div>
                    )}
                    {/* Quick advance increment pills */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.75rem' }}>
                      {[25000, 50000, 100000, 500000].map(amt => (
                        <button key={amt} onClick={() => setCustomAdvanceBooking(v => (Number(v) || 0) + amt)}
                          style={{
                            padding: '0.22rem 0.55rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 600,
                            background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.25)', color: 'var(--accent-info)', cursor: 'pointer'
                          }}>
                          +{fmtINR(amt)}
                        </button>
                      ))}
                      {customAdvanceBooking > 0 && (
                        <button onClick={() => setCustomAdvanceBooking(0)}
                          style={{
                            padding: '0.22rem 0.55rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 600,
                            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--accent-danger)', cursor: 'pointer'
                          }}>
                          Clear (₹0)
                        </button>
                      )}
                    </div>

                    {/* Booking Incentive Live Editor & Summary */}
                    <div style={{ paddingTop: '0.65rem', borderTop: 'var(--border-subtle)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.45rem' }}>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Booking Incentive Rate:</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            value={advanceIncentiveRate}
                            onChange={e => setAdvanceIncentiveRate(parseFloat(e.target.value) || 0)}
                            style={{ ...S.input, width: 66, padding: '0.22rem 0.4rem', fontSize: '0.74rem', textAlign: 'right' }}
                          />
                          <select
                            value={advanceIncentiveType}
                            onChange={e => setAdvanceIncentiveType(e.target.value)}
                            style={{ ...S.input, width: 'auto', padding: '0.22rem 0.4rem', fontSize: '0.72rem' }}>
                            <option value="per_packet">₹/pkt</option>
                            <option value="percentage">%</option>
                          </select>
                        </div>
                      </div>
                      {dr.advanceIncentiveEarned > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          <div style={{
                            padding: '0.45rem 0.65rem', borderRadius: 'var(--radius-md)',
                            background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)',
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.76rem'
                          }}>
                            <span style={{ color: 'var(--accent-info)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                              <Award size={13} /> Incentive Earned:
                            </span>
                            <span style={{ color: 'var(--accent-info)', fontWeight: 800 }}>
                              +{fmtINR(dr.advanceIncentiveEarned)}
                            </span>
                          </div>
                          <label style={{
                            display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer',
                            fontSize: '0.72rem', color: dr.includeBookingInTotal ? 'var(--accent-info)' : 'var(--text-secondary)', userSelect: 'none'
                          }}>
                            <input
                              type="checkbox"
                              checked={includeBookingInTotal}
                              onChange={e => setIncludeBookingInTotal(e.target.checked)}
                              style={{ cursor: 'pointer', accentColor: 'var(--accent-info)' }}
                            />
                            Add to Total Discount KPI ({dr.includeBookingInTotal ? 'Included' : 'Separated'})
                          </label>
                        </div>
                      ) : dr.advancePaid > 0 && dr.activeAdvIncentiveRate === 0 ? (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          Tip: Set incentive rate above to earn extra per-packet or % bonus on advance.
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* 2. Opening Balance Control */}
                  <div style={{
                    padding: '1rem', borderRadius: 'var(--radius-md)',
                    background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <label style={{ ...S.label, marginBottom: 0, color: 'var(--accent-warning)' }}>
                        📙 Opening Balance {startDate ? `(as of ${new Date(startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })})` : '(Full FY)'} (₹)
                      </label>
                      {customOpeningBal !== '' && (
                        <button onClick={() => {
                          setCustomOpeningBal('');
                          runCalculation(undefined, undefined, undefined, true, '');
                        }}
                          style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 600 }}>
                          Reset to Busy ({fmtINR(dr.accountOpeningBal)})
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 700 }}>₹</span>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={customOpeningBal !== '' ? customOpeningBal : (dr.accountOpeningBal || 0)}
                        onChange={e => setCustomOpeningBal(e.target.value)}
                        onBlur={e => runCalculation(undefined, undefined, undefined, false, e.target.value)}
                        placeholder={`Busy ERP: ${fmtINR(dr.accountOpeningBal)}`}
                        style={{ ...S.input, fontWeight: 700, fontSize: '0.95rem', color: 'var(--accent-warning)' }}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.75rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        From Busy ERP {startDate ? `(as of ${new Date(startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })})` : '(FY Initial)'}: <strong style={{ color: '#fbbf24' }}>{fmtINR(dr.accountOpeningBal)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIncludeOpeningBal(v => !v)}
                        style={{
                          padding: '0.22rem 0.6rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700,
                          background: includeOpeningBal ? 'rgba(245,158,11,0.18)' : 'var(--glass-bg-subtle)',
                          border: `1px solid ${includeOpeningBal ? 'rgba(245,158,11,0.45)' : 'var(--glass-border)'}`,
                          color: includeOpeningBal ? '#fbbf24' : 'var(--text-secondary)', cursor: 'pointer'
                        }}>
                        {includeOpeningBal ? '✓ Included in Net Due' : '+ Include in Net Due'}
                      </button>
                    </div>

                    {/* Toggle Checkbox & Status */}
                    <div style={{ paddingTop: '0.65rem', borderTop: 'var(--border-subtle)' }}>
                      <label style={{
                        display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer',
                        fontSize: '0.74rem', color: includeOpeningBal ? '#fbbf24' : 'var(--text-secondary)', userSelect: 'none', fontWeight: 600
                      }}>
                        <input
                          type="checkbox"
                          checked={includeOpeningBal}
                          onChange={e => setIncludeOpeningBal(e.target.checked)}
                          style={{ cursor: 'pointer', accentColor: '#fbbf24' }}
                        />
                        Include Opening Balance in Calculations
                      </label>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
                        {includeOpeningBal
                          ? `Added ${fmtINR(dr.openingBalToAdd)} to Total Gross Payable (${fmtINR(dr.totalPayableWithOpening)})`
                          : `Excluded from calculation (Net Purchases: ${fmtINR(dr.netPurchaseValue)})`}
                      </div>
                    </div>

                    {/* Allocation Quick-Selector in Box 2 */}
                    {dr.effectiveOpeningBal > 0 && (
                      <div style={{ paddingTop: '0.65rem', borderTop: 'var(--border-subtle)', marginTop: '0.65rem' }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                          Discount Scheme Allocation:
                        </div>
                        <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => setOpeningBalUsage(u => ({ ...u, mode: 'abs', absAmount: dr.effectiveOpeningBal }))}
                            style={{
                              padding: '0.22rem 0.55rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                              fontSize: '0.72rem', fontWeight: 700,
                              background: openingBalUsage.mode === 'abs' ? 'var(--accent-info, #38bdf8)' : 'var(--bg-primary)',
                              color: openingBalUsage.mode === 'abs' ? '#000' : 'var(--text-secondary)',
                              border: openingBalUsage.mode === 'abs' ? '1px solid var(--accent-info, #38bdf8)' : '1px solid var(--border-subtle)'
                            }}>
                            🔷 Use in ABS
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpeningBalUsage(u => ({ ...u, mode: 'cd', cdAmount: dr.effectiveOpeningBal }))}
                            style={{
                              padding: '0.22rem 0.55rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                              fontSize: '0.72rem', fontWeight: 700,
                              background: openingBalUsage.mode === 'cd' ? 'var(--accent-success, #10b981)' : 'var(--bg-primary)',
                              color: openingBalUsage.mode === 'cd' ? '#000' : 'var(--text-secondary)',
                              border: openingBalUsage.mode === 'cd' ? '1px solid var(--accent-success, #10b981)' : '1px solid var(--border-subtle)'
                            }}>
                            💚 Use in CD
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpeningBalUsage(u => ({
                              ...u,
                              mode: 'split',
                              absAmount: u.absAmount || Math.round(dr.effectiveOpeningBal * 0.5),
                              cdAmount: u.cdAmount || Math.round(dr.effectiveOpeningBal * 0.5),
                            }))}
                            style={{
                              padding: '0.22rem 0.55rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                              fontSize: '0.72rem', fontWeight: 700,
                              background: openingBalUsage.mode === 'split' ? 'var(--accent-warning, #f59e0b)' : 'var(--bg-primary)',
                              color: openingBalUsage.mode === 'split' ? '#000' : 'var(--text-secondary)',
                              border: openingBalUsage.mode === 'split' ? '1px solid var(--accent-warning, #f59e0b)' : '1px solid var(--border-subtle)'
                            }}>
                            🔀 Split
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpeningBalUsage(u => ({ ...u, mode: 'none' }))}
                            style={{
                              padding: '0.22rem 0.55rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                              fontSize: '0.72rem', fontWeight: 700,
                              background: openingBalUsage.mode === 'none' ? 'rgba(255,255,255,0.1)' : 'var(--bg-primary)',
                              color: openingBalUsage.mode === 'none' ? 'var(--text-primary)' : 'var(--text-tertiary)',
                              border: openingBalUsage.mode === 'none' ? '1px solid rgba(255,255,255,0.2)' : '1px solid var(--border-subtle)'
                            }}>
                            🚫 Standard
                          </button>
                        </div>
                        <div style={{ fontSize: '0.71rem', marginTop: '0.35rem' }}>
                          {openingBalUsage.mode === 'abs' && (
                            <span style={{ color: 'var(--accent-info)', fontWeight: 600 }}>
                              Counted as Advance Booking (ABS): {fmtINR(dr.openingBalAbsAmt)}
                            </span>
                          )}
                          {openingBalUsage.mode === 'cd' && (
                            <span style={{ color: 'var(--accent-success)', fontWeight: 600 }}>
                              Counted as Cash Discount: {fmtINR(dr.openingBalCdAmt)} @ {dr.openingBalCdPct}% (+{fmtINR(dr.openingBalCdEarned)})
                            </span>
                          )}
                          {openingBalUsage.mode === 'split' && (
                            <span style={{ color: 'var(--accent-warning)', fontWeight: 600 }}>
                              Split: {fmtINR(dr.openingBalAbsAmt)} ABS + {fmtINR(dr.openingBalCdAmt)} CD (+{fmtINR(dr.openingBalCdEarned)})
                            </span>
                          )}
                          {openingBalUsage.mode === 'none' && (
                            <span style={{ color: 'var(--text-tertiary)' }}>
                              Standard ledger balance (no discount applied).
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Simulate Payment Amount Control */}
                  <div style={{
                    padding: '1rem', borderRadius: 'var(--radius-md)',
                    background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <label style={{ ...S.label, marginBottom: 0, color: 'var(--accent-success)' }}>💚 Simulate Payment to Make (₹)</label>
                      {plannedPayment !== '' && (
                        <button onClick={() => setPlannedPayment('')}
                          style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.7rem' }}>
                          Clear (Use Full Balance)
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 700 }}>₹</span>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={plannedPayment}
                        onChange={e => setPlannedPayment(e.target.value)}
                        placeholder={`Full Closing Balance (${fmtINR(dr.closingBal)})...`}
                        style={{ ...S.input, fontWeight: 700, fontSize: '0.95rem', color: 'var(--accent-success)' }}
                      />
                    </div>
                    {/* Quick preset buttons */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      <button onClick={() => setPlannedPayment(dr.closingBal.toString())}
                        style={{
                          padding: '0.22rem 0.6rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700,
                          background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.35)', color: 'var(--accent-success)', cursor: 'pointer'
                        }}>
                        🎯 100% Full ({fmtINR(dr.closingBal)})
                      </button>
                      {[0.75, 0.5, 0.25].map(frac => (
                        <button key={frac} onClick={() => setPlannedPayment(Math.round(dr.closingBal * frac).toString())}
                          style={{
                            padding: '0.22rem 0.55rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 600,
                            background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer'
                          }}>
                          {frac * 100}% ({fmtINR(Math.round(dr.closingBal * frac))})
                        </button>
                      ))}
                    </div>

                    <div style={{ paddingTop: '0.65rem', borderTop: 'var(--border-subtle)', marginTop: '0.75rem', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                      {dr.simulatedPaymentAmt !== null
                        ? `Simulating ${fmtINR(dr.simulatedPaymentAmt)} payment: earns +${fmtINR(dr.cashDiscountEarnedOnPayment)} CD at ${dr.cashDiscountPct}%.`
                        : `Defaulting to full closing balance of ${fmtINR(dr.closingBal)}.`}
                    </div>
                  </div>
                </div>

                {/* Simulation Outcome Strip */}
                <div style={{
                  padding: '0.85rem 1.1rem', borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-primary)', border: 'var(--border-subtle)',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Planned Payment</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>{fmtINR(dr.activePaymentForDiscount)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--accent-success)', textTransform: 'uppercase', fontWeight: 700 }}>Cash Discount Saved</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 900, color: 'var(--accent-success)' }}>+{fmtINR(dr.cashDiscountEarnedOnPayment)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Net Cash Outflow</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--accent-primary)' }}>{fmtINR(dr.netCashNeededForPayment)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Remaining Balance</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, color: dr.remainingBalanceAfterPayment > 0 ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
                        {fmtINR(dr.remainingBalanceAfterPayment)}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="badge badge-green" style={{ fontSize: '0.76rem' }}>
                      ⚡ Total Disc: {fmtINR(dr.simulatedTotalDiscount)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Discount cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>

              {/* Cash Discount Card */}
              <div className="content-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
                <div className="content-card-header">
                  <div className="content-card-title">
                    <div className="stat-icon green" style={{ width: 34, height: 34, minWidth: 34, borderRadius: 'var(--radius-md)' }}>
                      <Percent size={16} />
                    </div>
                    <div>
                      <div>Cash Discount</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                        {selectedRule.cashDiscountMode === 'date_wise'
                          ? 'Date-wise payment slabs active'
                          : `${dr.cashDiscountPct}% on payments & closing balance`}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    {selectedRule.cashDiscountMode === 'date_wise' && (
                      <span className="badge badge-green">📅 Date-Wise</span>
                    )}
                    {dr.advancePaid > 0 && (
                      <span className="badge badge-sky">🔷 {fmtINR(dr.advancePaid)} Adv</span>
                    )}
                  </div>
                </div>

                <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', background: 'rgba(16,185,129,0.08)',
                    border: '1px solid rgba(16,185,129,0.2)'
                  }}>
                    <div>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', fontWeight: 600 }}>
                        {dr.totalCashDiscountFromPayments > 0 ? 'Total Cash Discount' : (dr.simulatedPaymentAmt !== null ? 'Simulated Saving' : 'Potential Saving')}
                      </span>
                      {dr.totalCashDiscountFromPayments > 0 && (
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                          Payments: +{fmtINR(dr.totalCashDiscountFromPayments)} · Closing: +{fmtINR(dr.cashDiscountEarnedOnPayment)}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--accent-success)' }}>
                      {fmtINR(dr.combinedCashDiscountEarned)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {[
                      ...(dr.includeOpeningBal && dr.effectiveOpeningBal > 0 ? [
                        { k: 'Net Purchases', v: fmtINR(dr.netPurchaseValue), vc: 'var(--text-primary)' },
                        { k: '+ Account Opening Bal', v: `+${fmtINR(dr.effectiveOpeningBal)}`, vc: 'var(--accent-warning)' },
                        { k: '= Total Gross Payable', v: fmtINR(dr.totalPayableWithOpening), vc: 'var(--accent-primary)' },
                      ] : []),
                      { k: 'Total Payments (Vouchers + Opening)', v: fmtINR(dr.totalPaymentsWithOpening), vc: 'var(--accent-warning)' },
                      ...(dr.totalCashDiscountFromPayments > 0 ? [
                        { k: 'CD on Busy Payments', v: `+${fmtINR(dr.totalCashDiscountFromPayments)}`, vc: 'var(--accent-success)' },
                        { k: 'CD on Closing Bal', v: `+${fmtINR(dr.cashDiscountEarnedOnPayment)}`, vc: 'var(--accent-success)' },
                      ] : []),
                      { k: 'Pay remaining by', v: dr.dueDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), vc: dr.daysLeft <= 3 ? 'var(--accent-danger)' : 'var(--text-primary)' },
                      { k: 'Days left', v: `${dr.daysLeft} days`, vc: dr.daysLeft <= 7 ? 'var(--accent-warning)' : 'var(--accent-success)' },
                      { k: 'Payment considered', v: fmtINR(dr.activePaymentForDiscount), vc: 'var(--text-primary)' },
                      { k: 'Net cash outflow', v: fmtINR(dr.netCashNeededForPayment), vc: 'var(--accent-success)' },
                    ].map(row => (
                      <div key={row.k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{row.k}</span>
                        <span style={{ fontWeight: 700, color: row.vc }}>{row.v}</span>
                      </div>
                    ))}
                  </div>

                  <div style={{
                    padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)',
                    background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
                    fontSize: '0.76rem', color: 'var(--accent-success)', fontWeight: 600,
                    display: 'flex', alignItems: 'center', gap: '0.45rem'
                  }}>
                    <Zap size={14} /> {dr.totalCashDiscountFromPayments > 0
                      ? `Earned +${fmtINR(dr.totalCashDiscountFromPayments)} CD on past payments. Pay remaining ${fmtINR(dr.activePaymentForDiscount)} by ${dr.dueDate.getDate()}th → Save +${fmtINR(dr.cashDiscountEarnedOnPayment)}!`
                      : `Pay ${fmtINR(dr.activePaymentForDiscount)} by ${dr.dueDate.getDate()}th → Save ${fmtINR(dr.cashDiscountEarnedOnPayment)} (Net cost: ${fmtINR(dr.netCashNeededForPayment)})`}
                  </div>
                </div>
              </div>

              {/* Product Discount (Single Target or Quantity Slabs) */}
              {dr.hasVolumeDiscount && (
                dr.isSlabMode ? (
                  <div className="content-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
                    <div className="content-card-header">
                      <div className="content-card-title">
                        <div className="stat-icon amber" style={{ width: 34, height: 34, minWidth: 34, borderRadius: 'var(--radius-md)' }}>
                          <Layers size={16} />
                        </div>
                        <div>
                          <div>Quantity Slabs Volume Discount</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                            {dr.activeSlab
                              ? `Achieved: ${fmtQty(dr.activeSlab.minQty)}+ units @ ₹${dr.activeSlab.discountPerUnit}/unit`
                              : 'Tier threshold not yet unlocked'}
                          </div>
                        </div>
                      </div>
                      <span className={`badge ${dr.productDiscountMet ? 'badge-green' : 'badge-amber'}`}>
                        {dr.productDiscountMet ? <><CheckCircle2 size={10} /> Tier Unlocked</> : <><Clock size={10} /> Pending</>}
                      </span>
                    </div>

                    <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)',
                        background: dr.productDiscountMet ? 'rgba(245,158,11,0.1)' : 'var(--glass-bg-subtle)',
                        border: `1px solid ${dr.productDiscountMet ? 'rgba(245,158,11,0.25)' : 'var(--glass-border)'}`
                      }}>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Slab Discount Earned</span>
                        <span style={{ fontSize: '1.4rem', fontWeight: 800, color: dr.productDiscountMet ? 'var(--accent-warning)' : 'var(--text-tertiary)' }}>
                          {fmtINR(dr.productDiscountEarned)}
                        </span>
                      </div>

                      {/* Slabs Ladder Display */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {(selectedRule.quantitySlabs || []).map((slab, sIdx) => {
                          const min = Number(slab.minQty) || 0;
                          const max = slab.maxQty ? Number(slab.maxQty) : Infinity;
                          const rate = Number(slab.discountPerUnit) || 0;
                          const isAchieved = dr.totalSalesQty >= min;
                          const isCurrentActive = dr.activeSlab && dr.activeSlab.minQty === min;

                          return (
                            <div key={sIdx} style={{
                              padding: '0.45rem 0.75rem', borderRadius: 'var(--radius-sm)',
                              background: isCurrentActive ? 'rgba(245,158,11,0.15)' : isAchieved ? 'rgba(16,185,129,0.08)' : 'var(--glass-bg-subtle)',
                              border: `1px solid ${isCurrentActive ? 'rgba(245,158,11,0.45)' : isAchieved ? 'rgba(16,185,129,0.25)' : 'var(--glass-border)'}`,
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.76rem'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                <span>{isAchieved ? '✅' : '🔒'}</span>
                                <span style={{ color: isAchieved ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: isCurrentActive ? 700 : 500 }}>
                                  {min}{max !== Infinity ? ` – ${max}` : '+'} units
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span style={{ fontWeight: 700, color: isAchieved ? 'var(--accent-warning)' : 'var(--text-tertiary)' }}>
                                  ₹{rate}/unit
                                </span>
                                {isCurrentActive && (
                                  <span className="badge badge-amber" style={{ padding: '0.1rem 0.4rem', fontSize: '0.64rem' }}>
                                    Active
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {dr.nextSlab ? (
                        <div style={{
                          padding: '0.6rem 0.85rem', borderRadius: 'var(--radius-md)',
                          background: 'rgba(245,158,11,0.08)', border: '1px dashed rgba(245,158,11,0.3)',
                          fontSize: '0.76rem', color: 'var(--accent-warning)'
                        }}>
                          🚀 Sell <strong style={{ color: '#fff' }}>{fmtQty(dr.productDiscountShortfall)} more units</strong> to unlock{' '}
                          <strong>₹{dr.nextSlab.discountPerUnit}/unit</strong> tier!
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.76rem', color: 'var(--accent-success)', fontWeight: 600 }}>
                          🎉 Highest slab achieved! ₹{dr.perUnit}/unit applied to all sales.
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="content-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
                    <div className="content-card-header">
                      <div className="content-card-title">
                        <div className="stat-icon amber" style={{ width: 34, height: 34, minWidth: 34, borderRadius: 'var(--radius-md)' }}>
                          <Package size={16} />
                        </div>
                        <div>
                          <div>Product / Volume Discount</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                            ₹{dr.perUnit}/unit if ≥ {fmtQty(dr.minQty)} net units sold
                          </div>
                        </div>
                      </div>
                      <span className={`badge ${dr.productDiscountMet ? 'badge-green' : 'badge-amber'}`}>
                        {dr.productDiscountMet ? <><CheckCircle2 size={10} /> Earned</> : <><Clock size={10} /> Pending</>}
                      </span>
                    </div>

                    <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)',
                        background: dr.productDiscountMet ? 'rgba(245,158,11,0.1)' : 'var(--glass-bg-subtle)',
                        border: `1px solid ${dr.productDiscountMet ? 'rgba(245,158,11,0.25)' : 'var(--glass-border)'}`
                      }}>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Discount Earned</span>
                        <span style={{ fontSize: '1.4rem', fontWeight: 800, color: dr.productDiscountMet ? 'var(--accent-warning)' : 'var(--text-tertiary)' }}>
                          {fmtINR(dr.productDiscountEarned)}
                        </span>
                      </div>

                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                          <span>
                            Net Sold: <strong>{fmtQty(dr.totalSalesQty)}</strong>
                            {dr.salesReturnQty > 0 && <span style={{ color: 'var(--accent-danger)', marginLeft: 4 }}>(-{fmtQty(dr.salesReturnQty)} ret)</span>}
                          </span>
                          <span>Target: {fmtQty(dr.minQty)}</span>
                        </div>
                        <div style={{ height: 8, borderRadius: 4, background: 'var(--glass-bg-hover)', overflow: 'hidden' }}>
                          <div style={{
                            height: '100%', borderRadius: 4, transition: 'width 0.5s ease',
                            width: `${Math.min(100, (dr.totalSalesQty / dr.minQty) * 100)}%`,
                            background: dr.productDiscountMet
                              ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
                              : 'linear-gradient(90deg, #64748b, #94a3b8)',
                          }} />
                        </div>
                        {!dr.productDiscountMet && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
                            Need <strong style={{ color: 'var(--accent-warning)' }}>{fmtQty(dr.productDiscountShortfall)} more units</strong> to unlock ₹{dr.perUnit}/unit
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>

            {/* Other Custom Discounts Card */}
            {(selectedRule.otherDiscounts || []).length > 0 && (
              <div className="content-card" style={{ borderLeft: '4px solid #c084fc' }}>
                <div className="content-card-header">
                  <div className="content-card-title">
                    <div className="stat-icon purple" style={{ width: 34, height: 34, minWidth: 34, borderRadius: 'var(--radius-md)' }}>
                      <Gift size={16} />
                    </div>
                    <div>
                      <div>Other Schemes &amp; Discounts</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                        {dr.evaluatedOtherDiscounts.filter(d => d.isQualified).length} of {dr.evaluatedOtherDiscounts.length} schemes qualified
                      </div>
                    </div>
                  </div>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#c084fc' }}>
                    +{fmtINR(dr.totalOtherDiscountsEarned)}
                  </span>
                </div>

                <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {dr.evaluatedOtherDiscounts.map((disc, idx) => (
                    <div key={disc.id || idx} style={{
                      padding: '0.7rem 0.9rem', borderRadius: 'var(--radius-md)',
                      background: disc.isQualified ? 'rgba(168,85,247,0.1)' : 'var(--glass-bg-subtle)',
                      border: `1px solid ${disc.isQualified ? 'rgba(168,85,247,0.3)' : 'var(--glass-border)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem'
                    }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>{disc.name}</span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            ({OTHER_DISCOUNT_TYPES.find(t => t.id === disc.type)?.label || disc.type})
                          </span>
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: 2 }}>
                          Rate: {disc.value}{OTHER_DISCOUNT_TYPES.find(t => t.id === disc.type)?.unit || '₹'}
                          {disc.conditionMinQty > 0 && ` · Min Qty: ${fmtQty(disc.conditionMinQty)} (Actual: ${fmtQty(disc.conditionProgress.qtyActual)})`}
                          {disc.conditionMinValue > 0 && ` · Min Val: ${fmtINR(disc.conditionMinValue)}`}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span className={`badge ${disc.isQualified ? 'badge-green' : 'badge-amber'}`}>
                          {disc.isQualified ? <><CheckCircle2 size={10} /> Qualified</> : <><Clock size={10} /> Pending</>}
                        </span>
                        <span style={{ fontSize: '1rem', fontWeight: 800, color: disc.isQualified ? '#c084fc' : 'var(--text-tertiary)' }}>
                          {disc.isQualified ? `+${fmtINR(disc.earnedAmount)}` : '₹0'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Total Potential Banner */}
            <div className="content-card" style={{
              background: 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(16,185,129,0.12))',
              border: '1px solid rgba(59,130,246,0.35)',
              padding: '1.5rem',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.25rem'
            }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase',
                  letterSpacing: '0.08em', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  💰 Total Discount Potential
                </div>
                <div style={{ fontSize: '2.1rem', fontWeight: 900, color: 'var(--accent-primary)', lineHeight: 1.1 }}>
                  {fmtINR(dr.simulatedTotalDiscount)}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.35rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  <span>Cash: <strong style={{ color: 'var(--accent-success)' }}>{fmtINR(dr.cashDiscountEarnedOnPayment)}</strong></span>
                  {dr.hasVolumeDiscount && (
                    <>
                      <span>·</span>
                      <span>Volume: <strong style={{ color: 'var(--accent-warning)' }}>{fmtINR(dr.productDiscountEarned)}</strong></span>
                    </>
                  )}
                  {dr.advanceIncentiveEarned > 0 && (
                    <>
                      <span>·</span>
                      <span>Adv Booking: <strong style={{ color: 'var(--accent-info)' }}>{fmtINR(dr.advanceIncentiveEarned)}</strong> {dr.includeBookingInTotal ? '(included)' : '(separate)'}</span>
                    </>
                  )}
                  {dr.totalOtherDiscountsEarned > 0 && (
                    <>
                      <span>·</span>
                      <span>Other Schemes: <strong style={{ color: '#c084fc' }}>{fmtINR(dr.totalOtherDiscountsEarned)}</strong></span>
                    </>
                  )}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Recommended Settlement</div>
                <div className="badge badge-blue" style={{ fontSize: '0.85rem', padding: '0.45rem 1rem' }}>
                  <ArrowRight size={14} /> Pay {fmtINR(dr.activePaymentForDiscount)} by {dr.dueDate.getDate()}th
                </div>
              </div>
            </div>

            {/* Item Breakdown */}
            {items.length > 0 && (
              <div className="content-card">
                <div className="content-card-header" style={{ cursor: 'pointer' }} onClick={() => setShowItemBreakdown(v => !v)}>
                  <div className="content-card-title">
                    <BarChart2 size={16} color="var(--accent-primary)" />
                    <span>Item-wise Breakdown ({items.length} items)</span>
                  </div>
                  {showItemBreakdown ? <ChevronUp size={16} color="var(--text-secondary)" /> : <ChevronDown size={16} color="var(--text-secondary)" />}
                </div>

                {showItemBreakdown && (
                  <div className="content-card-body no-pad" style={{ overflowX: 'auto' }}>
                    <table className="page-table">
                      <thead>
                        <tr>
                          {[
                            'Item Details',
                            'Mfg / Category',
                            'Purchases',
                            'Net Purchase Val',
                            'Sales Qty',
                            `Cash Disc (${dr.cashDiscountPct}%)`,
                            ...(dr.hasVolumeDiscount ? ['Volume Disc'] : []),
                            ...(dr.advancePaid > 0 && dr.activeAdvIncentiveRate > 0 ? ['Booking Disc'] : []),
                            'Total Disc',
                            'Net Effective Cost',
                          ].map(h => (
                            <th key={h} className={h === 'Item Details' ? '' : 'text-right'}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(dr.itemsWithDiscounts || items).map((item) => (
                          <tr key={item.itemCode}>
                            <td>
                              <div style={{ fontWeight: 600 }}>{item.name}</div>
                            </td>
                            <td className="text-right muted">
                              <div>{item.mfgData || '—'}</div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{item.category || '—'}</div>
                            </td>
                            <td className="text-right" style={{ fontWeight: 600 }}>
                              <div>{fmtQty(item.purchaseQty)}</div>
                              {item.returnPurchaseQty > 0 && (
                                <div style={{ fontSize: '0.72rem', color: 'var(--accent-danger)' }}>-{fmtQty(item.returnPurchaseQty)} ret</div>
                              )}
                            </td>
                            <td className="text-right" style={{ fontWeight: 600 }}>
                              {fmtINR(item.purchaseValue)}
                            </td>
                            <td className="text-right" style={{ color: item.salesQty > 0 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                              <div>{fmtQty(item.salesQty)}</div>
                              {item.returnSalesQty > 0 && (
                                <div style={{ fontSize: '0.72rem', color: 'var(--accent-danger)' }}>-{fmtQty(item.returnSalesQty)} ret</div>
                              )}
                            </td>
                            <td className="text-right accent">
                              {item.itemCashDiscount > 0 ? `+${fmtINR(item.itemCashDiscount)}` : '—'}
                            </td>
                            {dr.hasVolumeDiscount && (
                              <td className="text-right accent-warn">
                                {item.itemVolumeDiscount > 0 ? `+${fmtINR(item.itemVolumeDiscount)}` : '—'}
                              </td>
                            )}
                            {dr.advancePaid > 0 && dr.activeAdvIncentiveRate > 0 && (
                              <td className="text-right" style={{ color: 'var(--accent-info)', fontWeight: 700 }}>
                                {item.itemBookingDiscount > 0 ? `+${fmtINR(item.itemBookingDiscount)}` : '—'}
                              </td>
                            )}
                            <td className="text-right" style={{ color: '#c084fc', fontWeight: 800 }}>
                              {item.itemTotalDiscount > 0 ? `+${fmtINR(item.itemTotalDiscount)}` : '—'}
                            </td>
                            <td className="text-right" style={{ fontWeight: 700 }}>
                              <div>{fmtINR(item.itemEffectiveCost)}</div>
                              {item.itemEffectiveRatePerUnit > 0 && (
                                <div style={{ fontSize: '0.72rem', color: 'var(--accent-success)' }}>₹{item.itemEffectiveRatePerUnit}/pkt</div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: 'var(--bg-tertiary)', borderTop: 'var(--border-strong)' }}>
                          <td colSpan={2} style={{ fontWeight: 800 }}>
                            Totals ({items.length} items)
                          </td>
                          <td className="text-right" style={{ fontWeight: 700 }}>
                            <div>{fmtQty(totals.totalPurchaseQty)}</div>
                            {totals.totalPurchaseReturnQty > 0 && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--accent-danger)' }}>-{fmtQty(totals.totalPurchaseReturnQty)} ret</div>
                            )}
                          </td>
                          <td className="text-right" style={{ fontWeight: 800 }}>
                            {fmtINR(totals.eligiblePurchaseValue)}
                          </td>
                          <td className="text-right" style={{ fontWeight: 700 }}>
                            <div>{fmtQty(totals.totalSalesQty)}</div>
                            {totals.totalSalesReturnQty > 0 && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--accent-danger)' }}>-{fmtQty(totals.totalSalesReturnQty)} ret</div>
                            )}
                          </td>
                          <td className="text-right accent" style={{ fontWeight: 800 }}>
                            +{fmtINR(dr.potentialCashDiscount)}
                          </td>
                          {dr.hasVolumeDiscount && (
                            <td className="text-right accent-warn" style={{ fontWeight: 800 }}>
                              +{fmtINR(dr.productDiscountEarned)}
                            </td>
                          )}
                          {dr.advancePaid > 0 && dr.activeAdvIncentiveRate > 0 && (
                            <td className="text-right" style={{ color: 'var(--accent-info)', fontWeight: 800 }}>
                              +{fmtINR(dr.advanceIncentiveEarned)}
                            </td>
                          )}
                          <td className="text-right" style={{ color: '#c084fc', fontWeight: 900 }}>
                            +{fmtINR(dr.totalDiscountPotential)}
                          </td>
                          <td className="text-right" style={{ fontWeight: 800 }}>
                            {fmtINR(Math.max(0, totals.eligiblePurchaseValue - dr.totalDiscountPotential))}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Logs: Payments, Purchases, Returns */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* ── Payment Data & Cash Discount Analysis ── */}
              {((summary.recentPayments && summary.recentPayments.length > 0) || dr.effectiveOpeningBal > 0) && (
                <div className="content-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
                  <div className="content-card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
                    <button onClick={() => setShowPaymentLog(v => !v)}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left' }}>
                      <div className="stat-icon green" style={{ width: 34, height: 34, minWidth: 34, borderRadius: 'var(--radius-md)' }}>
                        <CreditCard size={16} />
                      </div>
                      <div>
                        <div className="content-card-title">
                          Payment Data &amp; Cash Discount ({dr.evaluatedPayments.length} entries from Busy)
                          {showPaymentLog ? <ChevronUp size={14} style={{ verticalAlign: 'middle', marginLeft: 4 }} /> : <ChevronDown size={14} style={{ verticalAlign: 'middle', marginLeft: 4 }} />}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                          Manage Opening Balance &amp; payment vouchers. Choose to allocate Opening Balance to ABS or Cash Discount.
                        </div>
                      </div>
                    </button>

                    {/* Summary Strip & Quick Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <div style={{
                        padding: '0.35rem 0.75rem', borderRadius: 'var(--radius-md)',
                        background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.3)',
                        display: 'flex', alignItems: 'center', gap: '0.5rem'
                      }}>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Total Payments:</span>
                        <span style={{ fontSize: '0.98rem', fontWeight: 900, color: 'var(--accent-primary)' }}>{fmtINR(dr.totalPaymentsWithOpening)}</span>
                        {dr.effectiveOpeningBal > 0 && (
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                            ({fmtINR(dr.actualPayments)} vouchers + {fmtINR(dr.effectiveOpeningBal)} Op. Bal)
                          </span>
                        )}
                      </div>

                      <div style={{
                        padding: '0.35rem 0.75rem', borderRadius: 'var(--radius-md)',
                        background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)',
                        display: 'flex', alignItems: 'center', gap: '0.5rem'
                      }}>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Total CD on Payments:</span>
                        <span style={{ fontSize: '0.98rem', fontWeight: 900, color: 'var(--accent-success)' }}>+{fmtINR(dr.totalCashDiscountFromPayments)}</span>
                      </div>

                      {dr.openingBalAbsAmt > 0 && (
                        <div style={{
                          padding: '0.35rem 0.75rem', borderRadius: 'var(--radius-md)',
                          background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)',
                          display: 'flex', alignItems: 'center', gap: '0.5rem'
                        }}>
                          <span style={{ fontSize: '0.74rem', color: 'var(--accent-info)' }}>Opening in ABS:</span>
                          <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--accent-info)' }}>{fmtINR(dr.openingBalAbsAmt)}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const allFull = {};
                          dr.evaluatedPayments.forEach(p => { if (!p.isOpeningBal) allFull[p.pKey] = { mode: 'full' }; });
                          setPaymentSettings(allFull);
                        }}
                        className="btn btn-secondary btn-sm">
                        ⚡ All Full
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const allExcluded = {};
                          dr.evaluatedPayments.forEach(p => { if (!p.isOpeningBal) allExcluded[p.pKey] = { mode: 'exclude' }; });
                          setPaymentSettings(allExcluded);
                        }}
                        className="btn btn-ghost btn-sm">
                        🚫 Exclude All
                      </button>
                      {Object.keys(paymentSettings).length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPaymentSettings({})}
                          className="btn btn-danger btn-sm">
                          ↺ Reset
                        </button>
                      )}
                    </div>
                  </div>

                  {showPaymentLog && (
                    <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {dr.evaluatedPayments.map((p, i) => {
                        const dateObj = new Date(p.date);
                        const dateFormatted = !isNaN(dateObj.getTime())
                          ? dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.')
                          : p.date;

                        if (p.isOpeningBal) {
                          const obUsage = dr.openingBalUsage;
                          return (
                            <div key="OPENING_BAL" style={{
                              padding: '1rem', borderRadius: 'var(--radius-md)',
                              background: obUsage.mode === 'none'
                                ? 'var(--glass-bg-subtle)'
                                : 'linear-gradient(135deg, rgba(245,158,11,0.08) 0%, rgba(24,24,27,0.95) 100%)',
                              border: `1.5px solid ${obUsage.mode === 'none' ? 'var(--glass-border)' : 'rgba(245,158,11,0.45)'}`,
                              borderLeft: '5px solid var(--accent-warning, #f59e0b)',
                              display: 'flex', flexDirection: 'column', gap: '0.85rem',
                              boxShadow: obUsage.mode !== 'none' ? '0 2px 10px rgba(245,158,11,0.1)' : 'none',
                            }}>
                              {/* Row 1: Details & Amounts */}
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                  <span className="badge badge-amber" style={{ fontSize: '0.78rem', fontWeight: 800 }}>
                                    📙 OPENING BALANCE
                                  </span>
                                  <span className="badge badge-sky" style={{ fontSize: '0.76rem' }}>
                                    📅 {dateFormatted}
                                  </span>
                                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                                    {p.narration}
                                  </span>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                  <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Opening Balance</div>
                                    <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--accent-warning)' }}>{fmtINR(p.originalAmt)}</div>
                                  </div>
                                  {obUsage.mode !== 'none' && (
                                    <div style={{ textAlign: 'right', paddingLeft: '0.85rem', borderLeft: 'var(--border-subtle)' }}>
                                      <div style={{ fontSize: '0.7rem', color: 'var(--accent-success)', textTransform: 'uppercase', fontWeight: 700 }}>
                                        {obUsage.mode === 'abs' ? 'ABS Incentive' : obUsage.mode === 'cd' ? 'Cash Discount' : 'Combined Savings'}
                                      </div>
                                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--accent-success)' }}>
                                        +{fmtINR((dr.openingBalCdEarned || 0) + (dr.openingBalAbsIncentive || 0))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Row 2: Usage Selection (ABS / Cash Discount / Split / Standard) */}
                              <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem',
                                paddingTop: '0.65rem', borderTop: 'var(--border-subtle)'
                              }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Utilize Opening Balance for:</span>
                                  <div style={{ display: 'flex', gap: '0.25rem', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)', flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      onClick={() => setOpeningBalUsage(u => ({ ...u, mode: 'abs', absAmount: p.originalAmt }))}
                                      style={{
                                        padding: '0.24rem 0.65rem', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                                        fontSize: '0.73rem', fontWeight: 700,
                                        background: obUsage.mode === 'abs' ? 'var(--accent-info, #38bdf8)' : 'transparent',
                                        color: obUsage.mode === 'abs' ? '#000' : 'var(--text-secondary)'
                                      }}>
                                      🔷 Use in ABS ({fmtINR(p.originalAmt)})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setOpeningBalUsage(u => ({ ...u, mode: 'cd', cdAmount: p.originalAmt }))}
                                      style={{
                                        padding: '0.24rem 0.65rem', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                                        fontSize: '0.73rem', fontWeight: 700,
                                        background: obUsage.mode === 'cd' ? 'var(--accent-success, #10b981)' : 'transparent',
                                        color: obUsage.mode === 'cd' ? '#000' : 'var(--text-secondary)'
                                      }}>
                                      💚 Use in Cash Discount ({fmtINR(p.originalAmt)})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setOpeningBalUsage(u => ({
                                        ...u,
                                        mode: 'split',
                                        absAmount: u.absAmount || Math.round(p.originalAmt * 0.5),
                                        cdAmount: u.cdAmount || Math.round(p.originalAmt * 0.5),
                                      }))}
                                      style={{
                                        padding: '0.24rem 0.65rem', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                                        fontSize: '0.73rem', fontWeight: 700,
                                        background: obUsage.mode === 'split' ? 'var(--accent-warning, #f59e0b)' : 'transparent',
                                        color: obUsage.mode === 'split' ? '#000' : 'var(--text-secondary)'
                                      }}>
                                      🔀 Split (ABS + CD)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setOpeningBalUsage(u => ({ ...u, mode: 'none' }))}
                                      style={{
                                        padding: '0.24rem 0.65rem', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                                        fontSize: '0.73rem', fontWeight: 700,
                                        background: obUsage.mode === 'none' ? 'rgba(255,255,255,0.1)' : 'transparent',
                                        color: obUsage.mode === 'none' ? 'var(--text-primary)' : 'var(--text-tertiary)'
                                      }}>
                                      🚫 Standard Ledger Due (No Disc)
                                    </button>
                                  </div>
                                </div>

                                {/* Summary feedback based on active mode */}
                                {obUsage.mode === 'abs' && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.76rem', color: 'var(--accent-info)', fontWeight: 600 }}>
                                    <span>Counted as Advance Booking (ABS).</span>
                                    {dr.activeAdvIncentiveRate > 0 && dr.openingBalAbsIncentive > 0 && (
                                      <span style={{ fontWeight: 800 }}>→ +{fmtINR(dr.openingBalAbsIncentive)} Incentive Earned</span>
                                    )}
                                  </div>
                                )}

                                {obUsage.mode === 'cd' && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.76rem' }}>
                                    <span style={{ color: 'var(--text-secondary)' }}>Cash Discount Rate:</span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                      <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        step={0.5}
                                        value={obUsage.customCdPct !== '' ? obUsage.customCdPct : dr.openingBalCdPct}
                                        onChange={e => setOpeningBalUsage(u => ({ ...u, customCdPct: e.target.value }))}
                                        style={{ ...S.input, width: 60, padding: '0.2rem 0.4rem', fontSize: '0.74rem', textAlign: 'right', fontWeight: 700 }}
                                      />
                                      <span style={{ fontWeight: 700, color: 'var(--accent-success)' }}>%</span>
                                    </div>
                                    <span style={{ color: 'var(--accent-success)', fontWeight: 800 }}>
                                      → +{fmtINR(dr.openingBalCdEarned)} CD Earned
                                    </span>
                                  </div>
                                )}
                              </div>

                              {/* Row 3: Split Editor if split mode */}
                              {obUsage.mode === 'split' && (
                                <div style={{
                                  display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap',
                                  padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-sm)',
                                  background: 'var(--bg-primary)', border: 'var(--border-subtle)'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <span style={{ fontSize: '0.73rem', color: 'var(--accent-info)', fontWeight: 700 }}>₹ for ABS:</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={p.originalAmt}
                                      step={5000}
                                      value={obUsage.absAmount}
                                      onChange={e => setOpeningBalUsage(u => ({ ...u, absAmount: e.target.value }))}
                                      style={{ ...S.input, width: 110, padding: '0.25rem 0.45rem', fontSize: '0.75rem', fontWeight: 700 }}
                                      placeholder="₹ for ABS"
                                    />
                                    {dr.openingBalAbsIncentive > 0 && (
                                      <span style={{ fontSize: '0.72rem', color: 'var(--accent-info)', fontWeight: 700 }}>
                                        (+{fmtINR(dr.openingBalAbsIncentive)})
                                      </span>
                                    )}
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <span style={{ fontSize: '0.73rem', color: 'var(--accent-success)', fontWeight: 700 }}>₹ for CD:</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={p.originalAmt}
                                      step={5000}
                                      value={obUsage.cdAmount}
                                      onChange={e => setOpeningBalUsage(u => ({ ...u, cdAmount: e.target.value }))}
                                      style={{ ...S.input, width: 110, padding: '0.25rem 0.45rem', fontSize: '0.75rem', fontWeight: 700 }}
                                      placeholder="₹ for CD"
                                    />
                                    {dr.openingBalCdEarned > 0 && (
                                      <span style={{ fontSize: '0.72rem', color: 'var(--accent-success)', fontWeight: 700 }}>
                                        (+{fmtINR(dr.openingBalCdEarned)})
                                      </span>
                                    )}
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>CD Rate:</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      step={0.5}
                                      value={obUsage.customCdPct !== '' ? obUsage.customCdPct : dr.openingBalCdPct}
                                      onChange={e => setOpeningBalUsage(u => ({ ...u, customCdPct: e.target.value }))}
                                      style={{ ...S.input, width: 55, padding: '0.2rem 0.4rem', fontSize: '0.74rem', textAlign: 'right', fontWeight: 700 }}
                                    />
                                    <span style={{ fontWeight: 700, color: 'var(--accent-success)', fontSize: '0.74rem' }}>%</span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const half = Math.round(p.originalAmt * 0.5);
                                      setOpeningBalUsage(u => ({ ...u, absAmount: half, cdAmount: p.originalAmt - half }));
                                    }}
                                    className="btn btn-ghost btn-sm"
                                    style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem' }}>
                                    ⚖️ 50 / 50 Split
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        }

                        const isExcluded = p.mode === 'exclude';
                        const isPartial = p.mode === 'partial';

                        return (
                          <div key={p.pKey || i} style={{
                            padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)',
                            background: isExcluded ? 'var(--glass-bg-subtle)' : 'var(--bg-secondary)',
                            border: `1px solid ${isExcluded ? 'var(--glass-border)' : p.isCustom ? 'var(--accent-primary)' : 'rgba(16,185,129,0.35)'}`,
                            display: 'flex', flexDirection: 'column', gap: '0.65rem',
                            opacity: isExcluded ? 0.65 : 1, transition: 'all var(--transition-fast)'
                          }}>
                            {/* Row 1: Details & Amounts */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                <span className="badge badge-sky" style={{ fontSize: '0.76rem' }}>
                                  📅 {dateFormatted}
                                </span>
                                {p.vchNo && (
                                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                    #{p.vchNo}
                                  </span>
                                )}
                                {p.narration && (
                                  <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.narration}>
                                    {p.narration}
                                  </span>
                                )}
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Busy Voucher Amount</div>
                                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>{fmtINR(p.originalAmt)}</div>
                                </div>
                                <div style={{ textAlign: 'right', paddingLeft: '0.85rem', borderLeft: 'var(--border-subtle)' }}>
                                  <div style={{ fontSize: '0.7rem', color: isExcluded ? 'var(--text-tertiary)' : 'var(--accent-success)', textTransform: 'uppercase', fontWeight: 700 }}>
                                    Cash Discount
                                  </div>
                                  <div style={{ fontSize: '1.1rem', fontWeight: 900, color: isExcluded ? 'var(--text-tertiary)' : 'var(--accent-success)' }}>
                                    {p.cdEarned > 0 ? `+${fmtINR(p.cdEarned)}` : '₹0'}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Row 2: Interactive Controls (Mode Selector, Considered Amount, Rate) */}
                            <div style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem',
                              paddingTop: '0.6rem', borderTop: 'var(--border-subtle)'
                            }}>
                              {/* Left: Mode Selection (Full / Partial / Exclude) */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Consider:</span>
                                <div style={{ display: 'flex', gap: '0.2rem', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
                                  <button
                                    type="button"
                                    onClick={() => setPaymentSettings(s => ({
                                      ...s,
                                      [p.pKey]: { ...(s[p.pKey] || {}), mode: 'full' }
                                    }))}
                                    style={{
                                      padding: '0.22rem 0.6rem', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                                      fontSize: '0.72rem', fontWeight: 700,
                                      background: p.mode === 'full' ? 'var(--accent-success)' : 'transparent',
                                      color: p.mode === 'full' ? '#fff' : 'var(--text-secondary)'
                                    }}>
                                    Full ({fmtINR(p.originalAmt)})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPaymentSettings(s => ({
                                      ...s,
                                      [p.pKey]: {
                                        ...(s[p.pKey] || {}),
                                        mode: 'partial',
                                        customAmount: s[p.pKey]?.customAmount !== undefined ? s[p.pKey].customAmount : Math.round(p.originalAmt * 0.5)
                                      }
                                    }))}
                                    style={{
                                      padding: '0.22rem 0.6rem', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                                      fontSize: '0.72rem', fontWeight: 700,
                                      background: p.mode === 'partial' ? 'var(--accent-primary)' : 'transparent',
                                      color: p.mode === 'partial' ? '#fff' : 'var(--text-secondary)'
                                    }}>
                                    Partial Amount
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPaymentSettings(s => ({
                                      ...s,
                                      [p.pKey]: { ...(s[p.pKey] || {}), mode: 'exclude' }
                                    }))}
                                    style={{
                                      padding: '0.22rem 0.6rem', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
                                      fontSize: '0.72rem', fontWeight: 700,
                                      background: p.mode === 'exclude' ? 'rgba(239,68,68,0.2)' : 'transparent',
                                      color: p.mode === 'exclude' ? 'var(--accent-danger)' : 'var(--text-secondary)'
                                    }}>
                                    Exclude (0)
                                  </button>
                                </div>

                                {isPartial && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginLeft: '0.25rem' }}>
                                    <span style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', fontWeight: 700 }}>₹</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={p.originalAmt}
                                      step={5000}
                                      value={p.consideredAmt}
                                      onChange={e => {
                                        const val = parseFloat(e.target.value) || 0;
                                        setPaymentSettings(s => ({
                                          ...s,
                                          [p.pKey]: { ...(s[p.pKey] || {}), mode: 'partial', customAmount: val }
                                        }));
                                      }}
                                      placeholder="Partial amt"
                                      style={{ ...S.input, width: 105, padding: '0.22rem 0.45rem', fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-primary)' }}
                                    />
                                    <div style={{ display: 'flex', gap: '0.2rem' }}>
                                      {[0.75, 0.5, 0.25].map(frac => (
                                        <button key={frac} type="button"
                                          onClick={() => setPaymentSettings(s => ({
                                            ...s,
                                            [p.pKey]: { ...(s[p.pKey] || {}), mode: 'partial', customAmount: Math.round(p.originalAmt * frac) }
                                          }))}
                                          style={{
                                            padding: '0.18rem 0.4rem', borderRadius: 'var(--radius-sm)', border: 'var(--border-subtle)',
                                            background: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)', fontSize: '0.66rem', cursor: 'pointer'
                                          }}>
                                          {frac * 100}%
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Right: Discount % and Date-Wise Slab Badge */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Rate:</span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step={0.5}
                                    value={p.activePct}
                                    onChange={e => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setPaymentSettings(s => ({
                                        ...s,
                                        [p.pKey]: { ...(s[p.pKey] || {}), customPct: val }
                                      }));
                                    }}
                                    style={{ ...S.input, width: 58, padding: '0.22rem 0.4rem', fontSize: '0.76rem', textAlign: 'right', fontWeight: 700, color: 'var(--accent-success)' }}
                                  />
                                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 700 }}>%</span>
                                </div>

                                {p.dateRateInfo && (
                                  <span className="badge badge-green">
                                    🏷️ {p.dateRateInfo.label}
                                  </span>
                                )}

                                {p.isCustom && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPaymentSettings(s => {
                                        const copy = { ...s };
                                        delete copy[p.pKey];
                                        return copy;
                                      });
                                    }}
                                    title="Reset to default auto calculation"
                                    className="btn btn-ghost btn-sm" style={{ padding: '0.15rem 0.45rem', fontSize: '0.7rem' }}>
                                    Reset
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Purchase Returns Log */}
              {summary.recentReturns && summary.recentReturns.length > 0 && (
                <div className="content-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
                  <div className="content-card-header" style={{ cursor: 'pointer' }} onClick={() => setShowReturnsLog(v => !v)}>
                    <div className="content-card-title">
                      <RotateCcw size={16} color="var(--accent-danger)" />
                      <span>Recent Purchase Returns ({summary.recentReturns.length})</span>
                    </div>
                    {showReturnsLog ? <ChevronUp size={16} color="var(--text-secondary)" /> : <ChevronDown size={16} color="var(--text-secondary)" />}
                  </div>

                  {showReturnsLog && (
                    <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {summary.recentReturns.map((r, i) => (
                        <div key={i} style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)',
                          background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.2)'
                        }}>
                          <div>
                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {new Date(r.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                            {r.vchNo && <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginLeft: '0.5rem' }}>#{r.vchNo}</span>}
                            <div style={{ fontSize: '0.7rem', color: 'var(--accent-danger)' }}>PURCHASE_RETURN</div>
                          </div>
                          <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--accent-danger)' }}>-{fmtINR(r.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        );
      })()}

      {/* Empty state */}
      {!selectedRuleId && !loading && (
        <div className="content-card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <div className="stat-icon blue" style={{ width: 52, height: 52, borderRadius: 'var(--radius-lg)' }}>
            <Percent size={28} />
          </div>
          <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>Select a Rule to View Discount Potential</div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: 460 }}>
            Choose an active rule from the top selector or configure a new rule in the <strong style={{ color: 'var(--accent-primary)' }}>Rules</strong> tab.
          </div>
        </div>
      )}
    </div>
  );

  /* ════════════════════════════════════════════════════════════════════════
     MAIN RENDER
     ════════════════════════════════════════════════════════════════════════ */
  return (
    <div className="page-wrapper animate-fade-in" style={{ maxWidth: 1400, margin: '0 auto' }}>
      {/* Page Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div className="stat-icon blue" style={{ width: 40, height: 40, minWidth: 40, borderRadius: 'var(--radius-md)' }}>
              <Percent size={22} />
            </div>
            Discount Planner &amp; Settlement Optimizer
          </h1>
          <p className="page-subtitle">
            Smart settlement optimizer — volume slabs, date-wise cash discounts, advance incentives, &amp; live Busy ERP sync
          </p>
        </div>

        {/* Header Right: Data status bar & Refresh / Sync triggers */}
        <div className="page-header-right" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {refreshSuccessMsg && (
            <span className="badge badge-green">
              <CheckCircle2 size={12} /> {refreshSuccessMsg}
            </span>
          )}

          {lastRefreshed && (
            <span className="badge badge-sky">
              <Clock size={12} /> Refreshed: {lastRefreshed}
            </span>
          )}

          {metaLoading ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <span className="loader" style={{ width: 14, height: 14, borderWidth: 2 }} />
              Loading data…
            </span>
          ) : metaError ? (
            <span className="badge badge-red">
              <AlertTriangle size={12} /> Server not connected
            </span>
          ) : (
            <>
              <span className="badge badge-green">
                <CheckCircle2 size={11} /> {allParties.length} parties
              </span>
              <span className="badge badge-sky">
                {allItems.length} items
              </span>
            </>
          )}

          <button onClick={handleRefreshAll} disabled={isRefreshing}
            title="Reload parties, items, rules, and recalculate discounts"
            className="btn btn-secondary btn-sm">
            <span style={{ display: 'inline-block', animation: isRefreshing ? 'spin 1s linear infinite' : 'none' }}>
              <RefreshCw size={13} />
            </span>
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </button>

          <button onClick={handleTriggerBusySync} disabled={isSyncingBusy}
            title="Trigger fast incremental synchronization directly from Busy ERP Access/SQL files"
            className="btn btn-primary btn-sm">
            <span style={{ display: 'inline-block', animation: isSyncingBusy ? 'spin 1s linear infinite' : 'none' }}>
              {isSyncingBusy ? <RefreshCw size={13} /> : <Zap size={13} />}
            </span>
            {isSyncingBusy ? (syncProgressMsg || 'Syncing Busy…') : '⚡ Sync Busy ERP'}
          </button>
        </div>
      </div>

      {/* Error banner */}
      {metaError && (
        <div className="content-card" style={{
          borderColor: 'var(--accent-danger)', background: 'rgba(239,68,68,0.08)',
          marginBottom: '1.25rem', padding: '1rem 1.25rem', display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
            <AlertTriangle size={18} color="var(--accent-danger)" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--accent-danger)' }}>Data Not Loaded</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{metaError}</div>
            </div>
          </div>
          <button onClick={() => setMetaLoadCount(c => c + 1)} className="btn btn-danger btn-sm">
            <RefreshCw size={13} /> Retry Connection
          </button>
        </div>
      )}

      {/* Tabs */}
      <div style={{
        display: 'flex', gap: '0.35rem', marginBottom: '1.5rem',
        background: 'var(--bg-secondary)', borderRadius: 'var(--radius-lg)', padding: '0.3rem',
        border: 'var(--border-subtle)', width: 'fit-content', boxShadow: 'var(--shadow-sm)'
      }}>
        {[
          { id: 'calculator', label: '💰 Calculator' },
          { id: 'rules',      label: '📋 Rules' },
          { id: 'saved',      label: `📜 Saved Plans (${savedCalculations.length})` },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
            padding: '0.45rem 1.1rem', borderRadius: 'var(--radius-md)', border: 'none',
            background: activeTab === tab.id ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === tab.id ? '#fff' : 'var(--text-secondary)',
            fontWeight: activeTab === tab.id ? 700 : 500,
            fontSize: '0.82rem', cursor: 'pointer', transition: 'all var(--transition-fast)',
          }}>{tab.label}</button>
        ))}
      </div>

      {activeTab === 'calculator' ? renderCalculatorTab() : activeTab === 'rules' ? renderRulesTab() : renderSavedCalculationsTab()}
      {editingRule !== null && renderRuleEditor()}
      {renderSaveModal()}
      {renderViewingSavedCalcModal()}
    </div>
  );
};

export default DiscountPlanner;

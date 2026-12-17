import React from 'react';
import { ToggleLeft, ToggleRight, ArrowUp, ArrowDown, Eye, EyeOff, AlignLeft, AlignCenter, AlignRight, RotateCcw, FileText, Check, Layers, Sliders, Hash, Shield, Sparkles } from 'lucide-react';

export const DesignerToggle = ({ on, onToggle }) => (
  <div onClick={onToggle} style={{ position: 'relative', width: 36, height: 20, borderRadius: 10, background: on ? '#10b981' : 'var(--glass-border)', transition: 'background 0.2s', cursor: 'pointer', flexShrink: 0 }}>
    <div style={{ position: 'absolute', width: 14, height: 14, borderRadius: '50%', background: '#fff', top: 3, left: on ? 18 : 3, transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
  </div>
);

export const DesignerToggleRow = ({ fieldKey, label, icon, shopProfile, setShopProfile }) => {
  const on = shopProfile[fieldKey] !== false;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.55rem 0.85rem', borderRadius: '0.55rem', background: on ? 'rgba(16,185,129,0.06)' : 'var(--bg-primary)', border: on ? '1px solid rgba(16,185,129,0.2)' : '1px solid var(--border-subtle)', transition: 'all 0.2s' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: on ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: 600, fontSize: '0.82rem' }}>
        <span style={{ color: on ? '#10b981' : 'var(--text-tertiary)' }}>{icon}</span>{label}
      </div>
      <DesignerToggle on={on} onToggle={() => setShopProfile(p => ({ ...p, [fieldKey]: !on }))} />
    </div>
  );
};

export const DesignerLayoutThumb = ({ layout, lKey, label, desc, accentColor, setShopProfile }) => {
  const sel = layout === lKey;
  const thumbs = {
    'centered': (<div style={{ textAlign: 'center', padding: '4px 2px' }}>
      <div style={{ height: 6, background: sel ? accentColor : '#999', borderRadius: 2, marginBottom: 3, width: '60%', margin: '0 auto 3px' }} />
      <div style={{ height: 3, background: '#ccc', borderRadius: 2, width: '45%', margin: '0 auto 2px' }} />
      <div style={{ display: 'flex', gap: 3, justifyContent: 'center' }}>
        <div style={{ height: 2, background: '#eee', borderRadius: 1, width: 18 }} />
        <div style={{ height: 2, background: '#eee', borderRadius: 1, width: 18 }} />
      </div>
    </div>),
    'left-logo': (<div style={{ display: 'flex', gap: 4, padding: '4px 2px', alignItems: 'center' }}>
      <div style={{ width: 16, height: 16, borderRadius: 3, background: sel ? accentColor + '50' : '#e0e0e0', border: `1px solid ${sel ? accentColor : '#ccc'}`, flexShrink: 0 }} />
      <div style={{ flex: 1, borderLeft: `2px solid ${sel ? accentColor : '#ccc'}`, paddingLeft: 4 }}>
        <div style={{ height: 5, background: sel ? '#333' : '#999', borderRadius: 2, marginBottom: 2 }} />
        <div style={{ height: 2, background: '#eee', borderRadius: 1, marginBottom: 2 }} />
        <div style={{ height: 2, background: '#eee', borderRadius: 1 }} />
      </div>
    </div>),
    'compact': (<div style={{ padding: '4px 2px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `2px solid ${sel ? accentColor : '#ccc'}`, paddingBottom: 3, marginBottom: 3 }}>
        <div style={{ height: 5, background: sel ? '#333' : '#999', borderRadius: 2, width: '45%' }} />
        <div style={{ height: 3, background: '#ccc', borderRadius: 1, width: '25%' }} />
      </div>
      <div style={{ height: 2, background: '#eee', borderRadius: 1 }} />
    </div>),
    'boxed': (<div style={{ padding: '3px 2px', border: `1px solid ${sel ? accentColor : '#ccc'}`, borderRadius: 3, textAlign: 'center' }}>
      <div style={{ height: 5, background: sel ? accentColor : '#999', borderRadius: 2, marginBottom: 3 }} />
      <div style={{ display: 'flex', gap: 2, justifyContent: 'center' }}>
        <div style={{ height: 2, background: '#eee', borderRadius: 1, width: 16 }} />
        <div style={{ height: 2, background: '#eee', borderRadius: 1, width: 16 }} />
      </div>
    </div>),
    'banner': (<div style={{ padding: '3px 2px', background: sel ? accentColor + '20' : '#f5f5f5', borderRadius: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
      <div style={{ width: 12, height: 12, borderRadius: '50%', background: sel ? accentColor : '#bbb', flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div style={{ height: 4, background: sel ? '#333' : '#999', borderRadius: 2, marginBottom: 2 }} />
        <div style={{ height: 2, background: '#ccc', borderRadius: 1 }} />
      </div>
    </div>),
    'two-col': (<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: '4px 2px', borderBottom: `1px solid ${sel ? accentColor : '#ccc'}`, paddingBottom: 4 }}>
      <div>
        <div style={{ height: 5, background: sel ? '#333' : '#999', borderRadius: 2, marginBottom: 2 }} />
        <div style={{ height: 2, background: '#eee', borderRadius: 1 }} />
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ height: 2, background: '#eee', borderRadius: 1, marginBottom: 2 }} />
        <div style={{ height: 2, background: '#eee', borderRadius: 1 }} />
      </div>
    </div>),
    'minimal-logo': (<div style={{ display: 'flex', gap: 4, padding: '4px 2px', alignItems: 'center', borderBottom: `1.5px solid ${sel ? accentColor : '#ddd'}`, paddingBottom: 4 }}>
      <div style={{ width: 13, height: 13, borderRadius: 2, background: sel ? accentColor : '#888', opacity: 0.9, flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div style={{ height: 4, background: sel ? '#111' : '#555', borderRadius: 1, marginBottom: 2, width: '65%' }} />
        <div style={{ height: 2, background: '#bbb', borderRadius: 1, width: '85%' }} />
      </div>
    </div>),
    'minimal-text': (<div style={{ padding: '4px 2px', borderBottom: `1.5px solid ${sel ? accentColor : '#ddd'}`, paddingBottom: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
        <div style={{ height: 4, background: sel ? '#111' : '#555', borderRadius: 1, width: '55%' }} />
        <div style={{ height: 2.5, background: sel ? accentColor : '#aaa', borderRadius: 1, width: '25%' }} />
      </div>
      <div style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
        <div style={{ height: 1.5, background: '#ccc', borderRadius: 1, width: 14 }} />
        <div style={{ width: 2, height: 2, borderRadius: '50%', background: '#bbb' }} />
        <div style={{ height: 1.5, background: '#ccc', borderRadius: 1, width: 14 }} />
        <div style={{ width: 2, height: 2, borderRadius: '50%', background: '#bbb' }} />
        <div style={{ height: 1.5, background: '#ccc', borderRadius: 1, width: 10 }} />
      </div>
    </div>),
  };
  return (
    <button onClick={() => setShopProfile(p => ({ ...p, reportHeaderLayout: lKey }))}
      style={{ padding: '0.75rem 0.5rem', borderRadius: '0.7rem', border: sel ? `2px solid ${accentColor}` : '1px solid var(--glass-border)', background: sel ? `${accentColor}12` : 'var(--bg-primary)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem', transition: 'all 0.18s', color: sel ? accentColor : 'var(--text-secondary)' }}>
      <div style={{ width: '100%', height: 44, padding: '2px 4px', boxSizing: 'border-box' }}>{thumbs[lKey]}</div>
      <span style={{ fontSize: '0.73rem', fontWeight: 700 }}>{label}</span>
      <span style={{ fontSize: '0.62rem', color: 'var(--text-tertiary)', lineHeight: 1.3, textAlign: 'center' }}>{desc}</span>
    </button>
  );
};

export const resolveFontStack = (fontFamily) => {
  switch (fontFamily) {
    case 'sans-serif':
      return "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    case 'monospace':
      return "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace";
    case 'geometric':
      return "'Century Gothic', 'Tw Cen MT', Futura, sans-serif";
    case 'serif':
    default:
      return "'Georgia', 'Times New Roman', serif";
  }
};

export const resolveBgTint = (bgTint, accentColor = '#3b82f6') => {
  switch (bgTint) {
    case 'slate':
      return '#f8fafc';
    case 'warm':
      return '#fdfbf7';
    case 'tint':
      return `${accentColor}0e`;
    case 'white':
    default:
      return '#ffffff';
  }
};

export const HEADER_PRESETS = [
  {
    id: 'classic',
    name: 'Classic Corporate',
    desc: 'Formal serif, navy accents, centered elegance',
    icon: '🏛️',
    previewColor: '#1a56db',
    config: {
      layout: 'centered',
      accentColor: '#1a56db',
      fontFamily: 'serif',
      titleSize: 'lg',
      titleWeight: '900',
      titleTransform: 'uppercase',
      logoSize: 52,
      logoShape: 'rounded',
      bgTint: 'white',
      showTitleLine: false,
      showTopStripe: false,
      showShadow: false,
      themePreset: 'classic'
    }
  },
  {
    id: 'modern',
    name: 'Modern Minimalist',
    desc: 'Clean Inter sans, slate tint, compact left logo',
    icon: '✨',
    previewColor: '#0f172a',
    config: {
      layout: 'minimal-logo',
      accentColor: '#0f172a',
      fontFamily: 'sans-serif',
      titleSize: 'md',
      titleWeight: '800',
      titleTransform: 'capitalize',
      logoSize: 44,
      logoShape: 'rounded',
      bgTint: 'slate',
      showTitleLine: false,
      showTopStripe: false,
      showShadow: false,
      themePreset: 'modern'
    }
  },
  {
    id: 'luxury',
    name: 'Executive Luxury',
    desc: 'Rich amber-gold, boxed border, circular brand emblem',
    icon: '👑',
    previewColor: '#d97706',
    config: {
      layout: 'boxed',
      accentColor: '#d97706',
      fontFamily: 'serif',
      titleSize: 'lg',
      titleWeight: '900',
      titleTransform: 'uppercase',
      logoSize: 48,
      logoShape: 'circle',
      bgTint: 'warm',
      showTitleLine: false,
      showTopStripe: false,
      showShadow: false,
      themePreset: 'luxury'
    }
  },
  {
    id: 'tech',
    name: 'Tech Retail',
    desc: 'Geometric modern typography, two-column split, purple vibe',
    icon: '⚡',
    previewColor: '#7c3aed',
    config: {
      layout: 'two-col',
      accentColor: '#7c3aed',
      fontFamily: 'geometric',
      titleSize: 'lg',
      titleWeight: '800',
      titleTransform: 'uppercase',
      logoSize: 46,
      logoShape: 'rounded',
      bgTint: 'white',
      showTitleLine: false,
      showTopStripe: false,
      showShadow: false,
      themePreset: 'tech'
    }
  },
  {
    id: 'formal',
    name: 'Govt & Audit Formal',
    desc: 'Monospace receipt precision, text-only minimal, audit-green',
    icon: '📑',
    previewColor: '#047857',
    config: {
      layout: 'minimal-text',
      accentColor: '#047857',
      fontFamily: 'monospace',
      titleSize: 'md',
      titleWeight: '700',
      titleTransform: 'uppercase',
      logoSize: 40,
      logoShape: 'square',
      bgTint: 'white',
      showTitleLine: false,
      showTopStripe: false,
      showShadow: false,
      themePreset: 'formal'
    }
  },
  {
    id: 'industrial',
    name: 'Industrial Wholesale',
    desc: 'Bold punchy header banner with gradient accent tint',
    icon: '🏭',
    previewColor: '#ea580c',
    config: {
      layout: 'banner',
      accentColor: '#ea580c',
      fontFamily: 'sans-serif',
      titleSize: 'xl',
      titleWeight: '900',
      titleTransform: 'uppercase',
      logoSize: 56,
      logoShape: 'rounded',
      bgTint: 'tint',
      showTitleLine: false,
      showTopStripe: false,
      showShadow: false,
      themePreset: 'industrial'
    }
  }
];

export const DEFAULT_VOUCHER_COLUMNS = [
  { id: 'sr', key: 'sr', label: '#', defaultLabel: '#', visible: true, width: '28px', align: 'center', canHide: true, desc: 'Serial Number' },
  { id: 'item', key: 'item', label: 'Item Description', defaultLabel: 'Item Description', visible: true, width: 'auto', align: 'left', canHide: false, showMfg: false, desc: 'Item Name & Description' },
  { id: 'mfg', key: 'mfg', label: 'Manufacturer', defaultLabel: 'Manufacturer', visible: true, width: '85px', align: 'left', canHide: true, desc: 'Brand / Manufacturer' },
  { id: 'hsn', key: 'hsn', label: 'HSN Code', defaultLabel: 'HSN Code', visible: true, width: '68px', align: 'center', canHide: true, desc: 'HSN / SAC Code' },
  { id: 'batch', key: 'batch', label: 'Batch / Exp', defaultLabel: 'Batch / Exp', visible: true, width: '76px', align: 'left', canHide: true, desc: 'Batch No & Expiry' },
  { id: 'gst', key: 'gst', label: 'GST %', defaultLabel: 'GST %', visible: true, width: '52px', align: 'center', canHide: true, desc: 'GST Tax Rate' },
  { id: 'qty', key: 'qty', label: 'Qty', defaultLabel: 'Qty', visible: true, width: '60px', align: 'center', canHide: true, desc: 'Billed Quantity & Unit' },
  { id: 'rate', key: 'rate', label: 'Rate (₹)', defaultLabel: 'Rate (₹)', visible: true, width: '70px', align: 'right', canHide: true, desc: 'Unit Price' },
  { id: 'disc', key: 'disc', label: 'Disc (₹)', defaultLabel: 'Disc (₹)', visible: false, width: '58px', align: 'right', canHide: true, desc: 'Discount (Optional)' },
  { id: 'taxable', key: 'taxable', label: 'Taxable (₹)', defaultLabel: 'Taxable (₹)', visible: false, width: '75px', align: 'right', canHide: true, desc: 'Taxable Value (Optional)' },
  { id: 'amount', key: 'amount', label: 'Amount (₹)', defaultLabel: 'Amount (₹)', visible: true, width: '80px', align: 'right', canHide: true, desc: 'Line Total Amount' }
];

export const DEFAULT_VOUCHER_SETTINGS = {
  paperSize: 'A5', // 'A5' | 'A4_portrait' | 'A4_landscape'
  docTitle: '',
  docSubTitle: 'TAX INVOICE / VOUCHER',
  showWatermark: true,
  watermarkText: '',
  showPlaceOfSupply: true,
  placeOfSupply: 'Maharashtra (27)',
  showPartyPhone: true,
  showPartyAddress: true,
  showNarration: true,
  showSettlement: true,
  showAmountWords: true,
  showPassbookQr: true,
  showSignatory: true,
  signatoryTitle: 'Authorized Signatory',
  customTerms: 'Goods once sold will not be taken back. Interest @ 18% p.a. charged after due date.',
  tableFontSize: 'medium',
  showHsnColumn: true,
  showBatchColumn: true,
  showGstColumn: true,
  showMfgColumn: true,
  columns: DEFAULT_VOUCHER_COLUMNS
};

/**
 * Normalizes voucher columns to guarantee all standard columns (HSN, Batch, GST, Mfg, etc.)
 * are preserved with defaults attached, while keeping user's custom ordering, labels & widths.
 */
export const normalizeVoucherColumns = (userCols, toggles = {}) => {
  const defaults = DEFAULT_VOUCHER_COLUMNS;
  const raw = Array.isArray(userCols) && userCols.length > 0 ? userCols : defaults;
  const existingMap = new Map();
  raw.forEach(c => { if (c && c.id) existingMap.set(c.id, c); });

  let merged = raw.map(c => {
    const def = defaults.find(d => d.id === c.id);
    return def ? { ...def, ...c } : c;
  });

  // Append any missing standard columns so they never disappear
  defaults.forEach(def => {
    if (!existingMap.has(def.id)) {
      merged.push({ ...def });
    }
  });

  return merged.map(c => {
    if (c.id === 'hsn' && (toggles.showHsnColumn !== undefined || toggles.showHsn !== undefined)) {
      const v = toggles.showHsnColumn !== undefined ? toggles.showHsnColumn : toggles.showHsn;
      return { ...c, visible: v !== false };
    }
    if (c.id === 'batch' && (toggles.showBatchColumn !== undefined || toggles.showBatch !== undefined)) {
      const v = toggles.showBatchColumn !== undefined ? toggles.showBatchColumn : toggles.showBatch;
      return { ...c, visible: v !== false };
    }
    if (c.id === 'gst' && (toggles.showGstColumn !== undefined || toggles.showGst !== undefined)) {
      const v = toggles.showGstColumn !== undefined ? toggles.showGstColumn : toggles.showGst;
      return { ...c, visible: v !== false };
    }
    if ((c.id === 'mfg' || c.id === 'manufacturer') && (toggles.showMfgColumn !== undefined || toggles.showMfg !== undefined)) {
      const v = toggles.showMfgColumn !== undefined ? toggles.showMfgColumn : toggles.showMfg;
      return { ...c, visible: v !== false };
    }
    if (c.id === 'disc' && toggles.showDiscColumn !== undefined) {
      return { ...c, visible: toggles.showDiscColumn !== false };
    }
    if (c.id === 'taxable' && toggles.showTaxableColumn !== undefined) {
      return { ...c, visible: toggles.showTaxableColumn !== false };
    }
    return c;
  });
};

/**
 * Interactive Column-Level Editor for Voucher & Invoice tables
 */
export const VoucherColumnEditor = ({ columns = [], onChangeColumns, onResetColumns, accentColor = '#3b82f6' }) => {
  const normalizedCols = normalizeVoucherColumns(columns);

  const moveColumn = (index, direction) => {
    const newIdx = index + direction;
    if (newIdx < 0 || newIdx >= normalizedCols.length) return;
    const updated = [...normalizedCols];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIdx, 0, moved);
    onChangeColumns(updated);
  };

  const updateCol = (id, field, value) => {
    const updated = normalizedCols.map(c => (c.id === id ? { ...c, [field]: value } : c));
    onChangeColumns(updated);
  };

  const toggleVisibility = (col) => {
    if (col.canHide === false) return;
    updateCol(col.id, 'visible', col.visible === false);
  };

  const activeCount = normalizedCols.filter(c => c.visible !== false).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-subtle)' }}>
        <div>
          <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Hash size={14} color={accentColor} />
            Column-Level Customizer
            <span style={{ fontSize: '0.68rem', padding: '0.15rem 0.5rem', borderRadius: '0.4rem', background: `${accentColor}18`, color: accentColor, fontWeight: 700 }}>
              {activeCount} of {normalizedCols.length} Active
            </span>
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
            Rename headers, toggle visibility, adjust widths, alignments &amp; drag order
          </div>
        </div>
        <button
          type="button"
          onClick={onResetColumns}
          style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '0.5rem', padding: '0.35rem 0.7rem', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          title="Restore standard layout"
        >
          <RotateCcw size={12} /> Reset Columns
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {normalizedCols.map((col, idx) => {
          const isVisible = col.visible !== false;
          const isFirst = idx === 0;
          const isLast = idx === normalizedCols.length - 1;

          return (
            <div
              key={col.id}
              style={{
                background: isVisible ? 'var(--bg-primary)' : 'rgba(0,0,0,0.02)',
                border: isVisible ? `1px solid var(--border-subtle)` : '1px dashed var(--border-subtle)',
                borderRadius: '0.65rem',
                padding: '0.65rem 0.8rem',
                opacity: isVisible ? 1 : 0.6,
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                {/* Reorder Buttons */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => moveColumn(idx, -1)}
                    style={{ background: 'transparent', border: 'none', cursor: isFirst ? 'not-allowed' : 'pointer', color: isFirst ? 'var(--text-tertiary)' : 'var(--text-secondary)', padding: '1px', display: 'flex', opacity: isFirst ? 0.3 : 1 }}
                    title="Move column up"
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => moveColumn(idx, 1)}
                    style={{ background: 'transparent', border: 'none', cursor: isLast ? 'not-allowed' : 'pointer', color: isLast ? 'var(--text-tertiary)' : 'var(--text-secondary)', padding: '1px', display: 'flex', opacity: isLast ? 0.3 : 1 }}
                    title="Move column down"
                  >
                    <ArrowDown size={12} />
                  </button>
                </div>

                {/* Visibility Toggle */}
                <button
                  type="button"
                  disabled={col.canHide === false}
                  onClick={() => toggleVisibility(col)}
                  style={{
                    background: isVisible ? `${accentColor}18` : 'var(--bg-secondary)',
                    border: `1px solid ${isVisible ? accentColor + '40' : 'var(--border-subtle)'}`,
                    borderRadius: '0.4rem',
                    padding: '0.35rem',
                    cursor: col.canHide === false ? 'not-allowed' : 'pointer',
                    color: isVisible ? accentColor : 'var(--text-tertiary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  title={col.canHide === false ? 'Mandatory Column' : (isVisible ? 'Hide Column' : 'Show Column')}
                >
                  {isVisible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>

                {/* Column Description / Key Tag */}
                <div style={{ minWidth: '95px' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: isVisible ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                    {col.desc || col.id}
                  </div>
                  <div style={{ fontSize: '0.62rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                    id: {col.id} {col.canHide === false && '(Required)'}
                  </div>
                </div>

                {/* Editable Column Label */}
                <div style={{ flex: 1, minWidth: '130px' }}>
                  <div style={{ fontSize: '0.62rem', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: '2px', textTransform: 'uppercase' }}>Header Label</div>
                  <input
                    type="text"
                    value={col.label !== undefined ? col.label : col.defaultLabel}
                    onChange={e => updateCol(col.id, 'label', e.target.value)}
                    placeholder={col.defaultLabel}
                    disabled={!isVisible}
                    style={{
                      width: '100%',
                      padding: '0.35rem 0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {/* Alignment Selector */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ fontSize: '0.62rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>Align</div>
                  <div style={{ display: 'flex', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '0.4rem', overflow: 'hidden' }}>
                    {[
                      { id: 'left', icon: <AlignLeft size={11} /> },
                      { id: 'center', icon: <AlignCenter size={11} /> },
                      { id: 'right', icon: <AlignRight size={11} /> }
                    ].map(a => {
                      const isAlignActive = (col.align || 'left') === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          disabled={!isVisible}
                          onClick={() => updateCol(col.id, 'align', a.id)}
                          style={{
                            padding: '0.32rem 0.45rem',
                            background: isAlignActive ? accentColor : 'transparent',
                            color: isAlignActive ? '#fff' : 'var(--text-tertiary)',
                            border: 'none',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                        >
                          {a.icon}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Width Picker */}
                <div style={{ width: '85px' }}>
                  <div style={{ fontSize: '0.62rem', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: '2px', textTransform: 'uppercase' }}>Width</div>
                  <select
                    value={col.width || 'auto'}
                    disabled={!isVisible}
                    onChange={e => updateCol(col.id, 'width', e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.35rem 0.4rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      boxSizing: 'border-box'
                    }}
                  >
                    <option value="auto">Auto</option>
                    <option value="28px">28px (Slim)</option>
                    <option value="50px">50px</option>
                    <option value="65px">65px</option>
                    <option value="80px">80px</option>
                    <option value="100px">100px</option>
                    <option value="130px">130px (Wide)</option>
                  </select>
                </div>
              </div>

              {/* Extra column specific settings */}
              {col.id === 'item' && isVisible && (
                <div style={{ marginTop: '0.45rem', paddingTop: '0.45rem', borderTop: '1px dashed var(--border-subtle)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={col.showMfg !== false}
                      onChange={e => updateCol('item', 'showMfg', e.target.checked)}
                      style={{ accentColor, width: 13, height: 13 }}
                    />
                    <span>Show Manufacturer / Brand sub-line below item name</span>
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * General Voucher / Invoice PDF Settings Editor
 */
export const VoucherGeneralSettingsEditor = ({ settings = DEFAULT_VOUCHER_SETTINGS, onChangeSetting, accentColor = '#3b82f6' }) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* 1. Paper Format & Orientation */}
      <div>
        <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Paper Size &amp; Print Orientation
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
          {[
            { id: 'A5', label: 'A5 Landscape', desc: 'Compact / Thermal / Counter Slip', icon: '📄' },
            { id: 'A4_portrait', label: 'A4 Portrait', desc: 'Standard Full Tax Invoice', icon: '📑' },
            { id: 'A4_landscape', label: 'A4 Landscape', desc: 'Detailed Multi-Column Ledger', icon: '📜' }
          ].map(p => {
            const isActive = (settings.paperSize || 'A5') === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeSetting('paperSize', p.id)}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: '0.6rem',
                  background: isActive ? `${accentColor}15` : 'var(--bg-primary)',
                  border: isActive ? `2px solid ${accentColor}` : '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.2rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.9rem' }}>{p.icon}</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, color: isActive ? accentColor : 'var(--text-primary)' }}>{p.label}</span>
                </div>
                <div style={{ fontSize: '0.62rem', color: 'var(--text-tertiary)', lineHeight: 1.25 }}>{p.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1.5. Table Font Size & Readability */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
          <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Table Font Size &amp; Readability
          </label>
          <span style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)' }}>Controls line item table text scaling</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
          {[
            { id: 'small', label: 'Compact', desc: 'Dense tables (15+ rows)', icon: '🔎' },
            { id: 'medium', label: 'Standard', desc: 'Crisp & Balanced (Recommended)', icon: '👓' },
            { id: 'large', label: 'Large & Bold', desc: 'Prominent, high legibility', icon: '🔍' }
          ].map(fs => {
            const isActive = (settings.tableFontSize || 'medium') === fs.id;
            return (
              <button
                key={fs.id}
                type="button"
                onClick={() => onChangeSetting('tableFontSize', fs.id)}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: '0.6rem',
                  background: isActive ? `${accentColor}15` : 'var(--bg-primary)',
                  border: isActive ? `2px solid ${accentColor}` : '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.2rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.9rem' }}>{fs.icon}</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, color: isActive ? accentColor : 'var(--text-primary)' }}>{fs.label}</span>
                </div>
                <div style={{ fontSize: '0.62rem', color: 'var(--text-tertiary)', lineHeight: 1.25 }}>{fs.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Titles & Watermark */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.25rem', textTransform: 'uppercase' }}>
            Document Title Override
          </label>
          <input
            type="text"
            value={settings.docTitle || ''}
            onChange={e => onChangeSetting('docTitle', e.target.value)}
            placeholder="Auto (e.g. TAX INVOICE / CASH BILL)"
            style={{ width: '100%', padding: '0.48rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.78rem', boxSizing: 'border-box' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.25rem', textTransform: 'uppercase' }}>
            Document Subtitle
          </label>
          <input
            type="text"
            value={settings.docSubTitle !== undefined ? settings.docSubTitle : 'TAX INVOICE / VOUCHER'}
            onChange={e => onChangeSetting('docSubTitle', e.target.value)}
            placeholder="e.g. TAX INVOICE / VOUCHER"
            style={{ width: '100%', padding: '0.48rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.78rem', boxSizing: 'border-box' }}
          />
        </div>
      </div>

      {/* 3. Watermark Control */}
      <div style={{ padding: '0.75rem 0.85rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '0.6rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
          <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-primary)' }}>Background Watermark</label>
          <DesignerToggle on={settings.showWatermark !== false} onToggle={() => onChangeSetting('showWatermark', settings.showWatermark === false)} />
        </div>
        {settings.showWatermark !== false && (
          <input
            type="text"
            value={settings.watermarkText || ''}
            onChange={e => onChangeSetting('watermarkText', e.target.value)}
            placeholder="Watermark Text (defaults to Document Title)"
            style={{ width: '100%', padding: '0.42rem 0.6rem', borderRadius: '0.4rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.76rem', boxSizing: 'border-box' }}
          />
        )}
      </div>

      {/* 4. Section Visibility Toggles */}
      <div>
        <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.45rem', textTransform: 'uppercase' }}>
          Document Sections &amp; Details
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
          {[
            { key: 'showPlaceOfSupply', label: 'Place of Supply', desc: 'Display state / code' },
            { key: 'showPartyPhone', label: 'Party Mobile No', desc: 'Show billing contact' },
            { key: 'showPartyAddress', label: 'Party Town / Address', desc: 'Show billing address' },
            { key: 'showSettlement', label: 'POS Settlement Box', desc: 'Cash/UPI/Cheque split' },
            { key: 'showNarration', label: 'Narration & Remarks', desc: 'Short / long notes' },
            { key: 'showAmountWords', label: 'Amount in Words', desc: 'Convert total to words' },
            { key: 'showPassbookQr', label: 'Digital Passbook QR', desc: 'Scan to view ledger' },
            { key: 'showSignatory', label: 'Signatory Signature Box', desc: 'Authorized stamp box' }
          ].map(s => {
            const on = settings[s.key] !== false;
            return (
              <div
                key={s.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  background: on ? 'rgba(16,185,129,0.06)' : 'var(--bg-primary)',
                  border: on ? '1px solid rgba(16,185,129,0.2)' : '1px solid var(--border-subtle)'
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: on ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>{s.label}</div>
                  <div style={{ fontSize: '0.62rem', color: 'var(--text-tertiary)' }}>{s.desc}</div>
                </div>
                <DesignerToggle on={on} onToggle={() => onChangeSetting(s.key, !on)} />
              </div>
            );
          })}
        </div>
      </div>

      {/* 4.5. Table Columns Quick Visibility Toggles (Show / Don't Show) */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
          <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
            Trading Table Columns (Show / Don't Show)
          </label>
          <span style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)' }}>Quick switches for item table</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
          {[
            { colId: 'hsn', key: 'showHsnColumn', label: 'HSN / SAC Code', desc: 'Item tax category code' },
            { colId: 'batch', key: 'showBatchColumn', label: 'Batch No & Expiry', desc: 'Batch number & expiry date' },
            { colId: 'gst', key: 'showGstColumn', label: 'GST Tax %', desc: 'Billed tax percentage' },
            { colId: 'mfg', key: 'showMfgColumn', label: 'Brand / Manufacturer', desc: 'Manufacturer company badge' },
            { colId: 'disc', key: 'showDiscColumn', label: 'Item Discount (₹)', desc: 'Item-level trade discount' },
            { colId: 'taxable', key: 'showTaxableColumn', label: 'Taxable Value (₹)', desc: 'Pre-tax net subtotal' }
          ].map(c => {
            const normalized = normalizeVoucherColumns(settings.columns);
            const foundCol = normalized.find(col => col.id === c.colId);
            const isColVisible = settings[c.key] !== undefined ? settings[c.key] !== false : (foundCol ? foundCol.visible !== false : true);

            const handleToggle = () => {
              const newVisible = !isColVisible;
              onChangeSetting(c.key, newVisible);
              const updatedCols = normalized.map(col => col.id === c.colId ? { ...col, visible: newVisible } : col);
              onChangeSetting('columns', updatedCols);
            };

            return (
              <div
                key={c.colId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  background: isColVisible ? 'rgba(59,130,246,0.06)' : 'var(--bg-primary)',
                  border: isColVisible ? '1px solid rgba(59,130,246,0.25)' : '1px solid var(--border-subtle)'
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: isColVisible ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>{c.label}</div>
                  <div style={{ fontSize: '0.62rem', color: 'var(--text-tertiary)' }}>{c.desc}</div>
                </div>
                <DesignerToggle on={isColVisible} onToggle={handleToggle} />
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Signatory Title & Terms */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.25rem', textTransform: 'uppercase' }}>
            Signatory Designation
          </label>
          <input
            type="text"
            value={settings.signatoryTitle || 'Authorized Signatory'}
            onChange={e => onChangeSetting('signatoryTitle', e.target.value)}
            placeholder="e.g. Authorized Signatory / Partner"
            style={{ width: '100%', padding: '0.48rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.78rem', boxSizing: 'border-box' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.25rem', textTransform: 'uppercase' }}>
            State / Place of Supply
          </label>
          <input
            type="text"
            value={settings.placeOfSupply || 'Maharashtra (27)'}
            onChange={e => onChangeSetting('placeOfSupply', e.target.value)}
            placeholder="e.g. Maharashtra (27)"
            style={{ width: '100%', padding: '0.48rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.78rem', boxSizing: 'border-box' }}
          />
        </div>
      </div>

      <div>
        <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.25rem', textTransform: 'uppercase' }}>
          Voucher Terms &amp; Conditions / Legal Footer
        </label>
        <textarea
          rows={2}
          value={settings.customTerms !== undefined ? settings.customTerms : ''}
          onChange={e => onChangeSetting('customTerms', e.target.value)}
          placeholder="e.g. Goods once sold will not be taken back. Interest @ 18% p.a. charged after due date."
          style={{ width: '100%', padding: '0.48rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.78rem', boxSizing: 'border-box', resize: 'vertical' }}
        />
      </div>
    </div>
  );
};

/**
 * Full Live Voucher / Invoice PDF Simulator Canvas
 */
export const VoucherLivePreview = ({
  headerHtml,
  voucherSettings = DEFAULT_VOUCHER_SETTINGS,
  shopName = 'Business Entity',
  accentColor = '#3b82f6',
  fontFamily = 'monospace',
  docTitle = 'TAX INVOICE / CASH BILL'
}) => {
  const vSettings = { ...DEFAULT_VOUCHER_SETTINGS, ...voucherSettings };
  const effectiveTitle = vSettings.docTitle || docTitle || 'TAX INVOICE';
  const effectiveSubTitle = vSettings.docSubTitle || 'SALE VOUCHER';
  const effectiveWatermark = vSettings.watermarkText || effectiveTitle;
  const columns = normalizeVoucherColumns(vSettings.columns, vSettings);
  const activeCols = columns.filter(c => c.visible !== false);
  const tableFontSizePreview = vSettings.tableFontSize === 'small' ? '8.5px' : (vSettings.tableFontSize === 'large' ? '11px' : '9.5px');
  const fontStack = resolveFontStack(fontFamily);

  const sampleItems = [
    { sr: 1, item: 'NPK 10:26:26 High Grade Fertilizer', mfg: 'Mahadhan Agro Chem', hsn: '3105', batch: 'MD-8902', exp: '12/28', gst: '5%', qty: '20.00 Bags', rate: '₹ 1,470.00', disc: '₹ 0.00', taxable: '₹ 28,000.00', amount: '₹ 29,400.00' },
    { sr: 2, item: 'Chlorpyrifos 50% + Cypermethrin 5% EC', mfg: 'Syngenta India', hsn: '3808', batch: 'SY-4411', exp: '06/27', gst: '18%', qty: '5.00 Ltr', rate: '₹ 650.00', disc: '₹ 100.00', taxable: '₹ 3,150.00', amount: '₹ 3,250.00' },
    { sr: 3, item: 'Certified Hybrid Cotton Seeds', mfg: 'Rasi Seeds Pvt Ltd', hsn: '1209', batch: 'RS-2026', exp: '10/26', gst: '0%', qty: '10.00 Pkts', rate: '₹ 850.00', disc: '₹ 0.00', taxable: '₹ 8,500.00', amount: '₹ 8,500.00' }
  ];

  return (
    <div
      style={{
        background: '#ffffff',
        border: `2px solid ${accentColor}`,
        borderRadius: '8px',
        padding: '12px 14px',
        position: 'relative',
        fontSize: '10px',
        fontFamily: fontStack,
        color: '#0f172a',
        boxShadow: 'none',
        overflow: 'hidden'
      }}
    >
      {/* Background Watermark */}
      {vSettings.showWatermark !== false && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%) rotate(-18deg)',
            fontSize: '48px',
            fontWeight: 900,
            color: 'rgba(0,0,0,0.035)',
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            pointerEvents: 'none',
            zIndex: 0,
            whiteSpace: 'nowrap'
          }}
        >
          {effectiveWatermark}
        </div>
      )}

      {/* Document Header (WYSIWYG) */}
      <div style={{ position: 'relative', zIndex: 1 }}>
        {headerHtml}
      </div>

      {/* Document Title & Subtitle Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: `${accentColor}12`,
          border: `1.5px solid ${accentColor}40`,
          borderRadius: '6px',
          padding: '4px 10px',
          margin: '4px 0 6px 0',
          position: 'relative',
          zIndex: 1
        }}
      >
        <div style={{ fontWeight: 900, fontSize: '11px', color: accentColor, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {effectiveTitle}
        </div>
        {effectiveSubTitle && (
          <div style={{ fontSize: '8.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            {effectiveSubTitle}
          </div>
        )}
      </div>

      {/* Meta Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '8px', margin: '6px 0', position: 'relative', zIndex: 1 }}>
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '5px', padding: '6px 8px' }}>
          <div style={{ fontSize: '9px', fontWeight: 800, color: accentColor, textTransform: 'uppercase', marginBottom: '3px', borderBottom: '1px solid #e2e8f0', paddingBottom: '2px' }}>
            Voucher Particulars
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px', fontSize: '9.5px' }}>
            <span style={{ color: '#64748b' }}>Voucher / Bill No:</span>
            <strong style={{ color: '#0f172a' }}>VCH-2026-0842</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px', fontSize: '9.5px' }}>
            <span style={{ color: '#64748b' }}>Date:</span>
            <strong style={{ color: '#0f172a' }}>30 Oct 2026</strong>
          </div>
          {vSettings.showPlaceOfSupply !== false && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px' }}>
              <span style={{ color: '#64748b' }}>Place of Supply:</span>
              <strong style={{ color: '#0f172a' }}>{vSettings.placeOfSupply || 'Maharashtra (27)'}</strong>
            </div>
          )}
        </div>

        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '5px', padding: '6px 8px' }}>
          <div style={{ fontSize: '9px', fontWeight: 800, color: accentColor, textTransform: 'uppercase', marginBottom: '3px', borderBottom: '1px solid #e2e8f0', paddingBottom: '2px' }}>
            Billing Customer
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px', fontSize: '9.5px' }}>
            <span style={{ color: '#64748b' }}>Customer:</span>
            <strong style={{ color: '#0f172a' }}>Kisan Agro Tech Farm</strong>
          </div>
          {vSettings.showPartyPhone !== false && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px', fontSize: '9.5px' }}>
              <span style={{ color: '#64748b' }}>Mobile:</span>
              <strong style={{ color: '#0f172a' }}>+91 98220 12345</strong>
            </div>
          )}
          {vSettings.showPartyAddress !== false && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px' }}>
              <span style={{ color: '#64748b' }}>Address:</span>
              <span style={{ color: '#0f172a', fontWeight: 600 }}>Station Road, Kolhapur</span>
            </div>
          )}
        </div>
      </div>

      {/* DYNAMIC ITEMS TABLE (Live Column-Level Customizer Simulation) */}
      <div style={{ position: 'relative', zIndex: 1, margin: '6px 0' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: tableFontSizePreview }}>
          <thead>
            <tr>
              {activeCols.map(col => (
                <th
                  key={col.id}
                  style={{
                    background: `${accentColor}15`,
                    color: accentColor,
                    fontWeight: 700,
                    textAlign: col.align || 'left',
                    padding: '4px 6px',
                    border: '1px solid #cbd5e1',
                    textTransform: 'uppercase',
                    fontSize: tableFontSizePreview,
                    width: col.width !== 'auto' ? col.width : undefined
                  }}
                >
                  {col.label || col.defaultLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sampleItems.map((itm, i) => (
              <tr key={i} style={{ background: i % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                {activeCols.map(col => {
                  const align = col.align || 'left';
                  let cellContent = null;
                  if (col.id === 'sr') cellContent = <span style={{ color: '#64748b', fontWeight: 600 }}>{itm.sr}</span>;
                  else if (col.id === 'item') {
                    cellContent = (
                      <div>
                        <strong style={{ color: '#0f172a', fontSize: '1.05em' }}>{itm.item}</strong>
                        {col.showMfg && <div style={{ fontSize: '0.88em', color: '#0284c7', fontWeight: 600, marginTop: '1px' }}>Mfg: {itm.mfg}</div>}
                      </div>
                    );
                  } else if (col.id === 'mfg' || col.id === 'manufacturer') {
                    cellContent = <span style={{ color: '#0284c7', fontWeight: 600 }}>{itm.mfg || '—'}</span>;
                  } else if (col.id === 'hsn') cellContent = <span style={{ color: '#475569', fontWeight: 600 }}>{itm.hsn}</span>;
                  else if (col.id === 'batch') {
                    cellContent = (
                      <div>
                        <strong style={{ color: '#1e293b' }}>{itm.batch}</strong>
                        <div style={{ color: '#ef4444', fontSize: '0.88em', fontWeight: 600, marginTop: '1px' }}>Exp: {itm.exp}</div>
                      </div>
                    );
                  } else if (col.id === 'gst') cellContent = <span style={{ color: '#059669', fontWeight: 700 }}>{itm.gst}</span>;
                  else if (col.id === 'qty') cellContent = <strong>{itm.qty}</strong>;
                  else if (col.id === 'rate') cellContent = <span>{itm.rate}</span>;
                  else if (col.id === 'disc') cellContent = <span style={{ color: '#dc2626', fontWeight: 600 }}>{itm.disc}</span>;
                  else if (col.id === 'taxable') cellContent = <span>{itm.taxable}</span>;
                  else if (col.id === 'amount') cellContent = <strong style={{ color: '#0f172a' }}>{itm.amount}</strong>;
                  else cellContent = '—';

                  return (
                    <td key={col.id} style={{ padding: '4px 6px', border: '1px solid #e2e8f0', textAlign: align, fontSize: 'inherit', lineHeight: 1.35 }}>
                      {cellContent}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* POS Settlement Breakdown */}
      {vSettings.showSettlement !== false && (
        <div style={{ margin: '5px 0', padding: '4px 8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '4px', fontSize: '9px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <strong style={{ color: '#059669' }}>Settlement:</strong> Cash: <strong>₹11,150.00</strong> | UPI / PhonePe: <strong>₹30,000.00</strong>
          </div>
          <div>
            <span style={{ background: '#dcfce7', color: '#059669', padding: '1px 5px', borderRadius: '3px', fontWeight: 700 }}>Fully Paid ✅</span>
          </div>
        </div>
      )}

      {/* Short Narration */}
      {vSettings.showNarration !== false && (
        <div style={{ margin: '4px 0', padding: '4px 8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '4px', fontSize: '9px', color: '#475569', lineHeight: 1.4 }}>
          <strong>Short Narration:</strong> Seasonal agricultural inputs delivery via tempo MH-09-CV-4421.
        </div>
      )}

      {/* Amount in Words & Digits Banner */}
      {vSettings.showAmountWords !== false && (
        <div style={{ background: `${accentColor}12`, border: `1.5px solid ${accentColor}40`, borderRadius: '6px', padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '5px 0' }}>
          <div>
            <div style={{ fontWeight: 700, color: accentColor, fontSize: '9.5px' }}>Total Billed Amount:</div>
            <div style={{ fontSize: '8.5px', color: '#475569', fontStyle: 'italic', marginTop: '1px' }}>₹ Forty-One Thousand One Hundred Fifty Rupees Only</div>
          </div>
          <div style={{ fontSize: '15px', fontWeight: 900, color: accentColor }}>₹ 41,150.00</div>
        </div>
      )}

      {/* Custom Terms & Conditions */}
      {vSettings.customTerms && (
        <div style={{ margin: '4px 0', padding: '5px 8px', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '4px', fontSize: '8.5px', color: '#475569', lineHeight: 1.35 }}>
          <strong style={{ color: '#0f172a', textTransform: 'uppercase', fontSize: '8px' }}>Terms &amp; Conditions: </strong>
          {vSettings.customTerms}
        </div>
      )}

      {/* Footer Section */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px solid #cbd5e1', paddingTop: '6px', marginTop: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {vSettings.showPassbookQr !== false && (
            <div style={{ width: 36, height: 36, border: '1px solid #cbd5e1', borderRadius: '4px', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '7px', fontWeight: 700, color: '#64748b' }}>
              QR PASS
            </div>
          )}
          <div style={{ fontSize: '8.5px', color: '#64748b', lineHeight: 1.3, maxWidth: '180px' }}>
            <strong>Digital Customer Passbook</strong><br />
            Scan QR code for instant statement &amp; payment receipts.
          </div>
        </div>

        {vSettings.showSignatory !== false && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '8.5px', color: '#64748b', marginBottom: '18px' }}>For <strong>{shopName}</strong></div>
            <div style={{ width: '120px', borderTop: '1px solid #64748b', margin: '0 auto 3px' }} />
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#334155' }}>{vSettings.signatoryTitle || 'Authorized Signatory'}</div>
          </div>
        )}
      </div>
    </div>
  );
};



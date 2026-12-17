import React, { useMemo } from 'react';
import {
  DesignerToggleRow,
  VoucherLivePreview,
  resolveFontStack,
  resolveBgTint
} from './ReportHeaderDesignerComponents';
import {
  DOCUMENT_PROFILES,
  DOCUMENT_DEFAULTS_MAP,
  DOCUMENT_SECTIONS_META,
  normalizeDocColumns
} from '../utils/documentPdfCatalog';

/**
 * Generic Reorderable Column Editor supporting any of the 10 Document PDF types.
 */
export const DocumentColumnEditor = ({
  columns = [],
  defaultColumns = [],
  toggles = {},
  onChangeColumns,
  onResetColumns,
  accentColor = '#3b82f6',
  docLabel = 'Document'
}) => {
  const safeCols = useMemo(
    () => normalizeDocColumns(defaultColumns, columns, toggles),
    [defaultColumns, columns, toggles]
  );

  const toggleCol = (idx) => {
    const updated = safeCols.map((c, i) => (i === idx && c.canHide !== false ? { ...c, visible: !c.visible } : c));
    onChangeColumns(updated);
  };

  const updateField = (idx, field, val) => {
    const updated = safeCols.map((c, i) => (i === idx ? { ...c, [field]: val } : c));
    onChangeColumns(updated);
  };

  const moveCol = (idx, dir) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= safeCols.length) return;
    const copy = [...safeCols];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    onChangeColumns(copy);
  };

  return (
    <div style={{
      background: 'var(--bg-secondary)',
      border: '1px solid var(--border-subtle)',
      borderRadius: 12,
      padding: '1rem',
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Table Columns & Order ({docLabel})
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
            Toggle visibility, rename headers (including मराठी/हिंदी), align, or reorder columns.
          </div>
        </div>
        <button
          type="button"
          onClick={onResetColumns}
          style={{
            padding: '5px 11px',
            borderRadius: 8,
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-primary)',
            color: 'var(--text-primary)',
            fontSize: '0.74rem',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          ↺ Reset Columns
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {safeCols.map((col, idx) => {
          const isVisible = col.visible !== false;
          const isLocked = col.canHide === false;
          return (
            <div
              key={col.id}
              style={{
                display: 'grid',
                gridTemplateColumns: '28px minmax(120px, 1fr) 92px 68px',
                gap: 8,
                alignItems: 'center',
                padding: '7px 9px',
                borderRadius: 9,
                border: `1px solid ${isVisible ? `${accentColor}40` : 'var(--border-subtle)'}`,
                background: isVisible ? `${accentColor}08` : 'var(--bg-primary)',
                opacity: isVisible ? 1 : 0.65
              }}
            >
              {/* Visibility toggle */}
              <button
                type="button"
                disabled={isLocked}
                title={isLocked ? 'Core column required' : (isVisible ? 'Hide column' : 'Show column')}
                onClick={() => toggleCol(idx)}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  border: `1px solid ${isVisible ? accentColor : 'var(--border-subtle)'}`,
                  background: isVisible ? accentColor : 'transparent',
                  color: '#fff',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  cursor: isLocked ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {isLocked ? '🔒' : (isVisible ? '✓' : '')}
              </button>

              {/* Editable Column Label + hint */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <input
                  type="text"
                  value={col.label ?? col.defaultLabel ?? col.id}
                  onChange={(e) => updateField(idx, 'label', e.target.value)}
                  placeholder={col.defaultLabel || col.id}
                  style={{
                    width: '100%',
                    padding: '4px 7px',
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                    fontWeight: 700
                  }}
                />
                {col.desc && (
                  <span style={{ fontSize: '0.67rem', color: 'var(--text-tertiary)' }}>{col.desc}</span>
                )}
              </div>

              {/* Alignment Pills */}
              <div style={{ display: 'flex', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                {['left', 'center', 'right'].map(al => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => updateField(idx, 'align', al)}
                    title={`Align ${al}`}
                    style={{
                      flex: 1,
                      padding: '4px 0',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      border: 'none',
                      cursor: 'pointer',
                      background: (col.align || 'left') === al ? accentColor : 'var(--bg-secondary)',
                      color: (col.align || 'left') === al ? '#ffffff' : 'var(--text-secondary)',
                      textTransform: 'uppercase'
                    }}
                  >
                    {al[0]}
                  </button>
                ))}
              </div>

              {/* Reorder Arrows */}
              <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveCol(idx, -1)}
                  title="Move up"
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    cursor: idx === 0 ? 'not-allowed' : 'pointer',
                    opacity: idx === 0 ? 0.35 : 1,
                    fontSize: '0.75rem'
                  }}
                >↑</button>
                <button
                  type="button"
                  disabled={idx === safeCols.length - 1}
                  onClick={() => moveCol(idx, 1)}
                  title="Move down"
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    cursor: idx === safeCols.length - 1 ? 'not-allowed' : 'pointer',
                    opacity: idx === safeCols.length - 1 ? 0.35 : 1,
                    fontSize: '0.75rem'
                  }}
                >↓</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const QUICK_ACCENT_SWATCHES = ['#3b82f6', '#059669', '#0f172a', '#7c3aed', '#d97706', '#dc2626', '#0284c7'];

/**
 * Per-Document Settings Customizer (Layout, Paper, Color, Regional Headings, Toggles, Stamp & Terms)
 */
export const DocumentSettingsEditor = ({
  docKey = 'sales_invoice',
  docCfg = {},
  globalAccent = '#3b82f6',
  onChangeSetting,
  onApplyLocale,
  onUploadStamp,
  onApplyStampAll,
  onResetDoc,
  onTestPdf,
  testingPdf = false
}) => {
  const profile = DOCUMENT_PROFILES.find(p => p.key === docKey) || DOCUMENT_PROFILES[0];
  const sectionsMeta = DOCUMENT_SECTIONS_META[docKey] || [];
  const effectiveAccent = docCfg.accentColorOverride || globalAccent;

  const inputStyle = {
    width: '100%',
    padding: '7px 10px',
    borderRadius: 8,
    border: '1px solid var(--border-subtle)',
    background: 'var(--bg-primary)',
    color: 'var(--text-primary)',
    fontSize: '0.8rem',
    fontWeight: 600
  };

  const labelStyle = {
    fontSize: '0.72rem',
    fontWeight: 800,
    color: 'var(--text-secondary)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    marginBottom: 4,
    display: 'block'
  };

  const pillGroup = (options, currentVal, onSelect) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
      {options.map(opt => {
        const active = currentVal === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onSelect(opt.value)}
            style={{
              padding: '5px 9px',
              borderRadius: 7,
              fontSize: '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
              border: `1px solid ${active ? effectiveAccent : 'var(--border-subtle)'}`,
              background: active ? `${effectiveAccent}18` : 'var(--bg-primary)',
              color: active ? effectiveAccent : 'var(--text-secondary)'
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Action Strip: Selected Doc + Locale Packs + Test PDF */}
      <div style={{
        background: `linear-gradient(135deg, ${effectiveAccent}14 0%, var(--bg-secondary) 100%)`,
        border: `1px solid ${effectiveAccent}40`,
        borderRadius: 12,
        padding: '0.85rem 1rem',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '1.15rem' }}>{profile.icon}</span>
            <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {profile.label}
            </span>
            <span style={{
              fontSize: '0.67rem',
              fontWeight: 800,
              padding: '2px 7px',
              borderRadius: 99,
              background: `${effectiveAccent}20`,
              color: effectiveAccent,
              textTransform: 'uppercase'
            }}>
              {profile.group}
            </span>
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: 2 }}>
            Customize header visibility, paper format, columns, stamps & regional language for this PDF only.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {/* Regional Title Packs */}
          <div style={{ display: 'flex', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)' }}>
            {[
              { code: 'EN', label: 'EN' },
              { code: 'MR', label: 'मराठी' },
              { code: 'HI', label: 'हिंदी' }
            ].map(lang => (
              <button
                key={lang.code}
                type="button"
                title={`Apply ${lang.label} title & signatory headings to this document`}
                onClick={() => onApplyLocale && onApplyLocale(docKey, lang.code)}
                style={{
                  padding: '5px 8px',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-primary)',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {lang.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onResetDoc && onResetDoc(docKey)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-primary)',
              color: 'var(--text-secondary)',
              fontSize: '0.73rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            ↺ Reset Doc
          </button>

          {onTestPdf && (
            <button
              type="button"
              disabled={testingPdf}
              onClick={() => onTestPdf(docKey)}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: 'none',
                background: effectiveAccent,
                color: '#ffffff',
                fontSize: '0.74rem',
                fontWeight: 800,
                cursor: testingPdf ? 'wait' : 'pointer',
                opacity: testingPdf ? 0.7 : 1
              }}
            >
              {testingPdf ? '⏳ Rendering...' : '🖨️ Download Test PDF'}
            </button>
          )}
        </div>
      </div>

      {/* Card 1: Header Mode, Licences, Paper & Font & Per-Doc Accent */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 12,
        padding: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: 12
      }}>
        <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>
          1. Header Inheritance, Page Format & Accent Color
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <span style={labelStyle}>Shop Header Display on This Document</span>
            {pillGroup([
              { value: 'global', label: 'Use Global Header' },
              { value: 'compact', label: 'Compact Strip' },
              { value: 'minimal', label: 'Text-Only' },
              { value: 'hidden', label: 'Hide (Pre-Printed)' }
            ], docCfg.headerMode || 'global', (v) => onChangeSetting('headerMode', v))}
          </div>

          <div>
            <span style={labelStyle}>Statutory Licences Row Override</span>
            {pillGroup([
              { value: 'inherit', label: 'Inherit Global' },
              { value: 'show', label: 'Always Show' },
              { value: 'hide', label: 'Hide' }
            ], docCfg.showLicencesOverride || 'inherit', (v) => onChangeSetting('showLicencesOverride', v))}
          </div>

          <div>
            <span style={labelStyle}>Paper Size & Orientation</span>
            {pillGroup([
              { value: 'A5', label: 'A5 Bill (Half A4)' },
              { value: 'A4_portrait', label: 'A4 Portrait' },
              { value: 'A4_landscape', label: 'A4 Landscape' },
              ...(['sales_invoice', 'receipt', 'credit_note'].includes(docKey) ? [{ value: '80mm', label: '80mm Thermal' }] : [])
            ], docCfg.paperSize || 'A4_portrait', (v) => onChangeSetting('paperSize', v))}
          </div>

          <div>
            <span style={labelStyle}>Margins & Table Font Size</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {pillGroup([
                { value: 'compact', label: 'Compact Margins' },
                { value: 'standard', label: 'Standard' },
                { value: 'wide', label: 'Wide (14mm)' }
              ], docCfg.marginPreset || 'standard', (v) => onChangeSetting('marginPreset', v))}
              {pillGroup([
                { value: 'small', label: 'Small Text' },
                { value: 'medium', label: 'Medium Text' },
                { value: 'large', label: 'Large Text' }
              ], docCfg.tableFontSize || 'medium', (v) => onChangeSetting('tableFontSize', v))}
            </div>
          </div>
        </div>

        {/* Per-Doc Accent Color Override */}
        <div style={{ paddingTop: 6, borderTop: '1px dashed var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Per-Document Accent Color Override
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
              Leave as Global ({globalAccent}) or pick a dedicated color (e.g., Green for Receipts, Rose for Credit Notes).
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onChangeSetting('accentColorOverride', '')}
              style={{
                padding: '4px 9px',
                borderRadius: 6,
                border: `1px solid ${!docCfg.accentColorOverride ? globalAccent : 'var(--border-subtle)'}`,
                background: !docCfg.accentColorOverride ? `${globalAccent}18` : 'var(--bg-primary)',
                color: !docCfg.accentColorOverride ? globalAccent : 'var(--text-secondary)',
                fontSize: '0.71rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Global
            </button>
            {QUICK_ACCENT_SWATCHES.map(hex => (
              <button
                key={hex}
                type="button"
                onClick={() => onChangeSetting('accentColorOverride', hex)}
                title={hex}
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  background: hex,
                  border: docCfg.accentColorOverride === hex ? '2px solid var(--text-primary)' : '1px solid rgba(255,255,255,0.4)',
                  cursor: 'pointer'
                }}
              />
            ))}
            <input
              type="color"
              value={docCfg.accentColorOverride || globalAccent}
              onChange={(e) => onChangeSetting('accentColorOverride', e.target.value)}
              style={{ width: 28, height: 24, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}
            />
          </div>
        </div>
      </div>

      {/* Card 2: Titles & Watermark */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 12,
        padding: '1rem',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: 12
      }}>
        <div>
          <label style={labelStyle}>Document Title Heading</label>
          <input
            type="text"
            value={docCfg.docTitle || ''}
            onChange={(e) => onChangeSetting('docTitle', e.target.value)}
            placeholder={DOCUMENT_DEFAULTS_MAP[docKey]?.docTitle || profile.label.toUpperCase()}
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelStyle}>Right-Side Subtitle / Badge</label>
          <input
            type="text"
            value={docCfg.docSubTitle ?? ''}
            onChange={(e) => onChangeSetting('docSubTitle', e.target.value)}
            placeholder="e.g., ORIGINAL FOR RECIPIENT"
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelStyle}>Background Watermark</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={docCfg.showWatermark !== false}
              onChange={(e) => onChangeSetting('showWatermark', e.target.checked)}
              style={{ width: 16, height: 16, cursor: 'pointer' }}
            />
            <input
              type="text"
              disabled={docCfg.showWatermark === false}
              value={docCfg.watermarkText || ''}
              onChange={(e) => onChangeSetting('watermarkText', e.target.value)}
              placeholder="Auto (uses title) or custom text"
              style={{ ...inputStyle, opacity: docCfg.showWatermark === false ? 0.5 : 1 }}
            />
          </div>
        </div>
        {(docKey === 'sales_invoice' || docKey === 'credit_note') && (
          <div>
            <label style={labelStyle}>Place of Supply</label>
            <input
              type="text"
              value={docCfg.placeOfSupply || ''}
              onChange={(e) => onChangeSetting('placeOfSupply', e.target.value)}
              placeholder="Maharashtra (27)"
              style={inputStyle}
            />
          </div>
        )}
      </div>

      {/* Card 3: Per-Document Feature Toggles */}
      {sectionsMeta.length > 0 && (
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 12,
          padding: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }}>
          <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
            2. Document Sections & Fields Visibility
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 8 }}>
            {sectionsMeta.map(sec => (
              <DesignerToggleRow
                key={sec.key}
                label={sec.label}
                hint={sec.desc}
                checked={docCfg[sec.key] !== false}
                onChange={(val) => onChangeSetting(sec.key, val)}
                accent={effectiveAccent}
              />
            ))}
          </div>

          {docCfg.showBankDetails && (docKey === 'sales_invoice' || docKey === 'purchase') && (
            <div style={{ marginTop: 8 }}>
              <label style={labelStyle}>Bank Account & IFSC Box Content</label>
              <textarea
                rows={2}
                value={docCfg.bankDetailsText || ''}
                onChange={(e) => onChangeSetting('bankDetailsText', e.target.value)}
                placeholder="Bank: State Bank of India | A/C No: 30451234567 | IFSC: SBIN0000456 | Branch: Main Market"
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </div>
          )}
        </div>
      )}

      {/* Card 4: Signatory, Digital Stamp Image & Custom Terms */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 12,
        padding: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: 10
      }}>
        <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>
          3. Signatory, Digital Stamp / Signature & Terms
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, alignItems: 'start' }}>
          <div>
            <label style={labelStyle}>Signatory Designation Label</label>
            <input
              type="text"
              value={docCfg.signatoryTitle || ''}
              onChange={(e) => onChangeSetting('signatoryTitle', e.target.value)}
              placeholder="Authorized Signatory"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Digital Signature / Stamp Image (PNG)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <label style={{
                padding: '6px 11px',
                borderRadius: 8,
                border: `1px solid ${effectiveAccent}`,
                background: `${effectiveAccent}15`,
                color: effectiveAccent,
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}>
                🖋️ {docCfg.signatureStampUrl ? 'Change Stamp' : 'Upload Stamp PNG'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => onUploadStamp && onUploadStamp(e, docKey)}
                  style={{ display: 'none' }}
                />
              </label>

              {docCfg.signatureStampUrl && (
                <>
                  <img
                    src={docCfg.signatureStampUrl}
                    alt="Digital stamp"
                    style={{ height: 32, maxWidth: 90, objectFit: 'contain', border: '1px solid var(--border-subtle)', borderRadius: 6, background: '#fff', padding: 2 }}
                  />
                  {onApplyStampAll && (
                    <button
                      type="button"
                      onClick={() => onApplyStampAll(docCfg.signatureStampUrl)}
                      style={{
                        padding: '5px 8px',
                        borderRadius: 6,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Apply to All Docs
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onChangeSetting('signatureStampUrl', '')}
                    style={{
                      padding: '5px 8px',
                      borderRadius: 6,
                      border: '1px solid rgba(239,68,68,0.3)',
                      background: 'rgba(239,68,68,0.1)',
                      color: '#ef4444',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    ✕
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div>
          <label style={labelStyle}>Custom Document Terms & Declarations</label>
          <textarea
            rows={2}
            value={docCfg.customTerms || ''}
            onChange={(e) => onChangeSetting('customTerms', e.target.value)}
            placeholder="Custom terms, jurisdiction, or declaration shown at the bottom of this PDF..."
            style={{ ...inputStyle, resize: 'vertical' }}
          />
        </div>
      </div>
    </div>
  );
};

/**
 * Sample rows & interactive Live Preview for ANY of the 10 Document PDFs
 */
export const DocumentLivePreview = ({
  docKey = 'sales_invoice',
  docCfg = {},
  headerHtml = '',
  shopProfile = {},
  cfg = {}
}) => {
  const globalAccent = cfg.accentColor || '#3b82f6';
  const accent = docCfg.accentColorOverride || globalAccent;
  const fontFamily = resolveFontStack(cfg.fontFamily || 'serif');
  const bgTint = resolveBgTint(cfg.bgTint || 'none', accent);
  const shopName = cfg.headerTitle || shopProfile.shopName || 'Agro Traders & Co.';
  const visibleCols = useMemo(
    () => (Array.isArray(docCfg.columns) ? docCfg.columns : []).filter(c => c.visible !== false),
    [docCfg.columns]
  );

  // Header display mode simulation inside preview (always JSX matching renderedHeaderCanvas)
  const renderedHeader = useMemo(() => {
    const mode = docCfg.headerMode || 'global';
    if (mode === 'hidden') {
      return (
        <div style={{
          border: '1.5px dashed #94a3b8', background: '#f8fafc', color: '#64748b',
          borderRadius: 6, padding: '10px 12px', textAlign: 'center', fontSize: 10, fontWeight: 700, marginBottom: 8
        }}>
          PRE-PRINTED LETTERHEAD SPACE (Header Hidden on This Document)
        </div>
      );
    }
    if (mode === 'minimal') {
      return (
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          borderBottom: `2px solid ${accent}`, paddingBottom: 6, marginBottom: 8
        }}>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', textTransform: 'uppercase' }}>{shopName}</div>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#475569' }}>{cfg.headerPhone || shopProfile.shopPhone || ''}</div>
        </div>
      );
    }
    if (mode === 'compact') {
      const shortDoc = DOCUMENT_PROFILES.find(p => p.key === docKey)?.shortLabel || 'DOCUMENT';
      const gstText = cfg.headerGstin || shopProfile.shopGstin;
      return (
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          borderBottom: `2px solid ${accent}`, paddingBottom: 6, marginBottom: 8
        }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#0f172a', textTransform: 'uppercase' }}>{shopName}</div>
            <div style={{ fontSize: 9, color: '#64748b' }}>
              {cfg.headerAddress || shopProfile.shopAddress || 'Main Market Yard'}
              {gstText ? ` | GSTIN: ${gstText}` : ''}
            </div>
          </div>
          <div style={{
            background: accent, color: '#fff', padding: '3px 9px', borderRadius: 5,
            fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase'
          }}>
            {docCfg.docTitle || shortDoc}
          </div>
        </div>
      );
    }
    return headerHtml;
  }, [docCfg.headerMode, docCfg.docTitle, docKey, accent, shopName, cfg.headerPhone, cfg.headerAddress, cfg.headerGstin, shopProfile.shopPhone, shopProfile.shopAddress, shopProfile.shopGstin, headerHtml]);

  // For sales_invoice / credit_note / purchase, reuse the high-fidelity VoucherLivePreview when not thermal/receipt
  if (docKey === 'sales_invoice' || docKey === 'credit_note' || docKey === 'purchase') {
    const defaultTitles = {
      sales_invoice: 'TAX INVOICE / CASH BILL',
      credit_note: 'CREDIT NOTE (SALE RETURN)',
      purchase: 'PURCHASE / PAYMENT ADVICE'
    };
    const previewThermalWrap = docCfg.paperSize === '80mm';
    return (
      <div style={{
        maxWidth: previewThermalWrap ? 340 : '100%',
        margin: previewThermalWrap ? '0 auto' : 0,
        transition: 'max-width 0.2s ease'
      }}>
        <VoucherLivePreview
          headerHtml={renderedHeader}
          voucherSettings={{
            ...docCfg,
            columns: visibleCols.length ? docCfg.columns : (DOCUMENT_DEFAULTS_MAP[docKey]?.columns || [])
          }}
          shopName={shopName}
          accentColor={accent}
          fontFamily={cfg.fontFamily || 'serif'}
          docTitle={docCfg.docTitle || defaultTitles[docKey]}
        />
        {docCfg.showBankDetails && docCfg.bankDetailsText && (
          <div style={{
            marginTop: 6, padding: '6px 10px', borderRadius: 6,
            background: '#f8fafc', border: '1px solid #cbd5e1',
            fontSize: '0.68rem', color: '#0f172a'
          }}>
            <strong>Bank Details:</strong> {docCfg.bankDetailsText}
          </div>
        )}
        {docCfg.signatureStampUrl && docCfg.showSignatory !== false && (
          <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, fontSize: '0.68rem', color: '#475569' }}>
            <span>Active Stamp Overlay:</span>
            <img src={docCfg.signatureStampUrl} alt="Stamp preview" style={{ height: 26, objectFit: 'contain', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 4, padding: 2 }} />
          </div>
        )}
      </div>
    );
  }

  // Generic Rich Document Preview for Receipt / Party Ledger / Item Ledger / Day-Wise Sales / Govt Register / Transit Slip / Analytics
  const profile = DOCUMENT_PROFILES.find(p => p.key === docKey) || DOCUMENT_PROFILES[0];
  const docTitle = docCfg.docTitle || DOCUMENT_DEFAULTS_MAP[docKey]?.docTitle || profile.label.toUpperCase();
  const docSub = docCfg.docSubTitle !== undefined ? docCfg.docSubTitle : (DOCUMENT_DEFAULTS_MAP[docKey]?.docSubTitle || '');
  const densityFontPx = docCfg.tableFontSize === 'small' ? '9.5px' : (docCfg.tableFontSize === 'large' ? '12px' : '10.5px');
  const marginPad = docCfg.marginPreset === 'compact' ? '10px' : (docCfg.marginPreset === 'wide' ? '18px' : '14px');

  const SAMPLE_CELLS = {
    receipt: [
      { particulars: 'Cash Received (Agst SALEF-05970)', prev_due: '₹12,500', received: '₹5,000', closing_bal: '₹7,500' },
      { particulars: 'UPI Transfer #528419 (Part Payment)', prev_due: '₹7,500', received: '₹2,500', closing_bal: '₹5,000' }
    ],
    party_ledger: [
      { date: '01 Dec 26', vchNo: 'SALEF-05912', type: 'Sales', debit: '₹14,200.00', credit: '—', balance: '₹14,200.00 Dr' },
      { date: '10 Dec 26', vchNo: 'RCPTF-02104', type: 'Receipt', debit: '—', credit: '₹8,000.00', balance: '₹6,200.00 Dr' }
    ],
    item_ledger: [
      { date: '01 Apr 26', particulars: 'Opening Stock', station: '—', mobile: '—', inward: '—', outward: '—', balance: '128 Bag' },
      { date: '15 Dec 26', particulars: 'Prakash Machewar (SALEF-05970)', station: 'Mahadula', mobile: '7020954451', inward: '—', outward: '-4', balance: '124 Bag' }
    ],
    daywise_sales: [
      { sr: '1', date: '14 Dec 2026', day: 'Mon', amount: '₹48,920.00', bills: '22', avg: '₹2,223.64' },
      { sr: '2', date: '15 Dec 2026', day: 'Tue', amount: '₹61,450.00', bills: '28', avg: '₹2,194.64' }
    ],
    govt_register: [
      { sr: '1', item: 'Roundup Herbicide 1L', mfg: 'Bayer', opening: '45', purchase: '20', sale: '18', closing: '47' },
      { sr: '2', item: 'IFFCO DAP 50KG', mfg: 'IFFCO', opening: '128', purchase: '50', sale: '42', closing: '136' }
    ],
    transit_slip: [
      { stop: '#1', party: 'Ramesh Deshmukh', items: 'DAP 50KG × 4, Confidor 100ml × 2', address: '📍 Hingna Road', mobile: '📞 9823012345', qty: '6 Units', payment: 'COD ₹6,200' },
      { stop: '#2', party: 'Ganesh Agro Kendra', items: 'Egnitus 250g × 5', address: '📍 Kalmeshwar', mobile: '📞 9765098765', qty: '5 Units', payment: 'CREDIT' }
    ],
    analytics_report: [
      { sr: '1', item: 'Roundup 1L', mfg: 'Bayer', unit: 'BTL', opening: '40', inward: '+20', outward: '-18', balance: '42', status: '✅ HEALTHY' },
      { sr: '2', item: 'Coragen 60ML', mfg: 'FMC', unit: 'PCS', opening: '12', inward: '—', outward: '-9', balance: '3', status: '⚠️ LOW' }
    ]
  };

  const sampleRows = SAMPLE_CELLS[docKey] || [];

  return (
    <div style={{
      background: bgTint || '#ffffff',
      border: `2px solid ${accent}`,
      borderRadius: 10,
      padding: marginPad,
      fontFamily,
      color: '#0f172a',
      position: 'relative',
      overflow: 'hidden',
      boxShadow: '0 8px 24px rgba(15,23,42,0.1)'
    }}>
      {docCfg.showWatermark && (
        <div style={{
          position: 'absolute', top: '48%', left: '50%', transform: 'translate(-50%, -50%) rotate(-18deg)',
          fontSize: 34, fontWeight: 900, color: `${accent}0e`, pointerEvents: 'none', whiteSpace: 'nowrap', textTransform: 'uppercase'
        }}>
          {docCfg.watermarkText || docTitle}
        </div>
      )}

      {/* Header */}
      <div style={{ marginBottom: 8 }}>{renderedHeader}</div>

      {/* Title Strip */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        background: `${accent}14`, border: `1px solid ${accent}40`, borderRadius: 6,
        padding: '5px 10px', marginBottom: 8
      }}>
        <div style={{ fontWeight: 900, fontSize: 11.5, color: accent }}>{docTitle}</div>
        {docSub && <div style={{ fontSize: 9, fontWeight: 700, color: '#64748b' }}>{docSub}</div>}
      </div>

      {/* Optional KPI summary bar */}
      {docCfg.showSummaryCards !== false && ['party_ledger', 'item_ledger', 'daywise_sales', 'analytics_report'].includes(docKey) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 8 }}>
          {['Opening / Scope', 'Total In / Dr', 'Total Out / Cr', 'Net Closing'].map((k, idx) => (
            <div key={k} style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderLeft: `3px solid ${accent}`, borderRadius: 6, padding: '4px 6px', textAlign: 'center' }}>
              <div style={{ fontSize: 7.5, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>{k}</div>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#0f172a', marginTop: 1 }}>{['128', '₹48,920', '₹18,200', idx === 3 ? '₹30,720' : '—'][idx]}</div>
            </div>
          ))}
        </div>
      )}

      {/* Columns & Sample Rows Table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: densityFontPx, marginBottom: 8 }}>
        <thead>
          <tr>
            {visibleCols.map(c => (
              <th key={c.id} style={{
                background: '#0f172a', color: '#ffffff', padding: '5px 6px',
                fontSize: '0.88em', textAlign: c.align || 'left', border: '1px solid #0f172a'
              }}>
                {c.label || c.defaultLabel || c.id}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sampleRows.map((row, rIdx) => (
            <tr key={rIdx} style={{ background: rIdx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
              {visibleCols.map(c => (
                <td key={c.id} style={{
                  padding: '5px 6px', border: '1px solid #e2e8f0', textAlign: c.align || 'left', color: '#0f172a'
                }}>
                  {row[c.id] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Terms */}
      {docCfg.customTerms && (
        <div style={{
          padding: '5px 8px', background: '#f8fafc', border: '1px dashed #cbd5e1',
          borderRadius: 5, fontSize: 9, color: '#475569', marginBottom: 8
        }}>
          <strong style={{ color: '#0f172a' }}>Terms:</strong> {docCfg.customTerms}
        </div>
      )}

      {/* Signatory & Footer Preview */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 6, borderTop: '1px dashed #cbd5e1' }}>
        <div style={{ fontSize: 8.5, color: '#64748b' }}>
          {docCfg.showFooter !== false ? 'Generated via BusySync ERP Suite' : ''}
          {docCfg.showPageNumbers !== false ? '  •  Page 1 of 1' : ''}
        </div>

        {docCfg.showSignatory !== false && (
          <div style={{ textAlign: 'center' }}>
            {docCfg.signatureStampUrl ? (
              <img src={docCfg.signatureStampUrl} alt="Stamp" style={{ height: 24, objectFit: 'contain', display: 'block', margin: '0 auto 2px' }} />
            ) : (
              <div style={{ height: 14 }} />
            )}
            <div style={{ width: 105, borderTop: '1px solid #64748b', margin: '0 auto 2px' }} />
            <div style={{ fontSize: 8.5, fontWeight: 700, color: '#334155' }}>
              {docCfg.signatoryTitle || 'Authorized Signatory'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

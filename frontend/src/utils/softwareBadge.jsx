import React from 'react';

/**
 * Returns complete visual and metadata configuration for a company's software platform.
 * Single-letter badge:
 * - BUSY ERP -> 'B' (Emerald Green #10b981)
 * - TALLY PRIME -> 'T' (Amber / Gold #f59e0b)
 * - ADV / PFA 9.1 -> 'A' (Violet / Purple #8b5cf6)
 */
export const getSoftwareMeta = (company) => {
  if (!company) {
    return {
      key: 'BUSY',
      letter: 'B',
      name: 'BUSY ERP',
      shortLabel: 'BUSY',
      color: '#10b981',
      bg: 'rgba(16, 185, 129, 0.16)',
      border: 'rgba(16, 185, 129, 0.40)',
      badgeGlow: '0 0 8px rgba(16, 185, 129, 0.30)',
      dotColor: '#10b981',
      iconBg: 'rgba(16, 185, 129, 0.16)',
      borderColor: 'rgba(16, 185, 129, 0.35)',
      description: 'Busy Accounting & Inventory',
      syncGradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
      syncShadow: '0 2px 10px rgba(16, 185, 129, 0.45)',
      syncHoverShadow: '0 0 16px rgba(16, 185, 129, 0.65)',
      syncTitle: 'Busy ERP'
    };
  }

  const s = String(company.software || company.softwareLetter || '').toUpperCase().trim();
  const code = String(company.companyCode || '').toUpperCase().trim();

  if (s === 'T' || s === 'TALLY' || s === 'TALLYPRIME' || code.startsWith('TALLY_') || code.startsWith('TALLY')) {
    return {
      key: 'TALLY',
      letter: 'T',
      name: 'TALLY PRIME',
      shortLabel: 'TALLY',
      color: '#f59e0b',
      bg: 'rgba(245, 158, 11, 0.16)',
      border: 'rgba(245, 158, 11, 0.45)',
      badgeGlow: '0 0 8px rgba(245, 158, 11, 0.30)',
      dotColor: '#f59e0b',
      iconBg: 'rgba(245, 158, 11, 0.18)',
      borderColor: 'rgba(245, 158, 11, 0.40)',
      description: 'TallyPrime XML Live Connector',
      syncGradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
      syncShadow: '0 2px 10px rgba(245, 158, 11, 0.45)',
      syncHoverShadow: '0 0 16px rgba(245, 158, 11, 0.65)',
      syncTitle: 'TallyPrime'
    };
  }

  if (s === 'A' || s === 'ADV' || s === 'ADVPACK' || s === 'PFA' || s === 'PFA91' || code.startsWith('PFA_') || code.startsWith('ADV_')) {
    return {
      key: 'ADV',
      letter: 'A',
      name: 'ADV / PFA 9.1',
      shortLabel: 'ADV',
      color: '#8b5cf6',
      bg: 'rgba(139, 92, 246, 0.16)',
      border: 'rgba(139, 92, 246, 0.45)',
      badgeGlow: '0 0 8px rgba(139, 92, 246, 0.30)',
      dotColor: '#8b5cf6',
      iconBg: 'rgba(139, 92, 246, 0.18)',
      borderColor: 'rgba(139, 92, 246, 0.40)',
      description: 'AdvPACK / PFA 9.1 Multi-Firm',
      syncGradient: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
      syncShadow: '0 2px 10px rgba(139, 92, 246, 0.45)',
      syncHoverShadow: '0 0 16px rgba(139, 92, 246, 0.65)',
      syncTitle: 'AdvPACK / PFA 9.1'
    };
  }

  if (s === 'V' || s === 'VYAPAR' || code.startsWith('VYAPAR_') || code.startsWith('VYAPAR')) {
    return {
      key: 'VYAPAR',
      letter: 'V',
      name: 'Vyapar Accounting',
      shortLabel: 'VYAPAR',
      color: '#06b6d4',
      bg: 'rgba(6, 182, 212, 0.16)',
      border: 'rgba(6, 182, 212, 0.45)',
      badgeGlow: '0 0 8px rgba(6, 182, 212, 0.30)',
      dotColor: '#06b6d4',
      iconBg: 'rgba(6, 182, 212, 0.18)',
      borderColor: 'rgba(6, 182, 212, 0.40)',
      description: 'Vyapar SQLite & Backup Connector',
      syncGradient: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
      syncShadow: '0 2px 10px rgba(6, 182, 212, 0.45)',
      syncHoverShadow: '0 0 16px rgba(6, 182, 212, 0.65)',
      syncTitle: 'Vyapar Accounting'
    };
  }

  if (s === 'M' || s === 'MARG' || s === 'MARGERP' || code.startsWith('MARG_') || code.startsWith('MARG')) {
    return {
      key: 'MARG',
      letter: 'M',
      name: 'Marg ERP 9+',
      shortLabel: 'MARG',
      color: '#f43f5e',
      bg: 'rgba(244, 63, 94, 0.16)',
      border: 'rgba(244, 63, 94, 0.45)',
      badgeGlow: '0 0 8px rgba(244, 63, 94, 0.30)',
      dotColor: '#f43f5e',
      iconBg: 'rgba(244, 63, 94, 0.18)',
      borderColor: 'rgba(244, 63, 94, 0.40)',
      description: 'Marg ERP FoxPro & Data Connector',
      syncGradient: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
      syncShadow: '0 2px 10px rgba(244, 63, 94, 0.45)',
      syncHoverShadow: '0 0 16px rgba(244, 63, 94, 0.65)',
      syncTitle: 'Marg ERP 9+'
    };
  }

  if (s === 'MB' || s === 'MYBILLBOOK' || s === 'FLOBIZ' || code.startsWith('MBB_') || code.startsWith('MYBILLBOOK')) {
    return {
      key: 'MYBILLBOOK',
      letter: 'MB',
      name: 'myBillBook (FloBiz)',
      shortLabel: 'myBillBook',
      color: '#6366f1',
      bg: 'rgba(99, 102, 241, 0.16)',
      border: 'rgba(99, 102, 241, 0.45)',
      badgeGlow: '0 0 8px rgba(99, 102, 241, 0.30)',
      dotColor: '#6366f1',
      iconBg: 'rgba(99, 102, 241, 0.18)',
      borderColor: 'rgba(99, 102, 241, 0.40)',
      description: 'myBillBook Desktop & Backup Connector',
      syncGradient: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
      syncShadow: '0 2px 10px rgba(99, 102, 241, 0.45)',
      syncHoverShadow: '0 0 16px rgba(99, 102, 241, 0.65)',
      syncTitle: 'myBillBook'
    };
  }

  if (s === 'U' || s === 'UNIV' || s === 'UNIVERSAL' || s === 'ZOHO' || code.startsWith('UNIV_') || code.startsWith('ZOHO_')) {
    return {
      key: 'UNIVERSAL',
      letter: 'U',
      name: 'Universal / Cloud ERP',
      shortLabel: 'Universal',
      color: '#0284c7',
      bg: 'rgba(2, 132, 199, 0.16)',
      border: 'rgba(2, 132, 199, 0.45)',
      badgeGlow: '0 0 8px rgba(2, 132, 199, 0.30)',
      dotColor: '#0284c7',
      iconBg: 'rgba(2, 132, 199, 0.18)',
      borderColor: 'rgba(2, 132, 199, 0.40)',
      description: 'Universal Excel, CSV & REST Webhook Sync',
      syncGradient: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
      syncShadow: '0 2px 10px rgba(2, 132, 199, 0.45)',
      syncHoverShadow: '0 0 16px rgba(2, 132, 199, 0.65)',
      syncTitle: 'Universal Sync'
    };
  }

  return {
    key: 'BUSY',
    letter: 'B',
    name: 'BUSY ERP',
    shortLabel: 'BUSY',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(16, 185, 129, 0.40)',
    badgeGlow: '0 0 8px rgba(16, 185, 129, 0.30)',
    dotColor: '#10b981',
    iconBg: 'rgba(16, 185, 129, 0.16)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
    description: 'Busy Accounting & Inventory',
    syncGradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    syncShadow: '0 2px 10px rgba(16, 185, 129, 0.45)',
    syncHoverShadow: '0 0 16px rgba(16, 185, 129, 0.65)',
    syncTitle: 'Busy ERP'
  };
};

/**
 * Compact, single-letter badge component displaying ONLY:
 * - 'B' for BUSY ERP (Emerald Green #10b981)
 * - 'T' for TALLY PRIME (Amber / Gold #f59e0b)
 * - 'A' for ADV / PFA 9.1 (Violet / Purple #8b5cf6)
 */
export const SoftwareBadge = ({
  company,
  style = {}
}) => {
  const meta = getSoftwareMeta(company);

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: '20px',
        height: '20px',
        padding: '0 5px',
        borderRadius: '4px',
        fontSize: '0.74rem',
        fontWeight: 900,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        letterSpacing: '0.02em',
        background: meta.bg,
        color: meta.color,
        border: `1.5px solid ${meta.border}`,
        boxShadow: meta.badgeGlow,
        userSelect: 'none',
        lineHeight: 1,
        flexShrink: 0,
        ...style
      }}
      title={`${meta.name} [${meta.letter}] (${meta.description})`}
    >
      {meta.letter}
    </span>
  );
};

/**
 * Company avatar box colored according to the company's software platform,
 * displaying the bold single letter: B, T, or A.
 */
export const SoftwareAvatar = ({
  company,
  isActive = false,
  size = 40,
  style = {}
}) => {
  const meta = getSoftwareMeta(company);

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '0.65rem',
        background: meta.iconBg,
        border: `1.5px solid ${isActive ? meta.color : meta.borderColor}`,
        boxShadow: isActive ? meta.badgeGlow : 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: meta.color,
        fontWeight: 900,
        fontSize: `${Math.round(size * 0.44)}px`,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        flexShrink: 0,
        position: 'relative',
        transition: 'all 0.2s ease',
        ...style
      }}
      title={`${company?.name || company?.companyCode || 'Company'} — ${meta.name} [${meta.letter}]`}
    >
      {meta.letter}
      {isActive && (
        <span
          style={{
            position: 'absolute',
            top: '-2px',
            right: '-2px',
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: meta.color,
            boxShadow: `0 0 6px ${meta.color}`,
            border: '1.5px solid var(--bg-primary, #0f172a)'
          }}
        />
      )}
    </div>
  );
};

/**
 * Text formatter for standard HTML `<option>` tags where JSX elements cannot be rendered.
 * Placed AT LAST, NOT FIRST:
 * Format: `Company Name [COMP0001] [B]`
 * Format: `Tally Company Name [TALLY_100000] [T]`
 * Format: `PFA Company Name [PFA_26001] [A]`
 */
export const formatCompanyOptionLabel = (company, fallbackName = '') => {
  if (!company) return fallbackName || 'Select Company';
  const meta = getSoftwareMeta(company);
  const name = company.name || fallbackName || company.companyCode || 'Company';
  const code = company.companyCode ? ` [${company.companyCode}]` : '';
  // AT LAST NOT FIRST:
  return `${name}${code} [${meta.letter}]`;
};

export default SoftwareBadge;

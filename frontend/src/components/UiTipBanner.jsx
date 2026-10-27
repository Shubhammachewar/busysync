/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React from 'react';
import { Sparkles, Lightbulb, Info } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

const UiTipBanner = ({
  tipKey,
  fallback = '',
  icon: CustomIcon,
  badge = 'PRO TIP',
  style = {},
  variant = 'glass', // 'glass' | 'subtle' | 'borderless'
  className = ''
}) => {
  const { getTip, language } = useLanguage();

  const tipText = getTip(tipKey, fallback);
  if (!tipText) return null;

  const IconComponent = CustomIcon || Sparkles;

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.75rem',
        padding: '0.85rem 1.1rem',
        borderRadius: '0.75rem',
        background: variant === 'glass' ? 'rgba(99, 102, 241, 0.07)' : 'var(--glass-bg-subtle)',
        border: '1px solid rgba(99, 102, 241, 0.2)',
        fontSize: '0.83rem',
        lineHeight: 1.5,
        color: 'var(--text-secondary)',
        margin: '0.65rem 0',
        transition: 'all 0.2s ease',
        ...style
      }}
    >
      <div style={{
        padding: '0.3rem',
        borderRadius: '8px',
        background: 'rgba(99, 102, 241, 0.15)',
        color: '#6366f1',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        marginTop: '0.1rem'
      }}>
        <IconComponent size={15} />
      </div>

      <div style={{ flex: 1 }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          marginBottom: '0.2rem',
          fontWeight: 700,
          fontSize: '0.74rem',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color: '#6366f1'
        }}>
          <span>{badge}</span>
        </div>
        <div style={{ color: 'var(--text-primary)', fontWeight: 500, fontSize: '0.82rem' }}>
          {tipText}
        </div>
      </div>
    </div>
  );
};

export default UiTipBanner;

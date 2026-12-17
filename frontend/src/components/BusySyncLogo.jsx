import React from 'react';

/**
 * BusySync Brand Identity Vector Lockup
 * Variants: 'primary' (with tagline), 'horizontal' (header/sidebar), 'icon' (square mark)
 */
const BusySyncLogo = ({
  variant = 'horizontal',
  theme = 'auto', // 'auto' | 'light' | 'dark'
  height = 32,
  showTagline = false
}) => {
  const isDark = theme === 'dark';
  const busyColor = isDark ? '#FFFFFF' : 'var(--text-primary, #142B4A)';
  const syncColor = isDark ? '#20C5D8' : '#2878F0';
  const taglineColor = isDark ? '#CBD5E1' : 'var(--text-secondary, #475569)';

  const iconMark = (
    <svg
      width={height}
      height={height}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect width="40" height="40" rx="9" fill="#142B4A" />
      <path
        d="M12.5 16.5C14.2 12.6 18.4 10.5 22.6 11.4C25.4 12 27.7 13.9 28.8 16.4"
        stroke="#2878F0"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path d="M29.5 11.8L29.2 16.8L24.3 15.8" stroke="#2878F0" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M27.5 23.5C25.8 27.4 21.6 29.5 17.4 28.6C14.6 28 12.3 26.1 11.2 23.6"
        stroke="#20C5D8"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path d="M10.5 28.2L10.8 23.2L15.7 24.2" stroke="#20C5D8" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="20" r="2.6" fill="#FFFFFF" />
    </svg>
  );

  if (variant === 'icon') {
    return iconMark;
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', userSelect: 'none' }}>
      {iconMark}
      <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
        <span style={{ fontSize: Math.round(height * 0.56), fontWeight: 700, letterSpacing: '-0.02em' }}>
          <span style={{ color: busyColor }}>Busy</span>
          <span style={{ color: syncColor }}>Sync</span>
        </span>
        {(variant === 'primary' || showTagline) && (
          <span
            style={{
              fontSize: Math.max(10, Math.round(height * 0.28)),
              fontWeight: 500,
              letterSpacing: '0.02em',
              color: taglineColor,
              marginTop: '2px'
            }}
          >
            Connect. Sync. Automate.
          </span>
        )}
      </div>
    </div>
  );
};

export default BusySyncLogo;

import React from 'react';

/**
 * Lightweight progressive-rendering footer to keep large ledger/inventory tables
 * under 50-row initial DOM mount while preserving 1-click access to all rows.
 */
export default function ProgressiveRowsFooter({
  shownCount,
  totalCount,
  step = 100,
  onShowMore,
  onShowAll
}) {
  if (!totalCount || shownCount >= totalCount) return null;

  const nextBatch = Math.min(step, totalCount - shownCount);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        padding: '0.75rem 1.25rem',
        background: 'var(--glass-bg-subtle)',
        borderTop: '1px solid var(--glass-border)',
        fontSize: '0.8rem',
        color: 'var(--text-secondary)'
      }}
    >
      <span>
        Showing <strong>{shownCount.toLocaleString('en-IN')}</strong> of{' '}
        <strong>{totalCount.toLocaleString('en-IN')}</strong> records (rendered progressively for speed)
      </span>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button
          type="button"
          onClick={onShowMore}
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            color: 'var(--text-primary)',
            borderRadius: '0.45rem',
            padding: '0.35rem 0.75rem',
            fontSize: '0.78rem',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Show +{nextBatch} More
        </button>
        <button
          type="button"
          onClick={onShowAll}
          style={{
            background: 'var(--accent-primary)',
            border: 'none',
            color: '#fff',
            borderRadius: '0.45rem',
            padding: '0.35rem 0.75rem',
            fontSize: '0.78rem',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Show All ({totalCount.toLocaleString('en-IN')})
        </button>
      </div>
    </div>
  );
}

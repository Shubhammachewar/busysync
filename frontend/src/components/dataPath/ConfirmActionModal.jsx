import React, { useState, useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

/**
 * Styled in-app confirmation modal replacing browser window.confirm for
 * destructive actions (company deletion, backup restore).
 */
export default function ConfirmActionModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmColor = '#ef4444',
  requireText = '',
  onConfirm,
  onCancel
}) {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (isOpen) setTyped('');
  }, [isOpen, requireText]);

  if (!isOpen) return null;

  const canConfirm = !requireText || typed.trim().toUpperCase() === String(requireText).trim().toUpperCase();

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10050,
        background: 'rgba(15, 23, 42, 0.7)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
      onClick={onCancel}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 440,
          background: 'var(--bg-secondary)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1rem',
          padding: '1.35rem',
          boxShadow: '0 24px 60px rgba(0,0,0,0.45)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '0.65rem',
              background: `${confirmColor}1a`,
              color: confirmColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <AlertTriangle size={18} />
            </div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0.85rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {message}
        </p>

        {requireText && (
          <div style={{ marginTop: '0.9rem' }}>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', marginBottom: '0.35rem' }}>
              Type <span style={{ fontFamily: 'monospace', color: 'var(--text-primary)' }}>{requireText}</span> to confirm:
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireText}
              autoFocus
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid var(--glass-border)',
                background: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                fontFamily: 'monospace',
                fontSize: '0.84rem',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '1.2rem' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              background: 'var(--glass-bg-subtle)',
              border: '1px solid var(--glass-border)',
              color: 'var(--text-secondary)',
              borderRadius: '0.55rem',
              padding: '0.55rem 1rem',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => canConfirm && onConfirm?.()}
            style={{
              background: canConfirm ? confirmColor : 'var(--glass-bg-subtle)',
              border: 'none',
              color: canConfirm ? '#ffffff' : 'var(--text-tertiary)',
              borderRadius: '0.55rem',
              padding: '0.55rem 1.05rem',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: canConfirm ? 'pointer' : 'not-allowed',
              opacity: canConfirm ? 1 : 0.6
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

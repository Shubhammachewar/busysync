/* eslint-disable no-unused-vars */
import React from 'react';
import { Command, X, Zap, Keyboard, ArrowRight } from 'lucide-react';

const SHORTCUTS = [
  {
    category: '⚡ Quick Navigation',
    items: [
      { keys: ['Alt', 'S'], desc: 'Jump to Sales Analytics' },
      { keys: ['Alt', 'D'], desc: 'Open Day Book' },
      { keys: ['Alt', 'P'], desc: 'Open Purchase Analytics' },
      { keys: ['Alt', 'I'], desc: 'Open Inventory Dashboard' },
      { keys: ['Alt', 'W'], desc: 'Open WhatsApp' },
      { keys: ['Alt', 'G'], desc: 'Open GST Dashboard' }
    ]
  },
  {
    category: '🛒 High-Speed POS Counter Hotkeys',
    items: [
      { keys: ['F1'], desc: 'Focus Barcode Scanner / Instant Search' },
      { keys: ['F2'], desc: 'Customer Search (All Saved BUSY + Walk-in POS)' },
      { keys: ['F3'], desc: 'Toggle Continuous Barcode Scan Mode (Hands-free)' },
      { keys: ['F4'], desc: 'Park / Suspend Ongoing Bill (Hold Bill)' },
      { keys: ['F5'], desc: 'Cycle Price Lists (Standard, Wholesale, Retail, MRP)' },
      { keys: ['F6'], desc: 'Recall Parked Bill in 1-Second' },
      { keys: ['F7'], desc: 'Toggle Return / Exchange Mode (+ Sale / - Return)' },
      { keys: ['F8'], desc: 'Focus Discount Field (% or ₹)' },
      { keys: ['F9'], desc: 'Open Shift Closing & Daily POS Cash Register' },
      { keys: ['F10'], desc: 'Charge & Print 80mm Thermal Receipt (or Ctrl+Enter)' },
      { keys: ['F11'], desc: 'Toggle Full-Screen POS Cashier Mode (Esc to Exit)' }
    ]
  },
  {
    category: '🔍 Universal Search & Operations',
    items: [
      { keys: ['Ctrl', 'K'], desc: 'Universal Search (Customer, Item, Bill #, Phone)' },
      { keys: ['F3'], desc: 'Switch Company Workspace (or Alt+Shift+C)' },
      { keys: ['Alt', 'G'], desc: 'Consolidated Group Workspaces Overview' },
      { keys: ['Alt', 'R'], desc: 'Instant Busy ERP Sync Now' },
      { keys: ['Alt', 'B'], desc: 'Auto-Backup & Disaster Recovery Center' },
      { keys: ['Alt', 'O'], desc: 'Remote Online Diagnostics & Cloud Sentinel' },
      { keys: ['Alt', 'C'], desc: 'Daily Counter Register & Day-End Closing' },
      { keys: ['Alt', 'L'], desc: 'Open Live BDS Sync Stream Drawer' },
      { keys: ['Alt', 'M'], desc: 'Open Mobile / Tablet Access (Shop Wi-Fi QR)' },
      { keys: ['Alt', 'H'], desc: 'Toggle Counter Privacy (Hide / Show All Numbers)' },
      { keys: ['F2'], desc: 'Cycle Financial Year' },
      { keys: ['?'], desc: 'Show / Hide Keyboard Shortcuts' },
      { keys: ['Esc'], desc: 'Close open dialog or search' }
    ]
  }
];

export default function KeyboardShortcutsModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.75)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10001,
      padding: '1rem',
      animation: 'fadeIn 0.15s ease-out'
    }}>
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-strong)',
        borderRadius: '1.25rem',
        width: '100%',
        maxWidth: '560px',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
        overflow: 'hidden',
        color: 'var(--text-primary)'
      }}>
        {/* Header */}
        <div style={{
          padding: '1.2rem 1.5rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '0.6rem',
              background: 'linear-gradient(135deg, var(--accent-primary) 0%, #1d4ed8 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              <Keyboard size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                ERP Keyboard Shortcuts
              </h3>
              <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                Speed up your counter billing and navigation with power hotkeys
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-tertiary)',
              cursor: 'pointer',
              padding: '0.35rem'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '1.25rem 1.5rem', maxHeight: '65vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {SHORTCUTS.map((section, idx) => (
            <div key={idx}>
              <div style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-secondary)',
                marginBottom: '0.6rem'
              }}>
                {section.category}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {section.items.map((item, itemIdx) => (
                  <div
                    key={itemIdx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '0.6rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                      {item.desc}
                    </span>
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                      {item.keys.map((k, kIdx) => (
                        <kbd
                          key={kIdx}
                          style={{
                            display: 'inline-block',
                            padding: '0.2rem 0.5rem',
                            fontSize: '0.72rem',
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            color: 'var(--text-primary)',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-strong)',
                            borderRadius: '0.35rem',
                            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.2)'
                          }}
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{
          padding: '0.85rem 1.5rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)',
          fontSize: '0.76rem',
          color: 'var(--text-tertiary)'
        }}>
          <span>Press <kbd style={{ padding: '0.1rem 0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '3px', color: 'var(--text-primary)' }}>?</kbd> anytime to open this helper</span>
          <button
            onClick={onClose}
            style={{
              background: 'var(--accent-primary)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '0.5rem',
              padding: '0.4rem 1rem',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { ToggleLeft, ToggleRight } from 'lucide-react';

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

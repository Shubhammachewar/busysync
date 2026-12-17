import React, { useState, useRef, useEffect } from 'react';
import { Building2, ChevronDown, Check, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function CompanySwitcher() {
  const { companies, selectedCompany, changeCompany } = useAuth();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSwitch = async (company) => {
    if (company.id === selectedCompany?.id) { setOpen(false); return; }
    setSwitching(true);
    setOpen(false);
    try {
      await changeCompany(company);
    } finally {
      setSwitching(false);
    }
  };

  if (!companies || companies.length <= 1) return null;

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        onClick={() => setOpen(o => !o)}
        title="Switch Company"
        style={{
          display: 'flex', alignItems: 'center', gap: '6px',
          padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 600,
          background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.3)',
          color: '#6366f1', cursor: 'pointer', whiteSpace: 'nowrap'
        }}
      >
        {switching ? <RefreshCw size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Building2 size={13} />}
        <span style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {selectedCompany?.name || 'Select Company'}
        </span>
        <ChevronDown size={12} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: '110%', left: 0, zIndex: 9999,
          background: 'var(--bg-card, #1e2130)', border: '1px solid var(--border-color, #2d3148)',
          borderRadius: '10px', minWidth: 220, boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
          padding: '6px'
        }}>
          <div style={{ padding: '6px 10px', fontSize: '10px', fontWeight: 700, color: '#6b7280', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Switch Company
          </div>
          {companies.map(company => (
            <button
              key={company.id}
              onClick={() => handleSwitch(company)}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', width: '100%',
                padding: '8px 10px', borderRadius: '7px', border: 'none',
                background: company.id === selectedCompany?.id ? 'rgba(99,102,241,0.15)' : 'transparent',
                color: 'var(--text-primary, #e2e8f0)', cursor: 'pointer', textAlign: 'left', fontSize: '13px'
              }}
            >
              <Building2 size={14} color={company.id === selectedCompany?.id ? '#6366f1' : '#6b7280'} />
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {company.name}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280' }}>{company.companyCode}</div>
              </div>
              {company.id === selectedCompany?.id && <Check size={13} color="#6366f1" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

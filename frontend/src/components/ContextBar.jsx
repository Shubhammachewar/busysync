import React from 'react';
import { MapPin, Calendar, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCompany } from '../contexts/CompanyContext';
import CompanySwitcher from './CompanySwitcher';

// Status pill colors
const STATUS_STYLE = {
  ACTIVE:   { bg: 'rgba(16,185,129,0.15)', color: '#10b981', dot: '#10b981' },
  FUTURE:   { bg: 'rgba(107,114,128,0.15)', color: '#9ca3af', dot: '#9ca3af' },
  CLOSING:  { bg: 'rgba(245,158,11,0.15)', color: '#f59e0b', dot: '#f59e0b' },
  CLOSED:   { bg: 'rgba(239,68,68,0.12)', color: '#ef4444', dot: '#ef4444' },
  REOPENED: { bg: 'rgba(168,85,247,0.15)', color: '#a855f7', dot: '#a855f7' },
};

function FYPill({ status }) {
  const s = STATUS_STYLE[status] || STATUS_STYLE.ACTIVE;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: s.bg, color: s.color }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot }} />
      {status}
    </span>
  );
}

export default function ContextBar() {
  const { selectedCompany } = useAuth();
  const { activeOrganization, activeBranch } = useCompany();

  // Get latest financial year from company data
  const latestFY = selectedCompany?.financialYears?.[0];
  const fyLabel = latestFY
    ? `FY ${new Date(latestFY.startDate).getFullYear()}–${String(new Date(latestFY.endDate).getFullYear()).slice(2)}`
    : null;

  if (!selectedCompany) return null;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
      padding: '4px 0', fontSize: 12
    }}>
      {/* Org */}
      {activeOrganization && (
        <>
          <span style={{ color: '#6b7280', fontWeight: 500 }}>{activeOrganization.name}</span>
          <ChevronRight size={12} color="#4b5563" />
        </>
      )}

      {/* Company Switcher */}
      <CompanySwitcher />

      {/* Branch */}
      {activeBranch && (
        <>
          <ChevronRight size={12} color="#4b5563" />
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#9ca3af', fontSize: 12 }}>
            <MapPin size={11} /> {activeBranch.name}
          </span>
        </>
      )}

      {/* Financial Year */}
      {fyLabel && (
        <>
          <ChevronRight size={12} color="#4b5563" />
          <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#9ca3af' }}>
            <Calendar size={11} />
            <span>{fyLabel}</span>
            <FYPill status={latestFY?.status || 'ACTIVE'} />
          </span>
        </>
      )}
    </div>
  );
}

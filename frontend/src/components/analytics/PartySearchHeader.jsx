import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Search, Filter, Calendar, X, User, MapPin, Phone } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { getPartyText } from '../../utils/partyAnalyticsI18n';

const PartySearchHeader = ({
  accounts,
  searchTerm,
  setSearchTerm,
  setSelectedCode,
  duration,
  setDuration,
  customStartDate,
  setCustomStartDate,
  customEndDate,
  setCustomEndDate,
}) => {
  const { language } = useLanguage();
  const t = (key, params) => getPartyText(language, key, params);

  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const dropdownRef = useRef(null);
  const activeItemRef = useRef(null);

  const filteredAccounts = useMemo(() => {
    if (!searchTerm || !searchTerm.trim()) return accounts.slice(0, 50);
    const q = searchTerm.toLowerCase().trim();
    return accounts.filter(acc => 
      acc.name?.toLowerCase().includes(q) || 
      acc.mobileNo?.includes(q) || 
      acc.address?.toLowerCase().includes(q) ||
      acc.masterCode?.toLowerCase().includes(q)
    ).slice(0, 50);
  }, [accounts, searchTerm]);

  useEffect(() => {
    setSelectedIndex(-1);
  }, [searchTerm]);

  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedIndex]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [dropdownRef]);

  const handleSelectAccount = (acc) => {
    if (!acc) return;
    setSearchTerm(acc.name);
    setSelectedCode(acc.masterCode || acc.accountCode);
    setShowDropdown(false);
    setSelectedIndex(-1);
  };

  const handleKeyDown = (e) => {
    if (!showDropdown && filteredAccounts.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setShowDropdown(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      if (filteredAccounts.length === 0) return;
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1 < filteredAccounts.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      if (filteredAccounts.length === 0) return;
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 >= 0 ? prev - 1 : filteredAccounts.length - 1));
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && selectedIndex < filteredAccounts.length) {
        e.preventDefault();
        handleSelectAccount(filteredAccounts[selectedIndex]);
      } else if (filteredAccounts.length === 1) {
        e.preventDefault();
        handleSelectAccount(filteredAccounts[0]);
      }
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
      setSelectedIndex(-1);
    }
  };

  const clearSearch = () => {
    setSearchTerm('');
    setSelectedCode('');
    setShowDropdown(false);
    setSelectedIndex(-1);
  };

  const durationOptions = [
    { id: 'THIS_FY', label: t('thisFy') },
    { id: 'THIS_MONTH', label: t('thisMonth') },
    { id: 'LAST_30_DAYS', label: t('last30Days') },
    { id: 'ALL', label: t('allTime') },
    { id: 'CUSTOM', label: t('custom') }
  ];

  return (
    <div 
      className="glass-panel" 
      style={{ 
        padding: '0.85rem 1.15rem', 
        marginBottom: '1.5rem', 
        display: 'flex', 
        flexWrap: 'wrap', 
        gap: '0.85rem', 
        alignItems: 'center', 
        justifyContent: 'space-between',
        overflow: 'visible' 
      }}
    >
      {/* 🔍 Search Input with Icon, Clear Button & Floating Dropdown */}
      <div style={{ flex: '1 1 320px', minWidth: '280px', position: 'relative' }} ref={dropdownRef}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search 
            size={16} 
            style={{ 
              position: 'absolute', 
              left: '0.85rem', 
              color: 'var(--text-tertiary)', 
              pointerEvents: 'none' 
            }} 
          />
          <input 
            type="text" 
            placeholder={t('searchPlaceholder')} 
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setShowDropdown(true);
              if (!e.target.value) {
                setSelectedCode('');
              }
            }}
            onFocus={() => setShowDropdown(true)}
            onKeyDown={handleKeyDown}
            style={{
              width: '100%',
              padding: '0.62rem 2.2rem 0.62rem 2.4rem',
              background: 'var(--bg-primary)',
              border: showDropdown ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--text-primary)',
              fontSize: '0.875rem',
              transition: 'all var(--transition-fast)'
            }}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={clearSearch}
              style={{
                position: 'absolute',
                right: '0.65rem',
                background: 'transparent',
                border: 'none',
                color: 'var(--text-tertiary)',
                cursor: 'pointer',
                padding: '0.2rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '50%'
              }}
              title="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Floating Dropdown Results */}
        {showDropdown && filteredAccounts.length > 0 && (
          <div 
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              right: 0,
              background: 'var(--bg-elevated, var(--bg-secondary))',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-lg)',
              zIndex: 100,
              maxHeight: '340px',
              overflowY: 'auto',
              backdropFilter: 'blur(8px)'
            }}
          >
            {filteredAccounts.map((acc, idx) => {
              const isSelected = selectedIndex === idx;
              return (
                <div 
                  key={acc.masterCode || idx}
                  ref={isSelected ? activeItemRef : null}
                  onClick={() => handleSelectAccount(acc)}
                  style={{
                    padding: '0.65rem 0.95rem',
                    borderBottom: idx < filteredAccounts.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    background: isSelected ? 'rgba(59, 130, 246, 0.14)' : 'transparent',
                    transition: 'background var(--transition-fast)'
                  }}
                  className="table-row-hover"
                  onMouseEnter={(e) => { setSelectedIndex(idx); }}
                >
                <div 
                  style={{ 
                    width: 32, 
                    height: 32, 
                    borderRadius: 'var(--radius-md)', 
                    background: 'var(--badge-blue-bg)', 
                    color: 'var(--badge-blue-text)', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    flexShrink: 0,
                    fontWeight: 700,
                    fontSize: '0.8rem'
                  }}
                >
                  {acc.name ? acc.name.charAt(0).toUpperCase() : <User size={15} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.875rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {acc.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.1rem', flexWrap: 'wrap' }}>
                    {acc.mobileNo && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', color: 'var(--text-secondary)' }}>
                        <Phone size={11} /> {acc.mobileNo}
                      </span>
                    )}
                    {acc.address && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', maxWidth: '240px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        <MapPin size={11} /> {acc.address}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}

        {showDropdown && searchTerm && filteredAccounts.length === 0 && (
          <div 
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              right: 0,
              background: 'var(--bg-elevated, var(--bg-secondary))',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-md)',
              padding: '1.25rem',
              textAlign: 'center',
              color: 'var(--text-tertiary)',
              boxShadow: 'var(--shadow-md)',
              zIndex: 100,
              fontSize: '0.85rem'
            }}
          >
            {t('noPartiesFound', { term: searchTerm })}
          </div>
        )}
      </div>

      {/* 📅 Segmented Duration Pills & Custom Date Range */}
      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <div 
          style={{ 
            display: 'flex', 
            background: 'var(--bg-tertiary)', 
            borderRadius: 'var(--radius-md)', 
            padding: '3px', 
            border: '1px solid var(--border-subtle)' 
          }}
        >
          {durationOptions.map(p => {
            const isActive = duration === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setDuration(p.id)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.78rem',
                  fontWeight: isActive ? 600 : 500,
                  border: 'none',
                  cursor: 'pointer',
                  background: isActive ? 'var(--bg-secondary)' : 'transparent',
                  color: isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  boxShadow: isActive ? 'var(--shadow-sm)' : 'none',
                  transition: 'all var(--transition-fast)'
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {duration === 'CUSTOM' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--bg-tertiary)', padding: '3px 8px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
            <Calendar size={13} color="var(--text-tertiary)" />
            <input 
              type="date" 
              value={customStartDate} 
              onChange={e => setCustomStartDate(e.target.value)}
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '0.25rem 0.45rem',
                color: 'var(--text-primary)',
                outline: 'none',
                fontSize: '0.78rem'
              }}
            />
            <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>{t('to')}</span>
            <input 
              type="date" 
              value={customEndDate} 
              onChange={e => setCustomEndDate(e.target.value)}
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '0.25rem 0.45rem',
                color: 'var(--text-primary)',
                outline: 'none',
                fontSize: '0.78rem'
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default PartySearchHeader;

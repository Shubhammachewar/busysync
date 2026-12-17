import React, { useState, useEffect, useMemo } from 'react';
import { FileText, ChevronDown, ChevronUp, Package, Download, Search, X, Filter } from 'lucide-react';
import { exportToCsv } from '../../utils/exportUtils';
import { useLanguage } from '../../contexts/LanguageContext';
import { getPartyText } from '../../utils/partyAnalyticsI18n';

const TransactionsTimeline = ({ timeline = [], expandedTimeline = {}, toggleTimelineExpand, openVoucher, partyName }) => {
  const { language } = useLanguage();
  const t = (key, params) => getPartyText(language, key, params);

  const [filterType, setFilterType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(25);

  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtDate = (d) => new Date(d).toLocaleDateString(language === 'en' ? 'en-IN' : language === 'mr' ? 'mr-IN' : 'hi-IN', { year: 'numeric', month: 'short', day: 'numeric' });

  const counts = useMemo(() => {
    const list = timeline || [];
    return {
      ALL: list.length,
      SALES: list.filter(v => (v.type || '').toUpperCase().includes('SALE')).length,
      RECEIPT: list.filter(v => (v.type || '').toUpperCase().includes('RECEIPT')).length,
      PURCHASE: list.filter(v => (v.type || '').toUpperCase().includes('PURCHASE')).length,
      PAYMENT: list.filter(v => (v.type || '').toUpperCase().includes('PAYMENT')).length,
    };
  }, [timeline]);

  const filteredTimeline = useMemo(() => {
    let list = timeline || [];

    if (filterType !== 'ALL') {
      list = list.filter(v => (v.type || '').toUpperCase().includes(filterType));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(v => {
        const matchVch = String(v.vchNo || '').toLowerCase().includes(q);
        const matchType = String(v.type || '').toLowerCase().includes(q);
        const matchItem = v.items && v.items.some(it => 
          (it.itemName || it.name || '').toLowerCase().includes(q)
        );
        return matchVch || matchType || matchItem;
      });
    }

    return list;
  }, [timeline, filterType, searchQuery]);

  useEffect(() => {
    setVisibleCount(25);
  }, [partyName, timeline, filterType, searchQuery]);

  const displayedTimeline = useMemo(() => filteredTimeline.slice(0, visibleCount), [filteredTimeline, visibleCount]);

  const totals = useMemo(() => {
    return filteredTimeline.reduce((acc, v) => {
      acc.debit += (v.debit || 0);
      acc.credit += (v.credit || 0);
      return acc;
    }, { debit: 0, credit: 0 });
  }, [filteredTimeline]);

  const handleExportCSV = () => {
    const suffix = filterType !== 'ALL' ? `_${filterType}` : '';
    exportToCsv(`${partyName}_Timeline${suffix}.csv`, filteredTimeline);
  };

  const getVchTypeBadgeClass = (type = '') => {
    const upper = type.toUpperCase();
    if (upper.includes('SALE')) return 'badge-green';
    if (upper.includes('RECEIPT')) return 'badge-blue';
    if (upper.includes('PURCHASE')) return 'badge-amber';
    if (upper.includes('PAYMENT')) return 'badge-red';
    return 'badge-purple';
  };

  const isFilteringActive = filterType !== 'ALL' || Boolean(searchQuery.trim());

  return (
    <div className="content-card" style={{ marginBottom: '1.5rem' }}>
      <div 
        className="content-card-header"
        style={{
          background: 'linear-gradient(90deg, rgba(139, 92, 246, 0.06), transparent)',
          flexWrap: 'wrap',
          gap: '0.75rem',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <div>
          <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={18} color="var(--accent-primary)" />
            {t('timelineTitle')}
          </h3>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: '0.2rem 0 0 0' }}>
            {t('timelineDesc')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <button 
            onClick={handleExportCSV} 
            title="Export filtered transactions to CSV" 
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Download size={13} /> {t('exportTimeline')} ({filteredTimeline.length})
          </button>
        </div>
      </div>

      {/* Filter and Quick Search Toolbar */}
      <div style={{
        padding: '0.65rem 1.25rem',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--glass-bg-subtle)',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.75rem',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        {/* Type Filter Chips */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          {[
            { id: 'ALL', label: 'All', count: counts.ALL },
            { id: 'SALES', label: 'Sales', count: counts.SALES },
            { id: 'RECEIPT', label: 'Receipts', count: counts.RECEIPT },
            { id: 'PURCHASE', label: 'Purchases', count: counts.PURCHASE },
            { id: 'PAYMENT', label: 'Payments', count: counts.PAYMENT },
          ].map(f => {
            const isActive = filterType === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setFilterType(f.id)}
                style={{
                  padding: '0.25rem 0.55rem',
                  borderRadius: '9999px',
                  fontSize: '0.73rem',
                  fontWeight: isActive ? 700 : 500,
                  border: isActive ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  background: isActive ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                  color: isActive ? '#fff' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{f.label}</span>
                <span style={{
                  fontSize: '0.65rem',
                  padding: '0.05rem 0.35rem',
                  borderRadius: '9999px',
                  background: isActive ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
                  color: isActive ? '#fff' : 'var(--text-tertiary)'
                }}>
                  {f.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quick Search */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 220px', maxWidth: '340px' }}>
          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={13} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search voucher # or item..."
              style={{
                width: '100%',
                padding: '0.35rem 1.8rem 0.35rem 2rem',
                fontSize: '0.78rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.45rem',
                color: 'var(--text-primary)',
                outline: 'none'
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '0.45rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer'
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {isFilteringActive && (
            <button
              onClick={() => { setFilterType('ALL'); setSearchQuery(''); }}
              title="Reset all filters"
              style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                color: 'var(--accent-danger)',
                padding: '0.3rem 0.55rem',
                borderRadius: '0.4rem',
                fontSize: '0.72rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Filter Summary Totals Bar */}
      {isFilteringActive && (
        <div style={{
          padding: '0.4rem 1.25rem',
          background: 'rgba(139, 92, 246, 0.04)',
          borderBottom: '1px solid var(--border-subtle)',
          fontSize: '0.76rem',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem',
          color: 'var(--text-secondary)'
        }}>
          <div>
            Showing <strong>{filteredTimeline.length}</strong> of {timeline.length} transactions
          </div>
          <div style={{ display: 'flex', gap: '1rem', fontWeight: 600 }}>
            <span style={{ color: 'var(--accent-success)' }}>Total Debit: {fmt(totals.debit)}</span>
            <span style={{ color: 'var(--accent-warning)' }}>Total Credit: {fmt(totals.credit)}</span>
          </div>
        </div>
      )}

      <div className="content-card-body no-pad" style={{ overflowX: 'auto' }}>
        <table className="page-table">
          <thead>
            <tr>
              <th style={{ paddingLeft: '1.25rem' }}>{t('colDate')}</th>
              <th>{t('colVchNo')}</th>
              <th>{t('colType')}</th>
              <th className="text-right">{t('colDebit')}</th>
              <th className="text-right">{t('colCredit')}</th>
              <th className="text-right" style={{ paddingRight: '1.25rem' }}>{t('colBalance')}</th>
            </tr>
          </thead>
          <tbody>
            {(!filteredTimeline || filteredTimeline.length === 0) ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-tertiary)' }}>
                  {isFilteringActive ? (
                    <div>
                      <p style={{ margin: 0, fontWeight: 500 }}>No transactions match your active filters.</p>
                      <button 
                        onClick={() => { setFilterType('ALL'); setSearchQuery(''); }}
                        style={{
                          marginTop: '0.5rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--accent-primary)',
                          padding: '0.3rem 0.75rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        Clear Filters
                      </button>
                    </div>
                  ) : (
                    t('noTransactionsRecorded')
                  )}
                </td>
              </tr>
            ) : (
              displayedTimeline.map((v, idx) => {
                const hasItems = v.items && v.items.length > 0;
                const isExpanded = expandedTimeline[v.id];

                return (
                  <React.Fragment key={v.id || idx}>
                    <tr>
                      <td style={{ paddingLeft: '1.25rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmtDate(v.date)}
                      </td>
                      <td>
                        {v.id === 'opening-bal' ? (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>{v.vchNo}</span>
                        ) : (
                          <span className="ledger-link" onClick={() => openVoucher(v.id)} style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                            #{v.vchNo || 'N/A'}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${getVchTypeBadgeClass(v.type)}`} style={{ fontSize: '0.7rem' }}>
                          {(v.type || '').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="text-right" style={{ fontWeight: 600, fontSize: '0.84rem', color: v.debit > 0 ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                        {v.debit > 0 ? fmt(v.debit) : '-'}
                      </td>
                      <td className="text-right" style={{ fontWeight: 600, fontSize: '0.84rem', color: v.credit > 0 ? 'var(--accent-warning)' : 'var(--text-tertiary)' }}>
                        {v.credit > 0 ? fmt(v.credit) : '-'}
                      </td>
                      <td className="text-right" style={{ paddingRight: '1.25rem', fontWeight: 600 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                          <span style={{ color: 'var(--accent-primary)', fontSize: '0.86rem' }}>
                            {fmt(Math.abs(v.balance))} {v.balance > 0 ? 'Dr' : v.balance < 0 ? 'Cr' : ''}
                          </span>
                          {hasItems && (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); toggleTimelineExpand(v.id); }}
                              title="Toggle itemized breakdown"
                              style={{ 
                                background: 'var(--bg-tertiary)', 
                                border: '1px solid var(--border-subtle)', 
                                color: 'var(--accent-primary)', 
                                cursor: 'pointer', 
                                padding: '0.15rem 0.35rem', 
                                borderRadius: 'var(--radius-sm)', 
                                display: 'inline-flex', 
                                alignItems: 'center' 
                              }}
                            >
                              {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Timeline Itemized Breakdown Row */}
                    {isExpanded && hasItems && (
                      <tr style={{ background: 'var(--glass-bg-subtle)' }}>
                        <td colSpan="6" style={{ padding: '0.75rem 1.25rem', borderBottom: '1px solid var(--border-subtle)' }}>
                          <div style={{ background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem', border: '1px solid var(--border-subtle)' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <Package size={13} /> Itemized Voucher Breakdown ({v.items.length} items)
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.5rem' }}>
                              {v.items.map((it, itemIdx) => (
                                <div key={itemIdx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', background: 'var(--bg-primary)', padding: '0.4rem 0.65rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                                  <span style={{ color: 'var(--text-primary)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '170px' }}>
                                    {it.itemName || it.name || 'Item'}
                                  </span>
                                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                                    {it.qty} {it.unit || ''} &times; ₹{it.price || it.rate || 0}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filteredTimeline.length > 0 && (
        <div style={{ padding: '0.7rem 1.25rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
          <span>Showing {displayedTimeline.length} of {filteredTimeline.length} entries</span>
          {filteredTimeline.length > 25 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              {visibleCount < filteredTimeline.length && (
                <>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(v => Math.min(filteredTimeline.length, v + 25))}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.74rem' }}
                  >
                    Show 25 More ({Math.min(25, filteredTimeline.length - visibleCount)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(filteredTimeline.length)}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem' }}
                  >
                    Show All ({filteredTimeline.length})
                  </button>
                </>
              )}
              {visibleCount > 25 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(25)}
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.74rem' }}
                >
                  Show First 25
                </button>
              )}
            </div>
          )}
        </div>
      )}

    </div>
  );
};

export default TransactionsTimeline;

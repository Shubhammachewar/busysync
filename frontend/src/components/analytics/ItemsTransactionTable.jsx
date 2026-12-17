import React, { useState, useEffect, useMemo } from 'react';
import { Download, ChevronDown, ChevronUp, Search, X, Package } from 'lucide-react';
import { exportToCsv } from '../../utils/exportUtils';
import { useLanguage } from '../../contexts/LanguageContext';
import { useLedger } from '../../contexts/LedgerContext';
import { getPartyText } from '../../utils/partyAnalyticsI18n';

const ItemsTransactionTable = ({ title, icon: Icon, items = [], partyName, type }) => {
  const { language } = useLanguage();
  const { openItemLedger } = useLedger();
  const t = (key, params) => getPartyText(language, key, params);

  const [sortConfig, setSortConfig] = useState({ key: 'amount', direction: 'desc' });
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(25);

  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtQty = (v) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);

  const requestSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const filteredItems = useMemo(() => {
    if (!items) return [];
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase().trim();
    return items.filter(it => 
      (it.name || '').toLowerCase().includes(q) ||
      String(it.itemCode || '').toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const sortedItems = useMemo(() => {
    let sortableItems = [...filteredItems];
    if (sortConfig.key !== null) {
      sortableItems.sort((a, b) => {
        let valA = a[sortConfig.key] || 0;
        let valB = b[sortConfig.key] || 0;
        if (sortConfig.key === 'name') {
          valA = (a.name || a.itemCode || '').toString().toLowerCase();
          valB = (b.name || b.itemCode || '').toString().toLowerCase();
        }
        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return sortableItems;
  }, [filteredItems, sortConfig]);

  useEffect(() => {
    setVisibleCount(25);
  }, [partyName, items, searchQuery, sortConfig]);

  const displayedItems = useMemo(() => sortedItems.slice(0, visibleCount), [sortedItems, visibleCount]);

  const totals = useMemo(() => {
    return sortedItems.reduce((acc, it) => {
      acc.qty += (it.netQty || 0);
      acc.amount += (it.amount || 0);
      return acc;
    }, { qty: 0, amount: 0 });
  }, [sortedItems]);

  const handleExportCSV = () => {
    exportToCsv(`${partyName}_${type}_Items.csv`, sortedItems);
  };

  const SortIcon = ({ columnKey }) => {
    if (sortConfig.key !== columnKey) return null;
    return sortConfig.direction === 'asc' ? <ChevronUp size={13} style={{ display: 'inline', marginLeft: 3 }} /> : <ChevronDown size={13} style={{ display: 'inline', marginLeft: 3 }} />;
  };

  const isSale = type === 'sales';
  const accentColor = isSale ? 'var(--accent-success)' : 'var(--accent-warning)';
  const displayTitle = isSale ? t('itemsSoldTitle') : t('itemsPurchasedTitle');
  const displayDesc = isSale ? t('itemsSoldDesc') : t('itemsPurchasedDesc');

  return (
    <div className="content-card">
      <div 
        className="content-card-header"
        style={{
          background: isSale ? 'linear-gradient(90deg, rgba(16, 185, 129, 0.06), transparent)' : 'linear-gradient(90deg, rgba(245, 158, 11, 0.06), transparent)',
          flexWrap: 'wrap',
          gap: '0.75rem',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <div>
          <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Icon size={18} color={accentColor} />
            {displayTitle}
          </h3>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: '0.2rem 0 0 0' }}>
            {displayDesc}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Item Quick Search */}
          <div style={{ position: 'relative', width: '200px' }}>
            <Search size={13} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter product..."
              style={{
                width: '100%',
                padding: '0.3rem 1.6rem 0.3rem 1.9rem',
                fontSize: '0.75rem',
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
                  right: '0.4rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          <span className="badge badge-sky" style={{ fontSize: '0.68rem', padding: '0.15rem 0.5rem' }}>
            {t('ratesGstBadge')}
          </span>
          <button 
            onClick={handleExportCSV} 
            title="Export to CSV" 
            className="btn btn-secondary btn-sm"
          >
            <Download size={13} /> {t('exportCsv')}
          </button>
        </div>
      </div>

      {searchQuery && (
        <div style={{
          padding: '0.35rem 1.25rem',
          background: 'rgba(139, 92, 246, 0.04)',
          borderBottom: '1px solid var(--border-subtle)',
          fontSize: '0.74rem',
          display: 'flex',
          justifyContent: 'space-between',
          color: 'var(--text-secondary)'
        }}>
          <span>Showing <strong>{sortedItems.length}</strong> matching items</span>
          <span style={{ fontWeight: 600 }}>Total: {fmt(totals.amount)}</span>
        </div>
      )}

      <div className="content-card-body no-pad" style={{ maxHeight: '420px', overflowY: 'auto' }}>
        <table className="page-table">
          <thead>
            <tr>
              <th onClick={() => requestSort('name')} style={{ paddingLeft: '1.25rem', cursor: 'pointer' }}>
                {t('colItemName')} <SortIcon columnKey="name" />
              </th>
              <th onClick={() => requestSort(isSale ? 'soldQty' : 'purchasedQty')} className="text-right" style={{ cursor: 'pointer' }}>
                {t('colQty')} <SortIcon columnKey={isSale ? 'soldQty' : 'purchasedQty'} />
              </th>
              <th onClick={() => requestSort('returnQty')} className="text-right" style={{ cursor: 'pointer' }}>
                {t('returnsRatio')} <SortIcon columnKey="returnQty" />
              </th>
              <th onClick={() => requestSort('netQty')} className="text-right" style={{ cursor: 'pointer' }}>
                Net Qty <SortIcon columnKey="netQty" />
              </th>
              <th className="text-right">{t('colAvgRate')}</th>
              <th onClick={() => requestSort('amount')} className="text-right" style={{ paddingRight: '1.25rem', cursor: 'pointer' }}>
                {t('colAmount')} <SortIcon columnKey="amount" />
              </th>
            </tr>
          </thead>
          <tbody>
            {(!sortedItems || sortedItems.length === 0) ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-tertiary)' }}>
                  {searchQuery ? 'No matching products found.' : t('noCategoriesRecorded')}
                </td>
              </tr>
            ) : (
              displayedItems.map((item, idx) => {
                const avgRate = item.netQty > 0 ? (item.amount / item.netQty) : 0;
                return (
                  <tr key={item.itemCode || idx}>
                    <td style={{ paddingLeft: '1.25rem', fontWeight: 600, fontSize: '0.84rem' }}>
                      <span
                        className="ledger-link"
                        onClick={() => openItemLedger(item.itemCode, item.name)}
                        title={`Click to open full ledger for ${item.name || item.itemCode}`}
                        style={{ cursor: 'pointer' }}
                      >
                        {item.name || item.itemCode || 'Item'}
                      </span>
                    </td>
                    <td className="text-right" style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                      {fmtQty(isSale ? item.soldQty : item.purchasedQty)}
                    </td>
                    <td className="text-right" style={{ color: 'var(--accent-danger)', fontSize: '0.84rem' }}>
                      {item.returnQty > 0 ? fmtQty(item.returnQty) : '-'}
                    </td>
                    <td className="text-right" style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                      {fmtQty(item.netQty)}
                    </td>
                    <td className="text-right" style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                      {fmt(avgRate)}
                    </td>
                    <td className="text-right" style={{ paddingRight: '1.25rem', fontWeight: 700, color: accentColor, fontSize: '0.88rem' }}>
                      {fmt(item.amount)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {sortedItems.length > 0 && (
        <div style={{ padding: '0.65rem 1.25rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
          <span>Showing {displayedItems.length} of {sortedItems.length} items</span>
          {sortedItems.length > 25 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              {visibleCount < sortedItems.length && (
                <>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(v => Math.min(sortedItems.length, v + 25))}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.74rem' }}
                  >
                    Show 25 More ({Math.min(25, sortedItems.length - visibleCount)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(sortedItems.length)}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem' }}
                  >
                    Show All ({sortedItems.length})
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

export default ItemsTransactionTable;

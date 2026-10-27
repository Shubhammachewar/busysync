import React, { useState, useMemo } from 'react';
import { 
  FileText, Clock, AlertTriangle, CheckCircle2, 
  Send, Download, AlertCircle, Calendar, CheckSquare, Square, X
} from 'lucide-react';
import { exportToCsv } from '../../utils/exportUtils';
import { useLanguage } from '../../contexts/LanguageContext';
import { getPartyText } from '../../utils/partyAnalyticsI18n';

const UnpaidBillsTable = ({ unpaidBills = [], openVoucher, onSendBillReminder, partyName = 'Party' }) => {
  const { language } = useLanguage();
  const t = (key, params) => getPartyText(language, key, params);

  const [selectedBillIds, setSelectedBillIds] = useState(new Set());

  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtDate = (d) => new Date(d).toLocaleDateString(language === 'en' ? 'en-IN' : language === 'mr' ? 'mr-IN' : 'hi-IN', { year: 'numeric', month: 'short', day: 'numeric' });

  const totalPending = unpaidBills.reduce((acc, b) => acc + (b.pendingAmount || 0), 0);

  // Selected bills computation
  const selectedBills = useMemo(() => {
    return unpaidBills.filter(b => selectedBillIds.has(b.id));
  }, [unpaidBills, selectedBillIds]);

  const selectedTotalPending = useMemo(() => {
    return selectedBills.reduce((acc, b) => acc + (b.pendingAmount || 0), 0);
  }, [selectedBills]);

  const allSelected = unpaidBills.length > 0 && selectedBillIds.size === unpaidBills.length;
  const isIndeterminate = selectedBillIds.size > 0 && selectedBillIds.size < unpaidBills.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedBillIds(new Set());
    } else {
      setSelectedBillIds(new Set(unpaidBills.map(b => b.id)));
    }
  };

  const toggleBillSelect = (billId) => {
    setSelectedBillIds(prev => {
      const next = new Set(prev);
      if (next.has(billId)) {
        next.delete(billId);
      } else {
        next.add(billId);
      }
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedBillIds(new Set());
  };

  const handleExportCSV = () => {
    exportToCsv(`${partyName}_Unpaid_Bills.csv`, unpaidBills);
  };

  return (
    <div className="content-card" style={{ marginBottom: '1.5rem' }}>
      
      {/* Header Bar */}
      <div 
        className="content-card-header"
        style={{
          background: 'linear-gradient(90deg, rgba(239, 68, 68, 0.06), transparent)',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertCircle size={18} color="var(--accent-danger)" />
              {t('unpaidBillsTitle')}
            </h3>
            <span className="badge badge-red" style={{ fontSize: '0.7rem', padding: '0.15rem 0.55rem' }}>
              {t('pendingBills', { count: unpaidBills.length })} &bull; {fmt(totalPending)}
            </span>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: '0.2rem 0 0 0' }}>
            {t('unpaidBillsDesc')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button 
            type="button"
            onClick={handleExportCSV} 
            title="Export Unpaid Bills to CSV" 
            className="btn btn-secondary btn-sm"
          >
            <Download size={13} /> {t('exportBillsCsv')}
          </button>
        </div>
      </div>

      {/* 🌟 BULK MULTI-BILL SELECTION STICKY ACTION BAR 🌟 */}
      {selectedBillIds.size > 0 && (
        <div 
          style={{
            padding: '0.65rem 1.25rem',
            background: 'var(--badge-blue-bg)',
            borderBottom: '1px solid rgba(37, 99, 235, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            animation: 'fadeIn 0.2s ease-out'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span className="badge badge-blue" style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem', fontWeight: 700 }}>
              {t('selectedBillsCount', { count: selectedBillIds.size })}
            </span>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {t('selectedTotalDue', { amount: fmt(selectedTotalPending) })}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={clearSelection}
              className="btn btn-ghost btn-sm"
              style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem' }}
            >
              <X size={13} /> {t('clearSelection')}
            </button>
            <button
              type="button"
              onClick={() => onSendBillReminder && onSendBillReminder(selectedBills)}
              className="btn btn-primary btn-sm"
              style={{
                background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
                boxShadow: '0 2px 8px rgba(37, 211, 102, 0.35)',
                fontWeight: 700,
                fontSize: '0.8rem',
                padding: '0.35rem 0.95rem'
              }}
            >
              <Send size={13} /> {t('sendMultiBillReminder', { count: selectedBillIds.size, amount: fmt(selectedTotalPending) })}
            </button>
          </div>
        </div>
      )}

      {/* Table Body */}
      <div className="content-card-body no-pad" style={{ overflowX: 'auto' }}>
        <table className="page-table">
          <thead>
            <tr>
              {/* Checkbox column */}
              <th style={{ width: '40px', paddingLeft: '1.25rem', textAlign: 'center' }}>
                <input 
                  type="checkbox"
                  checked={allSelected}
                  ref={el => { if (el) el.indeterminate = isIndeterminate; }}
                  onChange={toggleSelectAll}
                  style={{
                    width: '16px',
                    height: '16px',
                    cursor: 'pointer',
                    accentColor: 'var(--accent-primary)'
                  }}
                  title={t('selectAll')}
                />
              </th>
              <th>{t('colInvoiceNo')}</th>
              <th>{t('colDate')}</th>
              <th className="text-right">{t('colOriginalBill')}</th>
              <th className="text-right">{t('colAmountPaid')}</th>
              <th className="text-right">{t('colPendingBalance')}</th>
              <th>{t('colAgingStatus')}</th>
              <th style={{ paddingRight: '1.25rem', textAlign: 'center' }}>{t('colAction')}</th>
            </tr>
          </thead>
          <tbody>
            {unpaidBills.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--badge-green-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <CheckCircle2 size={24} color="var(--accent-success)" />
                    </div>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                      {t('allBillsPaid')}
                    </span>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      {t('noOverduePending')}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              unpaidBills.map((b, idx) => {
                const isCritical = b.status === 'CRITICAL_OVERDUE' || b.daysOld > 90;
                const isOverdue = b.daysOverdue > 0;
                const badgeClass = isCritical ? 'badge-red' : isOverdue ? 'badge-amber' : 'badge-green';
                const isSelected = selectedBillIds.has(b.id);

                return (
                  <tr 
                    key={b.id || idx}
                    style={{
                      background: isSelected ? 'var(--glass-bg-active)' : 'transparent'
                    }}
                  >
                    {/* Row Checkbox */}
                    <td style={{ paddingLeft: '1.25rem', textAlign: 'center' }}>
                      <input 
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleBillSelect(b.id)}
                        style={{
                          width: '16px',
                          height: '16px',
                          cursor: 'pointer',
                          accentColor: 'var(--accent-primary)'
                        }}
                      />
                    </td>
                    <td>
                      {b.id === 'opening-bal' ? (
                        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem', fontWeight: 600 }}>{b.vchNo}</span>
                      ) : (
                        <span 
                          className="ledger-link" 
                          onClick={() => openVoucher && openVoucher(b.id)} 
                          style={{ fontWeight: 700, fontSize: '0.85rem' }}
                        >
                          #{b.vchNo || 'N/A'}
                        </span>
                      )}
                    </td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {fmtDate(b.date)}
                    </td>
                    <td className="text-right" style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                      {fmt(b.totalAmount)}
                    </td>
                    <td className="text-right" style={{ fontSize: '0.84rem', color: 'var(--accent-success)' }}>
                      {fmt(b.paidAmount)}
                    </td>
                    <td className="text-right" style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--accent-danger)' }}>
                      {fmt(b.pendingAmount)}
                    </td>
                    <td>
                      <span className={`badge ${badgeClass}`} style={{ fontSize: '0.7rem' }}>
                        <Clock size={11} />
                        {isCritical ? `${b.daysOld}d (Critical)` : isOverdue ? `${b.daysOverdue}d (Overdue)` : `${b.daysOld}d (Current)`}
                      </span>
                    </td>
                    <td style={{ paddingRight: '1.25rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => onSendBillReminder && onSendBillReminder([b])}
                        className="btn btn-sm btn-ghost"
                        style={{
                          color: 'var(--accent-primary)',
                          background: 'var(--badge-blue-bg)',
                          border: '1px solid rgba(37, 99, 235, 0.2)',
                          fontSize: '0.75rem',
                          padding: '0.25rem 0.65rem'
                        }}
                        title="Send WhatsApp payment reminder for this bill"
                      >
                        <Send size={12} /> {t('remindBtn')}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

    </div>
  );
};

export default UnpaidBillsTable;

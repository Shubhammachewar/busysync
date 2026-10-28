/* eslint-disable react/prop-types */
import React, { useState, useEffect } from 'react';
import { 
  Calendar, Search, Filter, Printer, Download, RefreshCw, 
  ArrowUpRight, ArrowDownLeft, Edit3, Eye, FileText, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import InvoiceSlipModal from './InvoiceSlipModal';

export default function BusyDayBook({ onEditVoucher }) {
  const { selectedCompany } = useAuth();
  const companyCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [printVoucher, setPrintVoucher] = useState(null);
  const [dayBookData, setDayBookData] = useState({
    vouchers: [],
    totalDebit: 0,
    totalCredit: 0,
    totalVouchers: 0,
    netDifference: 0
  });
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchDayBook = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const res = await fetch(`/api/busy-web/day-book?date=${date}&companyCode=${companyCode}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': companyCode }
      });
      const data = await res.json();
      if (data.success) {
        setDayBookData(data);
      } else {
        toast.error(data.error || 'Failed to fetch Day Book');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDayBook();
  }, [date, companyCode]);

  // Filter vouchers
  const filteredVouchers = (dayBookData.vouchers || []).filter(v => {
    if (typeFilter !== 'ALL' && v.vchType !== typeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchNo = String(v.vchNo || '').toLowerCase().includes(q);
      const matchParty = String(v.partyName || '').toLowerCase().includes(q);
      const matchNar = String(v.narration || '').toLowerCase().includes(q);
      if (!matchNo && !matchParty && !matchNar) return false;
    }
    return true;
  });

  const handlePrint = () => {
    window.print();
  };

  const handleExportCSV = () => {
    if (!filteredVouchers.length) {
      toast.error('No vouchers to export');
      return;
    }
    const headers = ['SrNo', 'VoucherNo', 'Type', 'Party/Account', 'Debit', 'Credit', 'Narration'];
    const rows = filteredVouchers.map((v, i) => [
      i + 1,
      v.vchNo,
      v.vchType,
      `"${v.partyName}"`,
      v.debitAmt || 0,
      v.creditAmt || 0,
      `"${(v.narration || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `DayBook_${date}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Day Book exported to CSV');
  };

  return (
    <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── HEADER ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Calendar size={18} color="var(--accent-primary)" />
            Day Book (Roznamcha)
          </h2>
          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            Complete chronological record of all daily transactions with running cash/bank totals and 1-click drill-down to edit in Voucher Studio.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--bg-secondary)', padding: '0.25rem 0.5rem', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Date:</span>
            <input
              type="date"
              className="form-control form-control-sm"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={{ border: 'none', background: 'transparent', padding: '0.15rem', fontSize: '0.8rem', fontWeight: 700 }}
            />
          </div>

          <button
            type="button"
            onClick={fetchDayBook}
            disabled={loading}
            className="btn btn-secondary btn-sm"
            title="Refresh Day Book"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Download size={13} /> Export CSV
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Printer size={13} /> Print
          </button>
        </div>
      </div>

      {/* ── SUMMARY KPIS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
        <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>
            Total Vouchers
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
            {dayBookData.totalVouchers}
          </div>
        </div>

        <div style={{ background: 'rgba(239, 68, 68, 0.08)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
          <div style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 700, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <ArrowUpRight size={13} /> Total Debits (Outflow)
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#ef4444', marginTop: '0.2rem' }}>
            ₹{dayBookData.totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
          <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 700, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <ArrowDownLeft size={13} /> Total Credits (Inflow)
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#10b981', marginTop: '0.2rem' }}>
            ₹{dayBookData.totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>
            Net Inflow / (Outflow)
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 900, color: dayBookData.netDifference >= 0 ? '#10b981' : '#ef4444', marginTop: '0.2rem' }}>
            ₹{dayBookData.netDifference.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* ── FILTER & SEARCH BAR ── */}
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: '1 1 200px', position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
          <input
            type="text"
            className="form-control form-control-sm"
            placeholder="Search by voucher #, party name, narration..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '2rem' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', scrollbarWidth: 'none' }}>
          {['ALL', 'SALES', 'PURCHASE', 'PAYMENT', 'RECEIPT', 'CONTRA', 'JOURNAL'].map(t => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              style={{
                padding: '0.3rem 0.65rem',
                borderRadius: '6px',
                border: 'none',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: typeFilter === t ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                color: typeFilter === t ? '#fff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* ── TRANSACTIONS TABLE ── */}
      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '8px', overflow: 'hidden' }}>
        <table className="table" style={{ margin: 0, fontSize: '0.82rem' }}>
          <thead>
            <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ width: '45px', padding: '0.6rem 0.75rem' }}>#</th>
              <th style={{ width: '110px', padding: '0.6rem 0.75rem' }}>Voucher No</th>
              <th style={{ width: '100px', padding: '0.6rem 0.75rem' }}>Type</th>
              <th style={{ minWidth: '180px', padding: '0.6rem 0.75rem' }}>Party / Account Name</th>
              <th style={{ width: '130px', textAlign: 'right', padding: '0.6rem 0.75rem' }}>Debit (₹)</th>
              <th style={{ width: '130px', textAlign: 'right', padding: '0.6rem 0.75rem' }}>Credit (₹)</th>
              <th style={{ minWidth: '160px', padding: '0.6rem 0.75rem' }}>Narration</th>
              <th style={{ width: '90px', textAlign: 'center', padding: '0.6rem 0.75rem' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  Loading Day Book records from BUSY BDS...
                </td>
              </tr>
            ) : filteredVouchers.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  No transactions recorded on {date}.
                </td>
              </tr>
            ) : (
              filteredVouchers.map((v, idx) => {
                const isSale = v.vchType === 'SALES';
                const isPur = v.vchType === 'PURCHASE';
                const isPmt = v.vchType === 'PAYMENT';
                const isRec = v.vchType === 'RECEIPT';
                const isContra = v.vchType === 'CONTRA';
                const isJrn = v.vchType === 'JOURNAL';

                const badgeColor = isSale ? '#10b981' :
                                   isPur ? '#3b82f6' :
                                   isPmt ? '#ef4444' :
                                   isRec ? '#06b6d4' :
                                   isContra ? '#f59e0b' : '#8b5cf6';

                return (
                  <tr key={v.id || v.vchCode || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.55rem 0.75rem', color: 'var(--text-tertiary)' }}>
                      {idx + 1}
                    </td>

                    <td style={{ padding: '0.55rem 0.75rem', fontWeight: 700 }}>
                      {v.vchNo}
                    </td>

                    <td style={{ padding: '0.55rem 0.75rem' }}>
                      <span style={{
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        padding: '0.15rem 0.45rem',
                        borderRadius: '4px',
                        background: `${badgeColor}15`,
                        color: badgeColor
                      }}>
                        {v.vchType}
                      </span>
                    </td>

                    <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600 }}>
                      {v.partyName}
                    </td>

                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700, color: v.debitAmt ? '#ef4444' : 'var(--text-tertiary)' }}>
                      {v.debitAmt ? `₹${v.debitAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                    </td>

                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700, color: v.creditAmt ? '#10b981' : 'var(--text-tertiary)' }}>
                      {v.creditAmt ? `₹${v.creditAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                    </td>

                    <td style={{ padding: '0.55rem 0.75rem', color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
                      {v.narration || '—'}
                    </td>

                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            const amt = v.creditAmt || v.debitAmt || 0;
                            setPrintVoucher({
                              vchNo: v.vchNo || 'VCH',
                              date: v.date,
                              partyName: v.partyName || 'Cash Sale',
                              totalAmt: amt,
                              items: v.items && v.items.length > 0 ? v.items.map(it => ({
                                name: it.itemName || it.name || it.itemCode,
                                qty: it.qty || 1,
                                price: it.price || it.rate || amt,
                                amount: it.amount || amt,
                                unit: it.unit || 'PCS'
                              })) : [
                                {
                                  name: `${v.vchType} - ${v.partyName || 'General Transaction'}`,
                                  qty: 1,
                                  price: amt,
                                  amount: amt,
                                  unit: 'NOS'
                                }
                              ],
                              paymentMode: v.vchType === 'SALES' ? 'CASH' : v.vchType
                            });
                          }}
                          className="btn btn-ghost btn-sm"
                          style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', color: '#10b981' }}
                          title="Print Tax Invoice / POS Slip"
                        >
                          <Printer size={12} /> Slip
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (typeof onEditVoucher === 'function') {
                              onEditVoucher({
                                vchCode: v.vchCode,
                                vchNo: v.vchNo,
                                vchType: v.vchType
                              });
                            }
                          }}
                          className="btn btn-ghost btn-sm"
                          style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', color: 'var(--accent-primary)' }}
                          title="Edit in Voucher Studio"
                        >
                          <Edit3 size={12} /> Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── INVOICE SLIP & THERMAL PRINT MODAL ── */}
      <InvoiceSlipModal
        isOpen={!!printVoucher}
        onClose={() => setPrintVoucher(null)}
        billData={printVoucher}
        selectedCompany={selectedCompany}
      />

    </div>
  );
}


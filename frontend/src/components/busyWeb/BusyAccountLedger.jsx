/* eslint-disable react/prop-types */
import React, { useState, useEffect } from 'react';
import { 
  BookOpen, Search, Calendar, Printer, Download, RefreshCw, 
  ArrowUpRight, ArrowDownLeft, Edit3, User, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';

export default function BusyAccountLedger({ initialAccountCode, onEditVoucher }) {
  const { selectedCompany } = useAuth();
  const companyCode = selectedCompany?.companyCode || selectedCompany?.code || '';

  // Accounts list
  const [accounts, setAccounts] = useState([]);
  const [selectedAccountCode, setSelectedAccountCode] = useState(initialAccountCode || '');
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    // Default to start of current Indian FY (1st April)
    const fyYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return `${fyYear}-04-01`;
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [loading, setLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(25);
  const [ledgerData, setLedgerData] = useState({
    entries: [],
    openingBalance: 0,
    openingDrCr: 'Dr',
    totalDebit: 0,
    totalCredit: 0,
    closingBalance: 0,
    closingDrCr: 'Dr'
  });

  // Fetch Accounts List
  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
        const res = await fetch(`/api/busy-web/accounts?companyCode=${companyCode}`, {
          headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': companyCode }
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.accounts)) {
          setAccounts(data.accounts);
          if (!selectedAccountCode && data.accounts.length > 0) {
            setSelectedAccountCode(data.accounts[0].masterCode || data.accounts[0].id);
          }
        }
      } catch (_) {}
    };
    fetchAccounts();
  }, [companyCode]);

  // Fetch Ledger Statement
  const fetchLedger = async () => {
    if (!selectedAccountCode) return;
    setLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const res = await fetch(
        `/api/busy-web/account-ledger?accountCode=${selectedAccountCode}&startDate=${startDate}&endDate=${endDate}&companyCode=${companyCode}`,
        {
          headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': companyCode }
        }
      );
      const data = await res.json();
      if (data.success) {
        setLedgerData(data);
      } else {
        toast.error(data.error || 'Failed to fetch Account Ledger');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setVisibleCount(25);
    fetchLedger();
  }, [selectedAccountCode, startDate, endDate, companyCode]);

  const entriesList = Array.isArray(ledgerData.entries) ? ledgerData.entries : [];
  const displayedEntries = entriesList.slice(0, visibleCount);

  const selectedAccountObj = accounts.find(a => String(a.masterCode) === String(selectedAccountCode) || String(a.id) === String(selectedAccountCode)) || {};

  const handlePrint = () => {
    window.print();
  };

  const handleExportCSV = () => {
    if (!ledgerData.entries?.length) {
      toast.error('No transactions to export');
      return;
    }
    const headers = ['Date', 'VoucherNo', 'Type', 'Particulars', 'Debit', 'Credit', 'Balance', 'Dr/Cr', 'Narration'];
    const rows = ledgerData.entries.map(e => [
      e.date?.slice(0, 10),
      e.vchNo,
      e.vchType,
      `"${e.particulars}"`,
      e.debit || 0,
      e.credit || 0,
      e.runningBalance || 0,
      e.runningDrCr || 'Dr',
      `"${(e.narration || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Ledger_${selectedAccountObj.name || selectedAccountCode}_${startDate}_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Account Ledger exported to CSV');
  };

  return (
    <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── HEADER ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <BookOpen size={18} color="var(--accent-primary)" />
            Account Ledger (Statement of Account)
          </h2>
          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            Complete audit statement with running Dr/Cr balance matching Busy Desktop format and 1-click drill-down to edit any voucher.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchLedger}
            disabled={loading}
            className="btn btn-secondary btn-sm"
            title="Refresh Ledger"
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

      {/* ── SELECTION CONTROLS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', background: 'var(--bg-secondary)', padding: '0.85rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
        <div>
          <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
            Select Account Head *
          </label>
          <select
            className="form-control form-control-sm"
            value={selectedAccountCode}
            onChange={(e) => setSelectedAccountCode(e.target.value)}
            style={{ fontWeight: 700 }}
          >
            {accounts.map(acc => (
              <option key={acc.masterCode || acc.id} value={acc.masterCode || acc.id}>
                {acc.name} ({acc.parentGrp || 'General'})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
            From Date
          </label>
          <input
            type="date"
            className="form-control form-control-sm"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>

        <div>
          <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
            To Date
          </label>
          <input
            type="date"
            className="form-control form-control-sm"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
      </div>

      {/* ── SUMMARY KPIS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
        <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>
            Opening Balance
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
            ₹{ledgerData.openingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} {ledgerData.openingDrCr}
          </div>
        </div>

        <div style={{ background: 'rgba(239, 68, 68, 0.08)', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
          <div style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 700, textTransform: 'uppercase' }}>
            Total Debit (+)
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ef4444', marginTop: '0.2rem' }}>
            ₹{ledgerData.totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
          <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 700, textTransform: 'uppercase' }}>
            Total Credit (-)
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#10b981', marginTop: '0.2rem' }}>
            ₹{ledgerData.totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
          <div style={{ fontSize: '0.7rem', color: '#3b82f6', fontWeight: 700, textTransform: 'uppercase' }}>
            Closing Balance
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#3b82f6', marginTop: '0.2rem' }}>
            ₹{ledgerData.closingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} {ledgerData.closingDrCr}
          </div>
        </div>
      </div>

      {/* ── TRANSACTIONS TABLE ── */}
      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '8px', overflowX: 'auto', width: '100%' }}>
        <table className="table" style={{ margin: 0, fontSize: '0.82rem', minWidth: '920px' }}>
          <thead>
            <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ width: '90px', padding: '0.6rem 0.75rem' }}>Date</th>
              <th style={{ width: '100px', padding: '0.6rem 0.75rem' }}>Vch No</th>
              <th style={{ width: '90px', padding: '0.6rem 0.75rem' }}>Type</th>
              <th style={{ minWidth: '180px', padding: '0.6rem 0.75rem' }}>Particulars</th>
              <th style={{ width: '120px', textAlign: 'right', padding: '0.6rem 0.75rem' }}>Debit (₹)</th>
              <th style={{ width: '120px', textAlign: 'right', padding: '0.6rem 0.75rem' }}>Credit (₹)</th>
              <th style={{ width: '130px', textAlign: 'right', padding: '0.6rem 0.75rem' }}>Balance (₹)</th>
              <th style={{ minWidth: '160px', padding: '0.6rem 0.75rem' }}>Narration</th>
              <th style={{ width: '70px', textAlign: 'center', padding: '0.6rem 0.75rem' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {/* Opening Balance Row */}
            <tr style={{ background: 'rgba(0,0,0,0.02)', fontWeight: 700, borderBottom: '1px solid var(--border-subtle)' }}>
              <td style={{ padding: '0.55rem 0.75rem' }}>{startDate}</td>
              <td style={{ padding: '0.55rem 0.75rem' }}>—</td>
              <td style={{ padding: '0.55rem 0.75rem' }}>OPENING</td>
              <td style={{ padding: '0.55rem 0.75rem' }}>To Opening Balance b/f</td>
              <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>
                {ledgerData.openingDrCr === 'Dr' ? `₹${ledgerData.openingBalance.toFixed(2)}` : '—'}
              </td>
              <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>
                {ledgerData.openingDrCr === 'Cr' ? `₹${ledgerData.openingBalance.toFixed(2)}` : '—'}
              </td>
              <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', color: '#3b82f6' }}>
                ₹{ledgerData.openingBalance.toFixed(2)} {ledgerData.openingDrCr}
              </td>
              <td colSpan={2} style={{ padding: '0.55rem 0.75rem', color: 'var(--text-tertiary)' }}>
                Balance brought forward
              </td>
            </tr>

            {loading ? (
              <tr>
                <td colSpan={9} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  Loading statement records from BUSY BDS...
                </td>
              </tr>
            ) : entriesList.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  No transactions recorded for this account in the selected date range.
                </td>
              </tr>
            ) : (
              displayedEntries.map((e, idx) => (
                <tr key={e.id || e.vchCode || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '0.55rem 0.75rem' }}>
                    {e.date?.slice(0, 10)}
                  </td>
                  <td style={{ padding: '0.55rem 0.75rem', fontWeight: 700 }}>
                    {e.vchNo}
                  </td>
                  <td style={{ padding: '0.55rem 0.75rem' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '0.15rem 0.4rem', borderRadius: '4px', background: 'var(--bg-secondary)' }}>
                      {e.vchType}
                    </span>
                  </td>
                  <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600 }}>
                    {e.particulars}
                  </td>
                  <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700, color: e.debit ? '#ef4444' : 'var(--text-tertiary)' }}>
                    {e.debit ? `₹${e.debit.toFixed(2)}` : '—'}
                  </td>
                  <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700, color: e.credit ? '#10b981' : 'var(--text-tertiary)' }}>
                    {e.credit ? `₹${e.credit.toFixed(2)}` : '—'}
                  </td>
                  <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 800 }}>
                    ₹{Math.abs(e.runningBalance || 0).toFixed(2)} {e.runningDrCr}
                  </td>
                  <td style={{ padding: '0.55rem 0.75rem', color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
                    {e.narration || '—'}
                  </td>
                  <td style={{ padding: '0.55rem 0.75rem', textAlign: 'center' }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof onEditVoucher === 'function') {
                          onEditVoucher({
                            vchCode: e.vchCode,
                            vchNo: e.vchNo,
                            vchType: e.vchType
                          });
                        }
                      }}
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                      title="Edit in Voucher Studio"
                    >
                      <Edit3 size={12} /> Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {/* Footer Total */}
          <tfoot>
            <tr style={{ background: 'var(--bg-secondary)', fontWeight: 800 }}>
              <td colSpan={4} style={{ padding: '0.75rem', textAlign: 'right' }}>
                Period Totals & Closing Balance:
              </td>
              <td style={{ padding: '0.75rem', textAlign: 'right', color: '#ef4444' }}>
                ₹{ledgerData.totalDebit.toFixed(2)}
              </td>
              <td style={{ padding: '0.75rem', textAlign: 'right', color: '#10b981' }}>
                ₹{ledgerData.totalCredit.toFixed(2)}
              </td>
              <td style={{ padding: '0.75rem', textAlign: 'right', color: '#3b82f6' }}>
                ₹{ledgerData.closingBalance.toFixed(2)} {ledgerData.closingDrCr}
              </td>
              <td colSpan={2} style={{ padding: '0.75rem', color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
                Closing Balance c/f
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {entriesList.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
          <span>Showing {displayedEntries.length} of {entriesList.length} ledger entries</span>
          {entriesList.length > 25 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              {visibleCount < entriesList.length && (
                <>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(v => Math.min(entriesList.length, v + 25))}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.74rem' }}
                  >
                    Show 25 More ({Math.min(25, entriesList.length - visibleCount)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(entriesList.length)}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem' }}
                  >
                    Show All ({entriesList.length})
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
}

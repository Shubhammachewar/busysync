import React, { useState, useEffect } from 'react';
import { 
  X, User, Phone, MapPin, Building2, CreditCard, 
  RefreshCw, CheckCircle2, AlertCircle, FileText, 
  Printer, Send, ArrowRight, TrendingUp, TrendingDown,
  Calendar, Hash, IndianRupee, Eye, ExternalLink, ChevronDown, ChevronUp
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function PartyLedgerPeekModal({ 
  partyCode, 
  partyName: fallbackName,
  isOpen, 
  onClose,
  onOpenModifyParty
}) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [expandedEntryId, setExpandedEntryId] = useState(null);

  useEffect(() => {
    if (isOpen && partyCode) {
      fetchLedger();
    } else {
      setData(null);
      setError(null);
      setExpandedEntryId(null);
    }
  }, [isOpen, partyCode]);

  const fetchLedger = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const res = await fetch(`/api/busy-web/account/${encodeURIComponent(partyCode)}/ledger-peek`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.error || 'Failed to load party ledger from BDS');
      }
      setData(result);
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const closingBal = data?.closingBalance || 0;
  const isDebit = closingBal > 0;
  const isZero = closingBal === 0;

  const handleSendWhatsApp = () => {
    const mobile = data?.mobileNo?.replace(/\D/g, '') || '';
    if (!mobile || mobile.length < 10) {
      toast.error('No valid 10-digit mobile number found for this party');
      return;
    }
    const cleanNum = mobile.length === 10 ? `91${mobile}` : mobile;
    const msg = `Dear ${data?.partyName || 'Customer'},\nYour current ledger balance with us is ₹${Math.abs(closingBal).toLocaleString('en-IN')} ${isDebit ? 'Dr (Payable)' : (isZero ? 'NIL' : 'Cr')}.\nThank you for your business!`;
    const url = `https://wa.me/${cleanNum}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem'
      }}
      onClick={onClose}
    >
      <div 
        className="content-card"
        style={{
          width: '100%',
          maxWidth: 960,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-elevated, #1e293b)',
          border: '1px solid var(--border-subtle, #334155)',
          borderRadius: 'var(--radius-lg, 12px)',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--border-subtle, #334155)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-secondary, #0f172a)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: 40,
              height: 40,
              borderRadius: 'var(--radius-md, 8px)',
              background: 'rgba(99, 102, 241, 0.15)',
              color: '#818cf8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <User size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary, #f8fafc)' }}>
                  {data?.partyName || fallbackName || `Party #${partyCode}`}
                </h3>
                {data?.parentGroup && (
                  <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                    {data.parentGroup}
                  </span>
                )}
                <code style={{ fontSize: '0.72rem', background: 'rgba(255,255,255,0.06)', padding: '0.1rem 0.35rem', borderRadius: 4, color: 'var(--text-tertiary)' }}>
                  Code: {partyCode}
                </code>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.2rem', fontSize: '0.8rem', color: 'var(--text-secondary, #94a3b8)' }}>
                {data?.mobileNo && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Phone size={12} /> {data.mobileNo}
                  </span>
                )}
                {data?.gstNo && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={12} color="#10b981" /> GSTIN: {data.gstNo}
                  </span>
                )}
                {data?.address && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <MapPin size={12} /> {data.address}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={fetchLedger}
              disabled={loading}
              className="btn btn-secondary btn-sm"
              title="Refresh Live from BDS"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            {onOpenModifyParty && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModifyParty(partyCode);
                }}
                className="btn btn-secondary btn-sm"
                title="Edit Master Details"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <ExternalLink size={13} />
                <span>Edit Master</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{ padding: '0.4rem', color: 'var(--text-tertiary)' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1 }}>
          
          {loading && !data && (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 0.75rem', color: 'var(--accent-primary)' }} />
              <div>Fetching real-time ledger &amp; transactions from Busy BDS...</div>
            </div>
          )}

          {error && (
            <div style={{
              padding: '1rem',
              borderRadius: 'var(--radius-md, 8px)',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              color: '#f87171',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem'
            }}>
              <AlertCircle size={20} />
              <div>
                <strong>Error fetching ledger:</strong> {error}
              </div>
            </div>
          )}

          {data && (
            <>
              {/* 4 KPI Balances */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '0.75rem'
              }}>
                {/* Closing Balance (Hero) */}
                <div className="stat-card" style={{
                  background: isDebit 
                    ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(185, 28, 28, 0.05) 100%)'
                    : isZero 
                      ? 'linear-gradient(135deg, rgba(148, 163, 184, 0.12) 0%, rgba(71, 85, 105, 0.05) 100%)'
                      : 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.05) 100%)',
                  border: `1px solid ${isDebit ? 'rgba(239, 68, 68, 0.35)' : isZero ? 'rgba(148, 163, 184, 0.25)' : 'rgba(16, 185, 129, 0.35)'}`
                }}>
                  <div className="stat-icon" style={{
                    background: isDebit ? 'rgba(239, 68, 68, 0.2)' : isZero ? 'rgba(148, 163, 184, 0.2)' : 'rgba(16, 185, 129, 0.2)',
                    color: isDebit ? '#ef4444' : isZero ? '#94a3b8' : '#10b981'
                  }}>
                    <IndianRupee size={20} />
                  </div>
                  <div className="stat-body">
                    <span className="stat-label">Net Ledger Balance</span>
                    <span className="stat-value" style={{ color: isDebit ? '#f87171' : isZero ? '#cbd5e1' : '#34d399' }}>
                      ₹{Math.abs(closingBal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="stat-meta">
                      {isDebit ? '⚠️ Receivable (Debit Outstanding)' : isZero ? '✓ Settled (Nil Balance)' : '🟢 Advance / Payable (Credit)'}
                    </span>
                  </div>
                </div>

                {/* Opening Balance */}
                <div className="stat-card">
                  <div className="stat-icon" style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#818cf8' }}>
                    <Calendar size={18} />
                  </div>
                  <div className="stat-body">
                    <span className="stat-label">Opening Balance</span>
                    <span className="stat-value" style={{ fontSize: '1.25rem' }}>
                      ₹{Math.abs(data.openingBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="stat-meta">
                      {(data.openingBalance || 0) >= 0 ? 'Debit (Dr)' : 'Credit (Cr)'}
                    </span>
                  </div>
                </div>

                {/* Total Debits (Sales) */}
                <div className="stat-card">
                  <div className="stat-icon" style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444' }}>
                    <TrendingUp size={18} />
                  </div>
                  <div className="stat-body">
                    <span className="stat-label">Total Debits (Billed)</span>
                    <span className="stat-value" style={{ fontSize: '1.25rem', color: '#f87171' }}>
                      ₹{(data.totalDebit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="stat-meta">Invoices &amp; Charges</span>
                  </div>
                </div>

                {/* Total Credits (Receipts) */}
                <div className="stat-card">
                  <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
                    <TrendingDown size={18} />
                  </div>
                  <div className="stat-body">
                    <span className="stat-label">Total Credits (Paid)</span>
                    <span className="stat-value" style={{ fontSize: '1.25rem', color: '#34d399' }}>
                      ₹{(data.totalCredit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="stat-meta">Receipts &amp; Returns</span>
                  </div>
                </div>
              </div>

              {/* Transactions Ledger Table */}
              <div>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '0.65rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    <FileText size={16} color="var(--accent-primary)" />
                    <span>Recent Transactions ({data.entries?.length || 0})</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                    Credit Terms: {data.creditDays || 30} Days &bull; Limit: ₹{data.creditLimit || 0}
                  </div>
                </div>

                <div className="table-container" style={{ border: '1px solid var(--border-subtle, #334155)', borderRadius: 'var(--radius-md, 8px)' }}>
                  <table className="page-table" style={{ width: '100%', fontSize: '0.82rem' }}>
                    <thead>
                      <tr>
                        <th style={{ width: 100 }}>Date</th>
                        <th style={{ width: 140 }}>Voucher No</th>
                        <th style={{ width: 110 }}>Type</th>
                        <th style={{ textAlign: 'right', width: 110 }}>Debit (₹)</th>
                        <th style={{ textAlign: 'right', width: 110 }}>Credit (₹)</th>
                        <th style={{ textAlign: 'right', width: 120 }}>Running Bal (₹)</th>
                        <th style={{ width: 60, textAlign: 'center' }}>Items</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!data.entries || data.entries.length === 0) ? (
                        <tr>
                          <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>
                            No transactions recorded for this party
                          </td>
                        </tr>
                      ) : (
                        data.entries.map((entry, idx) => {
                          const isExpanded = expandedEntryId === (entry.id || idx);
                          const hasItems = Array.isArray(entry.items) && entry.items.length > 0;
                          const rawDate = entry.date ? new Date(entry.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
                          
                          return (
                            <React.Fragment key={entry.id || idx}>
                              <tr style={{ background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)' }}>
                                <td style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{rawDate}</td>
                                <td>
                                  <strong style={{ color: 'var(--text-primary)' }}>
                                    {entry.vchNo || (entry.type === 'OPENING_BALANCE' ? '— Initial —' : 'Direct BDS')}
                                  </strong>
                                </td>
                                <td>
                                  <span className={`badge ${
                                    entry.type === 'SALES' ? 'badge-primary' :
                                    entry.type === 'RECEIPT' || entry.type === 'POS_SETTLEMENT' ? 'badge-success' :
                                    entry.type === 'PURCHASE' ? 'badge-warning' :
                                    entry.type === 'OPENING_BALANCE' ? 'badge-secondary' : 'badge-info'
                                  }`} style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem' }}>
                                    {entry.type}
                                  </span>
                                </td>
                                <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: entry.debit ? 700 : 400, color: entry.debit ? '#f87171' : 'var(--text-tertiary)' }}>
                                  {entry.debit ? `₹${Number(entry.debit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                                </td>
                                <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: entry.credit ? 700 : 400, color: entry.credit ? '#34d399' : 'var(--text-tertiary)' }}>
                                  {entry.credit ? `₹${Number(entry.credit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                                </td>
                                <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 800, color: entry.runningBalance > 0 ? '#f87171' : entry.runningBalance < 0 ? '#34d399' : '#94a3b8' }}>
                                  ₹{Math.abs(entry.runningBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} {entry.runningBalance > 0 ? 'Dr' : entry.runningBalance < 0 ? 'Cr' : ''}
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  {hasItems ? (
                                    <button
                                      type="button"
                                      onClick={() => setExpandedEntryId(isExpanded ? null : (entry.id || idx))}
                                      className="btn btn-ghost btn-sm"
                                      style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem' }}
                                      title="Toggle item details"
                                    >
                                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                    </button>
                                  ) : '—'}
                                </td>
                              </tr>

                              {/* Expanded Item Row */}
                              {isExpanded && hasItems && (
                                <tr style={{ background: 'rgba(99, 102, 241, 0.05)' }}>
                                  <td colSpan={7} style={{ padding: '0.65rem 1rem' }}>
                                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '0.35rem', fontWeight: 700 }}>
                                      📦 Line Items Billed:
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                      {entry.items.map((it, iIdx) => (
                                        <div key={iIdx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', borderBottom: '1px dashed rgba(255,255,255,0.06)', paddingBottom: '0.2rem' }}>
                                          <span>
                                            <strong>{it.itemName || it.itemCode}</strong>
                                            {it.batchNumber && <span style={{ marginLeft: 6, color: 'var(--text-tertiary)' }}>(Batch: {it.batchNumber})</span>}
                                          </span>
                                          <span style={{ fontFamily: 'monospace' }}>
                                            {it.qty} &times; ₹{it.rate} = <strong>₹{it.amount}</strong>
                                          </span>
                                        </div>
                                      ))}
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
              </div>
            </>
          )}

        </div>

        {/* Footer Actions */}
        <div style={{
          padding: '1rem 1.5rem',
          borderTop: '1px solid var(--border-subtle, #334155)',
          background: 'var(--bg-secondary, #0f172a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#22c55e' }}
            >
              <Send size={13} />
              <span>Share Balance on WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Printer size={13} />
              <span>Print Statement</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-primary btn-sm"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


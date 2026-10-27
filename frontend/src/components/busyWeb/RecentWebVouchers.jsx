import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  FileText, Search, RefreshCw, ShoppingCart, Receipt, 
  CheckCircle2, Clock, Calendar, User, TrendingUp, Truck, Layers, ArrowLeftRight, Edit3, RotateCcw, Wallet
} from 'lucide-react';

export default function RecentWebVouchers({ selectedCompany, refreshTrigger, onModifyVoucher }) {
  const [vouchers, setVouchers] = useState([]);
  const [stats, setStats] = useState({ 
    totalOrders: 0, 
    totalSalesBills: 0,
    totalPurchaseBills: 0,
    totalReceipts: 0,
    totalStockTransfers: 0,
    totalOrdersAmt: 0, 
    totalSalesBillsAmt: 0,
    totalPurchaseBillsAmt: 0,
    totalReceiptsAmt: 0,
    totalStockTransfersAmt: 0
  });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const fetchRecentVouchers = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const params = new URLSearchParams();
      if (selectedCompany?.id) params.append('companyId', selectedCompany.id);
      if (compCode) params.append('companyCode', compCode);

      const res = await fetch(`/api/busy-web/vouchers/recent?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        }
      });
      const data = await res.json();
      if (data && data.success) {
        setVouchers(data.vouchers || []);
        if (data.stats) setStats(data.stats);
      }
    } catch (err) {
      console.error('Failed to load recent vouchers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecentVouchers();
  }, [selectedCompany, refreshTrigger]);

  const filteredVouchers = useMemo(() => {
    return vouchers.filter(v => {
      const matchSearch = !search.trim() ||
        (v.partyName || '').toLowerCase().includes(search.toLowerCase()) ||
        (v.vchNo || '').toLowerCase().includes(search.toLowerCase()) ||
        (v.refBillNo || '').toLowerCase().includes(search.toLowerCase()) ||
        (v.shortNarration || '').toLowerCase().includes(search.toLowerCase());
      const matchType = typeFilter === 'ALL' || v.type === typeFilter;
      return matchSearch && matchType;
    });
  }, [vouchers, search, typeFilter]);

  const renderTypeBadge = (type) => {
    switch (type) {
      case 'Sale':
        return <span className="badge badge-primary" style={{ gap: '0.3rem' }}><FileText size={12} /> Sales Bill</span>;
      case 'Purchase':
        return <span className="badge badge-warning" style={{ gap: '0.3rem' }}><Truck size={12} /> Purchase Bill</span>;
      case 'Sales Return':
      case 'Credit Note':
        return <span className="badge badge-purple" style={{ gap: '0.3rem' }}><RotateCcw size={12} /> Credit Note</span>;
      case 'Purchase Return':
      case 'Debit Note':
        return <span className="badge badge-amber" style={{ gap: '0.3rem' }}><Truck size={12} /> Debit Note</span>;
      case 'Payment':
        return <span className="badge badge-danger" style={{ gap: '0.3rem' }}><Wallet size={12} /> Payment / Exp</span>;
      case 'Contra':
        return <span className="badge badge-success" style={{ gap: '0.3rem' }}><ArrowLeftRight size={12} /> Contra</span>;
      case 'Sales Order':
        return <span className="badge badge-success" style={{ gap: '0.3rem' }}><ShoppingCart size={12} /> Sales Order</span>;
      case 'Receipt':
        return <span className="badge badge-info" style={{ gap: '0.3rem' }}><Receipt size={12} /> Receipt</span>;
      case 'Stock Transfer':
        return <span className="badge badge-primary" style={{ gap: '0.3rem', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.3)' }}><ArrowLeftRight size={12} /> Stock Transfer</span>;
      default:
        return <span className="badge badge-neutral">{type}</span>;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── TOP STATS ROW (SYSTEM KPI CARDS) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        
        {/* Sales Bills Card */}
        <div className="stat-card" onClick={() => setTypeFilter('Sale')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon purple">
            <FileText size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">Sales Invoices</span>
            <span className="stat-value">{stats.totalSalesBills || 0}</span>
            <span className="stat-meta positive">
              ₹{(stats.totalSalesBillsAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} Invoiced
            </span>
          </div>
        </div>

        {/* Purchase Bills Card */}
        <div className="stat-card" onClick={() => setTypeFilter('Purchase')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon amber">
            <Truck size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">Purchase Inward</span>
            <span className="stat-value">{stats.totalPurchaseBills || 0}</span>
            <span className="stat-meta">
              ₹{(stats.totalPurchaseBillsAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} Inward
            </span>
          </div>
        </div>

        {/* Stock Transfers Card */}
        <div className="stat-card" onClick={() => setTypeFilter('Stock Transfer')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon sky" style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6' }}>
            <ArrowLeftRight size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">Stock Transfers</span>
            <span className="stat-value">{stats.totalStockTransfers || 0}</span>
            <span className="stat-meta">
              ₹{(stats.totalStockTransfersAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} Shifted
            </span>
          </div>
        </div>

        {/* Total Orders Card */}
        <div className="stat-card" onClick={() => setTypeFilter('Sales Order')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon green">
            <ShoppingCart size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">Sales Orders</span>
            <span className="stat-value">{stats.totalOrders || 0}</span>
            <span className="stat-meta positive">
              ₹{(stats.totalOrdersAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} Booked
            </span>
          </div>
        </div>

        {/* Total Receipts Card */}
        <div className="stat-card" onClick={() => setTypeFilter('Receipt')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon sky">
            <Receipt size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">Payment Receipts</span>
            <span className="stat-value">{stats.totalReceipts || 0}</span>
            <span className="stat-meta positive">
              ₹{(stats.totalReceiptsAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} Collected
            </span>
          </div>
        </div>

      </div>

      {/* ── CONTENT CARD: SEARCH & REGISTER TABLE ── */}
      <div className="content-card">
        
        {/* Header with Search and Filter */}
        <div className="content-card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: 260 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search by party, voucher #, supplier bill #, narration..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 0.85rem 0.45rem 2rem',
                  fontSize: '0.82rem'
                }}
              />
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: '2px' }}>
              {[
                { id: 'ALL', label: 'All Vouchers' },
                { id: 'Sale', label: '🧾 Sales Bills' },
                { id: 'Purchase', label: '📥 Purchase Bills' },
                { id: 'Payment', label: '💸 Payments' },
                { id: 'Receipt', label: '💳 Receipts' },
                { id: 'Contra', label: '🏦 Contra' },
                { id: 'Sales Return', label: '🔄 Credit Notes' },
                { id: 'Purchase Return', label: '📤 Debit Notes' },
                { id: 'Stock Transfer', label: '🔁 Transfers' }
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTypeFilter(t.id)}
                  className={`btn btn-sm ${typeFilter === t.id ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={fetchRecentVouchers}
            disabled={loading}
            className="btn btn-secondary btn-sm"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} style={{ marginRight: 4 }} />
            {loading ? 'Refreshing...' : 'Refresh Register'}
          </button>
        </div>

        {/* Table Body */}
        <div className="content-card-body no-pad" style={{ overflowX: 'auto' }}>
          <table className="page-table">
            <thead>
              <tr>
                <th style={{ width: 105 }}>Date</th>
                <th style={{ width: 130 }}>Voucher No</th>
                <th style={{ width: 140 }}>Type</th>
                <th>Party / Customer / Vendor</th>
                <th style={{ width: 130 }}>Details / Items</th>
                <th className="text-right" style={{ width: 140 }}>Amount (₹)</th>
                <th style={{ minWidth: 160 }}>Narration</th>
                <th className="text-center" style={{ width: 120 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredVouchers.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    {loading ? 'Loading vouchers...' : 'No web-generated vouchers recorded yet.'}
                  </td>
                </tr>
              ) : (
                filteredVouchers.map(v => {
                  const isOrder = v.type === 'Sales Order';
                  const isSale = v.type === 'Sale';
                  const isPurchase = v.type === 'Purchase';

                  return (
                    <tr key={v.id || v.vchCode}>
                      <td className="muted">
                        {new Date(v.date).toLocaleDateString('en-IN')}
                      </td>

                      <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)' }}>
                        <div>{v.vchNo || '—'}</div>
                        {v.refBillNo && (
                          <div style={{ fontSize: '0.7rem', color: 'var(--accent-warning)', fontWeight: 500 }}>
                            Vendor Inv: #{v.refBillNo}
                          </div>
                        )}
                      </td>

                      <td>
                        {renderTypeBadge(v.type)}
                      </td>

                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{v.partyName}</div>
                        {v.mobileNo && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>📞 {v.mobileNo}</div>
                        )}
                      </td>

                      <td className="muted">
                        {(isOrder || isSale || isPurchase) ? (
                          <span>{v.items?.length || 1} items</span>
                        ) : (
                          <span>{v.instType || 'Cash'} {v.instNo ? `(${v.instNo})` : ''}</span>
                        )}
                      </td>

                      <td className="text-right" style={{ 
                        fontWeight: 700, 
                        fontSize: '0.92rem', 
                        color: isSale ? 'var(--accent-primary)' : isPurchase ? 'var(--accent-warning)' : isOrder ? 'var(--accent-success)' : 'var(--accent-info)' 
                      }}>
                        ₹{(v.totalAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>

                      <td className="muted" style={{ fontSize: '0.8rem' }}>
                        {v.shortNarration || '—'}
                      </td>

                      <td className="text-center">
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span className="badge badge-success" style={{ gap: '0.25rem', padding: '0.2rem 0.5rem' }}>
                            <CheckCircle2 size={12} /> Saved
                          </span>
                          {onModifyVoucher && (
                            <button
                              type="button"
                              onClick={() => onModifyVoucher(v)}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                              title="Modify this voucher directly in Busy BDS"
                            >
                              <Edit3 size={11} /> Modify
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

      </div>

    </div>
  );
}

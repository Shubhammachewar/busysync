import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, Zap, FileText, RotateCcw, Truck, Wallet, 
  ArrowLeftRight, Edit3, Users, Package, ClipboardList,
  UserPlus, Plus, History, ArrowRight, CornerDownLeft,
  X, ChevronRight, IndianRupee, Phone, CheckCircle2,
  Tag, Calendar, Eye
} from 'lucide-react';

export default function GlobalCommandPalette({ 
  isOpen, 
  onClose, 
  onSelectTab,
  onOpenModifyParty,
  onOpenModifyItem,
  onOpenModifyVoucher,
  onOpenLedgerPeek,
  onOpenQuickAddParty,
  onOpenQuickAddItem
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ parties: [], items: [], vouchers: [] });
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Quick Action Navigation Workspaces & Direct Master Actions
  const NAVIGATION_ACTIONS = [
    { id: 'QUICK_ADD_PARTY', label: 'Create New Party Master (Sundry Debtor / Creditor)', category: 'Quick Create', icon: <UserPlus size={14} color="#ec4899" />, shortcut: '+ Party' },
    { id: 'QUICK_ADD_ITEM', label: 'Create New Item Master (Inventory Master)', category: 'Quick Create', icon: <Plus size={14} color="#14b8a6" />, shortcut: '+ Item' },
    { id: 'POS', label: 'Quick POS Counter', category: 'Billing', icon: <Zap size={14} color="#f59e0b" />, shortcut: 'POS' },
    { id: 'SALES_BILL', label: 'Sales Bill (Invoice)', category: 'Billing', icon: <FileText size={14} color="#6366f1" />, shortcut: 'Sales' },
    { id: 'SALES_RETURN', label: 'Sales Return & Credit Note', category: 'Billing', icon: <RotateCcw size={14} color="#ec4899" />, shortcut: 'Return' },
    { id: 'PURCHASE_BILL', label: 'Purchase Inward Bill', category: 'Purchases', icon: <Truck size={14} color="#3b82f6" />, shortcut: 'Inward' },
    { id: 'PURCHASE_RETURN', label: 'Purchase Return (Debit Note)', category: 'Purchases', icon: <Truck size={14} color="#ef4444" />, shortcut: 'Debit Note' },
    { id: 'PAYMENT', label: 'Supplier Payment & Expenses', category: 'Banking', icon: <Wallet size={14} color="#eab308" />, shortcut: 'Payment' },
    { id: 'CONTRA', label: 'Contra & Cash Register', category: 'Banking', icon: <ArrowLeftRight size={14} color="#10b981" />, shortcut: 'Contra' },
    { id: 'VOUCHER_MODIFY', label: 'Universal Voucher Modifier', category: 'Operations', icon: <Edit3 size={14} color="#a855f7" />, shortcut: 'Modify' },
    { id: 'BULK_PRICE', label: 'Bulk Price & Price Lists', category: 'Operations', icon: <Tag size={14} color="#06b6d4" />, shortcut: 'Price' },
    { id: 'REGISTER', label: 'Vouchers Register', category: 'Masters', icon: <ClipboardList size={14} color="#64748b" />, shortcut: 'Vouchers' },
    { id: 'PARTY_MODIFY', label: 'Party Masters Directory', category: 'Masters', icon: <Users size={14} color="#8b5cf6" />, shortcut: 'Parties' },
    { id: 'MODIFY', label: 'Item Masters Directory', category: 'Masters', icon: <Package size={14} color="#14b8a6" />, shortcut: 'Items' }
  ];

  // Auto-focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setResults({ parties: [], items: [], vouchers: [] });
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Debounced search query
  useEffect(() => {
    if (!query.trim()) {
      setResults({ parties: [], items: [], vouchers: [] });
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
        const res = await fetch(`/api/busy-web/global-search?q=${encodeURIComponent(query.trim())}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
          setResults({
            parties: data.parties || [],
            items: data.items || [],
            vouchers: data.vouchers || []
          });
          setSelectedIndex(0);
        }
      } catch (err) {
        console.error('Error in command palette search:', err);
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [query]);

  // Filter navigation actions
  const filteredNavActions = NAVIGATION_ACTIONS.filter(a => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q) || a.shortcut.toLowerCase().includes(q);
  });

  // Flat list of selectable items for keyboard navigation
  const flatSelectableList = [];
  
  filteredNavActions.forEach(a => {
    flatSelectableList.push({ type: 'NAV', data: a });
  });

  results.parties.forEach(p => {
    flatSelectableList.push({ type: 'PARTY', data: p });
  });

  results.items.forEach(it => {
    flatSelectableList.push({ type: 'ITEM', data: it });
  });

  results.vouchers.forEach(v => {
    flatSelectableList.push({ type: 'VOUCHER', data: v });
  });

  // Keyboard navigation handler (ArrowUp, ArrowDown, Enter, Escape)
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < flatSelectableList.length - 1 ? prev + 1 : 0));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : flatSelectableList.length - 1));
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (flatSelectableList[selectedIndex]) {
        executeSelection(flatSelectableList[selectedIndex]);
      }
    }
  };

  const executeSelection = (item) => {
    if (!item) return;
    onClose();

    if (item.type === 'NAV') {
      if (item.data.id === 'QUICK_ADD_PARTY') {
        if (onOpenQuickAddParty) onOpenQuickAddParty();
      } else if (item.data.id === 'QUICK_ADD_ITEM') {
        if (onOpenQuickAddItem) onOpenQuickAddItem();
      } else if (onSelectTab) {
        onSelectTab(item.data.id);
      }
    } else if (item.type === 'PARTY') {
      if (onOpenModifyParty) onOpenModifyParty(item.data.masterCode || item.data.id);
    } else if (item.type === 'ITEM') {
      if (onOpenModifyItem) onOpenModifyItem(item.data.itemCode || item.data.id);
    } else if (item.type === 'VOUCHER') {
      if (onOpenModifyVoucher) onOpenModifyVoucher(item.data.vchNo || item.data.id);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '8vh',
        paddingLeft: '1rem',
        paddingRight: '1rem'
      }}
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div 
        className="content-card"
        style={{
          width: '100%',
          maxWidth: 680,
          background: 'var(--bg-elevated, #1e293b)',
          border: '1px solid var(--border-subtle, #334155)',
          borderRadius: 'var(--radius-lg, 12px)',
          overflow: 'hidden',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.7)',
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Bar Input */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          padding: '1rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle, #334155)',
          background: 'var(--bg-secondary, #0f172a)'
        }}>
          <Search size={20} color="var(--accent-primary, #6366f1)" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, search party, item, or voucher number..."
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              fontSize: '1rem',
              color: 'var(--text-primary, #f8fafc)',
              fontWeight: 500
            }}
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="btn btn-ghost btn-sm"
              style={{ padding: '0.2rem', color: 'var(--text-tertiary)' }}
            >
              <X size={16} />
            </button>
          ) : (
            <kbd style={{
              fontSize: '0.68rem',
              padding: '0.2rem 0.45rem',
              borderRadius: 4,
              background: 'rgba(255,255,255,0.08)',
              color: 'var(--text-tertiary)',
              border: '1px solid var(--border-subtle)'
            }}>
              ESC
            </kbd>
          )}
        </div>

        {/* Quick Action Shortcuts Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.5rem 1.25rem',
          background: 'rgba(15, 23, 42, 0.6)',
          borderBottom: '1px solid var(--border-subtle, #334155)',
          overflowX: 'auto',
          scrollbarWidth: 'none'
        }}>
          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', marginRight: '0.25rem', textTransform: 'uppercase' }}>
            Quick:
          </span>
          <button
            type="button"
            onClick={() => { onClose(); if (onOpenQuickAddParty) onOpenQuickAddParty(); }}
            className="btn btn-ghost btn-sm"
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', color: '#ec4899', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid rgba(236,72,153,0.3)', borderRadius: 20 }}
          >
            <UserPlus size={12} /> + New Party
          </button>
          <button
            type="button"
            onClick={() => { onClose(); if (onOpenQuickAddItem) onOpenQuickAddItem(); }}
            className="btn btn-ghost btn-sm"
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', color: '#14b8a6', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid rgba(20,184,166,0.3)', borderRadius: 20 }}
          >
            <Plus size={12} /> + New Item
          </button>
          <button
            type="button"
            onClick={() => { onClose(); if (onSelectTab) onSelectTab('POS'); }}
            className="btn btn-ghost btn-sm"
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid rgba(245,158,11,0.25)', borderRadius: 20 }}
          >
            <Zap size={12} /> POS Counter
          </button>
          <button
            type="button"
            onClick={() => { onClose(); if (onSelectTab) onSelectTab('SALES_BILL'); }}
            className="btn btn-ghost btn-sm"
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', color: '#6366f1', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid rgba(99,102,241,0.25)', borderRadius: 20 }}
          >
            <FileText size={12} /> Sales Bill
          </button>
          <button
            type="button"
            onClick={() => { onClose(); if (onSelectTab) onSelectTab('PURCHASE_BILL'); }}
            className="btn btn-ghost btn-sm"
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', color: '#3b82f6', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid rgba(59,130,246,0.25)', borderRadius: 20 }}
          >
            <Truck size={12} /> Purchase Inward
          </button>
          <button
            type="button"
            onClick={() => { onClose(); if (onSelectTab) onSelectTab('PAYMENT'); }}
            className="btn btn-ghost btn-sm"
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', color: '#eab308', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid rgba(234,179,8,0.25)', borderRadius: 20 }}
          >
            <Wallet size={12} /> Payment
          </button>
        </div>

        {/* Results List */}
        <div 
          ref={listRef}
          style={{
            maxHeight: '60vh',
            overflowY: 'auto',
            padding: '0.65rem'
          }}
        >
          {loading && (
            <div style={{ padding: '1.25rem', textAlign: 'center', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Searching Busy ERP database...
            </div>
          )}

          {/* 1. Navigation Actions */}
          {filteredNavActions.length > 0 && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-tertiary)',
                padding: '0.35rem 0.65rem'
              }}>
                Workspaces &amp; Actions
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                {filteredNavActions.map((item, idx) => {
                  const globalIdx = idx;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <div
                      key={item.id}
                      onClick={() => executeSelection({ type: 'NAV', data: item })}
                      style={{
                        padding: '0.6rem 0.75rem',
                        borderRadius: 'var(--radius-md, 8px)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: isSelected ? 'var(--glass-bg-active, rgba(99, 102, 241, 0.15))' : 'transparent',
                        border: isSelected ? '1px solid var(--accent-primary, #6366f1)' : '1px solid transparent',
                        transition: 'all 0.1s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          background: 'rgba(255,255,255,0.05)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}>
                          {item.icon}
                        </div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {item.label}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                          &bull; {item.category}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <kbd style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                          Jump
                        </kbd>
                        <ChevronRight size={13} color="var(--text-tertiary)" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Parties / Accounts */}
          {results.parties.length > 0 && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-tertiary)',
                padding: '0.35rem 0.65rem'
              }}>
                Parties &amp; Ledgers ({results.parties.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                {results.parties.map((p, pIdx) => {
                  const globalIdx = filteredNavActions.length + pIdx;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <div
                      key={p.id || p.masterCode}
                      onClick={() => executeSelection({ type: 'PARTY', data: p })}
                      style={{
                        padding: '0.6rem 0.75rem',
                        borderRadius: 'var(--radius-md, 8px)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: isSelected ? 'var(--glass-bg-active, rgba(99, 102, 241, 0.15))' : 'transparent',
                        border: isSelected ? '1px solid var(--accent-primary, #6366f1)' : '1px solid transparent',
                        transition: 'all 0.1s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, minWidth: 0 }}>
                        <div style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          background: 'rgba(139, 92, 246, 0.15)',
                          color: '#a78bfa',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <Users size={14} />
                        </div>
                        <div style={{ minWidth: 0, overflow: 'hidden' }}>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                            {p.name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span className="badge badge-secondary" style={{ fontSize: '0.65rem' }}>{p.parentGrp || 'Account'}</span>
                            {p.mobileNo && <span><Phone size={10} style={{ display: 'inline', marginRight: 2 }} />{p.mobileNo}</span>}
                            {p.gstNo && <span style={{ color: '#10b981' }}>GSTIN: {p.gstNo}</span>}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                        {onOpenLedgerPeek && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClose();
                              onOpenLedgerPeek(p.masterCode, p.name);
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.7rem', padding: '0.2rem 0.45rem', display: 'flex', alignItems: 'center', gap: 3 }}
                            title="Peek Live Ledger"
                          >
                            <Eye size={12} /> Peek Ledger
                          </button>
                        )}
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          #{p.masterCode}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Items / Inventory */}
          {results.items.length > 0 && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-tertiary)',
                padding: '0.35rem 0.65rem'
              }}>
                Item Masters ({results.items.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                {results.items.map((it, itIdx) => {
                  const globalIdx = filteredNavActions.length + results.parties.length + itIdx;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <div
                      key={it.id || it.itemCode}
                      onClick={() => executeSelection({ type: 'ITEM', data: it })}
                      style={{
                        padding: '0.6rem 0.75rem',
                        borderRadius: 'var(--radius-md, 8px)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: isSelected ? 'var(--glass-bg-active, rgba(99, 102, 241, 0.15))' : 'transparent',
                        border: isSelected ? '1px solid var(--accent-primary, #6366f1)' : '1px solid transparent',
                        transition: 'all 0.1s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, minWidth: 0 }}>
                        <div style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          background: 'rgba(20, 184, 166, 0.15)',
                          color: '#2dd4bf',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <Package size={14} />
                        </div>
                        <div style={{ minWidth: 0, overflow: 'hidden' }}>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                            {it.name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            Code: <code>{it.itemCode}</code> &bull; Unit: {it.mainUnit || 'PCS'} &bull; Group: {it.parentGrp || 'General'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                            ₹{it.salePrice || 0}
                          </div>
                          {it.mrp ? <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>MRP: ₹{it.mrp}</div> : null}
                        </div>
                        <ChevronRight size={13} color="var(--text-tertiary)" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Vouchers */}
          {results.vouchers.length > 0 && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-tertiary)',
                padding: '0.35rem 0.65rem'
              }}>
                Vouchers &amp; Bills ({results.vouchers.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                {results.vouchers.map((v, vIdx) => {
                  const globalIdx = filteredNavActions.length + results.parties.length + results.items.length + vIdx;
                  const isSelected = selectedIndex === globalIdx;
                  const rawDate = v.date ? new Date(v.date).toLocaleDateString('en-IN') : 'Recent';
                  return (
                    <div
                      key={v.id}
                      onClick={() => executeSelection({ type: 'VOUCHER', data: v })}
                      style={{
                        padding: '0.6rem 0.75rem',
                        borderRadius: 'var(--radius-md, 8px)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: isSelected ? 'var(--glass-bg-active, rgba(99, 102, 241, 0.15))' : 'transparent',
                        border: isSelected ? '1px solid var(--accent-primary, #6366f1)' : '1px solid transparent',
                        transition: 'all 0.1s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          background: 'rgba(234, 179, 8, 0.15)',
                          color: '#facc15',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <FileText size={14} />
                        </div>
                        <div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {v.vchNo || 'Direct BDS Voucher'} &bull; <span style={{ fontWeight: 500 }}>{v.partyName || 'Cash'}</span>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            Type: {v.type} &bull; Date: {rawDate}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                          ₹{Number(v.totalAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                        <kbd style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>Modify</kbd>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {flatSelectableList.length === 0 && !loading && (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
              No matching commands, parties, items, or vouchers found for "{query}"
            </div>
          )}
        </div>

        {/* Footer Shortcut Bar */}
        <div style={{
          padding: '0.65rem 1.25rem',
          borderTop: '1px solid var(--border-subtle, #334155)',
          background: 'var(--bg-secondary, #0f172a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.72rem',
          color: 'var(--text-tertiary)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <span><kbd style={{ padding: '0.1rem 0.35rem', borderRadius: 3, background: 'rgba(255,255,255,0.06)' }}>↑↓</kbd> to navigate</span>
            <span><kbd style={{ padding: '0.1rem 0.35rem', borderRadius: 3, background: 'rgba(255,255,255,0.06)' }}>↵</kbd> to select</span>
            <span><kbd style={{ padding: '0.1rem 0.35rem', borderRadius: 3, background: 'rgba(255,255,255,0.06)' }}>esc</kbd> to close</span>
          </div>
          <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
            BusySync Spotlight v2.0
          </span>
        </div>
      </div>
    </div>
  );
}


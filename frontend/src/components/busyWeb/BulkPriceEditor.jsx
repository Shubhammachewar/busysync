import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Search, Filter, Save, RotateCcw, TrendingUp, Tag, 
  Layers, CheckCircle2, AlertCircle, ArrowUpRight, ArrowDownRight, 
  Percent, DollarSign, Package, Sparkles, Link2, Users, Building2,
  Check, RefreshCw, ChevronRight, SlidersHorizontal
} from 'lucide-react';

const PRICE_LIST_TIERS = [
  { id: 'STANDARD', label: 'Standard', color: '#6366f1', desc: 'Standard Selling Price' },
  { id: 'WHOLESALE', label: 'Wholesale', color: '#10b981', desc: 'Dealer / Bulk Tier' },
  { id: 'RETAIL', label: 'Retail', color: '#06b6d4', desc: 'Counter / Walk-in Tier' },
  { id: 'MRP', label: 'MRP', color: '#f59e0b', desc: 'Maximum Retail Price' }
];

export default function BulkPriceEditor({ 
  items = [], 
  groups = [], 
  accounts = [],
  selectedCompany, 
  onSuccess, 
  onAccountsUpdated,
  onPreviewXml 
}) {
  // Active Main Mode: 'SPREADSHEET' (Item Price Lists) | 'ACCOUNT_LINKS' (Link Price to Accounts)
  const [activeMode, setActiveMode] = useState('SPREADSHEET');

  // ─────────────────────────────────────────────────────────────
  // 1. SPREADSHEET STATE (ITEM MULTIPLE PRICE LISTS)
  // ─────────────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [marginFilter, setMarginFilter] = useState('ALL'); // 'ALL' | 'HIGH' (>20%) | 'LOW' (<5%) | 'NEGATIVE' | 'EDITED'
  const [modifiedItems, setModifiedItems] = useState({});
  const [saving, setSaving] = useState(false);

  // Batch Tool State
  const [batchField, setBatchField] = useState('salePrice'); // 'salePrice' | 'wholesalePrice' | 'retailPrice' | 'mrp' | 'purchasePrice'
  const [batchOp, setBatchOp] = useState('PERCENT_INC'); // 'PERCENT_INC' | 'PERCENT_DEC' | 'FLAT_INC' | 'FLAT_DEC'
  const [batchVal, setBatchVal] = useState('');

  // ─────────────────────────────────────────────────────────────
  // 2. ACCOUNT LINKING STATE
  // ─────────────────────────────────────────────────────────────
  const [accountSearch, setAccountSearch] = useState('');
  const [accountGroupFilter, setAccountGroupFilter] = useState('ALL');
  const [accountPlFilter, setAccountPlFilter] = useState('ALL');
  const [modifiedAccountLinks, setModifiedAccountLinks] = useState({});
  const [bulkLinkGroup, setBulkLinkGroup] = useState('');
  const [bulkLinkTargetPl, setBulkLinkTargetPl] = useState('WHOLESALE');
  const [savingAccountLinks, setSavingAccountLinks] = useState(false);

  // ── FILTER ITEMS ──
  const filteredItems = useMemo(() => {
    return items.filter(it => {
      const matchSearch = !search.trim() || 
        (it.name || '').toLowerCase().includes(search.toLowerCase()) ||
        (it.itemCode || '').toLowerCase().includes(search.toLowerCase());
      const matchGroup = selectedGroup === 'ALL' || (it.parentGrp || '').toUpperCase() === selectedGroup.toUpperCase();

      if (!matchSearch || !matchGroup) return false;

      const mod = modifiedItems[it.itemCode];
      const curSale = mod?.salePrice !== undefined ? parseFloat(mod.salePrice) : (parseFloat(it.salePrice) || 0);
      const curPurc = mod?.purchasePrice !== undefined ? parseFloat(mod.purchasePrice) : (parseFloat(it.purchasePrice) || 0);
      const margin = curPurc > 0 && curSale > 0 ? ((curSale - curPurc) / curPurc) * 100 : null;

      if (marginFilter === 'EDITED') return Boolean(mod);
      if (marginFilter === 'HIGH') return margin !== null && margin >= 20;
      if (marginFilter === 'LOW') return margin !== null && margin < 5 && margin >= 0;
      if (marginFilter === 'NEGATIVE') return margin !== null && margin < 0;

      return true;
    });
  }, [items, search, selectedGroup, marginFilter, modifiedItems]);

  // Handle cell edit for an item's price tiers
  const handleCellChange = (item, field, val) => {
    const code = item.itemCode;
    const current = modifiedItems[code] || {
      itemCode: code,
      name: item.name,
      salePrice: item.salePrice || '',
      wholesalePrice: item.wholesalePrice !== undefined ? item.wholesalePrice : (item.priceLists?.WHOLESALE || ''),
      retailPrice: item.priceLists?.RETAIL !== undefined ? item.priceLists.RETAIL : (item.salePrice || ''),
      mrp: item.mrp || '',
      purchasePrice: item.purchasePrice || '',
      originalSale: item.salePrice || '',
      originalWholesale: item.wholesalePrice !== undefined ? item.wholesalePrice : (item.priceLists?.WHOLESALE || ''),
      originalRetail: item.priceLists?.RETAIL !== undefined ? item.priceLists.RETAIL : (item.salePrice || ''),
      originalMrp: item.mrp || '',
      originalPurc: item.purchasePrice || ''
    };

    const updated = { ...current, [field]: val };

    const hasDiff = 
      (updated.salePrice !== '' && parseFloat(updated.salePrice) !== parseFloat(current.originalSale || 0)) ||
      (updated.wholesalePrice !== '' && parseFloat(updated.wholesalePrice) !== parseFloat(current.originalWholesale || 0)) ||
      (updated.retailPrice !== '' && parseFloat(updated.retailPrice) !== parseFloat(current.originalRetail || 0)) ||
      (updated.mrp !== '' && parseFloat(updated.mrp) !== parseFloat(current.originalMrp || 0)) ||
      (updated.purchasePrice !== '' && parseFloat(updated.purchasePrice) !== parseFloat(current.originalPurc || 0));

    if (hasDiff) {
      setModifiedItems(prev => ({ ...prev, [code]: updated }));
    } else {
      setModifiedItems(prev => {
        const copy = { ...prev };
        delete copy[code];
        return copy;
      });
    }
  };

  // Apply batch adjustment to filtered items
  const handleApplyBatchTool = () => {
    const num = parseFloat(batchVal);
    if (isNaN(num) || num <= 0) {
      toast.error('Please enter a valid numeric value for batch adjustment');
      return;
    }

    let appliedCount = 0;
    const nextModified = { ...modifiedItems };

    filteredItems.forEach(item => {
      const code = item.itemCode;
      const current = nextModified[code] || {
        itemCode: code,
        name: item.name,
        salePrice: item.salePrice || '',
        wholesalePrice: item.wholesalePrice !== undefined ? item.wholesalePrice : (item.priceLists?.WHOLESALE || ''),
        retailPrice: item.priceLists?.RETAIL !== undefined ? item.priceLists.RETAIL : (item.salePrice || ''),
        mrp: item.mrp || '',
        purchasePrice: item.purchasePrice || '',
        originalSale: item.salePrice || '',
        originalWholesale: item.wholesalePrice !== undefined ? item.wholesalePrice : (item.priceLists?.WHOLESALE || ''),
        originalRetail: item.priceLists?.RETAIL !== undefined ? item.priceLists.RETAIL : (item.salePrice || ''),
        originalMrp: item.mrp || '',
        originalPurc: item.purchasePrice || ''
      };

      const baseVal = parseFloat(current[batchField]) || parseFloat(item[batchField]) || (item.priceLists && parseFloat(item.priceLists[batchField.toUpperCase()])) || 0;
      let calculated = baseVal;

      if (batchOp === 'PERCENT_INC') {
        calculated = baseVal * (1 + num / 100);
      } else if (batchOp === 'PERCENT_DEC') {
        calculated = Math.max(0, baseVal * (1 - num / 100));
      } else if (batchOp === 'FLAT_INC') {
        calculated = baseVal + num;
      } else if (batchOp === 'FLAT_DEC') {
        calculated = Math.max(0, baseVal - num);
      }

      current[batchField] = Math.round(calculated * 100) / 100;
      nextModified[code] = current;
      appliedCount++;
    });

    setModifiedItems(nextModified);
    toast.success(`Updated ${batchField} for ${appliedCount} items!`);
    setBatchVal('');
  };

  // Quick Multi-Tier Preset Generator
  const handleAutoGenerateTier = (tier) => {
    let appliedCount = 0;
    const nextModified = { ...modifiedItems };

    filteredItems.forEach(item => {
      const code = item.itemCode;
      const current = nextModified[code] || {
        itemCode: code,
        name: item.name,
        salePrice: item.salePrice || '',
        wholesalePrice: item.wholesalePrice !== undefined ? item.wholesalePrice : (item.priceLists?.WHOLESALE || ''),
        retailPrice: item.priceLists?.RETAIL !== undefined ? item.priceLists.RETAIL : (item.salePrice || ''),
        mrp: item.mrp || '',
        purchasePrice: item.purchasePrice || '',
        originalSale: item.salePrice || '',
        originalWholesale: item.wholesalePrice !== undefined ? item.wholesalePrice : (item.priceLists?.WHOLESALE || ''),
        originalRetail: item.priceLists?.RETAIL !== undefined ? item.priceLists.RETAIL : (item.salePrice || ''),
        originalMrp: item.mrp || '',
        originalPurc: item.purchasePrice || ''
      };

      const curSale = parseFloat(current.salePrice) || parseFloat(item.salePrice) || 0;
      const curPurc = parseFloat(current.purchasePrice) || parseFloat(item.purchasePrice) || 0;
      const curMrp = parseFloat(current.mrp) || parseFloat(item.mrp) || 0;

      if (tier === 'WHOLESALE_DISCOUNT_10') {
        // Wholesale = Standard - 10%
        if (curSale > 0) {
          current.wholesalePrice = Math.round(curSale * 0.90 * 100) / 100;
          nextModified[code] = current;
          appliedCount++;
        }
      } else if (tier === 'RETAIL_FROM_MRP') {
        // Retail = MRP
        if (curMrp > 0) {
          current.retailPrice = curMrp;
          nextModified[code] = current;
          appliedCount++;
        }
      } else if (tier === 'STANDARD_MARKUP_15') {
        // Standard = Purchase + 15%
        if (curPurc > 0) {
          current.salePrice = Math.round(curPurc * 1.15 * 100) / 100;
          nextModified[code] = current;
          appliedCount++;
        }
      }
    });

    setModifiedItems(nextModified);
    toast.success(`Generated ${tier} for ${appliedCount} items!`);
  };

  const handleDiscardChanges = () => {
    setModifiedItems({});
    toast('All unsaved price edits discarded');
  };

  const handleSaveAll = async () => {
    const changedList = Object.values(modifiedItems);
    if (changedList.length === 0) {
      toast('No changes to save');
      return;
    }

    setSaving(true);
    const toastId = toast.loading(`Syncing ${changedList.length} items to BUSY Database...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const res = await fetch('/api/busy-web/items/bulk-price-update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify({
          items: changedList,
          companyId: selectedCompany?.id,
          companyCode: compCode
        })
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(data.message || `Successfully synced ${changedList.length} item prices to BUSY!`, { id: toastId });
        setModifiedItems({});
        if (onSuccess) onSuccess();
      } else {
        toast.error(data?.error || 'Failed to sync bulk prices', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // 3. ACCOUNT LINKING LOGIC
  // ─────────────────────────────────────────────────────────────
  const accountGroups = useMemo(() => {
    const s = new Set();
    accounts.forEach(a => {
      if (a.parentGrp) s.add(a.parentGrp);
    });
    return Array.from(s).sort();
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    return accounts.filter(acc => {
      const matchSearch = !accountSearch.trim() ||
        (acc.name || '').toLowerCase().includes(accountSearch.toLowerCase()) ||
        (acc.masterCode || '').toLowerCase().includes(accountSearch.toLowerCase()) ||
        (acc.mobileNo || '').includes(accountSearch.trim());
      const matchGrp = accountGroupFilter === 'ALL' || (acc.parentGrp || '') === accountGroupFilter;

      const currentPl = modifiedAccountLinks[acc.masterCode] || acc.defaultPriceList || 'STANDARD';
      const matchPl = accountPlFilter === 'ALL' || 
        (accountPlFilter === 'CUSTOM' ? acc.isCustomPriceLinked || Boolean(modifiedAccountLinks[acc.masterCode]) : currentPl === accountPlFilter);

      return matchSearch && matchGrp && matchPl;
    });
  }, [accounts, accountSearch, accountGroupFilter, accountPlFilter, modifiedAccountLinks]);

  const handleAccountPriceListSelect = (account, priceList) => {
    setModifiedAccountLinks(prev => ({
      ...prev,
      [account.masterCode]: priceList
    }));
  };

  const handleApplyBulkGroupLinking = async () => {
    if (!bulkLinkGroup) {
      toast.error('Please select an Account Group');
      return;
    }
    const matchingAccs = accounts.filter(a => bulkLinkGroup === 'ALL' || a.parentGrp === bulkLinkGroup);
    if (matchingAccs.length === 0) {
      toast.error('No accounts found in selected group');
      return;
    }

    setSavingAccountLinks(true);
    const toastId = toast.loading(`Linking ${matchingAccs.length} accounts to ${bulkLinkTargetPl}...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;

      const res = await fetch('/api/busy-web/accounts/link-pricelist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify({
          group: bulkLinkGroup,
          priceList: bulkLinkTargetPl,
          companyId: selectedCompany?.id,
          companyCode: compCode
        })
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(`Successfully linked ${matchingAccs.length} accounts to ${bulkLinkTargetPl}!`, { id: toastId });
        setModifiedAccountLinks({});
        if (onAccountsUpdated) onAccountsUpdated();
        if (onSuccess) onSuccess();
      } else {
        toast.error(data?.error || 'Failed to link accounts', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setSavingAccountLinks(false);
    }
  };

  const handleSaveIndividualAccountLinks = async () => {
    const keys = Object.keys(modifiedAccountLinks);
    if (keys.length === 0) {
      toast('No account price list modifications to save');
      return;
    }

    setSavingAccountLinks(true);
    const toastId = toast.loading(`Saving price list links for ${keys.length} accounts...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;

      const linksArray = keys.map(mCode => {
        const acc = accounts.find(a => String(a.masterCode) === String(mCode));
        return {
          masterCode: mCode,
          accountName: acc?.name || '',
          priceList: modifiedAccountLinks[mCode]
        };
      });

      const res = await fetch('/api/busy-web/accounts/link-pricelist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify({
          links: linksArray,
          companyId: selectedCompany?.id,
          companyCode: compCode
        })
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(`Saved price list links for ${keys.length} customer accounts!`, { id: toastId });
        setModifiedAccountLinks({});
        if (onAccountsUpdated) onAccountsUpdated();
        if (onSuccess) onSuccess();
      } else {
        toast.error(data?.error || 'Failed to save account links', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setSavingAccountLinks(false);
    }
  };

  const modifiedCount = Object.keys(modifiedItems).length;
  const modifiedAccountsCount = Object.keys(modifiedAccountLinks).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── TOP HEADER / VIEW MODE SWITCHER ── */}
      <div className="content-card" style={{ padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TrendingUp size={20} color="var(--accent-warning)" />
              <h3 className="content-card-title" style={{ margin: 0 }}>
                Bulk Price &amp; Multiple Price List Spreadsheet Editor
              </h3>
            </div>
            <p className="page-subtitle" style={{ margin: '0.2rem 0 0' }}>
              Manage multi-tier pricing (Standard, Wholesale, Retail, MRP) &amp; link customer accounts directly.
            </p>
          </div>

          {/* Mode Switcher Pills */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-secondary)',
            border: 'var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '0.25rem',
            gap: '0.35rem'
          }}>
            <button
              type="button"
              onClick={() => setActiveMode('SPREADSHEET')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.95rem',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.82rem',
                fontWeight: activeMode === 'SPREADSHEET' ? 700 : 500,
                border: 'none',
                cursor: 'pointer',
                background: activeMode === 'SPREADSHEET' ? 'var(--accent-primary)' : 'transparent',
                color: activeMode === 'SPREADSHEET' ? '#ffffff' : 'var(--text-secondary)',
                boxShadow: activeMode === 'SPREADSHEET' ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <Package size={14} />
              <span>Item Price Lists ({items.length})</span>
              {modifiedCount > 0 && (
                <span className="badge badge-warning" style={{ fontSize: '0.68rem', padding: '0.05rem 0.35rem' }}>
                  {modifiedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveMode('ACCOUNT_LINKS')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.95rem',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.82rem',
                fontWeight: activeMode === 'ACCOUNT_LINKS' ? 700 : 500,
                border: 'none',
                cursor: 'pointer',
                background: activeMode === 'ACCOUNT_LINKS' ? 'var(--accent-primary)' : 'transparent',
                color: activeMode === 'ACCOUNT_LINKS' ? '#ffffff' : 'var(--text-secondary)',
                boxShadow: activeMode === 'ACCOUNT_LINKS' ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <Link2 size={14} />
              <span>Link Price to Accounts ({accounts.length})</span>
              {modifiedAccountsCount > 0 && (
                <span className="badge badge-warning" style={{ fontSize: '0.68rem', padding: '0.05rem 0.35rem' }}>
                  {modifiedAccountsCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          VIEW 1: ITEM MULTIPLE PRICE LISTS SPREADSHEET
      ───────────────────────────────────────────────────────────── */}
      {activeMode === 'SPREADSHEET' && (
        <>
          {/* BATCH TOOLBAR & FILTERS */}
          <div className="content-card">
            <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              
              {/* Batch Formula & Quick Generation Bar */}
              <div style={{
                padding: '0.75rem 1rem',
                background: 'var(--glass-bg-subtle)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.65rem',
                fontSize: '0.82rem'
              }}>
                <span style={{ fontWeight: 700, color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Sparkles size={14} /> Batch Calculation:
                </span>

                <span className="muted">Apply to</span>

                <select
                  value={batchField}
                  onChange={e => setBatchField(e.target.value)}
                  style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem', fontWeight: 600 }}
                >
                  <option value="salePrice">Standard Price (₹)</option>
                  <option value="wholesalePrice">Wholesale Price (₹)</option>
                  <option value="retailPrice">Retail Price (₹)</option>
                  <option value="mrp">MRP (₹)</option>
                  <option value="purchasePrice">Purchase Price (₹)</option>
                </select>

                <select
                  value={batchOp}
                  onChange={e => setBatchOp(e.target.value)}
                  style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem' }}
                >
                  <option value="PERCENT_INC">+ Increase by %</option>
                  <option value="PERCENT_DEC">- Decrease by %</option>
                  <option value="FLAT_INC">+ Add Flat Amount (₹)</option>
                  <option value="FLAT_DEC">- Subtract Flat Amount (₹)</option>
                </select>

                <input
                  type="number"
                  placeholder={batchOp.includes('PERCENT') ? 'e.g. 5 (%)' : 'e.g. 20 (₹)'}
                  value={batchVal}
                  onChange={e => setBatchVal(e.target.value)}
                  style={{ width: 100, fontSize: '0.8rem', padding: '0.35rem 0.6rem' }}
                />

                <button
                  type="button"
                  onClick={handleApplyBatchTool}
                  className="btn btn-secondary btn-sm"
                  style={{ fontWeight: 600 }}
                >
                  Apply to Filtered ({filteredItems.length})
                </button>

                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span className="muted" style={{ fontSize: '0.74rem' }}>Quick Actions:</span>
                  <button
                    type="button"
                    onClick={() => handleAutoGenerateTier('WHOLESALE_DISCOUNT_10')}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem', color: '#10b981' }}
                    title="Set Wholesale = Standard - 10%"
                  >
                    ⚡ Wholesale (-10%)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAutoGenerateTier('RETAIL_FROM_MRP')}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem', color: '#06b6d4' }}
                    title="Set Retail = MRP"
                  >
                    ⚡ Retail (= MRP)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAutoGenerateTier('STANDARD_MARKUP_15')}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem', color: '#6366f1' }}
                    title="Set Standard = Purc + 15%"
                  >
                    ⚡ Standard (+15% Markup)
                  </button>
                </div>
              </div>

              {/* Search & Filter Bar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    type="text"
                    placeholder="Search items by name, group or category..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{ width: '100%', paddingLeft: '2rem', fontSize: '0.82rem' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Layers size={14} color="var(--text-tertiary)" />
                  <select
                    value={selectedGroup}
                    onChange={e => setSelectedGroup(e.target.value)}
                    style={{ fontSize: '0.82rem', padding: '0.45rem 0.75rem' }}
                  >
                    <option value="ALL">All Groups ({items.length})</option>
                    {groups.map(grp => (
                      <option key={grp} value={grp}>{grp}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Filter size={14} color="var(--text-tertiary)" />
                  <select
                    value={marginFilter}
                    onChange={e => setMarginFilter(e.target.value)}
                    style={{ fontSize: '0.82rem', padding: '0.45rem 0.75rem' }}
                  >
                    <option value="ALL">All Margins</option>
                    <option value="HIGH">High Margin (&gt; 20%)</option>
                    <option value="LOW">Low Margin (&lt; 5%)</option>
                    <option value="NEGATIVE">Negative Margin (&lt; 0)</option>
                    <option value="EDITED">Modified Only ({modifiedCount})</option>
                  </select>
                </div>

                {modifiedCount > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      disabled={saving}
                      className="btn btn-secondary btn-sm"
                    >
                      <RotateCcw size={12} style={{ marginRight: 4 }} /> Discard ({modifiedCount})
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveAll}
                      disabled={saving}
                      className="btn btn-primary btn-sm"
                      style={{ background: 'var(--accent-success)', borderColor: 'var(--accent-success)', fontWeight: 700 }}
                    >
                      <Save size={13} style={{ marginRight: 4 }} /> {saving ? 'Syncing...' : `Sync All (${modifiedCount})`}
                    </button>
                  </div>
                )}
              </div>

            </div>
          </div>

          {/* SPREADSHEET TABLE CARD */}
          <div className="content-card">
            <div className="content-card-body no-pad" style={{ overflowX: 'auto', maxHeight: '600px' }}>
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ width: 50, textAlign: 'center' }}>#</th>
                    <th style={{ minWidth: 220 }}>Item Master Name</th>
                    <th style={{ width: 120 }}>Group</th>
                    <th className="text-right" style={{ width: 85 }}>Stock</th>
                    <th className="text-right" style={{ width: 125, color: '#6366f1' }}>Standard (₹)</th>
                    <th className="text-right" style={{ width: 125, color: '#10b981' }}>Wholesale (₹)</th>
                    <th className="text-right" style={{ width: 125, color: '#06b6d4' }}>Retail (₹)</th>
                    <th className="text-right" style={{ width: 125, color: '#f59e0b' }}>MRP (₹)</th>
                    <th className="text-right" style={{ width: 115 }}>Purc Price (₹)</th>
                    <th className="text-center" style={{ width: 95 }}>Margin %</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                        No items found matching "{search}".
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item, idx) => {
                      const mod = modifiedItems[item.itemCode];
                      const isModified = Boolean(mod);

                      const currentSale = mod?.salePrice !== undefined ? mod.salePrice : (item.salePrice || '');
                      const currentWholesale = mod?.wholesalePrice !== undefined ? mod.wholesalePrice : (item.wholesalePrice !== undefined ? item.wholesalePrice : (item.priceLists?.WHOLESALE || ''));
                      const currentRetail = mod?.retailPrice !== undefined ? mod.retailPrice : (item.priceLists?.RETAIL !== undefined ? item.priceLists.RETAIL : (item.salePrice || ''));
                      const currentMrp = mod?.mrp !== undefined ? mod.mrp : (item.mrp || '');
                      const currentPurc = mod?.purchasePrice !== undefined ? mod.purchasePrice : (item.purchasePrice || '');

                      const numSale = parseFloat(currentSale) || 0;
                      const numPurc = parseFloat(currentPurc) || 0;
                      const marginPct = numPurc > 0 && numSale > 0 ? (((numSale - numPurc) / numPurc) * 100).toFixed(1) : null;

                      return (
                        <tr
                          key={item.itemCode}
                          style={{
                            background: isModified ? 'rgba(245, 158, 11, 0.08)' : 'transparent'
                          }}
                        >
                          <td style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                            {idx + 1}
                          </td>

                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.name}</span>
                              {isModified && (
                                <span className="badge badge-warning" style={{ padding: '0.1rem 0.35rem', fontSize: '0.65rem' }}>
                                  EDITED
                                </span>
                              )}
                            </div>
                            {item.mfgData && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Brand: {item.mfgData}</div>
                            )}
                          </td>

                          <td>
                            <span className="account-group-tag" style={{ fontSize: '0.7rem' }}>
                              {item.parentGrp || 'General'}
                            </span>
                          </td>

                          <td className="text-right">
                            <span style={{ fontWeight: 600, color: (item.openingStock || 0) > 0 ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                              {(item.openingStock || 0).toLocaleString()}
                            </span>
                          </td>

                          {/* STANDARD PRICE */}
                          <td style={{ padding: '0.35rem 0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                              <span className="muted" style={{ fontSize: '0.72rem' }}>₹</span>
                              <input
                                type="number"
                                step="any"
                                value={currentSale}
                                onChange={e => handleCellChange(item, 'salePrice', e.target.value)}
                                placeholder="0.00"
                                style={{
                                  width: '100%',
                                  padding: '0.25rem 0.4rem',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  textAlign: 'right',
                                  borderColor: mod?.salePrice !== undefined ? 'var(--accent-warning)' : 'var(--glass-border)',
                                  color: '#6366f1'
                                }}
                              />
                            </div>
                          </td>

                          {/* WHOLESALE PRICE */}
                          <td style={{ padding: '0.35rem 0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                              <span className="muted" style={{ fontSize: '0.72rem' }}>₹</span>
                              <input
                                type="number"
                                step="any"
                                value={currentWholesale}
                                onChange={e => handleCellChange(item, 'wholesalePrice', e.target.value)}
                                placeholder="0.00"
                                style={{
                                  width: '100%',
                                  padding: '0.25rem 0.4rem',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  textAlign: 'right',
                                  borderColor: mod?.wholesalePrice !== undefined ? 'var(--accent-warning)' : 'var(--glass-border)',
                                  color: '#10b981'
                                }}
                              />
                            </div>
                          </td>

                          {/* RETAIL PRICE */}
                          <td style={{ padding: '0.35rem 0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                              <span className="muted" style={{ fontSize: '0.72rem' }}>₹</span>
                              <input
                                type="number"
                                step="any"
                                value={currentRetail}
                                onChange={e => handleCellChange(item, 'retailPrice', e.target.value)}
                                placeholder="0.00"
                                style={{
                                  width: '100%',
                                  padding: '0.25rem 0.4rem',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  textAlign: 'right',
                                  borderColor: mod?.retailPrice !== undefined ? 'var(--accent-warning)' : 'var(--glass-border)',
                                  color: '#06b6d4'
                                }}
                              />
                            </div>
                          </td>

                          {/* MRP */}
                          <td style={{ padding: '0.35rem 0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                              <span className="muted" style={{ fontSize: '0.72rem' }}>₹</span>
                              <input
                                type="number"
                                step="any"
                                value={currentMrp}
                                onChange={e => handleCellChange(item, 'mrp', e.target.value)}
                                placeholder="0.00"
                                style={{
                                  width: '100%',
                                  padding: '0.25rem 0.4rem',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  textAlign: 'right',
                                  borderColor: mod?.mrp !== undefined ? 'var(--accent-warning)' : 'var(--glass-border)',
                                  color: '#f59e0b'
                                }}
                              />
                            </div>
                          </td>

                          {/* PURCHASE PRICE */}
                          <td style={{ padding: '0.35rem 0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                              <span className="muted" style={{ fontSize: '0.72rem' }}>₹</span>
                              <input
                                type="number"
                                step="any"
                                value={currentPurc}
                                onChange={e => handleCellChange(item, 'purchasePrice', e.target.value)}
                                placeholder="0.00"
                                style={{
                                  width: '100%',
                                  padding: '0.25rem 0.4rem',
                                  fontSize: '0.8rem',
                                  textAlign: 'right',
                                  borderColor: mod?.purchasePrice !== undefined ? 'var(--accent-warning)' : 'var(--glass-border)'
                                }}
                              />
                            </div>
                          </td>

                          {/* MARGIN % */}
                          <td className="text-center">
                            {marginPct !== null ? (
                              <span className={`badge ${parseFloat(marginPct) >= 15 ? 'badge-success' : parseFloat(marginPct) >= 5 ? 'badge-warning' : 'badge-danger'}`} style={{ padding: '0.15rem 0.4rem', fontSize: '0.7rem' }}>
                                {parseFloat(marginPct) >= 0 ? '+' : ''}{marginPct}%
                              </span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Sticky Action Footer */}
            {modifiedCount > 0 && (
              <div style={{
                padding: '1rem 1.25rem',
                background: 'var(--bg-secondary)',
                borderTop: '2px solid var(--accent-warning)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span className="badge badge-warning" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}>
                    {modifiedCount} Item{modifiedCount > 1 ? 's' : ''} Ready to Sync
                  </span>
                  <span className="muted" style={{ fontSize: '0.8rem' }}>
                    Direct BDS database updates for multi-tier prices &amp; instant stock sync.
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={handleDiscardChanges}
                    disabled={saving}
                    className="btn btn-secondary btn-sm"
                  >
                    Discard Edits
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveAll}
                    disabled={saving}
                    className="btn btn-primary"
                    style={{
                      background: 'var(--accent-success)',
                      borderColor: 'var(--accent-success)',
                      fontWeight: 700,
                      fontSize: '0.84rem'
                    }}
                  >
                    <Save size={15} style={{ marginRight: 5 }} /> {saving ? 'Writing to BUSY BDS...' : `Confirm & Sync ${modifiedCount} Items`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────
          VIEW 2: LINK PRICE TO ACCOUNT OPTION
      ───────────────────────────────────────────────────────────── */}
      {activeMode === 'ACCOUNT_LINKS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* BULK GROUP ASSIGNMENT CARD */}
          <div className="content-card">
            <div className="content-card-header">
              <div>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Sparkles size={16} color="var(--accent-primary)" /> Bulk Assign Price List to Account Group
                </h4>
                <p className="page-subtitle" style={{ margin: '0.2rem 0 0' }}>
                  Quickly bind all customers in a group (e.g. Sundry Debtors) to Wholesale, Retail, or Standard price tier.
                </p>
              </div>
            </div>

            <div className="content-card-body" style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem',
              padding: '0.85rem 1.25rem',
              background: 'var(--glass-bg-subtle)'
            }}>
              <span className="muted" style={{ fontSize: '0.82rem' }}>Set all accounts in:</span>
              
              <select
                value={bulkLinkGroup}
                onChange={e => setBulkLinkGroup(e.target.value)}
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.75rem', fontWeight: 600, minWidth: 180 }}
              >
                <option value="">Select Account Group...</option>
                <option value="ALL">All Account Groups ({accounts.length})</option>
                {accountGroups.map(grp => (
                  <option key={grp} value={grp}>{grp}</option>
                ))}
              </select>

              <span className="muted" style={{ fontSize: '0.82rem' }}>to price list:</span>

              <div style={{ display: 'flex', gap: '0.35rem' }}>
                {PRICE_LIST_TIERS.map(pl => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setBulkLinkTargetPl(pl.id)}
                    className="btn btn-sm"
                    style={{
                      fontSize: '0.78rem',
                      padding: '0.35rem 0.75rem',
                      background: bulkLinkTargetPl === pl.id ? pl.color : 'transparent',
                      color: bulkLinkTargetPl === pl.id ? '#ffffff' : 'var(--text-secondary)',
                      borderColor: bulkLinkTargetPl === pl.id ? pl.color : 'var(--border-subtle)',
                      fontWeight: bulkLinkTargetPl === pl.id ? 700 : 500
                    }}
                  >
                    {pl.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleApplyBulkGroupLinking}
                disabled={savingAccountLinks || !bulkLinkGroup}
                className="btn btn-primary btn-sm"
                style={{ marginLeft: 'auto', fontWeight: 700 }}
              >
                <Link2 size={13} style={{ marginRight: 4 }} />
                {savingAccountLinks ? 'Linking...' : 'Apply Group Linking'}
              </button>
            </div>
          </div>

          {/* INDIVIDUAL ACCOUNT LINKING SPREADSHEET */}
          <div className="content-card">
            
            {/* Search & Filter Bar */}
            <div className="content-card-body" style={{ paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    type="text"
                    placeholder="Search customer name, code, or mobile..."
                    value={accountSearch}
                    onChange={e => setAccountSearch(e.target.value)}
                    style={{ width: '100%', paddingLeft: '2rem', fontSize: '0.82rem' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Building2 size={14} color="var(--text-tertiary)" />
                  <select
                    value={accountGroupFilter}
                    onChange={e => setAccountGroupFilter(e.target.value)}
                    style={{ fontSize: '0.82rem', padding: '0.45rem 0.75rem' }}
                  >
                    <option value="ALL">All Account Groups</option>
                    {accountGroups.map(grp => (
                      <option key={grp} value={grp}>{grp}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Filter size={14} color="var(--text-tertiary)" />
                  <select
                    value={accountPlFilter}
                    onChange={e => setAccountPlFilter(e.target.value)}
                    style={{ fontSize: '0.82rem', padding: '0.45rem 0.75rem' }}
                  >
                    <option value="ALL">All Price Tiers</option>
                    <option value="STANDARD">Standard Tier</option>
                    <option value="WHOLESALE">Wholesale Tier</option>
                    <option value="RETAIL">Retail Tier</option>
                    <option value="MRP">MRP Tier</option>
                    <option value="CUSTOM">Custom Linked ({accounts.filter(a => a.isCustomPriceLinked).length})</option>
                  </select>
                </div>

                {modifiedAccountsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleSaveIndividualAccountLinks}
                    disabled={savingAccountLinks}
                    className="btn btn-primary btn-sm"
                    style={{ background: 'var(--accent-success)', borderColor: 'var(--accent-success)', fontWeight: 700 }}
                  >
                    <Save size={13} style={{ marginRight: 4 }} />
                    {savingAccountLinks ? 'Saving...' : `Save (${modifiedAccountsCount}) Changes`}
                  </button>
                )}
              </div>
            </div>

            {/* Table */}
            <div className="content-card-body no-pad" style={{ overflowX: 'auto', maxHeight: '550px' }}>
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ width: 50, textAlign: 'center' }}>#</th>
                    <th style={{ minWidth: 220 }}>Customer / Party Name</th>
                    <th style={{ width: 140 }}>Group</th>
                    <th style={{ width: 120 }}>Contact</th>
                    <th className="text-right" style={{ width: 110 }}>Balance</th>
                    <th style={{ minWidth: 320 }}>Linked Price List</th>
                    <th className="text-center" style={{ width: 110 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                        No customer accounts found matching "{accountSearch}".
                      </td>
                    </tr>
                  ) : (
                    filteredAccounts.map((acc, idx) => {
                      const isEdited = modifiedAccountLinks[acc.masterCode] !== undefined;
                      const activePl = modifiedAccountLinks[acc.masterCode] || acc.defaultPriceList || 'STANDARD';

                      return (
                        <tr
                          key={acc.masterCode || idx}
                          style={{
                            background: isEdited ? 'rgba(245, 158, 11, 0.08)' : 'transparent'
                          }}
                        >
                          <td style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                            {idx + 1}
                          </td>

                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{acc.name}</span>
                              {isEdited && (
                                <span className="badge badge-warning" style={{ padding: '0.1rem 0.35rem', fontSize: '0.65rem' }}>
                                  EDITED
                                </span>
                              )}
                            </div>
                            {acc.address && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{acc.address.slice(0, 35)}</div>
                            )}
                          </td>

                          <td>
                            <span className="account-group-tag" style={{ fontSize: '0.7rem' }}>
                              {acc.parentGrp || 'Sundry Debtors'}
                            </span>
                          </td>

                          <td className="muted" style={{ fontSize: '0.78rem' }}>
                            {acc.mobileNo ? `📞 ${acc.mobileNo}` : '—'}
                          </td>

                          <td className="text-right" style={{ fontSize: '0.8rem', fontWeight: 600, color: (acc.openingBal || 0) > 0 ? 'var(--accent-warning)' : 'var(--text-primary)' }}>
                            ₹{Math.abs(acc.openingBal || 0).toLocaleString('en-IN')} {(acc.openingBal || 0) > 0 ? 'Dr' : ''}
                          </td>

                          {/* LINKED PRICE LIST SELECTOR BUTTONS */}
                          <td>
                            <div style={{ display: 'inline-flex', gap: '0.3rem', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
                              {PRICE_LIST_TIERS.map(pl => {
                                const isSelected = activePl === pl.id;
                                return (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    onClick={() => handleAccountPriceListSelect(acc, pl.id)}
                                    style={{
                                      fontSize: '0.72rem',
                                      padding: '0.25rem 0.65rem',
                                      borderRadius: 'var(--radius-sm)',
                                      border: 'none',
                                      cursor: 'pointer',
                                      fontWeight: isSelected ? 700 : 500,
                                      background: isSelected ? pl.color : 'transparent',
                                      color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                                      boxShadow: isSelected ? `0 2px 6px ${pl.color}40` : 'none',
                                      transition: 'all 0.12s ease'
                                    }}
                                  >
                                    {pl.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>

                          {/* STATUS */}
                          <td className="text-center">
                            {isEdited ? (
                              <span className="badge badge-warning" style={{ fontSize: '0.68rem', padding: '0.15rem 0.4rem' }}>
                                Ready to Save
                              </span>
                            ) : acc.isCustomPriceLinked ? (
                              <span className="badge badge-info" style={{ fontSize: '0.68rem', padding: '0.15rem 0.4rem', gap: 3 }}>
                                <Check size={10} /> Custom Link
                              </span>
                            ) : (
                              <span className="muted" style={{ fontSize: '0.72rem' }}>
                                Default Group
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Sticky Save Footer for Account Links */}
            {modifiedAccountsCount > 0 && (
              <div style={{
                padding: '1rem 1.25rem',
                background: 'var(--bg-secondary)',
                borderTop: '2px solid var(--accent-warning)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span className="badge badge-warning" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}>
                    {modifiedAccountsCount} Customer{modifiedAccountsCount > 1 ? 's' : ''} Linked
                  </span>
                  <span className="muted" style={{ fontSize: '0.8rem' }}>
                    Will automatically auto-load corresponding rates in POS, Sales Bill, and Orders.
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => setModifiedAccountLinks({})}
                    disabled={savingAccountLinks}
                    className="btn btn-secondary btn-sm"
                  >
                    Discard Changes
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveIndividualAccountLinks}
                    disabled={savingAccountLinks}
                    className="btn btn-primary"
                    style={{
                      background: 'var(--accent-success)',
                      borderColor: 'var(--accent-success)',
                      fontWeight: 700,
                      fontSize: '0.84rem'
                    }}
                  >
                    <Save size={15} style={{ marginRight: 5 }} />
                    {savingAccountLinks ? 'Saving...' : `Save ${modifiedAccountsCount} Account Links`}
                  </button>
                </div>
              </div>
            )}

          </div>

        </div>
      )}

    </div>
  );
}

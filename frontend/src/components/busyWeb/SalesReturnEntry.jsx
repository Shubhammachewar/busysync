import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  RotateCcw, Search, User, Calendar, Package, Trash2, 
  CheckCircle2, AlertCircle, Send, ArrowRight, ShieldCheck, 
  DollarSign, FileText, Plus, RefreshCw, Hash, Tag, Truck
} from 'lucide-react';

export default function SalesReturnEntry({
  accounts = [],
  items: masterItems = [],
  selectedCompany,
  onReturnRecorded
}) {
  const [originalBillSearch, setOriginalBillSearch] = useState('');
  const [searchingBill, setSearchingBill] = useState(false);
  const [originalBillFound, setOriginalBillFound] = useState(null);

  // Form State
  const [selectedParty, setSelectedParty] = useState(null);
  const [partySearch, setPartySearch] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const [mobileNo, setMobileNo] = useState('');
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [originalVchNo, setOriginalVchNo] = useState('');
  const [returnReason, setReturnReason] = useState('CUSTOMER_RETURN');
  const [refundMode, setRefundMode] = useState('ACCOUNT_CREDIT'); // ACCOUNT_CREDIT | CASH_REFUND
  const [narration, setNarration] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);

  // Return Items Table
  const [returnItems, setReturnItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [successResult, setSuccessResult] = useState(null);

  const filteredParties = useMemo(() => {
    if (!partySearch.trim()) return accounts.slice(0, 20);
    const q = partySearch.toLowerCase();
    return accounts.filter(a => 
      (a.name || '').toLowerCase().includes(q) ||
      (a.mobileNo || '').includes(q) ||
      (a.masterCode || '').toLowerCase().includes(q)
    ).slice(0, 30);
  }, [accounts, partySearch]);

  // Search original bill
  const handleSearchOriginalBill = async (e) => {
    if (e) e.preventDefault();
    if (!originalBillSearch.trim()) {
      toast.error('Please enter an Invoice / Bill Number');
      return;
    }

    setSearchingBill(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/voucher/search-original-bill?vchNo=${encodeURIComponent(originalBillSearch.trim())}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Original bill not found');
      }

      const v = data.voucher;
      setOriginalBillFound(v);
      setOriginalVchNo(v.vchNo);
      setPartySearch(v.partyName);
      setSelectedParty({ name: v.partyName, masterCode: v.partyCode });

      // Populate return items with full original qty by default
      const rows = (v.items || []).map((it, idx) => ({
        id: `ret-${Date.now()}-${idx}`,
        itemCode: it.itemCode,
        name: it.name,
        originalQty: it.qty,
        qty: it.qty,
        price: it.price,
        amount: Math.round(it.qty * it.price * 100) / 100,
        batchNo: it.batchNo || '',
        expiryDate: it.expiryDate || ''
      }));
      setReturnItems(rows);
      toast.success(`Original Bill #${v.vchNo} loaded with ${rows.length} items!`);
    } catch (err) {
      toast.error(err.message || 'Invoice not found. You can enter details manually.');
      setOriginalBillFound(null);
    } finally {
      setSearchingBill(false);
    }
  };

  const handleUpdateItemQty = (id, newQty) => {
    const q = parseFloat(newQty) || 0;
    setReturnItems(prev => prev.map(item => {
      if (item.id === id) {
        const cappedQty = item.originalQty ? Math.min(q, item.originalQty) : q;
        const validQty = Math.max(0, cappedQty);
        return {
          ...item,
          qty: validQty,
          amount: Math.round(validQty * item.price * 100) / 100
        };
      }
      return item;
    }));
  };

  const handleRemoveItem = (id) => {
    setReturnItems(prev => prev.filter(it => it.id !== id));
  };

  // Add item manually if no bill searched
  const handleAddManualItem = () => {
    setReturnItems(prev => [
      ...prev,
      {
        id: `man-${Date.now()}`,
        itemCode: '',
        name: '',
        originalQty: null,
        qty: 1,
        price: 0,
        amount: 0,
        batchNo: '',
        expiryDate: ''
      }
    ]);
  };

  const handleManualItemSelect = (id, itemCode) => {
    const found = masterItems.find(m => String(m.itemCode) === String(itemCode) || String(m.id) === String(itemCode));
    if (!found) return;
    setReturnItems(prev => prev.map(it => {
      if (it.id === id) {
        const price = found.salePrice || found.mrp || 0;
        return {
          ...it,
          itemCode: found.itemCode,
          name: found.name,
          price,
          amount: Math.round(it.qty * price * 100) / 100
        };
      }
      return it;
    }));
  };

  const totalReturnAmount = useMemo(() => {
    return returnItems.reduce((sum, it) => sum + (parseFloat(it.amount) || 0), 0);
  }, [returnItems]);

  const totalReturnQty = useMemo(() => {
    return returnItems.reduce((sum, it) => sum + (parseFloat(it.qty) || 0), 0);
  }, [returnItems]);

  const handleSubmitReturn = async (e) => {
    if (e) e.preventDefault();
    if (!selectedParty && !partySearch.trim()) {
      toast.error('Please select or enter Customer Name');
      return;
    }
    const validItems = returnItems.filter(it => (parseFloat(it.qty) || 0) > 0 && it.name);
    if (validItems.length === 0) {
      toast.error('Please select at least one item with valid return quantity');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Recording Sales Return & replenishing batch stock in BUSY...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const payload = {
        partyCode: selectedParty?.masterCode || '',
        partyName: selectedParty?.name || partySearch.trim(),
        mobileNo: mobileNo.trim(),
        date: returnDate,
        originalVchNo: originalVchNo.trim(),
        items: validItems.map(it => ({
          itemCode: it.itemCode,
          name: it.name,
          qty: it.qty,
          price: it.price,
          amount: it.amount,
          batchNo: it.batchNo,
          expiryDate: it.expiryDate
        })),
        totalAmt: totalReturnAmount,
        narration: narration.trim() || `Sales Return [${validItems.length} items] - Reason: ${returnReason}`,
        sendWhatsApp
      };

      const res = await fetch('/api/busy-web/voucher/sales-return', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record Sales Return');
      }

      toast.success(data.message || 'Sales Return recorded successfully!', { id: toastId });
      setSuccessResult({
        vchNo: data.vchNo,
        partyName: payload.partyName,
        totalAmt: totalReturnAmount,
        itemsCount: validItems.length,
        originalVchNo: payload.originalVchNo
      });

      if (typeof onReturnRecorded === 'function') {
        onReturnRecorded(data);
      }
    } catch (err) {
      toast.error(err.message || 'Error recording sales return', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setOriginalBillSearch('');
    setOriginalBillFound(null);
    setOriginalVchNo('');
    setSelectedParty(null);
    setPartySearch('');
    setMobileNo('');
    setReturnItems([]);
    setNarration('');
    setSuccessResult(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-amber-900/40 via-orange-950/30 to-zinc-900 border border-amber-500/30 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <RotateCcw className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white tracking-wide flex items-center gap-2">
                  Sales Return & Credit Note Engine
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    BDS VchType 3
                  </span>
                </h2>
                <p className="text-sm text-zinc-400 mt-0.5">
                  Counter returns with automatic batch stock replenishment & original bill link
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800/80 text-zinc-300 border border-zinc-700/60 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              Stock Restores to BDS Godown
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white bg-zinc-800/60 hover:bg-zinc-700/60 rounded-lg transition-colors border border-zinc-700/40"
            >
              Reset Form
            </button>
          </div>
        </div>
      </div>

      {/* Success Notification Card */}
      {successResult && (
        <div className="p-5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 shadow-lg text-emerald-200 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />
            <div>
              <h4 className="font-bold text-white text-base">
                Sales Return #{successResult.vchNo} Generated Successfully!
              </h4>
              <p className="text-xs text-emerald-300/90 mt-0.5">
                Party <strong className="text-white">{successResult.partyName}</strong> has been credited with ₹{successResult.totalAmt.toLocaleString('en-IN')}. Batch stock is restored.
              </p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-xl transition-all shadow-md shrink-0"
          >
            New Return Voucher
          </button>
        </div>
      )}

      {/* 1. Step: Search Original Bill */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 shadow-lg backdrop-blur-md">
        <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-300 mb-3 flex items-center gap-2">
          <Search className="w-4 h-4 text-amber-400" />
          Step 1: Link Original Sales Invoice (Optional but Recommended)
        </h3>
        <form onSubmit={handleSearchOriginalBill} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <input
              type="text"
              placeholder="Enter Bill No (e.g. INV-10294 or 26-27/INV08)..."
              value={originalBillSearch}
              onChange={(e) => setOriginalBillSearch(e.target.value)}
              className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={searchingBill}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 shrink-0"
          >
            {searchingBill ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            {searchingBill ? 'Searching...' : 'Find Bill'}
          </button>
          <button
            type="button"
            onClick={handleAddManualItem}
            className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-xl transition-colors border border-zinc-700/50 flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Return Without Bill
          </button>
        </form>

        {originalBillFound && (
          <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex flex-wrap items-center justify-between gap-2">
            <span>
              Linked Original Bill: <strong className="text-white font-mono">{originalBillFound.vchNo}</strong> | Customer: <strong className="text-white">{originalBillFound.partyName}</strong>
            </span>
            <span className="font-semibold text-emerald-400">
              Original Total: ₹{(originalBillFound.totalAmt || 0).toLocaleString('en-IN')}
            </span>
          </div>
        )}
      </div>

      {/* 2. Step: Party & Details Form */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 shadow-lg backdrop-blur-md space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
          <User className="w-4 h-4 text-amber-400" />
          Step 2: Customer & Refund Particulars
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Customer Selector */}
          <div className="relative">
            <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
              Customer / Party Name *
            </label>
            <input
              type="text"
              placeholder="Search Customer / Walk-in..."
              value={partySearch}
              onChange={(e) => {
                setPartySearch(e.target.value);
                setShowPartyDropdown(true);
              }}
              onFocus={() => setShowPartyDropdown(true)}
              className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
            />
            {showPartyDropdown && filteredParties.length > 0 && (
              <div className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl py-1">
                {filteredParties.map(p => (
                  <button
                    key={p.masterCode || p.id || p.name}
                    type="button"
                    onClick={() => {
                      setSelectedParty(p);
                      setPartySearch(p.name);
                      setMobileNo(p.mobileNo || '');
                      setShowPartyDropdown(false);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-zinc-800/80 text-xs text-zinc-200 flex justify-between items-center transition-colors border-b border-zinc-800/50 last:border-0"
                  >
                    <span className="font-medium text-white">{p.name}</span>
                    <span className="text-[10px] text-zinc-400">{p.mobileNo || p.parentGrp}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Customer Mobile */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
              WhatsApp Mobile No
            </label>
            <input
              type="text"
              placeholder="10-digit mobile..."
              value={mobileNo}
              onChange={(e) => setMobileNo(e.target.value)}
              className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          {/* Return Date */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
              Return Date *
            </label>
            <input
              type="date"
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          {/* Return Reason */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
              Reason for Return
            </label>
            <select
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
            >
              <option value="CUSTOMER_RETURN">Customer Return / Excess</option>
              <option value="DAMAGED">Damaged / Leakage</option>
              <option value="EXPIRED">Near Expiry / Expired</option>
              <option value="WRONG_ITEM">Wrong Item Billed</option>
              <option value="RATE_DIFFERENCE">Rate / Price Difference</option>
            </select>
          </div>

          {/* Refund Mode */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
              Settlement Mode
            </label>
            <select
              value={refundMode}
              onChange={(e) => setRefundMode(e.target.value)}
              className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors font-medium"
            >
              <option value="ACCOUNT_CREDIT">Credit to Customer Ledger (Standard)</option>
              <option value="CASH_REFUND">Immediate Cash Refund at Counter</option>
            </select>
          </div>

          {/* Original Bill Ref */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
              Original Invoice Ref
            </label>
            <input
              type="text"
              placeholder="e.g. 26-27/INV08"
              value={originalVchNo}
              onChange={(e) => setOriginalVchNo(e.target.value)}
              className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors font-mono"
            />
          </div>
        </div>
      </div>

      {/* 3. Step: Return Items Table */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 shadow-lg backdrop-blur-md space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
            <Package className="w-4 h-4 text-amber-400" />
            Step 3: Return Items & Batch Allocations
          </h3>
          <button
            type="button"
            onClick={handleAddManualItem}
            className="px-3 py-1.5 text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-amber-300 rounded-lg transition-colors border border-zinc-700/60 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Row
          </button>
        </div>

        {returnItems.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-zinc-800 rounded-xl">
            <Package className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
            <p className="text-sm text-zinc-400">No return items selected.</p>
            <p className="text-xs text-zinc-600 mt-0.5">
              Search an original bill above or click "Add Row" to add items manually.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950/80 text-zinc-400 font-semibold border-b border-zinc-800">
                <tr>
                  <th className="py-2.5 px-3">Item Details</th>
                  <th className="py-2.5 px-3">Batch No</th>
                  <th className="py-2.5 px-3 text-right">Orig Qty</th>
                  <th className="py-2.5 px-3 text-center">Return Qty</th>
                  <th className="py-2.5 px-3 text-right">Return Rate (₹)</th>
                  <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                  <th className="py-2.5 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-200">
                {returnItems.map((item, index) => (
                  <tr key={item.id} className="hover:bg-zinc-800/30 transition-colors">
                    {/* Item Name */}
                    <td className="py-2.5 px-3">
                      {item.originalQty !== null ? (
                        <div>
                          <div className="font-semibold text-white">{item.name}</div>
                          <div className="text-[10px] text-zinc-500 font-mono">Code #{item.itemCode}</div>
                        </div>
                      ) : (
                        <select
                          value={item.itemCode || ''}
                          onChange={(e) => handleManualItemSelect(item.id, e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-white"
                        >
                          <option value="">Select Item...</option>
                          {masterItems.map(m => (
                            <option key={m.id || m.itemCode} value={m.itemCode}>
                              {m.name} (Code #{m.itemCode})
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    {/* Batch Number */}
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={item.batchNo || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReturnItems(prev => prev.map(x => x.id === item.id ? { ...x, batchNo: val } : x));
                        }}
                        placeholder="Batch No..."
                        className="w-24 bg-zinc-950 border border-zinc-700/80 rounded-lg px-2 py-1 text-xs text-white font-mono"
                      />
                    </td>

                    {/* Original Qty */}
                    <td className="py-2.5 px-3 text-right font-mono text-zinc-400">
                      {item.originalQty !== null ? item.originalQty : '—'}
                    </td>

                    {/* Return Qty with Stepper */}
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateItemQty(item.id, Math.max(0, (parseFloat(item.qty) || 0) - 1))}
                          className="w-6 h-6 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold flex items-center justify-center"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="0"
                          max={item.originalQty || 9999}
                          value={item.qty}
                          onChange={(e) => handleUpdateItemQty(item.id, e.target.value)}
                          className="w-16 text-center bg-zinc-950 border border-zinc-700 rounded-lg py-1 text-xs font-bold text-amber-400 focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateItemQty(item.id, (parseFloat(item.qty) || 0) + 1)}
                          className="w-6 h-6 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold flex items-center justify-center"
                        >
                          +
                        </button>
                      </div>
                    </td>

                    {/* Price */}
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        value={item.price}
                        onChange={(e) => {
                          const p = parseFloat(e.target.value) || 0;
                          setReturnItems(prev => prev.map(x => x.id === item.id ? { ...x, price: p, amount: Math.round(x.qty * p * 100) / 100 } : x));
                        }}
                        className="w-20 text-right bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-white font-mono"
                      />
                    </td>

                    {/* Line Total */}
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-400 font-mono">
                      ₹{(item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>

                    {/* Remove Action */}
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        className="p-1 hover:bg-rose-500/20 text-zinc-500 hover:text-rose-400 rounded transition-colors"
                        title="Remove Item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Total Summary Footer */}
        {returnItems.length > 0 && (
          <div className="pt-3 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-6 text-xs text-zinc-400">
              <span>Total Items: <strong className="text-white">{returnItems.length}</strong></span>
              <span>Total Qty Replenishing: <strong className="text-amber-400 font-mono">{totalReturnQty}</strong></span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-zinc-400">Total Credit Value:</span>
              <span className="text-xl font-extrabold text-emerald-400 font-mono">
                ₹{totalReturnAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 4. Narration & Submit */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 shadow-lg backdrop-blur-md space-y-4">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
            Voucher Narration / Remarks
          </label>
          <input
            type="text"
            placeholder="Add specific remarks or inspection notes..."
            value={narration}
            onChange={(e) => setNarration(e.target.value)}
            className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
          />
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={sendWhatsApp}
              onChange={(e) => setSendWhatsApp(e.target.checked)}
              className="rounded bg-zinc-950 border-zinc-700 text-amber-500 focus:ring-0 w-4 h-4 cursor-pointer"
            />
            <span>Send Return & Credit Note Confirmation via WhatsApp</span>
          </label>

          <button
            type="button"
            onClick={handleSubmitReturn}
            disabled={saving || returnItems.length === 0}
            className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50 text-zinc-950 font-bold text-sm rounded-xl transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
            {saving ? 'Recording in BUSY...' : `Record Return (₹${totalReturnAmount.toLocaleString('en-IN')})`}
          </button>
        </div>
      </div>
    </div>
  );
}


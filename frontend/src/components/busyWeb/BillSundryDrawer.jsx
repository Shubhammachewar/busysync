import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  X, Plus, Trash2, CheckCircle2, ShieldCheck, 
  Percent, DollarSign, Truck, Package, Shield, 
  RotateCcw, ArrowRight, Info, AlertTriangle, Layers
} from 'lucide-react';

export const STANDARD_SUNDRIES = [
  { code: 1197, name: 'Discount', isAddition: false, defaultType: 'PERCENT_SUBTOTAL', defaultRate: 2, icon: 'discount' },
  { code: 1196, name: 'Freight & Forwarding Charges', isAddition: true, defaultType: 'ABSOLUTE', defaultRate: 0, icon: 'freight' },
  { code: 1209, name: 'Tax Collected at Source (TCS)', isAddition: true, defaultType: 'PERCENT_TAXABLE', defaultRate: 0.1, icon: 'tcs' },
  { code: 1198, name: 'Packing & Handling Charges', isAddition: true, defaultType: 'PER_UNIT', defaultRate: 5, icon: 'packing' },
  { code: 1199, name: 'Transit Insurance', isAddition: true, defaultType: 'PERCENT_SUBTOTAL', defaultRate: 0.5, icon: 'insurance' },
  { code: 1194, name: 'Rounded Off (+)', isAddition: true, defaultType: 'ABSOLUTE', defaultRate: 0, icon: 'round' },
  { code: 1195, name: 'Rounded Off (-)', isAddition: false, defaultType: 'ABSOLUTE', defaultRate: 0, icon: 'round' }
];

export default function BillSundryDrawer({
  isOpen,
  onClose,
  subtotal = 0,
  totalQty = 0,
  selectedParty = null,
  activeSundries = [],
  onApplySundries,
  autoRoundOff = true,
  onToggleAutoRoundOff
}) {
  const [sundriesList, setSundriesList] = useState([]);
  const [availableMasterSundries, setAvailableMasterSundries] = useState(STANDARD_SUNDRIES);
  const [loadingMasters, setLoadingMasters] = useState(false);

  // Initialize local sundries list from props when opened
  useEffect(() => {
    if (isOpen) {
      setSundriesList(Array.isArray(activeSundries) ? [...activeSundries] : []);
      fetchMasterSundries();
    }
  }, [isOpen, activeSundries]);

  // Fetch actual Bill Sundries from BUSY BDS
  const fetchMasterSundries = async () => {
    try {
      setLoadingMasters(true);
      const res = await fetch('/api/busy-web/bill-sundries');
      const data = await res.json();
      if (data && data.success && Array.isArray(data.billSundries) && data.billSundries.length > 0) {
        // Merge BDS sundries with standard icons and calculation presets
        const merged = data.billSundries.map(b => {
          const uName = (b.name || '').toUpperCase();
          let icon = 'other';
          let defaultType = 'ABSOLUTE';
          let defaultRate = b.defaultRate || 0;

          if (uName.includes('DISCOUNT')) {
            icon = 'discount';
            defaultType = 'PERCENT_SUBTOTAL';
          } else if (uName.includes('FREIGHT') || uName.includes('DELIVERY') || uName.includes('TRANSPORT')) {
            icon = 'freight';
            defaultType = 'ABSOLUTE';
          } else if (uName.includes('TCS') || uName.includes('SOURCE')) {
            icon = 'tcs';
            defaultType = 'PERCENT_TAXABLE';
            defaultRate = 0.1;
          } else if (uName.includes('PACK') || uName.includes('HANDLING')) {
            icon = 'packing';
            defaultType = 'PER_UNIT';
          } else if (uName.includes('INSUR')) {
            icon = 'insurance';
            defaultType = 'PERCENT_SUBTOTAL';
          } else if (uName.includes('ROUND')) {
            icon = 'round';
            defaultType = 'ABSOLUTE';
          }

          return {
            ...b,
            icon,
            defaultType,
            defaultRate
          };
        });
        setAvailableMasterSundries(merged);
      }
    } catch (_) {
      // Fallback to STANDARD_SUNDRIES
    } finally {
      setLoadingMasters(false);
    }
  };

  // Check customer cumulative turnover for TCS Sec 206C(1H)
  const isTcsApplicable = useMemo(() => {
    if (!selectedParty) return false;
    const turnover = parseFloat(selectedParty.yearlyTurnover) || parseFloat(selectedParty.totalSales) || 0;
    return turnover > 5000000; // > 50 Lakhs
  }, [selectedParty]);

  // Compute calculated values for each sundry
  const calculatedSundries = useMemo(() => {
    let runningNet = subtotal;

    return sundriesList.map(s => {
      let amount = 0;
      const rate = parseFloat(s.rate) || 0;

      if (s.calcType === 'ABSOLUTE') {
        amount = Math.abs(parseFloat(s.amount) || rate || 0);
      } else if (s.calcType === 'PERCENT_SUBTOTAL') {
        amount = Math.round(((subtotal * rate) / 100) * 100) / 100;
      } else if (s.calcType === 'PERCENT_TAXABLE') {
        amount = Math.round(((runningNet * rate) / 100) * 100) / 100;
      } else if (s.calcType === 'PER_UNIT') {
        amount = Math.round((totalQty * rate) * 100) / 100;
      }

      if (s.isAddition) {
        runningNet += amount;
      } else {
        runningNet = Math.max(0, runningNet - amount);
      }

      return {
        ...s,
        calculatedAmount: amount
      };
    });
  }, [sundriesList, subtotal, totalQty]);

  // Summary figures
  const totalAdditions = useMemo(() => {
    return calculatedSundries
      .filter(s => s.isAddition)
      .reduce((sum, s) => sum + s.calculatedAmount, 0);
  }, [calculatedSundries]);

  const totalDeductions = useMemo(() => {
    return calculatedSundries
      .filter(s => !s.isAddition)
      .reduce((sum, s) => sum + s.calculatedAmount, 0);
  }, [calculatedSundries]);

  const rawPayable = Math.max(0, subtotal - totalDeductions + totalAdditions);
  const roundOffAmount = autoRoundOff ? (Math.round(rawPayable) - rawPayable) : 0;
  const finalPayable = autoRoundOff ? Math.round(rawPayable) : rawPayable;

  // Add a Sundry
  const handleAddSundry = (master) => {
    const isAlreadyPresent = sundriesList.some(s => s.code === master.code || (s.name && s.name.toLowerCase() === master.name.toLowerCase()));
    if (isAlreadyPresent) {
      toast.error(`"${master.name}" is already in the bill sundry list`);
      return;
    }

    const newSundry = {
      id: Date.now() + Math.random(),
      code: master.code,
      name: master.name,
      isAddition: master.isAddition,
      accountCode: master.accountCode || 0,
      calcType: master.defaultType || 'ABSOLUTE',
      rate: master.defaultRate || (master.defaultType === 'ABSOLUTE' ? 0 : 1),
      amount: master.defaultType === 'ABSOLUTE' ? (master.defaultRate || 0) : 0
    };

    setSundriesList(prev => [...prev, newSundry]);
    toast.success(`Added ${master.name}`);
  };

  // Quick 1-Click TCS Trigger
  const handleQuickAddTcs = () => {
    const hasPan = Boolean(selectedParty?.panNo || selectedParty?.gstNo);
    const tcsRate = hasPan ? 0.1 : 1.0;
    const tcsMaster = availableMasterSundries.find(b => (b.name || '').toUpperCase().includes('TCS') || (b.name || '').toUpperCase().includes('SOURCE'))
      || { code: 1209, name: 'Tax Collected at Source', isAddition: true, accountCode: 1183 };

    const newSundry = {
      id: Date.now() + Math.random(),
      code: tcsMaster.code,
      name: tcsMaster.name,
      isAddition: true,
      accountCode: tcsMaster.accountCode || 1183,
      calcType: 'PERCENT_TAXABLE',
      rate: tcsRate,
      amount: 0
    };

    setSundriesList(prev => [...prev.filter(s => !s.name.toUpperCase().includes('TCS')), newSundry]);
    toast.success(`TCS Sec 206C(1H) applied @ ${tcsRate}% ${hasPan ? '(PAN Verified)' : '(No PAN 1% Surcharge)'}`);
  };

  // Update a specific sundry
  const handleUpdateSundry = (id, field, value) => {
    setSundriesList(prev => prev.map(s => {
      if (s.id !== id) return s;
      return { ...s, [field]: value };
    }));
  };

  // Remove sundry
  const handleRemoveSundry = (id) => {
    setSundriesList(prev => prev.filter(s => s.id !== id));
  };

  // Save & Apply back to bill
  const handleApply = () => {
    const finalFormatted = calculatedSundries.map(s => ({
      code: s.code,
      name: s.name,
      isAddition: s.isAddition,
      accountCode: s.accountCode,
      calcType: s.calcType,
      rate: parseFloat(s.rate) || 0,
      amount: parseFloat(s.calculatedAmount) || 0
    }));

    onApplySundries(finalFormatted, autoRoundOff);
    toast.success(`Applied ${finalFormatted.length} Bill Sundries`);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-sm transition-opacity">
      <div className="w-full max-w-xl h-full bg-[#0f172a] border-l border-slate-700/80 shadow-2xl flex flex-col justify-between overflow-hidden animate-in slide-in-from-right duration-200">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Layers size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                Bill Sundry Automation
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  BUSY BDS Standard
                </span>
              </h2>
              <p className="text-xs text-slate-400">TCS (206C), Freight, Insurance, Packing & Auto Round-Off</p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          
          {/* Quick TCS Banner if Customer turnover crosses ₹50 Lakhs */}
          {selectedParty && (
            <div className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
              isTcsApplicable 
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' 
                : 'bg-slate-800/40 border-slate-700/50 text-slate-300'
            }`}>
              <div className="flex items-start gap-2.5">
                <ShieldCheck size={18} className={isTcsApplicable ? 'text-amber-400 mt-0.5 shrink-0' : 'text-slate-400 mt-0.5 shrink-0'} />
                <div>
                  <div className="text-xs font-semibold flex items-center gap-2">
                    Sec 206C(1H) TCS Compliance
                    {isTcsApplicable && (
                      <span className="px-1.5 py-0.2 text-[10px] bg-amber-500/20 border border-amber-500/40 rounded font-bold text-amber-300">
                        Threshold Crossed (&gt;₹50L)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    Party: <strong>{selectedParty.name}</strong> | PAN: <strong>{selectedParty.panNo || selectedParty.gstNo?.slice(2, 12) || 'Not Provided'}</strong>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleQuickAddTcs}
                className="px-2.5 py-1 text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-lg shrink-0 transition-colors"
              >
                + Apply 0.1% TCS
              </button>
            </div>
          )}

          {/* Quick Presets / Add Buttons */}
          <div>
            <div className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>Quick Add Available Sundries</span>
              {loadingMasters && <span className="text-[11px] text-indigo-400">Loading BUSY BDS...</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {availableMasterSundries
                .filter(m => !m.name.toUpperCase().includes('ROUND'))
                .map(m => {
                  const isAdded = sundriesList.some(s => s.code === m.code || s.name === m.name);
                  return (
                    <button
                      key={m.code || m.name}
                      type="button"
                      disabled={isAdded}
                      onClick={() => handleAddSundry(m)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all ${
                        isAdded 
                          ? 'bg-slate-800/40 border-slate-700/40 text-slate-500 cursor-not-allowed'
                          : 'bg-slate-800/80 hover:bg-indigo-600/20 border-slate-700 hover:border-indigo-500/40 text-slate-200'
                      }`}
                    >
                      <Plus size={12} className={isAdded ? 'text-slate-600' : 'text-indigo-400'} />
                      <span>{m.name}</span>
                      <span className={`text-[10px] px-1 rounded ${m.isAddition ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                        {m.isAddition ? '(+)' : '(-)'}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Active Bill Sundries List */}
          <div className="space-y-3">
            <div className="text-xs font-medium text-slate-400 uppercase tracking-wider flex items-center justify-between">
              <span>Active Bill Sundries ({sundriesList.length})</span>
              <span className="text-[11px] text-slate-500">Subtotal Base: ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>

            {sundriesList.length === 0 ? (
              <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center">
                <Layers size={28} className="mx-auto text-slate-600 mb-2" />
                <p className="text-xs text-slate-400 font-medium">No Bill Sundries added yet</p>
                <p className="text-[11px] text-slate-500 mt-1">Click any quick button above to add Freight, Discount, TCS, or Packing charges.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {calculatedSundries.map((s) => (
                  <div 
                    key={s.id} 
                    className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-xl flex flex-col gap-2.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${s.isAddition ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                        <span className="text-xs font-bold text-slate-200">{s.name}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-semibold ${
                          s.isAddition 
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}>
                          {s.isAddition ? 'Add Charge (+)' : 'Deduction (-)'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-sm font-bold text-slate-100 font-mono">
                          {s.isAddition ? '+' : '-'}₹{(s.calculatedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSundry(s.id)}
                          className="text-slate-500 hover:text-rose-400 p-1 rounded transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Calculation Configuration Controls */}
                    <div className="grid grid-cols-12 gap-2 pt-1 border-t border-slate-800/60 items-center">
                      <div className="col-span-5">
                        <label className="text-[10px] text-slate-500 block mb-0.5">Calculation Type</label>
                        <select
                          value={s.calcType}
                          onChange={(e) => handleUpdateSundry(s.id, 'calcType', e.target.value)}
                          className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="ABSOLUTE">Absolute Amount (₹)</option>
                          <option value="PERCENT_SUBTOTAL">% of Items Subtotal</option>
                          <option value="PERCENT_TAXABLE">% of Taxable Value</option>
                          <option value="PER_UNIT">Rate / Bag or Unit (₹)</option>
                        </select>
                      </div>

                      <div className="col-span-4">
                        <label className="text-[10px] text-slate-500 block mb-0.5">
                          {s.calcType === 'ABSOLUTE' ? 'Amount (₹)' : s.calcType === 'PER_UNIT' ? 'Rate / Unit (₹)' : 'Percentage (%)'}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={s.calcType === 'ABSOLUTE' ? (s.amount || s.rate || '') : (s.rate || '')}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (s.calcType === 'ABSOLUTE') {
                              handleUpdateSundry(s.id, 'amount', val);
                              handleUpdateSundry(s.id, 'rate', val);
                            } else {
                              handleUpdateSundry(s.id, 'rate', val);
                            }
                          }}
                          className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                          placeholder="0.00"
                        />
                      </div>

                      <div className="col-span-3 text-right">
                        <label className="text-[10px] text-slate-500 block mb-0.5">Applies On</label>
                        <div className="text-[11px] text-slate-400 font-mono truncate">
                          {s.calcType === 'PER_UNIT' 
                            ? `${totalQty} Units` 
                            : s.calcType === 'ABSOLUTE' 
                              ? 'Fixed' 
                              : `₹${subtotal.toFixed(0)}`}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Auto Round-Off Switch */}
          <div className="p-3.5 bg-slate-900/60 border border-slate-800 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <RotateCcw size={16} className="text-indigo-400" />
              <div>
                <div className="text-xs font-semibold text-slate-200">Automated Round-Off Sundry</div>
                <div className="text-[11px] text-slate-400">
                  Auto-adjusts fractional paise to guarantee integer-matched ledger totals
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {autoRoundOff && (
                <span className="text-xs font-mono font-bold text-indigo-300">
                  {roundOffAmount >= 0 ? `+₹${roundOffAmount.toFixed(2)}` : `-₹${Math.abs(roundOffAmount).toFixed(2)}`}
                </span>
              )}
              <button
                type="button"
                onClick={() => onToggleAutoRoundOff(!autoRoundOff)}
                className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${autoRoundOff ? 'bg-indigo-600' : 'bg-slate-700'}`}
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${autoRoundOff ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>
          </div>

        </div>

        {/* Footer / Summary Total & Apply */}
        <div className="p-5 border-t border-slate-800 bg-slate-900/95 space-y-3">
          <div className="space-y-1.5 text-xs text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-400">Gross Items Subtotal:</span>
              <span className="font-mono">₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>
            {totalDeductions > 0 && (
              <div className="flex justify-between text-rose-400">
                <span>Deductions (Discounts/Rebates):</span>
                <span className="font-mono">-₹{totalDeductions.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            )}
            {totalAdditions > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Additional Charges & TCS:</span>
                <span className="font-mono">+₹{totalAdditions.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            )}
            {autoRoundOff && Math.abs(roundOffAmount) > 0.001 && (
              <div className="flex justify-between text-indigo-300">
                <span>Round-Off Difference:</span>
                <span className="font-mono">{roundOffAmount >= 0 ? '+' : ''}₹{roundOffAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-slate-100 pt-2 border-t border-slate-800">
              <span>Final Net Payable:</span>
              <span className="font-mono text-base text-indigo-400">₹{finalPayable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold text-slate-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition-all"
            >
              <CheckCircle2 size={16} />
              <span>Apply to Invoice</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}


import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Building2, Wallet, ArrowDownRight, ArrowUpRight, ArrowLeftRight, 
  RefreshCw, CheckCircle2, ShieldCheck, Calendar, DollarSign, 
  FileText, Printer, Check, TrendingUp, TrendingDown, Clock, Shield
} from 'lucide-react';

export default function ContraCashFlowEntry({
  selectedCompany,
  onContraRecorded
}) {
  const [activeSubTab, setActiveSubTab] = useState('CONTRA_ENTRY'); // 'CONTRA_ENTRY' | 'CASH_REGISTER'

  // Accounts state
  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);

  // Contra Form State
  const [contraType, setContraType] = useState('CASH_TO_BANK'); // 'CASH_TO_BANK' | 'BANK_TO_CASH' | 'BANK_TO_BANK'
  const [fromAccount, setFromAccount] = useState('');
  const [toAccount, setToAccount] = useState('');
  const [amount, setAmount] = useState('');
  const [contraDate, setContraDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [refNo, setRefNo] = useState('');
  const [narration, setNarration] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastRecorded, setLastRecorded] = useState(null);

  // Cash Register State
  const [registerDateRange, setRegisterDateRange] = useState('TODAY'); // 'TODAY' | 'YESTERDAY' | 'WEEK'
  const [cashFlowData, setCashFlowData] = useState(null);
  const [loadingCashFlow, setLoadingCashFlow] = useState(false);

  // Fetch Bank and Cash accounts from BDS
  const fetchAccounts = async () => {
    setLoadingAccounts(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/bank-cash-accounts?companyCode=${compCode}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.accounts)) {
        setAccounts(data.accounts);
        // Pre-select defaults based on contraType
        applyContraTypePreset('CASH_TO_BANK', data.accounts);
      }
    } catch (err) {
      console.warn('Failed to load bank/cash accounts:', err);
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, [selectedCompany]);

  const applyContraTypePreset = (type, accList = accounts) => {
    setContraType(type);
    const cashAcc = accList.find(a => a.type === 'CASH') || accList.find(a => a.name.toLowerCase().includes('cash'));
    const bankAcc = accList.find(a => a.type === 'BANK') || accList.find(a => a.name.toLowerCase().includes('bank'));

    if (type === 'CASH_TO_BANK') {
      if (cashAcc) setFromAccount(String(cashAcc.code));
      if (bankAcc) setToAccount(String(bankAcc.code));
    } else if (type === 'BANK_TO_CASH') {
      if (bankAcc) setFromAccount(String(bankAcc.code));
      if (cashAcc) setToAccount(String(cashAcc.code));
    } else {
      // Bank to Bank
      const banks = accList.filter(a => a.type === 'BANK');
      if (banks.length > 0) setFromAccount(String(banks[0].code));
      if (banks.length > 1) setToAccount(String(banks[1].code));
    }
  };

  // Fetch Cash Flow Register data
  const fetchCashFlowRegister = async () => {
    setLoadingCashFlow(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      
      let from = new Date().toISOString().slice(0, 10);
      let to = from;
      if (registerDateRange === 'YESTERDAY') {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        from = y.toISOString().slice(0, 10);
        to = from;
      } else if (registerDateRange === 'WEEK') {
        const w = new Date();
        w.setDate(w.getDate() - 7);
        from = w.toISOString().slice(0, 10);
      }

      const res = await fetch(`/api/busy-web/cash-flow/summary?fromDate=${from}&toDate=${to}&companyCode=${compCode}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        }
      });
      const data = await res.json();
      if (data.success) {
        setCashFlowData(data);
      }
    } catch (err) {
      console.warn('Failed to load cash flow register:', err);
    } finally {
      setLoadingCashFlow(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'CASH_REGISTER') {
      fetchCashFlowRegister();
    }
  }, [activeSubTab, registerDateRange, selectedCompany]);

  const handleSubmitContra = async (e) => {
    if (e) e.preventDefault();
    const numAmt = parseFloat(amount);
    if (!numAmt || numAmt <= 0) {
      toast.error('Please enter a valid transfer amount');
      return;
    }
    if (!fromAccount || !toAccount) {
      toast.error('Please select both From and To accounts');
      return;
    }
    if (fromAccount === toAccount) {
      toast.error('From and To accounts cannot be identical');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Recording Contra Voucher in BUSY BDS...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const fromObj = accounts.find(a => String(a.code) === String(fromAccount));
      const toObj = accounts.find(a => String(a.code) === String(toAccount));

      const payload = {
        fromAccountCode: fromAccount,
        toAccountCode: toAccount,
        fromAccountName: fromObj?.name || 'Cash',
        toAccountName: toObj?.name || 'Bank',
        amount: numAmt,
        date: contraDate,
        contraType,
        refNo: refNo.trim(),
        narration: narration.trim()
      };

      const res = await fetch('/api/busy-web/voucher/contra', {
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
        throw new Error(data.error || 'Failed to record Contra voucher');
      }

      toast.success(data.message || 'Contra Voucher recorded in BUSY successfully!', { id: toastId });
      setLastRecorded(data);
      setAmount('');
      setRefNo('');
      setNarration('');

      if (typeof onContraRecorded === 'function') {
        onContraRecorded(data);
      }
    } catch (err) {
      toast.error(err.message || 'Error recording Contra voucher', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handlePrintDrawerSlip = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-blue-950/40 via-indigo-950/30 to-zinc-900 border border-blue-500/30 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
              <ArrowLeftRight className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-wide flex items-center gap-2">
                Contra & Live Cash Register
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  BDS VchType 6
                </span>
              </h2>
              <p className="text-sm text-zinc-400 mt-0.5">
                Bank-to-Cash withdrawals, Cash-to-Bank deposits & daily counter drawer balancing
              </p>
            </div>
          </div>

          {/* Sub Tab Switcher */}
          <div className="flex p-1 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveSubTab('CONTRA_ENTRY')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                activeSubTab === 'CONTRA_ENTRY'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Record Contra Entry
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('CASH_REGISTER')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                activeSubTab === 'CASH_REGISTER'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Live Cash Register (Handover)
            </button>
          </div>
        </div>
      </div>

      {/* Sub Tab 1: Record Contra Entry */}
      {activeSubTab === 'CONTRA_ENTRY' && (
        <div className="space-y-6">
          {/* Preset Buttons */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Cash to Bank */}
            <div
              onClick={() => applyContraTypePreset('CASH_TO_BANK')}
              className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                contraType === 'CASH_TO_BANK'
                  ? 'bg-blue-500/10 border-blue-500 shadow-lg shadow-blue-500/10'
                  : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Cash ➔ Bank Deposit</h4>
                  <p className="text-xs text-zinc-400 mt-0.5">Deposit counter cash into bank account</p>
                </div>
              </div>
            </div>

            {/* Bank to Cash */}
            <div
              onClick={() => applyContraTypePreset('BANK_TO_CASH')}
              className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                contraType === 'BANK_TO_CASH'
                  ? 'bg-blue-500/10 border-blue-500 shadow-lg shadow-blue-500/10'
                  : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                  <ArrowDownRight className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Bank ➔ Cash Float (ATM)</h4>
                  <p className="text-xs text-zinc-400 mt-0.5">Withdraw cash for daily counter change</p>
                </div>
              </div>
            </div>

            {/* Bank to Bank */}
            <div
              onClick={() => applyContraTypePreset('BANK_TO_BANK')}
              className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                contraType === 'BANK_TO_BANK'
                  ? 'bg-blue-500/10 border-blue-500 shadow-lg shadow-blue-500/10'
                  : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-purple-500/20 text-purple-400">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Inter-Bank Transfer</h4>
                  <p className="text-xs text-zinc-400 mt-0.5">Transfer between company bank accounts</p>
                </div>
              </div>
            </div>
          </div>

          {/* Last Recorded Notification */}
          {lastRecorded && (
            <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Contra Voucher <strong className="text-white font-mono">#{lastRecorded.vchNo}</strong> for ₹{lastRecorded.amount.toLocaleString('en-IN')} has been posted into BUSY BDS!
              </span>
              <button
                type="button"
                onClick={() => setLastRecorded(null)}
                className="text-zinc-500 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Form Card */}
          <form onSubmit={handleSubmitContra} className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-6 shadow-xl backdrop-blur-md space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* From Account */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1.5 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-rose-400" />
                  From Account (Sending / Credit) *
                </label>
                <select
                  value={fromAccount}
                  onChange={(e) => setFromAccount(e.target.value)}
                  className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
                >
                  <option value="">Select Sending Account...</option>
                  {accounts.map(a => (
                    <option key={a.code} value={a.code}>
                      {a.name} ({a.type})
                    </option>
                  ))}
                </select>
              </div>

              {/* To Account */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1.5 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                  To Account (Receiving / Debit) *
                </label>
                <select
                  value={toAccount}
                  onChange={(e) => setToAccount(e.target.value)}
                  className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
                >
                  <option value="">Select Receiving Account...</option>
                  {accounts.map(a => (
                    <option key={a.code} value={a.code}>
                      {a.name} ({a.type})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Amount */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1.5 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  Transfer Amount (₹) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-4 py-2.5 text-base font-extrabold text-emerald-400 font-mono focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              {/* Date */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-400" />
                  Voucher Date *
                </label>
                <input
                  type="date"
                  value={contraDate}
                  onChange={(e) => setContraDate(e.target.value)}
                  className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              {/* Reference / Cheque / UTR */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
                  Cheque No / UTR / Slip Ref
                </label>
                <input
                  type="text"
                  placeholder="e.g. UTR-982144 or Slip #402"
                  value={refNo}
                  onChange={(e) => setRefNo(e.target.value)}
                  className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
            </div>

            {/* Narration */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-1.5">
                Narration / Transfer Remarks
              </label>
              <input
                type="text"
                placeholder="Optional transfer remarks for accounts book..."
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                className="w-full bg-zinc-950/70 border border-zinc-700/70 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            {/* Submit Bar */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-zinc-800">
              <span className="text-xs text-zinc-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-400" />
                Atomic write via Batch OLEDB Engine
              </span>

              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white font-bold text-sm rounded-xl transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {saving ? 'Posting to BUSY...' : `Record Contra Voucher`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sub Tab 2: Live Cash Flow Register (Handover Slip) */}
      {activeSubTab === 'CASH_REGISTER' && (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 shadow-lg backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-400">Date Range:</span>
              <div className="flex p-0.5 bg-zinc-950 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setRegisterDateRange('TODAY')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    registerDateRange === 'TODAY' ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterDateRange('YESTERDAY')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    registerDateRange === 'YESTERDAY' ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Yesterday
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterDateRange('WEEK')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    registerDateRange === 'WEEK' ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Past 7 Days
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={fetchCashFlowRegister}
                disabled={loadingCashFlow}
                className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold rounded-xl border border-zinc-700 transition-colors flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingCashFlow ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={handlePrintDrawerSlip}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow transition-colors flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Cashier Handover
              </button>
            </div>
          </div>

          {/* KPI Stat Cards */}
          {cashFlowData?.summary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Cash Sales */}
              <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 shadow-lg">
                <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
                  <span>Cash Counter Sales</span>
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-xl font-extrabold text-emerald-400 font-mono">
                  ₹{(cashFlowData.summary.cashSales || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-[10px] text-zinc-500 mt-1">Direct POS bill collections</div>
              </div>

              {/* Cash Receipts */}
              <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 shadow-lg">
                <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
                  <span>Customer Cash Receipts</span>
                  <Wallet className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-xl font-extrabold text-emerald-400 font-mono">
                  ₹{(cashFlowData.summary.cashReceipts || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-[10px] text-zinc-500 mt-1">Party debt collections at counter</div>
              </div>

              {/* Contra Deposits Out */}
              <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 shadow-lg">
                <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
                  <span>Deposited to Bank</span>
                  <Building2 className="w-4 h-4 text-rose-400" />
                </div>
                <div className="text-xl font-extrabold text-rose-400 font-mono">
                  -₹{(cashFlowData.summary.contraDeposits || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-[10px] text-zinc-500 mt-1">Contra bank deposit slips</div>
              </div>

              {/* Net Cash in Drawer */}
              <div className="bg-gradient-to-br from-blue-950/60 to-zinc-900 border border-blue-500/40 rounded-2xl p-4 shadow-xl">
                <div className="flex items-center justify-between text-blue-300 text-xs mb-1 font-semibold">
                  <span>Expected Drawer Cash</span>
                  <ShieldCheck className="w-4 h-4 text-blue-400" />
                </div>
                <div className="text-2xl font-black text-white font-mono">
                  ₹{(cashFlowData.summary.netCashPosition || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-[10px] text-blue-300/80 mt-1">Physical count should match this</div>
              </div>
            </div>
          )}

          {/* Cash Transactions Table */}
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 shadow-lg backdrop-blur-md">
            <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-300 mb-4 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-400" />
              Cash Drawer Movement Log ({cashFlowData?.timeline?.length || 0} Transactions)
            </h3>

            {!cashFlowData?.timeline || cashFlowData.timeline.length === 0 ? (
              <div className="p-8 text-center text-zinc-500 text-xs">
                No cash transactions recorded for this period.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-950/80 text-zinc-400 font-semibold border-b border-zinc-800">
                    <tr>
                      <th className="py-2.5 px-3">Date / Ref</th>
                      <th className="py-2.5 px-3">Transaction Type</th>
                      <th className="py-2.5 px-3">Party / Account</th>
                      <th className="py-2.5 px-3 text-center">Flow</th>
                      <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                    {cashFlowData.timeline.map((tx, idx) => (
                      <tr key={tx.id || idx} className="hover:bg-zinc-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-mono text-zinc-400">
                          <div>{new Date(tx.date).toLocaleDateString('en-IN')}</div>
                          <div className="text-[10px] text-zinc-600">{tx.vchNo}</div>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-white">
                          {tx.title}
                        </td>
                        <td className="py-2.5 px-3 text-zinc-300">
                          {tx.party || 'Counter Cash'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            tx.flow === 'IN'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          }`}>
                            {tx.flow === 'IN' ? 'INFLOW +' : 'OUTFLOW -'}
                          </span>
                        </td>
                        <td className={`py-2.5 px-3 text-right font-bold font-mono ${
                          tx.flow === 'IN' ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {tx.flow === 'IN' ? '+' : '-'}₹{(tx.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


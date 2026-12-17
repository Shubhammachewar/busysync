import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  FileText, Plus, Trash2, CheckCircle2, User, Phone, 
  Calendar, Check, ChevronDown, Package, DollarSign, Tag, Eye,
  UserPlus, Printer, Send, Layers
} from 'lucide-react';
import PartyLedgerPeekModal from './PartyLedgerPeekModal';
import QuickAddPartyModal from './QuickAddPartyModal';
import QuickAddItemModal from './QuickAddItemModal';
import InvoiceSlipModal from './InvoiceSlipModal';
import BillSundryDrawer, { STANDARD_SUNDRIES } from './BillSundryDrawer';

export default function SalesBillEntry({ 
  accounts = [], 
  items = [], 
  selectedCompany, 
  onBillCreated,
  onPreviewXml 
}) {
  const [selectedParty, setSelectedParty] = useState(null);
  const [partyCreditShield, setPartyCreditShield] = useState(null);
  const [showPartyLedgerModal, setShowPartyLedgerModal] = useState(false);
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [showSlipModal, setShowSlipModal] = useState(false);
  const [lastCreatedBillData, setLastCreatedBillData] = useState(null);
  const [partySearch, setPartySearch] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);

  const [mobileNo, setMobileNo] = useState('');
  const [address, setAddress] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);

  // Line items
  const [billLines, setBillLines] = useState([
    { id: 1, itemCode: '', name: '', batchNo: '', expiryDate: '', qty: 1, price: 0, mrp: 0, unit: 'PCS', hsnCode: '' }
  ]);

  const [discountAmt, setDiscountAmt] = useState(0);
  const [discountPercent, setDiscountPercent] = useState('');
  const [freightCharges, setFreightCharges] = useState('');
  const [autoRoundOff, setAutoRoundOff] = useState(true);
  const [billSundries, setBillSundries] = useState([]);
  const [showSundryDrawer, setShowSundryDrawer] = useState(false);
  const [isTaxInclusive, setIsTaxInclusive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successBill, setSuccessBill] = useState(null);

  // Payment Mode & Tender Split State
  const [paymentMode, setPaymentMode] = useState('CREDIT'); // 'CREDIT' | 'CASH' | 'UPI' | 'SPLIT'
  const [cashTendered, setCashTendered] = useState('');
  const [upiTendered, setUpiTendered] = useState('');

  // ── ACTIVE PRICE LIST STATE ──
  const [activePriceList, setActivePriceList] = useState('STANDARD');

  const filteredParties = useMemo(() => {
    if (!partySearch.trim()) return accounts.slice(0, 20);
    const q = partySearch.toLowerCase();
    return accounts.filter(a => 
      (a.name || '').toLowerCase().includes(q) ||
      (a.mobileNo || '').includes(q) ||
      (a.masterCode || '').toLowerCase().includes(q)
    ).slice(0, 30);
  }, [accounts, partySearch]);

  const getItemPrice = (item, pList = activePriceList) => {
    if (!item) return 0;
    if (item.priceLists && item.priceLists[pList] !== undefined && item.priceLists[pList] > 0) {
      return Number(item.priceLists[pList]);
    }
    if (pList === 'WHOLESALE') {
      return Number(item.wholesalePrice || (item.salePrice ? Math.round(item.salePrice * 0.92 * 100) / 100 : 0) || item.mrp || 0);
    }
    if (pList === 'MRP' || pList === 'RETAIL') {
      return Number(item.mrp || item.salePrice || 0);
    }
    return Number(item.salePrice || item.mrp || 0);
  };

  const applyPriceList = (newPList, customMsg) => {
    setActivePriceList(newPList);
    setBillLines(prev => prev.map(line => {
      if (!line.itemCode) return line;
      const it = items.find(i => String(i.itemCode) === String(line.itemCode));
      const newRate = getItemPrice(it, newPList);
      return {
        ...line,
        price: newRate > 0 ? newRate : line.price
      };
    }));
    if (customMsg) {
      toast.success(customMsg);
    } else {
      const labels = {
        'STANDARD': 'Standard Sale Price',
        'WHOLESALE': 'Wholesale Trade Price',
        'RETAIL': 'Retail Counter Price',
        'MRP': 'Maximum Retail Price (MRP)'
      };
      toast.success(`Price List switched to: ${labels[newPList] || newPList}`);
    }
  };

  const handleSelectParty = async (party) => {
    setSelectedParty(party);
    setPartySearch(party.name);
    setMobileNo(party.mobileNo || '');
    setAddress(party.address || '');
    setShowPartyDropdown(false);

    // Auto load price list associated with this account
    const associatedList = party.defaultPriceList || party.priceList || (party.parentGrp?.toLowerCase().includes('company') ? 'WHOLESALE' : party.parentGrp?.toLowerCase().includes('retail') ? 'RETAIL' : 'STANDARD');
    applyPriceList(associatedList, `Loaded ${associatedList} Price List for ${party.name}`);

    // Check Vyapaar Credit Score & Bad Debt Shield
    try {
      const codeOrName = party.masterCode || party.name;
      if (codeOrName) {
        const res = await fetch(`/api/dashboards/credit-score/check/${encodeURIComponent(codeOrName)}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        const json = await res.json();
        if (json.success && json.data) {
          setPartyCreditShield(json.data);
          if (json.data.isLocked) {
            toast.error(json.data.warningMessage || 'Bad debt risk! Customer is locked.');
          }
        }
      }
    } catch (_) {}
  };

  const handleAddLine = () => {
    setBillLines(prev => [
      ...prev,
      { id: Date.now() + Math.random(), itemCode: '', name: '', batchNo: '', expiryDate: '', qty: 1, price: 0, mrp: 0, unit: 'PCS', hsnCode: '' }
    ]);
  };

  const handleAddLineBelow = (index) => {
    setBillLines(prev => {
      const next = [...prev];
      next.splice(index + 1, 0, {
        id: Date.now() + Math.random(),
        itemCode: '',
        name: '',
        batchNo: '',
        expiryDate: '',
        qty: 1,
        price: 0,
        mrp: 0,
        unit: 'PCS',
        hsnCode: ''
      });
      return next;
    });
  };

  const handleRemoveLine = (id) => {
    if (billLines.length === 1) {
      toast('Sales bill must have at least one item');
      return;
    }
    setBillLines(prev => prev.filter(l => l.id !== id));
  };

  const getItemStock = (item) => {
    if (!item) return 0;
    if (item.closingStock !== undefined && item.closingStock !== null) return Number(item.closingStock);
    if (item.currentStock !== undefined && item.currentStock !== null) return Number(item.currentStock);
    if (Array.isArray(item.batches) && item.batches.length > 0) {
      return item.batches.reduce((acc, b) => acc + (parseFloat(b.closingStock) || 0), 0);
    }
    return parseFloat(item.openingStock) || 0;
  };

  const handleLineItemSelect = (lineId, itemCode) => {
    if (!itemCode) {
      setBillLines(prev => prev.map(l => {
        if (l.id !== lineId) return l;
        return {
          ...l,
          itemCode: '',
          name: '',
          batchNo: '',
          price: 0,
          mrp: 0,
          unit: 'PCS',
          hsnCode: '',
          closingStock: 0
        };
      }));
      return;
    }

    const item = items.find(i => String(i.itemCode) === String(itemCode));
    if (!item) return;

    const stock = getItemStock(item);
    const firstBatch = (Array.isArray(item.batches) && item.batches.length > 0) ? item.batches[0] : null;
    const defaultBatch = firstBatch ? (firstBatch.batchNumber || firstBatch.batchNo || '') : '';
    const defaultExpiry = firstBatch?.expiryDate ? new Date(firstBatch.expiryDate).toISOString().slice(0, 10) : '';

    setBillLines(prev => prev.map(l => {
      if (l.id !== lineId) return l;
      const price = getItemPrice(item, activePriceList);
      return {
        ...l,
        itemCode: item.itemCode,
        name: item.name,
        batchNo: defaultBatch,
        expiryDate: defaultExpiry,
        price,
        mrp: parseFloat(item.mrp) || price,
        unit: item.unit || 'PCS',
        hsnCode: item.hsnCode || '',
        closingStock: stock
      };
    }));
  };

  const handleBatchSelect = (lineId, item, newBatchNo) => {
    let expDate = '';
    if (item && Array.isArray(item.batches)) {
      const match = item.batches.find(b => (b.batchNumber || b.batchNo) === newBatchNo);
      if (match?.expiryDate) {
        expDate = new Date(match.expiryDate).toISOString().slice(0, 10);
      }
    }
    setBillLines(prev => prev.map(l => {
      if (l.id !== lineId) return l;
      return {
        ...l,
        batchNo: newBatchNo,
        ...(expDate ? { expiryDate: expDate } : {})
      };
    }));
  };

  const handleLineChange = (lineId, field, val) => {
    setBillLines(prev => prev.map(l => {
      if (l.id !== lineId) return l;
      return { ...l, [field]: val };
    }));
  };

  const subtotal = useMemo(() => {
    return billLines.reduce((sum, line) => {
      const q = parseFloat(line.qty) || 0;
      const p = parseFloat(line.price) || 0;
      return sum + (q * p);
    }, 0);
  }, [billLines]);

  const totalQty = useMemo(() => {
    return billLines.reduce((sum, line) => {
      return sum + (parseFloat(line.qty) || 0);
    }, 0);
  }, [billLines]);

  // Check customer turnover for TCS Sec 206C(1H) trigger (>₹50 Lakhs)
  const isTcsApplicable = useMemo(() => {
    if (!selectedParty) return false;
    const turnover = parseFloat(selectedParty.yearlyTurnover) || parseFloat(selectedParty.totalSales) || parseFloat(selectedParty.turnover) || 0;
    return turnover > 5000000;
  }, [selectedParty]);

  const computedDiscount = useMemo(() => {
    const pct = parseFloat(discountPercent) || 0;
    if (pct > 0) {
      return (subtotal * pct) / 100;
    }
    return parseFloat(discountAmt) || 0;
  }, [subtotal, discountPercent, discountAmt]);

  const freightAmt = parseFloat(freightCharges) || 0;

  // Active Bill Sundries calculations (excluding duplicate quick fields if covered)
  const sundryAdditions = useMemo(() => {
    return billSundries
      .filter(s => s.isAddition)
      .reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0);
  }, [billSundries]);

  const sundryDeductions = useMemo(() => {
    return billSundries
      .filter(s => !s.isAddition)
      .reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0);
  }, [billSundries]);

  const rawNetTotal = Math.max(0, subtotal - computedDiscount + freightAmt + sundryAdditions - sundryDeductions);
  const roundOffDiff = autoRoundOff ? (Math.round(rawNetTotal) - rawNetTotal) : 0;
  const totalAmount = autoRoundOff ? Math.round(rawNetTotal) : rawNetTotal;

  const handleApplySundries = (appliedSundries, roundOffState) => {
    setBillSundries(appliedSundries);
    if (typeof roundOffState === 'boolean') {
      setAutoRoundOff(roundOffState);
    }
  };

  const handleRemoveSundry = (codeOrId) => {
    setBillSundries(prev => prev.filter(s => s.code !== codeOrId && s.id !== codeOrId));
    toast.success('Removed bill sundry');
  };

  // Global Busy Keyboard Shortcuts: F2 Save, F3 Add Master, F9 Delete Row
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'F3') {
        e.preventDefault();
        setShowAddItemModal(true);
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (billLines.length > 1) {
          setBillLines(prev => prev.slice(0, prev.length - 1));
          toast.success('Removed last item row [F9]');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  useEffect(() => {
    if (paymentMode === 'SPLIT') {
      const c = parseFloat(cashTendered) || 0;
      if (c > 0 && c <= totalAmount) {
        setUpiTendered((totalAmount - c).toFixed(2));
      } else {
        const half = Math.round((totalAmount / 2) * 100) / 100;
        setCashTendered(half.toString());
        setUpiTendered((totalAmount - half).toFixed(2));
      }
    } else if (paymentMode === 'CASH') {
      setCashTendered(totalAmount.toFixed(2));
      setUpiTendered('0');
    } else if (paymentMode === 'UPI') {
      setCashTendered('0');
      setUpiTendered(totalAmount.toFixed(2));
    } else {
      setCashTendered('0');
      setUpiTendered('0');
    }
  }, [paymentMode, totalAmount]);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    if (!selectedParty && !partySearch.trim()) {
      toast.error('Please select or enter a Customer Name');
      return;
    }

    const validLines = billLines.filter(l => l.name && l.name.trim() && parseFloat(l.qty) > 0);
    if (validLines.length === 0) {
      toast.error('Please add at least one item with quantity');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Generating Sales Bill and pushing to BUSY ERP...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;

      const consolidatedSundries = [...billSundries];

      if (computedDiscount > 0 && !consolidatedSundries.some(s => (s.name || '').toUpperCase().includes('DISCOUNT'))) {
        consolidatedSundries.push({
          code: 1197,
          name: 'Discount',
          isAddition: false,
          calcType: discountPercent ? 'PERCENT_SUBTOTAL' : 'ABSOLUTE',
          rate: parseFloat(discountPercent) || 0,
          amount: computedDiscount
        });
      }

      if (freightAmt > 0 && !consolidatedSundries.some(s => (s.name || '').toUpperCase().includes('FREIGHT'))) {
        consolidatedSundries.push({
          code: 1196,
          name: 'Freight & Forwarding Charges',
          isAddition: true,
          calcType: 'ABSOLUTE',
          rate: 0,
          amount: freightAmt
        });
      }

      if (autoRoundOff && Math.abs(roundOffDiff) > 0.0001 && !consolidatedSundries.some(s => (s.name || '').toUpperCase().includes('ROUND'))) {
        const isPositive = roundOffDiff > 0;
        consolidatedSundries.push({
          code: isPositive ? 1194 : 1195,
          name: isPositive ? 'Rounded Off (+)' : 'Rounded Off (-)',
          isAddition: isPositive,
          calcType: 'ABSOLUTE',
          rate: 0,
          amount: Math.abs(roundOffDiff)
        });
      }

      const payload = {
        partyCode: selectedParty?.masterCode || '',
        partyName: selectedParty?.name || partySearch.trim(),
        mobileNo: mobileNo.trim(),
        address: address.trim(),
        date: billDate,
        items: validLines.map(l => ({
          itemCode: l.itemCode,
          name: l.name,
          batchNo: (l.batchNo || '').trim(),
          batchNumber: (l.batchNo || '').trim(),
          expiryDate: (l.expiryDate || '').trim(),
          qty: parseFloat(l.qty) || 1,
          price: parseFloat(l.price) || 0,
          amount: (parseFloat(l.qty) || 1) * (parseFloat(l.price) || 0),
          unit: l.unit,
          hsnCode: l.hsnCode
        })),
        totalAmt: totalAmount,
        discountAmt: parseFloat(discountAmt) || 0,
        narration: narration.trim(),
        sendWhatsApp,
        paymentMode,
        cashAmt: paymentMode === 'CASH' ? totalAmount : (paymentMode === 'SPLIT' ? parseFloat(cashTendered) || 0 : 0),
        bankAmt: paymentMode === 'UPI' ? totalAmount : (paymentMode === 'SPLIT' ? parseFloat(upiTendered) || 0 : 0),
        billSundries: consolidatedSundries,
        companyId: selectedCompany?.id,
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/sales-bill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(`Sales Bill #${data.vchNo} created successfully in BUSY!`, { id: toastId });
        const billSummary = {
          vchNo: data.vchNo,
          totalAmt: data.totalAmt,
          partyName: payload.partyName,
          mobileNo: payload.mobileNo,
          address: payload.address,
          gstin: selectedParty?.gstNo || selectedParty?.gstin || '',
          freightAmt: parseFloat(freightCharges) || 0,
          roundOff: autoRoundOff ? roundOffDiff : 0,
          billSundries: data.billSundries || payload.billSundries || [],
          whatsAppSent: data.whatsAppSent,
          itemCount: validLines.length,
          items: payload.items,
          discountAmt: payload.discountAmt,
          paymentMode: payload.paymentMode,
          cashAmt: payload.cashAmt,
          bankAmt: payload.bankAmt,
          date: billDate
        };
        setSuccessBill(billSummary);
        setLastCreatedBillData(billSummary);
        setSelectedParty(null);
        setPartySearch('');
        setMobileNo('');
        setAddress('');
        setNarration('');
        setBillLines([{ id: Date.now(), itemCode: '', name: '', batchNo: '', expiryDate: '', qty: 1, price: 0, mrp: 0, unit: 'PCS', hsnCode: '' }]);
        setDiscountAmt(0);
        setDiscountPercent('');
        setFreightCharges('');
        setBillSundries([]);
        setPaymentMode('CREDIT');
        setCashTendered('');
        setUpiTendered('');
        if (onBillCreated) onBillCreated();
      } else {
        toast.error(data?.error || 'Failed to create sales bill', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── SUCCESS BANNER IF JUST CREATED ── */}
      {successBill && (
        <div className="content-card" style={{
          borderLeft: '4px solid var(--accent-success)',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="stat-icon green">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Sales Bill #{successBill.vchNo} Generated in BUSY!
              </h4>
              <p className="page-subtitle" style={{ margin: '0.2rem 0 0' }}>
                Customer: <strong>{successBill.partyName}</strong> • {successBill.itemCount} Items • 
                Total: <strong style={{ color: 'var(--accent-success)' }}>₹{successBill.totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                {successBill.whatsAppSent && ' • 📲 WhatsApp Invoice Dispatched!'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => setShowSlipModal(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Printer size={14} /> View &amp; Print Invoice
            </button>
            <button
              type="button"
              onClick={() => setSuccessBill(null)}
              className="btn btn-secondary btn-sm"
            >
              Create Another Bill
            </button>
          </div>
        </div>
      )}

      {/* ── MAIN SALES BILL FORM ── */}
      <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '1.25rem', alignItems: 'start' }}>
        
        {/* Left Column: Customer & Line Items */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Customer Selection Card */}
          <div className="content-card">
            <div className="content-card-header">
              <h4 className="content-card-title">
                <User size={16} color="var(--accent-primary)" /> 1. Customer &amp; Billing Details
              </h4>
            </div>

            <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              
              {/* Price List Option Selector */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.45rem 0.75rem',
                background: 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                gap: '0.5rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Tag size={13} style={{ color: 'var(--accent-primary)' }} />
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Price List:
                  </span>
                  {selectedParty && (
                    <span style={{ fontSize: '0.72rem', color: 'var(--accent-info)', fontWeight: 600 }}>
                      ({selectedParty.parentGrp || 'Debtor'})
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.25rem' }}>
                  {[
                    { id: 'STANDARD', label: 'Standard' },
                    { id: 'WHOLESALE', label: 'Wholesale' },
                    { id: 'RETAIL', label: 'Retail' },
                    { id: 'MRP', label: 'MRP' }
                  ].map(pl => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => applyPriceList(pl.id)}
                      className={`btn btn-sm ${activePriceList === pl.id ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}
                    >
                      {pl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '1rem' }}>
                
                {/* Searchable Customer Picker */}
                <div style={{ position: 'relative' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                    <label style={{ margin: 0, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      Customer / Buyer Name *
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <button
                        type="button"
                        onClick={() => setShowAddPartyModal(true)}
                        className="btn btn-secondary btn-sm"
                        style={{
                          fontSize: '0.7rem',
                          padding: '0.15rem 0.45rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          color: '#34d399',
                          borderColor: 'rgba(16, 185, 129, 0.4)'
                        }}
                        title="Add a new customer master directly into Busy BDS"
                      >
                        <UserPlus size={11} /> + New Party
                      </button>
                      {selectedParty?.masterCode && (
                        <button
                          type="button"
                          onClick={() => setShowPartyLedgerModal(true)}
                          className="btn btn-secondary btn-sm"
                          style={{
                            fontSize: '0.7rem',
                            padding: '0.15rem 0.45rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            color: '#818cf8',
                            borderColor: 'rgba(99, 102, 241, 0.4)'
                          }}
                        >
                          <Eye size={11} /> Peek Ledger
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      placeholder="Search customer name..."
                      value={partySearch}
                      onChange={e => {
                        setPartySearch(e.target.value);
                        setShowPartyDropdown(true);
                        if (selectedParty && e.target.value !== selectedParty.name) {
                          setSelectedParty(null);
                        }
                      }}
                      onFocus={() => setShowPartyDropdown(true)}
                      style={{ width: '100%', fontWeight: selectedParty ? 600 : 400 }}
                      required
                    />
                    <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: 12, color: 'var(--text-tertiary)', pointerEvents: 'none' }} />
                  </div>

                  {showPartyDropdown && filteredParties.length > 0 && (
                    <div style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      maxHeight: 240,
                      overflowY: 'auto',
                      background: 'var(--bg-elevated)',
                      border: 'var(--border-strong)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-lg)',
                      zIndex: 20,
                      marginTop: 4
                    }}>
                      {filteredParties.map(p => (
                        <div
                          key={p.masterCode || p.id}
                          onClick={() => handleSelectParty(p)}
                          style={{
                            padding: '0.6rem 0.85rem',
                            borderBottom: 'var(--border-subtle)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.82rem'
                          }}
                          onMouseEnter={e => e.currentTarget.style.background = 'var(--glass-bg-hover)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        >
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>{p.name}</strong>
                            <div className="muted" style={{ fontSize: '0.72rem' }}>
                              {p.mobileNo ? `📞 ${p.mobileNo}` : ''} {p.address ? `• ${p.address.slice(0, 30)}` : ''}
                            </div>
                          </div>
                          {p.parentGrp && (
                            <span className="badge badge-neutral" style={{ padding: '0.1rem 0.4rem', fontSize: '0.68rem' }}>
                              {p.parentGrp}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {partyCreditShield && (
                    <div style={{ marginTop: '0.4rem', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.74rem' }}>
                      <span style={{
                        padding: '2px 8px', borderRadius: '4px', fontWeight: 700,
                        background: partyCreditShield.tier === 'PRIME' ? 'rgba(16,185,129,0.15)' : partyCreditShield.tier === 'STANDARD' ? 'rgba(245,158,11,0.15)' : 'rgba(239,68,68,0.15)',
                        color: partyCreditShield.tier === 'PRIME' ? '#10b981' : partyCreditShield.tier === 'STANDARD' ? '#f59e0b' : '#ef4444',
                        border: `1px solid ${partyCreditShield.tier === 'PRIME' ? '#10b981' : partyCreditShield.tier === 'STANDARD' ? '#f59e0b' : '#ef4444'}`
                      }}>
                        🛡️ {partyCreditShield.creditScore}/900 ({partyCreditShield.tier})
                      </span>
                      <span style={{ color: 'var(--text-tertiary)' }}>
                        Dues: ₹{Math.round(partyCreditShield.balance || 0).toLocaleString('en-IN')} / Limit: ₹{Math.round(partyCreditShield.effectiveLimit || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>

                {/* Mobile No */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                    Customer Mobile (for WhatsApp)
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Phone size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                    <input
                      type="tel"
                      placeholder="10-digit mobile..."
                      value={mobileNo}
                      onChange={e => setMobileNo(e.target.value)}
                      style={{ width: '100%', paddingLeft: '2rem' }}
                    />
                  </div>
                </div>

              </div>

              {/* Address */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Billing / Delivery Address
                </label>
                <input
                  type="text"
                  placeholder="Address..."
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>
            </div>
          </div>

          {/* Line Items Card */}
          <div className="content-card">
            <div className="content-card-header">
              <h4 className="content-card-title">
                <Package size={16} color="var(--accent-success)" /> 2. Invoice Line Items ({billLines.length})
              </h4>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddItemModal(true)}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#2dd4bf', borderColor: 'rgba(20, 184, 166, 0.4)' }}
                  title="Create new item master directly in Busy BDS"
                >
                  <Plus size={12} /> + Master Item
                </button>
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="btn btn-secondary btn-sm"
                >
                  <Plus size={13} style={{ marginRight: 4 }} /> Add Line
                </button>
              </div>
            </div>

            <div className="content-card-body no-pad" style={{ overflowX: 'auto' }}>
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ width: 35 }}>#</th>
                    <th style={{ minWidth: 200 }}>Item Master</th>
                    <th style={{ width: 135 }}>Batch #</th>
                    <th style={{ width: 135 }}>Expiry Date</th>
                    <th className="text-center" style={{ width: 105 }}>Stock</th>
                    <th className="text-center" style={{ width: 85 }}>Qty</th>
                    <th className="text-right" style={{ width: 100 }}>Rate (₹)</th>
                    <th className="text-right" style={{ width: 110 }}>Amount (₹)</th>
                    <th style={{ width: 35 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {billLines.map((line, idx) => {
                    const lineAmount = (parseFloat(line.qty) || 0) * (parseFloat(line.price) || 0);
                    const selectedItem = items.find(i => String(i.itemCode) === String(line.itemCode));
                    const stock = selectedItem ? getItemStock(selectedItem) : null;
                    const isOverStock = selectedItem && stock !== null && parseFloat(line.qty) > stock;

                    return (
                      <tr key={line.id}>
                        <td className="muted">{idx + 1}</td>

                        <td style={{ padding: '0.4rem 0.6rem' }}>
                          <select
                            value={line.itemCode || ''}
                            onChange={e => handleLineItemSelect(line.id, e.target.value)}
                            style={{ 
                              width: '100%', 
                              fontSize: '0.82rem', 
                              padding: '0.4rem 0.55rem', 
                              fontWeight: line.itemCode ? 600 : 400 
                            }}
                          >
                            <option value="">-- Choose Item from Inventory --</option>
                            {items.map(it => {
                              const itStock = getItemStock(it);
                              return (
                                <option key={it.itemCode} value={it.itemCode}>
                                  {it.name} {it.parentGrp ? `(${it.parentGrp})` : ''} — Stock: {itStock} {it.unit || 'PCS'} [₹{it.salePrice || it.mrp || 0}]
                                </option>
                              );
                            })}
                          </select>

                          {selectedItem ? (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                <span>Group: <strong style={{ color: 'var(--text-secondary)' }}>{selectedItem.parentGrp || 'General'}</strong></span>
                                <span>&bull;</span>
                                <span>Unit: {selectedItem.unit || 'PCS'}</span>
                                {selectedItem.hsnCode ? <span>&bull; HSN: {selectedItem.hsnCode}</span> : null}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAddLineBelow(idx)}
                                style={{
                                  padding: '0.15rem 0.45rem',
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                  color: '#3b82f6',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  background: 'rgba(59, 130, 246, 0.08)',
                                  border: '1px solid rgba(59, 130, 246, 0.25)',
                                  borderRadius: '4px',
                                  cursor: 'pointer'
                                }}
                                title="Insert new line below this item"
                              >
                                <Plus size={11} /> + Add Line Below
                              </button>
                            </div>
                          ) : (
                            <div style={{ marginTop: '0.25rem', display: 'flex', justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                onClick={() => handleAddLineBelow(idx)}
                                style={{
                                  padding: '0.15rem 0.45rem',
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                  color: '#3b82f6',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  background: 'rgba(59, 130, 246, 0.08)',
                                  border: '1px solid rgba(59, 130, 246, 0.25)',
                                  borderRadius: '4px',
                                  cursor: 'pointer'
                                }}
                                title="Insert new line below"
                              >
                                <Plus size={11} /> + Add Line Below
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Batch # Column */}
                        <td style={{ padding: '0.4rem 0.6rem' }}>
                          {selectedItem && Array.isArray(selectedItem.batches) && selectedItem.batches.length > 0 ? (
                            <select
                              value={line.batchNo || ''}
                              onChange={e => handleBatchSelect(line.id, selectedItem, e.target.value)}
                              style={{ 
                                width: '100%', 
                                fontSize: '0.8rem', 
                                padding: '0.35rem 0.45rem', 
                                fontFamily: 'monospace',
                                fontWeight: line.batchNo ? 700 : 400
                              }}
                            >
                              <option value="">-- Batch # --</option>
                              {selectedItem.batches.map(b => {
                                const bNum = b.batchNumber || b.batchNo;
                                const expText = b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('en-IN') : '';
                                return (
                                  <option key={b.id || bNum} value={bNum}>
                                    {bNum} {expText ? `(Exp: ${expText})` : ''} - Stk: {b.closingStock || 0}
                                  </option>
                                );
                              })}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={line.batchNo || ''}
                              onChange={e => handleLineChange(line.id, 'batchNo', e.target.value)}
                              placeholder="Batch #"
                              style={{ 
                                width: '100%', 
                                fontSize: '0.8rem', 
                                padding: '0.35rem 0.45rem', 
                                fontFamily: 'monospace' 
                              }}
                            />
                          )}
                        </td>

                        {/* Expiry Date Column */}
                        <td style={{ padding: '0.4rem 0.6rem' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <input
                              type="date"
                              value={line.expiryDate || ''}
                              onChange={e => handleLineChange(line.id, 'expiryDate', e.target.value)}
                              style={{ 
                                width: '100%', 
                                fontSize: '0.78rem', 
                                padding: '0.3rem 0.4rem'
                              }}
                            />
                            {line.expiryDate && (
                              <span style={{
                                fontSize: '0.64rem',
                                fontWeight: 700,
                                textAlign: 'center',
                                borderRadius: 3,
                                padding: '0.1rem 0.25rem',
                                background: new Date(line.expiryDate) < new Date() 
                                  ? 'rgba(239, 68, 68, 0.15)' 
                                  : (new Date(line.expiryDate) < new Date(Date.now() + 90 * 86400000) 
                                      ? 'rgba(245, 158, 11, 0.15)' 
                                      : 'rgba(16, 185, 129, 0.15)'),
                                color: new Date(line.expiryDate) < new Date() 
                                  ? '#ef4444' 
                                  : (new Date(line.expiryDate) < new Date(Date.now() + 90 * 86400000) 
                                      ? '#f59e0b' 
                                      : '#10b981')
                              }}>
                                {new Date(line.expiryDate) < new Date() 
                                  ? '⚠️ Expired' 
                                  : (new Date(line.expiryDate) < new Date(Date.now() + 90 * 86400000) 
                                      ? '⏰ Expiring Soon' 
                                      : '✓ Fresh')}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Current Stock Column */}
                        <td className="text-center" style={{ padding: '0.4rem 0.6rem' }}>
                          {selectedItem ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.15rem' }}>
                              <span 
                                className={`badge ${stock <= 0 ? 'badge-danger' : stock < 10 ? 'badge-warning' : 'badge-success'}`} 
                                style={{ fontWeight: 700, fontSize: '0.76rem', whiteSpace: 'nowrap' }}
                                title={`Available closing stock: ${stock} ${selectedItem.unit || 'PCS'}`}
                              >
                                {Number(stock).toLocaleString()} {selectedItem.unit || 'PCS'}
                              </span>
                              {stock <= 0 ? (
                                <span style={{ fontSize: '0.67rem', color: 'var(--accent-danger)', fontWeight: 600 }}>Out of stock</span>
                              ) : isOverStock ? (
                                <span style={{ fontSize: '0.67rem', color: 'var(--accent-warning)', fontWeight: 600 }}>⚠️ Qty &gt; Stock</span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="muted" style={{ fontSize: '0.8rem' }}>—</span>
                          )}
                        </td>

                        <td style={{ padding: '0.4rem 0.6rem' }}>
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={line.qty}
                            onChange={e => handleLineChange(line.id, 'qty', e.target.value)}
                            style={{ 
                              width: '100%', 
                              textAlign: 'center', 
                              fontWeight: 600, 
                              padding: '0.35rem',
                              borderColor: isOverStock ? 'var(--accent-warning)' : undefined
                            }}
                          />
                        </td>

                        <td style={{ padding: '0.4rem 0.6rem' }}>
                          <input
                            type="number"
                            step="any"
                            value={line.price}
                            onChange={e => handleLineChange(line.id, 'price', e.target.value)}
                            style={{ width: '100%', textAlign: 'right', fontWeight: 600, padding: '0.35rem' }}
                          />
                        </td>

                        <td className="text-right" style={{ fontWeight: 700, color: 'var(--accent-success)' }}>
                          ₹{lineAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>

                        <td className="text-center" style={{ padding: '0.4rem' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <button
                              type="button"
                              onClick={() => handleAddLineBelow(idx)}
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '0.25rem', border: 'none', color: '#3b82f6' }}
                              title="Insert new line below this row"
                            >
                              <Plus size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(line.id)}
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '0.25rem', border: 'none' }}
                              title="Remove row"
                            >
                              <Trash2 size={14} color="var(--accent-danger)" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ padding: '0.75rem 1rem', borderTop: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={handleAddLine}
                className="btn btn-ghost btn-sm"
                style={{ width: '100%', border: '1px dashed var(--glass-border-strong)' }}
              >
                <Plus size={13} style={{ marginRight: 4 }} /> Add Another Item Row
              </button>
            </div>
          </div>

        </div>

        {/* Right Column: Invoice Totals & Submit */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          <div className="content-card">
            <div className="content-card-header">
              <h4 className="content-card-title">Bill Summary &amp; Date</h4>
            </div>

            <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              {/* Bill Date */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  <Calendar size={13} style={{ display: 'inline', marginRight: 4 }} /> Bill Date
                </label>
                <input
                  type="date"
                  value={billDate}
                  onChange={e => setBillDate(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              {/* Narration */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  <FileText size={13} style={{ display: 'inline', marginRight: 4 }} /> Bill Narration
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Sales tax bill via web..."
                  value={narration}
                  onChange={e => setNarration(e.target.value)}
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>

              {/* Price Calculations */}
              <div style={{
                background: 'var(--glass-bg-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                border: 'var(--border-subtle)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                  <span className="muted">Subtotal ({billLines.length} items):</span>
                  <span style={{ fontWeight: 600 }}>₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>

                {/* Bill Sundries: Discount, Freight, Round-off */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                  <span className="muted">Trade Discount:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      placeholder="%"
                      value={discountPercent}
                      onChange={e => {
                        setDiscountPercent(e.target.value);
                        setDiscountAmt(0);
                      }}
                      style={{ width: 48, padding: '0.2rem 0.35rem', fontSize: '0.78rem', textAlign: 'right' }}
                      title="Discount Percentage"
                    />
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>% or ₹</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="₹0"
                      value={discountPercent ? computedDiscount.toFixed(2) : discountAmt}
                      onChange={e => {
                        setDiscountPercent('');
                        setDiscountAmt(e.target.value);
                      }}
                      style={{ width: 75, padding: '0.2rem 0.35rem', fontSize: '0.78rem', textAlign: 'right' }}
                      title="Discount Amount in ₹"
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                  <span className="muted">Freight & Transport (₹):</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={freightCharges}
                    onChange={e => setFreightCharges(e.target.value)}
                    style={{ width: 85, padding: '0.2rem 0.35rem', fontSize: '0.78rem', textAlign: 'right' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', margin: 0, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={autoRoundOff}
                      onChange={e => setAutoRoundOff(e.target.checked)}
                      style={{ width: 14, height: 14, accentColor: 'var(--accent-primary)' }}
                    />
                    <span>Auto Round-Off</span>
                  </label>
                  <span style={{ fontWeight: 600, color: roundOffDiff >= 0 ? '#10b981' : '#ef4444' }}>
                    {roundOffDiff > 0 ? `+₹${roundOffDiff.toFixed(2)}` : (roundOffDiff < 0 ? `-₹${Math.abs(roundOffDiff).toFixed(2)}` : '₹0.00')}
                  </span>
                </div>

                {/* TCS Sec 206C(1H) TurnOver Trigger Notice */}
                {isTcsApplicable && !billSundries.some(s => (s.name || '').toUpperCase().includes('TCS')) && (
                  <div 
                    onClick={() => setShowSundryDrawer(true)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.45rem 0.6rem',
                      background: 'rgba(234, 179, 8, 0.12)',
                      border: '1px solid rgba(234, 179, 8, 0.35)',
                      borderRadius: '6px',
                      fontSize: '0.74rem',
                      color: '#facc15',
                      cursor: 'pointer'
                    }}
                    title="Customer cumulative turnover exceeds ₹50 Lakhs. Click to auto-apply Section 206C(1H) TCS @ 0.1%."
                  >
                    <span>⚡</span>
                    <span><strong>TCS Sec 206C(1H) Eligible:</strong> Turnover &gt; ₹50L. Click to apply TCS.</span>
                  </div>
                )}

                {/* Active Bill Sundries Chips */}
                {billSundries.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', paddingTop: '0.25rem', borderTop: '1px dashed var(--glass-border-subtle, rgba(255,255,255,0.08))' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Active Bill Sundries ({billSundries.length})
                    </div>
                    {billSundries.map(s => {
                      const isAdd = s.isAddition !== false;
                      return (
                        <div 
                          key={s.code || s.id || s.name}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.35rem 0.55rem',
                            background: 'rgba(255, 255, 255, 0.03)',
                            borderRadius: '4px',
                            fontSize: '0.76rem',
                            borderLeft: `3px solid ${isAdd ? '#10b981' : '#f59e0b'}`
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span style={{ fontWeight: 600 }}>{s.name}</span>
                            {parseFloat(s.rate) > 0 && (
                              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                                ({s.rate}{s.calcType === 'PER_UNIT' ? '/u' : '%'})
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ fontWeight: 700, color: isAdd ? '#10b981' : '#f59e0b' }}>
                              {isAdd ? '+' : '-'}₹{(parseFloat(s.amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSundry(s.code || s.id)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#ef4444',
                                cursor: 'pointer',
                                padding: '0.1rem',
                                display: 'flex',
                                alignItems: 'center'
                              }}
                              title="Remove this sundry"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Open Drawer Button */}
                <button
                  type="button"
                  onClick={() => setShowSundryDrawer(true)}
                  className="btn btn-ghost btn-sm"
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    padding: '0.45rem',
                    borderRadius: '6px',
                    background: 'rgba(99, 102, 241, 0.08)',
                    border: '1px solid rgba(99, 102, 241, 0.25)',
                    color: '#818cf8',
                    fontWeight: 600,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    marginTop: '0.2rem'
                  }}
                >
                  <Layers size={13} /> + Bill Sundries (TCS, Freight, Packing, Insurance)
                  {billSundries.length > 0 && (
                    <span style={{
                      background: '#6366f1',
                      color: '#fff',
                      borderRadius: '999px',
                      padding: '0.05rem 0.4rem',
                      fontSize: '0.68rem',
                      fontWeight: 700
                    }}>
                      {billSundries.length}
                    </span>
                  )}
                </button>

                <div style={{
                  borderTop: 'var(--border-subtle)',
                  paddingTop: '0.65rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline'
                }}>
                  <strong style={{ fontSize: '0.92rem' }}>Grand Total:</strong>
                  <span style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--accent-success)' }}>
                    ₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Payment Settlement & Split Tender */}
              <div style={{
                background: 'var(--glass-bg-subtle, rgba(255,255,255,0.03))',
                borderRadius: 'var(--radius-md)',
                padding: '0.85rem',
                border: 'var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ margin: 0, fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Payment Mode
                  </label>
                  <span className="badge badge-info" style={{ fontSize: '0.68rem' }}>
                    {paymentMode === 'CREDIT' ? 'Ledger Debit' : (paymentMode === 'SPLIT' ? 'Dual Split Tender' : 'Direct Settlement')}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.35rem' }}>
                  {[
                    { id: 'CREDIT', label: 'Credit', icon: '📋' },
                    { id: 'CASH', label: 'Cash', icon: '💵' },
                    { id: 'UPI', label: 'UPI / QR', icon: '📱' },
                    { id: 'SPLIT', label: 'Split', icon: '⚡' }
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMode(m.id)}
                      className={`btn btn-sm ${paymentMode === m.id ? 'btn-primary' : 'btn-ghost'}`}
                      style={{
                        padding: '0.35rem 0.2rem',
                        fontSize: '0.74rem',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.15rem'
                      }}
                    >
                      <span style={{ fontSize: '0.85rem' }}>{m.icon}</span>
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>

                {/* Bad Debt Shield Alert on Credit Mode */}
                {paymentMode === 'CREDIT' && partyCreditShield && (partyCreditShield.isLocked || partyCreditShield.isBreached) && (
                  <div style={{
                    marginTop: '0.45rem',
                    padding: '0.55rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: partyCreditShield.isLocked ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                    border: partyCreditShield.isLocked ? '1px solid #ef4444' : '1px solid #f59e0b',
                    color: partyCreditShield.isLocked ? '#fca5a5' : '#fde047',
                    fontSize: '0.74rem'
                  }}>
                    <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                      <span>{partyCreditShield.isLocked ? '🛑 BAD DEBT SHIELD: LOCKOUT' : '⚠️ CREDIT LIMIT BREACH'}</span>
                      <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: '#000', color: '#fff' }}>
                        Score: {partyCreditShield.creditScore}
                      </span>
                    </div>
                    <div>{partyCreditShield.warningMessage}</div>
                  </div>
                )}

                {/* Split Tender Inputs */}
                {paymentMode === 'SPLIT' && (
                  <div style={{
                    marginTop: '0.25rem',
                    padding: '0.65rem',
                    background: 'rgba(0,0,0,0.25)',
                    borderRadius: 'var(--radius-sm)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    border: '1px solid rgba(255,255,255,0.06)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>💵 Cash (₹):</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={cashTendered}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          setCashTendered(e.target.value);
                          setUpiTendered(Math.max(0, totalAmount - val).toFixed(2));
                        }}
                        style={{ width: '100px', textAlign: 'right', padding: '0.25rem 0.45rem', fontSize: '0.82rem' }}
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>📱 UPI / QR (₹):</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={upiTendered}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          setUpiTendered(e.target.value);
                          setCashTendered(Math.max(0, totalAmount - val).toFixed(2));
                        }}
                        style={{ width: '100px', textAlign: 'right', padding: '0.25rem 0.45rem', fontSize: '0.82rem' }}
                      />
                    </div>

                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.72rem',
                      color: ((parseFloat(cashTendered) || 0) + (parseFloat(upiTendered) || 0)) === totalAmount ? 'var(--accent-success)' : 'var(--accent-warning)',
                      fontWeight: 600,
                      paddingTop: '0.25rem',
                      borderTop: '1px solid rgba(255,255,255,0.06)'
                    }}>
                      <span>Tender: ₹{((parseFloat(cashTendered) || 0) + (parseFloat(upiTendered) || 0)).toFixed(2)}</span>
                      <span>{Math.abs(((parseFloat(cashTendered) || 0) + (parseFloat(upiTendered) || 0)) - totalAmount) < 0.01 ? '✓ Balanced' : '⚠️ Difference'}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* WhatsApp Invoice Toggle */}
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                cursor: 'pointer',
                padding: '0.5rem 0.75rem',
                borderRadius: 'var(--radius-md)',
                background: sendWhatsApp ? 'rgba(16, 185, 129, 0.1)' : 'transparent',
                border: `1px solid ${sendWhatsApp ? 'rgba(16, 185, 129, 0.25)' : 'var(--border-subtle)'}`
              }}>
                <input
                  type="checkbox"
                  checked={sendWhatsApp}
                  onChange={e => setSendWhatsApp(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: 'var(--accent-success)' }}
                />
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: sendWhatsApp ? 'var(--accent-success)' : 'var(--text-secondary)' }}>
                  📲 Send WhatsApp Tax Invoice
                </span>
              </label>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={saving}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  fontWeight: 700,
                  background: 'var(--accent-success)',
                  borderColor: 'var(--accent-success)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem'
                }}
              >
                <Check size={16} /> {saving ? 'Pushing to BUSY...' : 'Generate Sales Bill in BUSY'}
              </button>

            </div>
          </div>

        </div>

      </form>

      {/* ── LIVE CUSTOMER LEDGER PEEK MODAL ── */}
      {selectedParty && (
        <PartyLedgerPeekModal
          isOpen={showPartyLedgerModal}
          partyCode={selectedParty.masterCode}
          partyName={selectedParty.name}
          onClose={() => setShowPartyLedgerModal(false)}
        />
      )}

      {/* ── QUICK ADD PARTY MODAL ── */}
      <QuickAddPartyModal
        isOpen={showAddPartyModal}
        onClose={() => setShowAddPartyModal(false)}
        defaultGroup="Sundry Debtors"
        selectedCompany={selectedCompany}
        onPartyCreated={(newParty) => {
          handleSelectParty(newParty);
        }}
      />

      {/* ── QUICK ADD ITEM MODAL ── */}
      <QuickAddItemModal
        isOpen={showAddItemModal}
        onClose={() => setShowAddItemModal(false)}
        selectedCompany={selectedCompany}
        onItemCreated={(newItem) => {
          setBillLines(prev => [
            ...prev,
            {
              id: Date.now() + Math.random(),
              itemCode: newItem.itemCode,
              name: newItem.name,
              batchNo: newItem.batches?.[0]?.batchNumber || '',
              qty: 1,
              price: newItem.salePrice || 0,
              mrp: newItem.mrp || newItem.salePrice || 0,
              unit: newItem.unit || 'PCS',
              hsnCode: newItem.hsnCode || ''
            }
          ]);
        }}
      />

      {/* ── TAX INVOICE PRINT & WHATSAPP MODAL ── */}
      <InvoiceSlipModal
        isOpen={showSlipModal}
        onClose={() => setShowSlipModal(false)}
        billData={lastCreatedBillData}
        selectedCompany={selectedCompany}
      />

      {/* ── BILL SUNDRY DRAWER (TCS, FREIGHT, PACKING, INSURANCE) ── */}
      <BillSundryDrawer
        isOpen={showSundryDrawer}
        onClose={() => setShowSundryDrawer(false)}
        subtotal={subtotal}
        totalQty={totalQty}
        selectedParty={selectedParty}
        activeSundries={billSundries}
        onApplySundries={handleApplySundries}
        autoRoundOff={autoRoundOff}
        onToggleAutoRoundOff={setAutoRoundOff}
      />

    </div>
  );
}

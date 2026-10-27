/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { 
  ArrowLeftRight, Plus, Trash2, CheckCircle2, 
  Calendar, Check, ChevronDown, Package, DollarSign,
  Building2, Truck, Hash, ShieldCheck, FileCode, RotateCcw,
  Search, AlertTriangle, ArrowRight, Printer, Share2, Layers,
  Warehouse, Send, CheckSquare
} from 'lucide-react';

export default function StockTransferEntry({ 
  items = [], 
  selectedCompany, 
  onTransferCreated,
  onPreviewXml 
}) {
  // Material Centres state
  const [materialCenters, setMaterialCenters] = useState([]);
  const [loadingMcs, setLoadingMcs] = useState(false);
  const [fromMc, setFromMc] = useState('');
  const [toMc, setToMc] = useState('');

  // Voucher header details
  const [voucherNo, setVoucherNo] = useState(() => `ST-${Date.now().toString().slice(-5)}`);
  const [voucherDate, setVoucherDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vehicleNo, setVehicleNo] = useState('');
  const [narration, setNarration] = useState('');

  // Line items
  const [transferLines, setTransferLines] = useState([
    { id: 1, itemCode: '', name: '', qty: 1, price: 0, unit: 'PCS', hsnCode: '', stock: 0 }
  ]);

  const [saving, setSaving] = useState(false);
  const [successTransfer, setSuccessTransfer] = useState(null);
  const [showXmlModal, setShowXmlModal] = useState(false);
  const [generatedXml, setGeneratedXml] = useState('');
  const printAreaRef = useRef(null);

  // Fetch Material Centres
  const fetchMaterialCenters = async () => {
    setLoadingMcs(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const params = new URLSearchParams();
      if (selectedCompany?.id) params.append('companyId', selectedCompany.id);
      if (compCode) params.append('companyCode', compCode);

      const res = await fetch(`/api/busy-web/material-centers?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        }
      });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.materialCenters)) {
        setMaterialCenters(data.materialCenters);
        if (data.materialCenters.length >= 2) {
          setFromMc(data.materialCenters[0].name);
          setToMc(data.materialCenters[1].name);
        } else if (data.materialCenters.length === 1) {
          setFromMc(data.materialCenters[0].name);
          setToMc('Shop Floor');
        }
      }
    } catch (err) {
      console.error('Failed to load material centers:', err);
      // Fallback
      setMaterialCenters([
        { id: 1, code: '201', name: 'Main Store' },
        { id: 2, code: '1315', name: 'GODOWN' },
        { id: 3, code: '202', name: 'COUNTER' }
      ]);
      setFromMc('Main Store');
      setToMc('GODOWN');
    } finally {
      setLoadingMcs(false);
    }
  };

  useEffect(() => {
    fetchMaterialCenters();
  }, [selectedCompany?.id]);

  const getItemStock = (item) => {
    if (!item) return 0;
    if (item.closingStock !== undefined && item.closingStock !== null) return Number(item.closingStock);
    if (item.currentStock !== undefined && item.currentStock !== null) return Number(item.currentStock);
    if (Array.isArray(item.batches) && item.batches.length > 0) {
      return item.batches.reduce((acc, b) => acc + (parseFloat(b.closingStock) || 0), 0);
    }
    return parseFloat(item.openingStock) || 0;
  };

  const handleAddLine = () => {
    setTransferLines(prev => [
      ...prev,
      { id: Date.now() + Math.random(), itemCode: '', name: '', qty: 1, price: 0, unit: 'PCS', hsnCode: '', stock: 0 }
    ]);
  };

  const handleAddLineBelow = (index) => {
    setTransferLines(prev => {
      const next = [...prev];
      next.splice(index + 1, 0, {
        id: Date.now() + Math.random(),
        itemCode: '',
        name: '',
        qty: 1,
        price: 0,
        unit: 'PCS',
        hsnCode: '',
        stock: 0
      });
      return next;
    });
  };

  const handleRemoveLine = (id) => {
    if (transferLines.length === 1) {
      toast.error('Stock transfer requires at least one line item');
      return;
    }
    setTransferLines(prev => prev.filter(l => l.id !== id));
  };

  const handleLineItemSelect = (lineId, itemCode) => {
    if (!itemCode) {
      setTransferLines(prev => prev.map(l => l.id === lineId ? {
        ...l, itemCode: '', name: '', price: 0, unit: 'PCS', hsnCode: '', stock: 0
      } : l));
      return;
    }

    const item = items.find(i => String(i.itemCode) === String(itemCode));
    if (!item) return;

    const stock = getItemStock(item);
    const rate = Number(item.purchasePrice || item.salePrice || item.mrp || 0);

    setTransferLines(prev => prev.map(l => {
      if (l.id !== lineId) return l;
      return {
        ...l,
        itemCode: item.itemCode,
        name: item.name,
        price: rate,
        unit: item.unit || 'PCS',
        hsnCode: item.hsnCode || '',
        stock
      };
    }));
  };

  const handleLineChange = (lineId, field, val) => {
    setTransferLines(prev => prev.map(l => {
      if (l.id !== lineId) return l;
      return { ...l, [field]: val };
    }));
  };

  // Swap From & To
  const handleSwapGodowns = () => {
    const temp = fromMc;
    setFromMc(toMc);
    setToMc(temp);
    toast.success(`Swapped route: ${toMc} ➔ ${fromMc}`);
  };

  // Calculations
  const validLines = useMemo(() => {
    return transferLines.filter(l => l.itemCode && parseFloat(l.qty) > 0);
  }, [transferLines]);

  const totalQty = useMemo(() => {
    return validLines.reduce((sum, l) => sum + (parseFloat(l.qty) || 0), 0);
  }, [validLines]);

  const totalValuation = useMemo(() => {
    return validLines.reduce((sum, l) => sum + ((parseFloat(l.qty) || 0) * (parseFloat(l.price) || 0)), 0);
  }, [validLines]);

  const isSameGodown = useMemo(() => {
    return fromMc && toMc && fromMc.trim().toLowerCase() === toMc.trim().toLowerCase();
  }, [fromMc, toMc]);

  // Construct XML Payload
  const buildTransferXml = () => {
    const itemsXml = validLines.map(l => `
      <ITEM>
        <CODE>${l.itemCode}</CODE>
        <NAME><![CDATA[${l.name}]]></NAME>
        <QTY>${parseFloat(l.qty) || 1}</QTY>
        <PRICE>${(parseFloat(l.price) || 0).toFixed(2)}</PRICE>
        <AMOUNT>${((parseFloat(l.qty) || 1) * (parseFloat(l.price) || 0)).toFixed(2)}</AMOUNT>
        <UNIT><![CDATA[${l.unit || 'PCS'}]]></UNIT>
        <FROMMC><![CDATA[${fromMc.trim()}]]></FROMMC>
        <TOMC><![CDATA[${toMc.trim()}]]></TOMC>
      </ITEM>`).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="STOCK TRANSFER" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <DATE>${voucherDate}</DATE>
    <VCHNO>${voucherNo.trim()}</VCHNO>
    <FROMMC><![CDATA[${fromMc.trim()}]]></FROMMC>
    <TOMC><![CDATA[${toMc.trim()}]]></TOMC>
    ${vehicleNo ? `<TRANSPORT><![CDATA[${vehicleNo.trim()}]]></TRANSPORT>` : ''}
    <TOTALAMOUNT>${totalValuation.toFixed(2)}</TOTALAMOUNT>
    <NARRATION><![CDATA[${(narration || `Stock transferred from ${fromMc} to ${toMc}`).trim()}]]></NARRATION>
    <ITEMS>
${itemsXml}
    </ITEMS>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;
  };

  const handlePreviewXmlClick = () => {
    if (validLines.length === 0) {
      toast.error('Add at least one valid item before previewing XML');
      return;
    }
    const xml = buildTransferXml();
    setGeneratedXml(xml);
    setShowXmlModal(true);
    if (typeof onPreviewXml === 'function') onPreviewXml(xml);
  };

  // Submit Stock Transfer
  const handleSubmitTransfer = async (e) => {
    e?.preventDefault();
    if (isSameGodown) {
      toast.error('Source and Destination Material Centres cannot be the same!');
      return;
    }
    if (!fromMc || !toMc) {
      toast.error('Select both Source and Destination Godowns');
      return;
    }
    if (validLines.length === 0) {
      toast.error('Please add at least one line item with valid quantity');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Posting Stock Transfer to BUSY ERP...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;

      const payload = {
        vchNo: voucherNo.trim(),
        date: voucherDate,
        fromMc: fromMc.trim(),
        toMc: toMc.trim(),
        vehicleNo: vehicleNo.trim(),
        narration: narration.trim() || `Transferred from ${fromMc} to ${toMc}`,
        items: validLines.map(l => ({
          itemCode: l.itemCode,
          name: l.name,
          qty: parseFloat(l.qty) || 1,
          price: parseFloat(l.price) || 0,
          amount: (parseFloat(l.qty) || 1) * (parseFloat(l.price) || 0),
          unit: l.unit,
          hsnCode: l.hsnCode
        })),
        companyId: selectedCompany?.id,
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/stock-transfer', {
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
        toast.success(`Stock Transfer #${data.vchNo} posted to BUSY successfully!`, { id: toastId });
        setSuccessTransfer({
          vchNo: data.vchNo,
          fromMc,
          toMc,
          date: voucherDate,
          totalQty,
          totalValuation,
          itemsCount: validLines.length,
          vehicleNo,
          lines: [...validLines]
        });

        if (typeof onTransferCreated === 'function') {
          onTransferCreated(data);
        }
      } else {
        toast.error(data?.error || 'Failed to post Stock Transfer to BUSY', { id: toastId });
      }
    } catch (err) {
      console.error('Stock transfer submission error:', err);
      toast.error(`Connection Error: ${err.message}`, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setVoucherNo(`ST-${Date.now().toString().slice(-5)}`);
    setVoucherDate(new Date().toISOString().slice(0, 10));
    setVehicleNo('');
    setNarration('');
    setTransferLines([{ id: 1, itemCode: '', name: '', qty: 1, price: 0, unit: 'PCS', hsnCode: '', stock: 0 }]);
    setSuccessTransfer(null);
  };

  const handlePrintChallan = () => {
    window.print();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── SUCCESS BANNER & CHALLAN SLIP ── */}
      {successTransfer && (
        <div className="content-card" style={{
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(5, 150, 105, 0.04) 100%)',
          border: '1px solid rgba(16, 185, 129, 0.35)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          animation: 'fadeIn 0.25s ease-out'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: 42, height: 42, borderRadius: '50%',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)'
              }}>
                <CheckCircle2 size={24} />
              </div>
              <div>
                <h4 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.1rem', fontWeight: 800 }}>
                  Stock Transfer #{successTransfer.vchNo} Recorded in BUSY!
                </h4>
                <p style={{ margin: '0.15rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                  {successTransfer.itemsCount} Items &bull; Total Qty: {successTransfer.totalQty} &bull; Valuation: ₹{successTransfer.totalValuation.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={handlePrintChallan}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <Printer size={14} /> Print Transfer Challan
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <Plus size={14} /> Create New Transfer
              </button>
            </div>
          </div>

          {/* Visual Route Strip */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '0.75rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Warehouse size={16} color="#ef4444" />
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Source Godown (Decreased)</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>{successTransfer.fromMc}</div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#10b981', fontWeight: 800, fontSize: '0.85rem' }}>
              <span>TRANSFERRED</span>
              <ArrowRight size={18} />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Building2 size={16} color="#10b981" />
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Destination Godown (Increased)</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>{successTransfer.toMc}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TRANSFER CONFIGURATION WORKSPACE ── */}
      <form onSubmit={handleSubmitTransfer}>
        <div className="content-card" style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem'
        }}>
          
          {/* Header Title & Actions */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div style={{
                width: 36, height: 36, borderRadius: '10px',
                background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
                boxShadow: '0 4px 10px rgba(59, 130, 246, 0.3)'
              }}>
                <ArrowLeftRight size={18} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Stock Transfer Voucher (MC to MC)
                </h3>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                  Shift physical inventory between Godowns, Warehouses, Branches &amp; Counter
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={handlePreviewXmlClick}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <FileCode size={13} /> Preview XML
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <RotateCcw size={13} /> Reset
              </button>
            </div>
          </div>

          {/* Warning Banner if same godown chosen */}
          {isSameGodown && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: 'var(--radius-md)',
              padding: '0.65rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: '#ef4444',
              fontSize: '0.82rem',
              fontWeight: 600
            }}>
              <AlertTriangle size={16} />
              <span>Source and Destination Material Centres cannot be the same! Please select a different destination.</span>
            </div>
          )}

          {/* Transfer Route Selector Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            gap: '1rem',
            alignItems: 'center',
            background: 'var(--bg-secondary)',
            padding: '1rem',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)'
          }}>
            {/* FROM MATERIAL CENTRE */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Warehouse size={13} color="#ef4444" /> FROM MATERIAL CENTRE (OUTWARD) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                value={fromMc}
                onChange={(e) => setFromMc(e.target.value)}
                required
                className="form-control"
                style={{ fontWeight: 700, fontSize: '0.88rem' }}
              >
                {materialCenters.map(mc => (
                  <option key={mc.id || mc.code} value={mc.name}>
                    {mc.name}
                  </option>
                ))}
              </select>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                Stock will be reduced from this location
              </span>
            </div>

            {/* SWAP BUTTON */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={handleSwapGodowns}
                title="Swap From and To Godowns"
                style={{
                  width: 36, height: 36, borderRadius: '50%',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-medium)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', color: 'var(--accent-primary)',
                  boxShadow: 'var(--shadow-sm)',
                  transition: 'all 0.15s'
                }}
              >
                <ArrowLeftRight size={16} />
              </button>
            </div>

            {/* TO MATERIAL CENTRE */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Building2 size={13} color="#10b981" /> TO MATERIAL CENTRE (INWARD) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                value={toMc}
                onChange={(e) => setToMc(e.target.value)}
                required
                className="form-control"
                style={{ fontWeight: 700, fontSize: '0.88rem', borderColor: isSameGodown ? '#ef4444' : undefined }}
              >
                {materialCenters.map(mc => (
                  <option key={mc.id || mc.code} value={mc.name}>
                    {mc.name}
                  </option>
                ))}
              </select>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                Stock will be added to this location
              </span>
            </div>
          </div>

          {/* Voucher Header Metadata Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
            {/* Voucher No */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                VOUCHER NO <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="text"
                value={voucherNo}
                onChange={(e) => setVoucherNo(e.target.value)}
                required
                className="form-control"
                placeholder="ST-0001"
                style={{ fontWeight: 700 }}
              />
            </div>

            {/* Voucher Date */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                TRANSFER DATE <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="date"
                value={voucherDate}
                onChange={(e) => setVoucherDate(e.target.value)}
                required
                className="form-control"
                style={{ fontWeight: 600 }}
              />
            </div>

            {/* Transport / Vehicle No */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                TRANSPORT / VEHICLE NO
              </label>
              <input
                type="text"
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value)}
                className="form-control"
                placeholder="MH-31-AP-1234 / Hand Delivery"
              />
            </div>

            {/* Narration */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                TRANSFER NARRATION / PURPOSE
              </label>
              <input
                type="text"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                className="form-control"
                placeholder="Transferred for shop counter sales..."
              />
            </div>
          </div>

          {/* ── ITEMS SELECTION TABLE ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Items to Transfer ({validLines.length})
              </h4>
              <button
                type="button"
                onClick={handleAddLine}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.76rem' }}
              >
                <Plus size={13} /> Add Line Item
              </button>
            </div>

            <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ width: '40px', padding: '0.65rem 0.5rem', textAlign: 'center' }}>#</th>
                    <th style={{ minWidth: '300px', padding: '0.65rem 0.75rem', textAlign: 'left' }}>Item Name</th>
                    <th style={{ width: '90px', padding: '0.65rem 0.5rem', textAlign: 'center' }}>Avail Stock</th>
                    <th style={{ width: '110px', padding: '0.65rem 0.5rem', textAlign: 'right' }}>Transfer Qty</th>
                    <th style={{ width: '120px', padding: '0.65rem 0.5rem', textAlign: 'right' }}>Cost Rate (₹)</th>
                    <th style={{ width: '130px', padding: '0.65rem 0.75rem', textAlign: 'right' }}>Transfer Valuation (₹)</th>
                    <th style={{ width: '70px', padding: '0.65rem 0.5rem', textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {transferLines.map((line, idx) => {
                    const lineAmount = (parseFloat(line.qty) || 0) * (parseFloat(line.price) || 0);
                    const selectedItem = items.find(i => String(i.itemCode) === String(line.itemCode));
                    const currentStock = selectedItem ? getItemStock(selectedItem) : (line.stock || 0);
                    const isOverStock = currentStock > 0 && parseFloat(line.qty) > currentStock;

                    return (
                      <tr key={line.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                          {idx + 1}
                        </td>

                        {/* Item Selector with Clean Item Name & Live Stock Dropdown */}
                        <td style={{ padding: '0.5rem 0.75rem' }}>
                          <select
                            value={line.itemCode}
                            onChange={(e) => handleLineItemSelect(line.id, e.target.value)}
                            className="form-control"
                            style={{ width: '100%', fontSize: '0.84rem', fontWeight: 600 }}
                          >
                            <option value="">-- Choose Item from Inventory --</option>
                            {items.map(it => {
                              const itStock = getItemStock(it);
                              const itRate = Number(it.purchasePrice || it.salePrice || it.mrp || 0);
                              return (
                                <option key={it.itemCode} value={it.itemCode}>
                                  {it.name} — Stock: {itStock}{itRate > 0 ? ` • ₹${itRate.toFixed(2)}` : ''}
                                </option>
                              );
                            })}
                          </select>

                          {/* Sub-line below current item name */}
                          <div style={{
                            fontSize: '0.73rem',
                            color: 'var(--text-tertiary)',
                            marginTop: '0.35rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.5rem',
                            flexWrap: 'wrap'
                          }}>
                            {selectedItem ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{
                                  fontWeight: 700,
                                  color: currentStock > 0 ? '#10b981' : '#ef4444',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem'
                                }}>
                                  <Package size={12} /> Stock: {currentStock}
                                </span>
                                {selectedItem.parentGrp && (
                                  <>
                                    <span>&bull;</span>
                                    <span>Group: <strong style={{ color: 'var(--text-secondary)' }}>{selectedItem.parentGrp}</strong></span>
                                  </>
                                )}
                                <span>&bull;</span>
                                <span>Rate: <strong style={{ color: 'var(--text-secondary)' }}>₹{(parseFloat(line.price) || 0).toFixed(2)}</strong></span>
                                {currentStock <= 0 && (
                                  <span style={{ color: '#ef4444', fontWeight: 700, fontSize: '0.7rem' }}>
                                    (Out of stock)
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span style={{ fontStyle: 'italic', color: 'var(--text-tertiary)', fontSize: '0.72rem' }}>
                                Select an item to view available stock
                              </span>
                            )}

                            {/* Add new line directly below this item */}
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
                        </td>

                        {/* Available Stock Indicator */}
                        <td style={{ textAlign: 'center', padding: '0.4rem 0.5rem' }}>
                          <span style={{
                            display: 'inline-block',
                            padding: '0.15rem 0.45rem',
                            borderRadius: '4px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            background: currentStock > 0 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                            color: currentStock > 0 ? '#10b981' : '#ef4444'
                          }}>
                            {currentStock}
                          </span>
                        </td>

                        {/* Transfer Qty */}
                        <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right' }}>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={line.qty}
                            onChange={(e) => handleLineChange(line.id, 'qty', e.target.value)}
                            className="form-control"
                            style={{
                              textAlign: 'right',
                              fontWeight: 700,
                              borderColor: isOverStock ? '#f59e0b' : undefined,
                              background: isOverStock ? 'rgba(245, 158, 11, 0.08)' : undefined
                            }}
                          />
                        </td>

                        {/* Cost Rate */}
                        <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right' }}>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={line.price}
                            onChange={(e) => handleLineChange(line.id, 'price', e.target.value)}
                            className="form-control"
                            style={{ textAlign: 'right', fontWeight: 600 }}
                          />
                        </td>

                        {/* Valuation Amount */}
                        <td style={{ padding: '0.4rem 0.75rem', textAlign: 'right', fontWeight: 800, color: 'var(--text-primary)' }}>
                          ₹{lineAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>

                        {/* Row Actions: Add Line Below & Remove */}
                        <td style={{ textAlign: 'center', padding: '0.4rem 0.5rem' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                            <button
                              type="button"
                              onClick={() => handleAddLineBelow(idx)}
                              style={{
                                background: 'rgba(59, 130, 246, 0.1)',
                                border: 'none',
                                color: '#3b82f6',
                                cursor: 'pointer',
                                padding: '0.3rem',
                                borderRadius: '4px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                              title="Insert new line below this row"
                            >
                              <Plus size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(line.id)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--text-tertiary)',
                                cursor: 'pointer',
                                padding: '0.3rem',
                                borderRadius: '4px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                              title="Remove row"
                            >
                              <Trash2 size={14} color="#ef4444" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── TOTALS BAR & SUBMIT ACTIONS ── */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Total Items</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>{validLines.length}</div>
              </div>
              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Total Quantity</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#3b82f6' }}>{totalQty}</div>
              </div>
              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Transfer Valuation</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981' }}>
                  ₹{totalValuation.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <button
                type="submit"
                disabled={saving || isSameGodown || validLines.length === 0}
                className="btn btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.65rem 1.4rem',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  boxShadow: '0 4px 14px rgba(59, 130, 246, 0.4)'
                }}
              >
                <Send size={15} />
                {saving ? 'Transmitting to BUSY...' : 'Post Stock Transfer to BUSY'}
              </button>
            </div>
          </div>

        </div>
      </form>

      {/* ── RAW XML MODAL ── */}
      {showXmlModal && (
        <div style={{
          position: 'fixed', inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 10000, padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-medium)',
            borderRadius: 'var(--radius-lg)',
            width: '100%', maxWidth: '650px',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden',
            display: 'flex', flexDirection: 'column'
          }}>
            <div style={{
              padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-subtle)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <h4 style={{ margin: 0, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <FileCode size={16} color="#3b82f6" /> BUSY XML Payload (Stock Transfer)
              </h4>
              <button
                type="button"
                onClick={() => setShowXmlModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Close
              </button>
            </div>
            <pre style={{
              margin: 0, padding: '1rem',
              background: '#090d16', color: '#38bdf8',
              fontFamily: 'Consolas, monospace', fontSize: '0.78rem',
              maxHeight: '400px', overflowY: 'auto'
            }}>
              {generatedXml}
            </pre>
          </div>
        </div>
      )}

    </div>
  );
}

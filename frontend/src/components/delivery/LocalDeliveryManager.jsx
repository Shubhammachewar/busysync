/* eslint-disable react/prop-types */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { 
  Truck, Navigation, User, Phone, MapPin, Calendar, 
  CheckCircle2, Clock, AlertTriangle, Plus, Search, 
  Printer, Send, RefreshCw, X, Check, DollarSign, 
  IndianRupee, ChevronRight, FileText, QrCode, ArrowRight,
  ShieldCheck, Eye, Trash2, Edit3, Bike, UserCheck
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export default function LocalDeliveryManager({ readyVouchers = [], onRefreshVouchers }) {
  const { token, selectedCompany } = useAuth();

  // Sub-Navigation Tab: 'dispatch_board' | 'run_sheet' | 'drivers' | 'settlement'
  const [subTab, setSubTab] = useState('dispatch_board');

  // Core Data States
  const [orders, setOrders] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [stageFilter, setStageFilter] = useState('ALL');
  const [driverFilter, setDriverFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [showDeliveredModal, setShowDeliveredModal] = useState(false);
  const [showRunSheetModal, setShowRunSheetModal] = useState(false);
  const [activeOrderForDelivered, setActiveOrderForDelivered] = useState(null);

  // Multi-Selection & Deletion State for Local Delivery Logs
  const [selectedOrderIds, setSelectedOrderIds] = useState(new Set());
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteScope, setDeleteScope] = useState('ALL'); // 'ALL' | 'DELIVERED_ONLY'
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Driver Edit Form
  const [driverForm, setDriverForm] = useState({
    id: null,
    name: '',
    phone: '',
    vehicleNo: '',
    zone: 'City Center & Market',
    status: 'ACTIVE'
  });

  // Assign Order Form
  const [assignForm, setAssignForm] = useState({
    vchCode: '',
    vchNo: '',
    partyName: '',
    partyPhone: '',
    deliveryAddress: '',
    area: '',
    pincode: '444001',
    totalAmt: 0,
    paymentMode: 'COD',
    driverId: '',
    sendWhatsApp: true,
    notes: ''
  });

  // Mark Delivered Form
  const [deliveredForm, setDeliveredForm] = useState({
    collectedAmt: 0,
    collectedMode: 'CASH',
    sendWhatsApp: true
  });

  // Run-Sheet Filter
  const [runSheetDriverId, setRunSheetDriverId] = useState('ALL');
  const [runSheetArea, setRunSheetArea] = useState('ALL');
  const [runSheetData, setRunSheetData] = useState(null);

  const printRunSheetRef = useRef(null);

  // Fetch Drivers
  const fetchDrivers = async () => {
    try {
      const res = await fetch('/api/delivery/drivers', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setDrivers(data.drivers || []);
        if (data.drivers.length > 0 && !assignForm.driverId) {
          setAssignForm(prev => ({ ...prev, driverId: data.drivers[0].id }));
        }
      }
    } catch (err) {
      console.error('Error fetching drivers:', err);
    }
  };

  // Fetch Local Orders
  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/delivery/local-orders', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setOrders(data.orders || []);
      }
    } catch (err) {
      console.error('Error fetching local orders:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Run-Sheet
  const fetchRunSheet = async () => {
    try {
      const q = new URLSearchParams({
        driverId: runSheetDriverId,
        area: runSheetArea
      }).toString();
      const res = await fetch(`/api/delivery/run-sheet?${q}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setRunSheetData(data.runSheet);
      }
    } catch (err) {
      console.error('Error fetching run sheet:', err);
    }
  };

  useEffect(() => {
    fetchDrivers();
    fetchOrders();
  }, [token]);

  useEffect(() => {
    if (subTab === 'run_sheet') {
      fetchRunSheet();
    }
  }, [subTab, runSheetDriverId, runSheetArea]);

  // Compute Metrics
  const metrics = useMemo(() => {
    const outOnRoad = orders.filter(o => o.stage === 'OUT_FOR_DELIVERY').length;
    const packedWaiting = orders.filter(o => o.stage === 'PACKED').length;
    const deliveredToday = orders.filter(o => o.stage === 'DELIVERED').length;
    const pendingCodCash = orders
      .filter(o => o.stage === 'OUT_FOR_DELIVERY' && o.paymentMode === 'COD')
      .reduce((sum, o) => sum + (parseFloat(o.totalAmt) || 0), 0);
    const totalCollectedCash = orders
      .filter(o => o.stage === 'DELIVERED' && o.collectedMode === 'CASH')
      .reduce((sum, o) => sum + (parseFloat(o.collectedAmt || o.totalAmt) || 0), 0);

    return { outOnRoad, packedWaiting, deliveredToday, pendingCodCash, totalCollectedCash };
  }, [orders]);

  // Filtered Orders for Dispatch Board
  const filteredOrders = useMemo(() => {
    let list = orders;
    if (stageFilter !== 'ALL') {
      list = list.filter(o => o.stage === stageFilter);
    }
    if (driverFilter !== 'ALL') {
      list = list.filter(o => o.driverId === driverFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(o =>
        (o.partyName || '').toLowerCase().includes(q) ||
        (o.vchNo || '').toLowerCase().includes(q) ||
        (o.driverName || '').toLowerCase().includes(q) ||
        (o.deliveryAddress || '').toLowerCase().includes(q) ||
        (o.partyPhone || '').includes(q)
      );
    }
    return list;
  }, [orders, stageFilter, driverFilter, searchQuery]);

  // Handle Save Driver
  const handleSaveDriver = async (e) => {
    e.preventDefault();
    if (!driverForm.name.trim()) {
      toast.error('Driver name is required');
      return;
    }
    try {
      const res = await fetch('/api/delivery/drivers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(driverForm)
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Driver ${data.driver.name} saved!`);
        setShowDriverModal(false);
        setDriverForm({ id: null, name: '', phone: '', vehicleNo: '', zone: 'City Center & Market', status: 'ACTIVE' });
        fetchDrivers();
      } else {
        toast.error(data.error || 'Failed to save driver');
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Handle Delete Driver
  const handleDeleteDriver = async (id, name) => {
    if (!window.confirm(`Are you sure you want to remove ${name}?`)) return;
    try {
      const res = await fetch(`/api/delivery/drivers/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Driver removed');
        fetchDrivers();
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  // ── Multi-Selection & Deletion Handlers for Local Deliveries ─────────────
  const handleToggleSelectAll = () => {
    if (selectedOrderIds.size === filteredOrders.length && filteredOrders.length > 0) {
      setSelectedOrderIds(new Set());
    } else {
      setSelectedOrderIds(new Set(filteredOrders.map(o => o.id)));
    }
  };

  const handleToggleSelectOne = (id) => {
    setSelectedOrderIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDeleteSingleOrder = async (order) => {
    if (!window.confirm(`Delete local delivery log for Bill #${order.vchNo} (${order.partyName})?`)) {
      return;
    }
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/delivery/local-orders/${order.id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(res.ok ? 'Unexpected server response' : `Server responded with status ${res.status}`);
      }

      if (data.success) {
        toast.success(`Delivery log #${order.vchNo} deleted successfully`);
        setSelectedOrderIds(prev => {
          const next = new Set(prev);
          next.delete(order.id);
          return next;
        });
        fetchOrders();
        fetchDrivers();
        if (onRefreshVouchers) onRefreshVouchers();
      } else {
        toast.error(data.error || 'Failed to delete order log');
      }
    } catch (err) {
      toast.error('Error deleting order log: ' + err.message);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleDeleteSelectedOrders = async () => {
    const ids = Array.from(selectedOrderIds);
    if (ids.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${ids.length} selected delivery logs?`)) {
      return;
    }
    setDeleteLoading(true);
    try {
      const res = await fetch('/api/delivery/local-orders/delete-selected', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ ids })
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(res.ok ? 'Unexpected server response' : `Server responded with status ${res.status}`);
      }

      if (data.success) {
        toast.success(`Deleted ${data.count || ids.length} delivery logs`);
        setSelectedOrderIds(new Set());
        fetchOrders();
        fetchDrivers();
        if (onRefreshVouchers) onRefreshVouchers();
      } else {
        toast.error(data.error || 'Failed to delete selected logs');
      }
    } catch (err) {
      toast.error('Error deleting delivery logs: ' + err.message);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleDeleteAllOrders = async () => {
    setDeleteLoading(true);
    try {
      const payload = deleteScope === 'DELIVERED_ONLY' ? { stage: 'DELIVERED' } : { stage: 'ALL' };
      const res = await fetch('/api/delivery/local-orders/delete-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(res.ok ? 'Unexpected server response' : `Server responded with status ${res.status}`);
      }

      if (data.success) {
        toast.success(data.message || 'Delivery logs deleted successfully');
        setSelectedOrderIds(new Set());
        setShowDeleteAllModal(false);
        setDeleteConfirmText('');
        fetchOrders();
        fetchDrivers();
        if (onRefreshVouchers) onRefreshVouchers();
      } else {
        toast.error(data.error || 'Failed to delete logs');
      }
    } catch (err) {
      toast.error('Error deleting delivery logs: ' + err.message);
    } finally {
      setDeleteLoading(false);
    }
  };

  // Handle Assign Delivery from Form
  const handleAssignDelivery = async (e) => {
    e.preventDefault();
    if (!assignForm.partyName.trim()) {
      toast.error('Customer name is required');
      return;
    }
    try {
      const res = await fetch('/api/delivery/local-orders/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(assignForm)
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Order assigned to ${data.order.driverName}!`);
        setShowAssignModal(false);
        setAssignForm({
          vchCode: '',
          vchNo: '',
          partyName: '',
          partyPhone: '',
          deliveryAddress: '',
          area: '',
          pincode: '444001',
          totalAmt: 0,
          paymentMode: 'COD',
          driverId: drivers[0]?.id || '',
          sendWhatsApp: true,
          notes: ''
        });
        fetchOrders();
        fetchDrivers();
        if (onRefreshVouchers) onRefreshVouchers();
      } else {
        toast.error(data.error || 'Failed to assign delivery');
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Quick Pick Voucher into Assign Form
  const handleSelectVoucher = (v) => {
    setAssignForm(prev => ({
      ...prev,
      vchCode: v.vchCode || v.id || '',
      vchNo: v.vchNo || '',
      partyName: v.partyName || 'Cash Sale',
      partyPhone: v.partyPhone || v.mobileNo || '',
      deliveryAddress: v.deliveryAddress || v.address || 'Local Town',
      area: v.area || 'Main Market',
      pincode: v.pincode || '444001',
      totalAmt: parseFloat(v.totalAmt || v.total) || 0,
      paymentMode: v.paymentMode === 'CASH' ? 'COD' : 'PREPAID'
    }));
  };

  // Handle Advance Stage (e.g. Packed -> Out for Delivery)
  const handleAdvanceStage = async (orderId, targetStage, sendWhatsApp = true) => {
    try {
      const res = await fetch(`/api/delivery/local-orders/${orderId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ stage: targetStage, sendWhatsApp })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Order updated to ${targetStage}`);
        fetchOrders();
        fetchDrivers();
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Open Mark Delivered Popup
  const handleOpenDeliveredModal = (order) => {
    setActiveOrderForDelivered(order);
    setDeliveredForm({
      collectedAmt: order.totalAmt,
      collectedMode: order.paymentMode === 'COD' ? 'CASH' : 'PREPAID',
      sendWhatsApp: true
    });
    setShowDeliveredModal(true);
  };

  // Submit Mark Delivered
  const handleSubmitDelivered = async (e) => {
    e.preventDefault();
    if (!activeOrderForDelivered) return;
    try {
      const res = await fetch(`/api/delivery/local-orders/${activeOrderForDelivered.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          stage: 'DELIVERED',
          collectedAmt: parseFloat(deliveredForm.collectedAmt) || activeOrderForDelivered.totalAmt,
          collectedMode: deliveredForm.collectedMode,
          sendWhatsApp: deliveredForm.sendWhatsApp
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Order #${activeOrderForDelivered.vchNo} marked DELIVERED!`);
        setShowDeliveredModal(false);
        setActiveOrderForDelivered(null);
        fetchOrders();
        fetchDrivers();
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Trigger WhatsApp Notice (Manual Resend)
  const handleSendWhatsAppNotice = async (orderId, type = 'dispatch') => {
    const toastId = toast.loading('Sending WhatsApp notification...');
    try {
      const res = await fetch(`/api/delivery/local-orders/${orderId}/whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type })
      });
      const data = await res.json();
      if (data.success) {
        toast.success('WhatsApp notification dispatched!', { id: toastId });
        fetchOrders();
      } else {
        toast.error(data.message || data.error || 'Failed to dispatch WhatsApp', { id: toastId });
      }
    } catch (err) {
      toast.error(err.message, { id: toastId });
    }
  };

  // Settle Driver Cash
  const handleSettleDriver = async (driverId, driverName, cashAmt) => {
    if (!window.confirm(`Confirm receipt & settlement of ₹${cashAmt.toFixed(2)} cash from ${driverName}?`)) return;
    try {
      const res = await fetch('/api/delivery/settle-driver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ driverId, settledAmt: cashAmt })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Cash settlement confirmed for ${driverName}!`);
        fetchOrders();
        fetchDrivers();
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Share Run-Sheet to Driver's WhatsApp
  const handleShareRunSheetWhatsApp = () => {
    if (!runSheetData || !runSheetData.driver?.phone) {
      toast.error('Driver mobile phone is missing');
      return;
    }
    const cleanPhone = runSheetData.driver.phone.replace(/[^0-9]/g, '');
    const target = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    let text = `📋 *TODAY'S DELIVERY RUN-SHEET*\n`;
    text += `👤 *Driver:* ${runSheetData.driver.name} | ${runSheetData.date}\n`;
    text += `🏍️ *Vehicle:* ${runSheetData.driver.vehicleNo || 'Bike'}\n`;
    text += `📦 *Total Stops:* ${runSheetData.totalStops} | *Total COD:* ₹${runSheetData.totalAmountToCollect.toFixed(2)}\n`;
    text += `────────────────────\n\n`;

    runSheetData.stops.forEach((s, i) => {
      text += `*Stop #${i + 1} - ${s.partyName}*\n`;
      text += `📍 ${s.deliveryAddress}${s.area ? `, ${s.area}` : ''}\n`;
      text += `📞 ${s.partyPhone || 'No Phone'}\n`;
      text += `🧾 Bill: #${s.vchNo} | ${s.paymentMode === 'COD' ? `💰 *Collect: ₹${s.totalAmt}*` : '✓ Already Paid'}\n\n`;
    });

    text += `_Please collect signatures & deposit cash at the counter._`;

    window.open(`https://wa.me/${target}?text=${encodeURIComponent(text)}`, '_blank');
  };

  // Direct Print Run-Sheet
  const handlePrintRunSheet = () => {
    const printWindow = window.open('', '_blank', 'width=850,height=900');
    if (!printWindow) {
      window.print();
      return;
    }
    const html = printRunSheetRef.current?.innerHTML || '';
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Delivery_RunSheet_${runSheetData?.driver?.name || 'Driver'}</title>
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; font-size: 11px; color: #000; background: #fff; margin: 0; padding: 10px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #000; padding: 6px 8px; }
            th { background: #f1f5f9; font-weight: 700; text-align: left; }
            .no-print { display: none !important; }
          </style>
        </head>
        <body>
          ${html}
          <script>
            window.onload = function() {
              window.focus();
              setTimeout(function() { window.print(); window.close(); }, 300);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
            {/* ── 1. TOP METRICS CARDS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        
        <div className="stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div className="stat-label">Out on Road</div>
              <div className="stat-value" style={{ color: 'var(--accent-warning)' }}>{metrics.outOnRoad}</div>
              <div className="stat-delta">Active Rider Deliveries</div>
            </div>
            <div className="stat-icon amber">
              <Bike size={20} />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div className="stat-label">Packed &amp; Waiting</div>
              <div className="stat-value" style={{ color: 'var(--accent-info)' }}>{metrics.packedWaiting}</div>
              <div className="stat-delta">Ready for Rider Pickup</div>
            </div>
            <div className="stat-icon blue">
              <Truck size={20} />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div className="stat-label">Delivered Today</div>
              <div className="stat-value" style={{ color: 'var(--accent-success)' }}>{metrics.deliveredToday}</div>
              <div className="stat-delta">Orders Successfully Reached</div>
            </div>
            <div className="stat-icon green">
              <CheckCircle2 size={20} />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div className="stat-label">Cash in Transit</div>
              <div className="stat-value" style={{ color: 'var(--accent-danger)' }}>
                ₹{metrics.pendingCodCash.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <div className="stat-delta">COD Amount to be Handed Over</div>
            </div>
            <div className="stat-icon red">
              <IndianRupee size={20} />
            </div>
          </div>
        </div>

      </div>

      {/* ── 2. SUB-NAVIGATION BAR ── */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottom: '1px solid var(--border-subtle)',
        paddingBottom: '0.75rem',
        flexWrap: 'wrap',
        gap: '0.75rem'
      }}>
        <div style={{ display: 'flex', gap: '0.4rem', background: 'var(--bg-secondary)', padding: '3px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => setSubTab('dispatch_board')}
            className={`btn btn-sm ${subTab === 'dispatch_board' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Truck size={14} /> 🛵 Live Dispatch Board
          </button>

          <button
            type="button"
            onClick={() => setSubTab('run_sheet')}
            className={`btn btn-sm ${subTab === 'run_sheet' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Navigation size={14} /> 🗺️ Route Run-Sheets
          </button>

          <button
            type="button"
            onClick={() => setSubTab('drivers')}
            className={`btn btn-sm ${subTab === 'drivers' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <User size={14} /> 👥 Delivery Boys ({drivers.length})
          </button>

          <button
            type="button"
            onClick={() => setSubTab('settlement')}
            className={`btn btn-sm ${subTab === 'settlement' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <IndianRupee size={14} /> 💵 Cash Handover
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => {
              setAssignForm({
                vchCode: '',
                vchNo: '',
                partyName: '',
                partyPhone: '',
                deliveryAddress: '',
                area: 'Main Town',
                pincode: '444001',
                totalAmt: 0,
                paymentMode: 'COD',
                driverId: drivers[0]?.id || '',
                sendWhatsApp: true,
                notes: ''
              });
              setShowAssignModal(true);
            }}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 800 }}
          >
            <Plus size={14} /> + Assign New Delivery
          </button>

          <button
            type="button"
            onClick={() => {
              fetchOrders();
              fetchDrivers();
              toast.success('Dispatches refreshed');
            }}
            className="btn btn-secondary btn-sm"
            title="Refresh Orders"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* SUB-VIEW 1: LIVE DISPATCH BOARD                                       */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {subTab === 'dispatch_board' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          {/* Filter Bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {['ALL', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED'].map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  className={`btn btn-sm ${stageFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: '0.72rem', textTransform: 'capitalize' }}
                >
                  {st === 'ALL' ? `All (${orders.length})` : st.replace(/_/g, ' ')}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <select
                value={driverFilter}
                onChange={(e) => setDriverFilter(e.target.value)}
                className="input input-sm"
                style={{ fontSize: '0.75rem' }}
              >
                <option value="ALL">All Drivers</option>
                {drivers.map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.vehicleNo || 'Bike'})</option>
                ))}
              </select>

              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search order, customer, area..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input input-sm"
                  style={{ paddingLeft: '1.75rem', width: 220, fontSize: '0.75rem' }}
                />
              </div>

              {orders.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDeleteAllModal(true)}
                  className="btn btn-sm btn-ghost"
                  style={{ color: 'var(--accent-danger)', borderColor: 'rgba(239, 68, 68, 0.3)', display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem' }}
                  title="Clear or delete delivery logs"
                >
                  <Trash2 size={13} /> Clear Logs
                </button>
              )}
            </div>
          </div>

          {/* Floating Selection Banner for Batch Deletion */}
          {selectedOrderIds.size > 0 && (
            <div className="delivery-selection-banner" style={{ padding: '0.65rem 1rem', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <CheckCircle2 size={18} color="var(--accent-primary)" />
                <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                  <strong>{selectedOrderIds.size}</strong> of {filteredOrders.length} Delivery Logs Selected
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleDeleteSelectedOrders}
                  disabled={deleteLoading}
                  className="btn btn-sm btn-danger"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem' }}
                >
                  <Trash2 size={13} /> {deleteLoading ? 'Deleting…' : `Delete Selected (${selectedOrderIds.size})`}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderIds(new Set())}
                  className="btn btn-sm btn-secondary"
                  style={{ fontSize: '0.78rem' }}
                >
                  Clear Selection
                </button>
              </div>
            </div>
          )}

          {/* Deliveries Table */}
          <div className="content-card" style={{ padding: 0, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                  <th style={{ padding: '0.65rem 0.85rem', width: 38, textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={filteredOrders.length > 0 && selectedOrderIds.size === filteredOrders.length}
                      onChange={handleToggleSelectAll}
                      style={{ accentColor: 'var(--accent-primary)', width: 16, height: 16, cursor: 'pointer' }}
                      title="Select All"
                    />
                  </th>
                  <th style={{ padding: '0.65rem 0.85rem' }}>Order # / Bill</th>
                  <th style={{ padding: '0.65rem 0.85rem' }}>Customer &amp; Phone</th>
                  <th style={{ padding: '0.65rem 0.85rem' }}>Delivery Address</th>
                  <th style={{ padding: '0.65rem 0.85rem' }}>Assigned Driver</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'right' }}>Amount / Mode</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Stage</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                      Loading local dispatch records...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                        <Truck size={36} color="var(--border-subtle)" />
                        <div>No deliveries found in this category.</div>
                        <button
                          type="button"
                          onClick={() => setShowAssignModal(true)}
                          className="btn btn-primary btn-sm"
                          style={{ marginTop: '0.5rem', fontSize: '0.75rem' }}
                        >
                          + Assign an Order for Delivery
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map(o => {
                    const isPacked = o.stage === 'PACKED';
                    const isOut = o.stage === 'OUT_FOR_DELIVERY';
                    const isDelivered = o.stage === 'DELIVERED';
                    const isFailed = o.stage === 'FAILED';

                    const stageColor = isDelivered ? '#10b981' :
                                       isOut ? '#f97316' :
                                       isPacked ? '#38bdf8' : '#ef4444';

                    return (
                      <tr key={o.id} style={{ borderBottom: '1px solid var(--border-subtle)', background: selectedOrderIds.has(o.id) ? 'var(--badge-blue-bg)' : 'transparent' }}>
                        <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={selectedOrderIds.has(o.id)}
                            onChange={() => handleToggleSelectOne(o.id)}
                            style={{ accentColor: 'var(--accent-primary)', width: 16, height: 16, cursor: 'pointer' }}
                          />
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <strong style={{ color: 'var(--text-primary)' }}>#{o.vchNo}</strong>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                            {new Date(o.assignedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </td>

                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{o.partyName}</div>
                          {o.partyPhone && (
                            <a
                              href={`tel:${o.partyPhone}`}
                              style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}
                            >
                              <Phone size={11} /> {o.partyPhone}
                            </a>
                          )}
                        </td>

                        <td style={{ padding: '0.65rem 0.85rem', maxWidth: 240 }}>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {o.deliveryAddress}
                          </div>
                          {o.area && (
                            <span style={{ fontSize: '0.68rem', padding: '1px 5px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', color: 'var(--text-tertiary)' }}>
                              📍 {o.area}
                            </span>
                          )}
                        </td>

                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'rgba(249,115,22,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Bike size={13} color="#f97316" />
                            </div>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.78rem' }}>{o.driverName}</div>
                              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>{o.vehicleNo || 'Bike'}</div>
                            </div>
                          </div>
                        </td>

                        <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right' }}>
                          <strong style={{ fontSize: '0.85rem', color: o.paymentMode === 'COD' ? '#ef4444' : '#10b981' }}>
                            ₹{o.totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </strong>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                            {o.paymentMode === 'COD' ? (
                              <span style={{ color: '#ef4444', fontWeight: 700 }}>Collect Cash</span>
                            ) : (
                              <span style={{ color: '#10b981', fontWeight: 600 }}>Prepaid ✓</span>
                            )}
                          </div>
                        </td>

                        <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                          <span style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '0.2rem 0.55rem',
                            borderRadius: '12px',
                            background: `${stageColor}18`,
                            color: stageColor,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem'
                          }}>
                            {isOut && <Bike size={11} />}
                            {isDelivered && <CheckCircle2 size={11} />}
                            {isPacked && <Clock size={11} />}
                            {o.stage.replace(/_/g, ' ')}
                          </span>
                        </td>

                        <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
                            {/* Stage Action */}
                            {isPacked && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceStage(o.id, 'OUT_FOR_DELIVERY', true)}
                                className="btn btn-warning btn-sm"
                                style={{ fontSize: '0.7rem', padding: '0.25rem 0.5rem' }}
                                title="Handover to Rider & Send WhatsApp"
                              >
                                Dispatch ➔
                              </button>
                            )}

                            {isOut && (
                              <button
                                type="button"
                                onClick={() => handleOpenDeliveredModal(o)}
                                className="btn btn-success btn-sm"
                                style={{ fontSize: '0.7rem', padding: '0.25rem 0.5rem' }}
                                title="Mark as Delivered & Collect Cash"
                              >
                                Mark Delivered ✓
                              </button>
                            )}

                            {/* WhatsApp Notification Button */}
                            <button
                              type="button"
                              onClick={() => handleSendWhatsAppNotice(o.id, isDelivered ? 'delivered' : 'dispatch')}
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '0.25rem', color: '#22c55e' }}
                              title="Send WhatsApp Delivery Update"
                            >
                              <Send size={13} />
                            </button>

                            {/* Delete Log Button */}
                            <button
                              type="button"
                              onClick={() => handleDeleteSingleOrder(o)}
                              className="btn btn-ghost btn-sm btn-icon"
                              style={{ padding: '0.25rem', color: 'var(--accent-danger)' }}
                              title="Delete this delivery log"
                            >
                              <Trash2 size={13} />
                            </button>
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
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* SUB-VIEW 2: ROUTE RUN-SHEETS & CLUSTERED DELIVERIES                   */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {subTab === 'run_sheet' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          {/* Run-Sheet Filter Bar */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 10,
            padding: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-secondary)', marginBottom: 2 }}>SELECT RIDER / DRIVER</label>
                <select
                  value={runSheetDriverId}
                  onChange={(e) => setRunSheetDriverId(e.target.value)}
                  className="input input-sm"
                  style={{ fontSize: '0.78rem', minWidth: 180 }}
                >
                  <option value="ALL">All Drivers Combined</option>
                  {drivers.map(d => (
                    <option key={d.id} value={d.id}>{d.name} ({d.vehicleNo || 'Bike'})</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-secondary)', marginBottom: 2 }}>AREA / PINCODE CLUSTER</label>
                <select
                  value={runSheetArea}
                  onChange={(e) => setRunSheetArea(e.target.value)}
                  className="input input-sm"
                  style={{ fontSize: '0.78rem', minWidth: 160 }}
                >
                  <option value="ALL">All Areas</option>
                  <option value="Market">Main Market &amp; Center</option>
                  <option value="Station">Station Road</option>
                  <option value="MIDC">MIDC &amp; Industrial</option>
                  <option value="Outskirts">Outskirts &amp; Nearby Towns</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={handleShareRunSheetWhatsApp}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#22c55e', fontWeight: 700 }}
              >
                <Send size={13} /> Send Run-Sheet to Rider on WhatsApp
              </button>

              <button
                type="button"
                onClick={handlePrintRunSheet}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 800 }}
              >
                <Printer size={13} /> Print Run-Sheet (A4)
              </button>
            </div>
          </div>

          {/* Printable Run-Sheet Preview Container */}
          <div className="content-card" style={{ padding: '1.25rem' }}>
            <div ref={printRunSheetRef}>
              
              {/* Header Box */}
              <div style={{ borderBottom: '2px solid #000', paddingBottom: '0.75rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 900, textTransform: 'uppercase', color: '#000' }}>
                    {selectedCompany?.name || 'BusySync Logistics'} &bull; Delivery Run-Sheet
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: '#334155', marginTop: 2 }}>
                    Date: <strong>{runSheetData?.date || new Date().toLocaleDateString('en-IN')}</strong> &bull; Generated from BusySync Dispatch Engine
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#000' }}>
                    Rider: {runSheetData?.driver?.name || 'All Riders'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                    Vehicle: {runSheetData?.driver?.vehicleNo || 'Bike'} &bull; Ph: {runSheetData?.driver?.phone || '—'}
                  </div>
                </div>
              </div>

              {/* KPI Strip */}
              <div style={{ display: 'flex', gap: '1.5rem', background: '#f8fafc', padding: '0.65rem 1rem', borderRadius: 6, border: '1px solid #cbd5e1', marginBottom: '1rem', fontSize: '0.8rem', color: '#000' }}>
                <div>Total Delivery Stops: <strong>{runSheetData?.totalStops || 0}</strong></div>
                <div>Total Collectible COD: <strong style={{ color: '#dc2626' }}>₹{(runSheetData?.totalAmountToCollect || 0).toFixed(2)}</strong></div>
                <div>Total Cash Collected: <strong style={{ color: '#059669' }}>₹{(runSheetData?.totalCashCollected || 0).toFixed(2)}</strong></div>
                <div>UPI Collected: <strong style={{ color: '#0284c7' }}>₹{(runSheetData?.totalUpiCollected || 0).toFixed(2)}</strong></div>
              </div>

              {/* Stops Table */}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', color: '#000' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', borderBottom: '1.5px solid #000', textAlign: 'left' }}>
                    <th style={{ padding: '6px 8px', width: 45, border: '1px solid #cbd5e1' }}>Stop #</th>
                    <th style={{ padding: '6px 8px', width: 95, border: '1px solid #cbd5e1' }}>Bill #</th>
                    <th style={{ padding: '6px 8px', width: 140, border: '1px solid #cbd5e1' }}>Customer &amp; Phone</th>
                    <th style={{ padding: '6px 8px', border: '1px solid #cbd5e1' }}>Delivery Address</th>
                    <th style={{ padding: '6px 8px', width: 110, textAlign: 'right', border: '1px solid #cbd5e1' }}>Amount to Collect</th>
                    <th style={{ padding: '6px 8px', width: 90, textAlign: 'center', border: '1px solid #cbd5e1' }}>Status</th>
                    <th style={{ padding: '6px 8px', width: 110, border: '1px solid #cbd5e1', textAlign: 'center' }}>Customer Sign</th>
                  </tr>
                </thead>
                <tbody>
                  {runSheetData?.stops?.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                        No delivery stops found for the selected driver / area.
                      </td>
                    </tr>
                  ) : (
                    runSheetData?.stops?.map((s, idx) => (
                      <tr key={s.id || idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '6px 8px', textAlign: 'center', fontWeight: 800, border: '1px solid #cbd5e1' }}>{s.stopNumber}</td>
                        <td style={{ padding: '6px 8px', fontWeight: 700, border: '1px solid #cbd5e1' }}>#{s.vchNo}</td>
                        <td style={{ padding: '6px 8px', border: '1px solid #cbd5e1' }}>
                          <div style={{ fontWeight: 700 }}>{s.partyName}</div>
                          <div style={{ fontSize: '0.72rem', color: '#475569' }}>{s.partyPhone}</div>
                        </td>
                        <td style={{ padding: '6px 8px', border: '1px solid #cbd5e1' }}>
                          {s.deliveryAddress}
                          {s.area && <span style={{ marginLeft: 4, color: '#64748b' }}>({s.area})</span>}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 800, border: '1px solid #cbd5e1' }}>
                          {s.paymentMode === 'COD' ? `₹${s.totalAmt.toFixed(2)}` : 'Prepaid ✓'}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'center', fontSize: '0.72rem', fontWeight: 700, border: '1px solid #cbd5e1' }}>
                          {s.stage.replace(/_/g, ' ')}
                        </td>
                        <td style={{ padding: '6px 8px', border: '1px solid #cbd5e1' }}></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Handover & Cash Tally Box */}
              <div style={{ marginTop: '2rem', borderTop: '1.5px dashed #000', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#000' }}>
                <div>
                  <div>Expected Total Cash Deposit: <strong>₹{(runSheetData?.totalAmountToCollect || 0).toFixed(2)}</strong></div>
                  <div>Actual Cash Received: ____________________</div>
                </div>

                <div style={{ display: 'flex', gap: '3rem' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ borderBottom: '1px solid #000', width: 140, marginBottom: 4, height: 28 }}></div>
                    <span>Delivery Boy Signature</span>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ borderBottom: '1px solid #000', width: 140, marginBottom: 4, height: 28 }}></div>
                    <span>Cashier / Manager Sign</span>
                  </div>
                </div>
              </div>

            </div>
          </div>

        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* SUB-VIEW 3: DELIVERY BOYS DIRECTORY                                   */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {subTab === 'drivers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                In-House Delivery Riders &amp; Vehicles
              </h4>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Assign deliveries, track cash-in-hand, and manage driver mobile numbers for WhatsApp alerts.
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setDriverForm({ id: null, name: '', phone: '', vehicleNo: '', zone: 'Main Town', status: 'ACTIVE' });
                setShowDriverModal(true);
              }}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Plus size={14} /> + Add Delivery Boy
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
            {drivers.map(d => (
              <div key={d.id} className="content-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(249,115,22,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Bike size={22} color="#f97316" />
                    </div>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{d.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        <a href={`tel:${d.phone}`} style={{ color: 'inherit', textDecoration: 'none' }}>📞 {d.phone}</a>
                      </div>
                    </div>
                  </div>

                  <span className={`badge ${d.status === 'ACTIVE' ? 'badge-success' : 'badge-secondary'}`} style={{ fontSize: '0.68rem' }}>
                    {d.status}
                  </span>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.6rem 0.8rem', borderRadius: 8, fontSize: '0.75rem', display: 'flex', justifyContent: 'space-between' }}>
                  <div>Vehicle: <strong>{d.vehicleNo || 'Bike'}</strong></div>
                  <div>Zone: <strong>{d.zone || 'General'}</strong></div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.75rem' }}>
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.5rem', borderRadius: 6 }}>
                    <div style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem' }}>Active Deliveries</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#f97316' }}>{d.activeCount || 0}</div>
                  </div>

                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.5rem', borderRadius: 6 }}>
                    <div style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem' }}>Cash in Hand</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: d.cashInHand > 0 ? '#ef4444' : '#10b981' }}>
                      ₹{(d.cashInHand || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem', marginTop: '0.2rem' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setDriverForm(d);
                      setShowDriverModal(true);
                    }}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    <Edit3 size={12} /> Edit
                  </button>

                  {d.cashInHand > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSettleDriver(d.id, d.name, d.cashInHand)}
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: '0.72rem', fontWeight: 700 }}
                    >
                      Settle Cash Deposit
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteDriver(d.id, d.name)}
                    className="btn btn-ghost btn-sm"
                    style={{ color: '#ef4444', padding: '0.3rem' }}
                    title="Delete Driver"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>

        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* SUB-VIEW 4: DRIVER CASH SETTLEMENT                                    */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {subTab === 'settlement' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          <div>
            <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Driver COD Cash Handover &amp; Counter Settlement
            </h4>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Verify physical cash deposited by delivery boys against delivered orders.
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
            {drivers.filter(d => (d.cashInHand || 0) > 0).length === 0 ? (
              <div className="content-card" style={{ gridColumn: '1 / -1', padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                <CheckCircle2 size={36} color="#10b981" style={{ margin: '0 auto 0.5rem' }} />
                <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>All Rider Cash Accounts are Settled!</div>
                <div style={{ fontSize: '0.78rem' }}>No pending cash handovers with delivery boys.</div>
              </div>
            ) : (
              drivers.filter(d => (d.cashInHand || 0) > 0).map(d => (
                <div key={d.id} className="content-card" style={{ padding: '1.25rem', borderLeft: '4px solid #ef4444' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{d.name}</div>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{d.vehicleNo}</span>
                  </div>

                  <div style={{ background: 'rgba(239, 68, 68, 0.08)', padding: '0.75rem', borderRadius: 8, marginBottom: '0.75rem' }}>
                    <div style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 700 }}>UNSETTLED COD CASH IN HAND:</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#ef4444' }}>
                      ₹{d.cashInHand.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSettleDriver(d.id, d.name, d.cashInHand)}
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '0.55rem', fontWeight: 800, fontSize: '0.82rem' }}
                  >
                    Confirm &amp; Deposit ₹{d.cashInHand.toFixed(0)} to Cash Drawer
                  </button>
                </div>
              ))
            )}
          </div>

        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: ASSIGN NEW LOCAL DELIVERY                                      */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {showAssignModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 10001,
          background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(5px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }} onClick={() => setShowAssignModal(false)}>
          <div
            className="content-card"
            style={{ width: '100%', maxWidth: 640, maxHeight: '92vh', overflowY: 'auto', padding: '1.5rem', background: 'var(--bg-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>🛵 Assign Order to Delivery Boy</h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Select from recent BUSY sales bills or enter custom dispatch</span>
              </div>
              <button type="button" onClick={() => setShowAssignModal(false)} className="btn btn-ghost btn-sm">
                <X size={18} />
              </button>
            </div>

            {/* Quick Pick from Busy Vouchers */}
            {readyVouchers.length > 0 && (
              <div style={{ marginBottom: '1.25rem', background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
                  Pick from Unshipped BUSY Sales Invoices ({readyVouchers.length}):
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '0.35rem' }}>
                  {readyVouchers.slice(0, 8).map(v => (
                    <button
                      key={v.id || v.vchCode}
                      type="button"
                      onClick={() => handleSelectVoucher(v)}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.72rem', whiteSpace: 'nowrap', textAlign: 'left', padding: '0.35rem 0.6rem' }}
                    >
                      <strong>#{v.vchNo}</strong> &bull; {v.partyName?.slice(0, 15)} &bull; ₹{v.totalAmt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleAssignDelivery} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Bill / Voucher #
                  </label>
                  <input
                    type="text"
                    value={assignForm.vchNo}
                    onChange={(e) => setAssignForm({ ...assignForm, vchNo: e.target.value })}
                    placeholder="e.g. POS04520"
                    className="input"
                    style={{ width: '100%', fontSize: '0.82rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Select Delivery Rider <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <select
                    value={assignForm.driverId}
                    onChange={(e) => setAssignForm({ ...assignForm, driverId: e.target.value })}
                    className="input"
                    style={{ width: '100%', fontSize: '0.82rem' }}
                    required
                  >
                    {drivers.map(d => (
                      <option key={d.id} value={d.id}>{d.name} ({d.vehicleNo || 'Bike'})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Customer / Party Name <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={assignForm.partyName}
                    onChange={(e) => setAssignForm({ ...assignForm, partyName: e.target.value })}
                    placeholder="Customer Name"
                    className="input"
                    style={{ width: '100%', fontSize: '0.82rem' }}
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Customer Phone (for WhatsApp) <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="tel"
                    value={assignForm.partyPhone}
                    onChange={(e) => setAssignForm({ ...assignForm, partyPhone: e.target.value })}
                    placeholder="10-digit mobile"
                    className="input"
                    style={{ width: '100%', fontSize: '0.82rem' }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                  Delivery Address <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <textarea
                  rows={2}
                  value={assignForm.deliveryAddress}
                  onChange={(e) => setAssignForm({ ...assignForm, deliveryAddress: e.target.value })}
                  placeholder="Plot/Shop #, Street, Colony, Landmark"
                  className="input"
                  style={{ width: '100%', fontSize: '0.82rem' }}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Area / Colony
                  </label>
                  <input
                    type="text"
                    value={assignForm.area}
                    onChange={(e) => setAssignForm({ ...assignForm, area: e.target.value })}
                    placeholder="e.g. Gandhi Chowk"
                    className="input"
                    style={{ width: '100%', fontSize: '0.82rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={assignForm.totalAmt}
                    onChange={(e) => setAssignForm({ ...assignForm, totalAmt: parseFloat(e.target.value) || 0 })}
                    className="input"
                    style={{ width: '100%', fontSize: '0.82rem', fontWeight: 700 }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Payment Type
                  </label>
                  <select
                    value={assignForm.paymentMode}
                    onChange={(e) => setAssignForm({ ...assignForm, paymentMode: e.target.value })}
                    className="input"
                    style={{ width: '100%', fontSize: '0.82rem' }}
                  >
                    <option value="COD">Cash on Delivery (COD)</option>
                    <option value="PREPAID">Prepaid / Paid Online</option>
                  </select>
                </div>
              </div>

              <div style={{ background: 'rgba(34, 197, 94, 0.08)', padding: '0.65rem 0.85rem', borderRadius: 8, border: '1px solid rgba(34, 197, 94, 0.2)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={assignForm.sendWhatsApp}
                    onChange={(e) => setAssignForm({ ...assignForm, sendWhatsApp: e.target.checked })}
                  />
                  <span>Send WhatsApp Out-for-Delivery update to customer with rider info</span>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowAssignModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ fontWeight: 800 }}>
                  Assign &amp; Dispatch Order ➔
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: MARK DELIVERED & COLLECT CASH                                  */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {showDeliveredModal && activeOrderForDelivered && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 10001,
          background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(5px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }} onClick={() => setShowDeliveredModal(false)}>
          <div
            className="content-card"
            style={{ width: '100%', maxWidth: 440, padding: '1.5rem', background: 'var(--bg-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#10b981' }}>
                  Mark Order #{activeOrderForDelivered.vchNo} as Delivered
                </h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  Customer: <strong>{activeOrderForDelivered.partyName}</strong> &bull; Rider: {activeOrderForDelivered.driverName}
                </span>
              </div>
              <button type="button" onClick={() => setShowDeliveredModal(false)} className="btn btn-ghost btn-sm">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitDelivered} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                  Amount Collected (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={deliveredForm.collectedAmt}
                  onChange={(e) => setDeliveredForm({ ...deliveredForm, collectedAmt: e.target.value })}
                  className="input"
                  style={{ width: '100%', fontSize: '1.1rem', fontWeight: 800, color: '#10b981' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                  Payment Mode Received
                </label>
                <select
                  value={deliveredForm.collectedMode}
                  onChange={(e) => setDeliveredForm({ ...deliveredForm, collectedMode: e.target.value })}
                  className="input"
                  style={{ width: '100%', fontSize: '0.85rem' }}
                >
                  <option value="CASH">Cash (Handover to Counter)</option>
                  <option value="UPI">UPI / QR Code Scan</option>
                  <option value="PREPAID">Already Prepaid</option>
                </select>
              </div>

              <div style={{ background: 'rgba(34, 197, 94, 0.08)', padding: '0.65rem', borderRadius: 8 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.75rem' }}>
                  <input
                    type="checkbox"
                    checked={deliveredForm.sendWhatsApp}
                    onChange={(e) => setDeliveredForm({ ...deliveredForm, sendWhatsApp: e.target.checked })}
                  />
                  <span>Send WhatsApp Delivery Confirmation to customer</span>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowDeliveredModal(false)} className="btn btn-secondary btn-sm">
                  Cancel
                </button>
                <button type="submit" className="btn btn-success btn-sm" style={{ fontWeight: 800 }}>
                  Confirm Delivered &amp; Record Payment ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: ADD / EDIT DELIVERY BOY                                        */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {showDriverModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 10001,
          background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(5px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }} onClick={() => setShowDriverModal(false)}>
          <div
            className="content-card"
            style={{ width: '100%', maxWidth: 440, padding: '1.5rem', background: 'var(--bg-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                {driverForm.id ? 'Edit Delivery Boy' : '+ Add Delivery Boy'}
              </h4>
              <button type="button" onClick={() => setShowDriverModal(false)} className="btn btn-ghost btn-sm">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveDriver} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                  Driver Full Name <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  value={driverForm.name}
                  onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })}
                  placeholder="e.g. Sachin Sharma"
                  className="input"
                  style={{ width: '100%', fontSize: '0.85rem' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                  Mobile Phone Number <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="tel"
                  value={driverForm.phone}
                  onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })}
                  placeholder="e.g. 9876543210"
                  className="input"
                  style={{ width: '100%', fontSize: '0.85rem' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                  Vehicle Number (Bike / Scooter)
                </label>
                <input
                  type="text"
                  value={driverForm.vehicleNo}
                  onChange={(e) => setDriverForm({ ...driverForm, vehicleNo: e.target.value })}
                  placeholder="e.g. MH-36-AB-1234"
                  className="input"
                  style={{ width: '100%', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                  Primary Delivery Zone / Area
                </label>
                <input
                  type="text"
                  value={driverForm.zone}
                  onChange={(e) => setDriverForm({ ...driverForm, zone: e.target.value })}
                  placeholder="e.g. Main Market &amp; Colony"
                  className="input"
                  style={{ width: '100%', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                  Status
                </label>
                <select
                  value={driverForm.status}
                  onChange={(e) => setDriverForm({ ...driverForm, status: e.target.value })}
                  className="input"
                  style={{ width: '100%', fontSize: '0.85rem' }}
                >
                  <option value="ACTIVE">Active (Available for Delivery)</option>
                  <option value="INACTIVE">Inactive / On Leave</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowDriverModal(false)} className="btn btn-secondary btn-sm">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                  Save Driver Details
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ── MODAL 5: DELETE ALL DELIVERY LOGS CONFIRMATION MODAL ── */}
      {showDeleteAllModal && (
        <div className="delivery-modal-overlay">
          <div className="delivery-modal-card" style={{ width: 480 }}>
            <div style={{ background: 'var(--badge-red-bg)', padding: '1.25rem 1.5rem', borderBottom: '1px solid rgba(239,68,68,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <AlertTriangle size={20} color="var(--accent-danger)" />
                <span style={{ fontWeight: 800, color: 'var(--accent-danger)', fontSize: '1.05rem' }}>
                  Delete Delivery Logs
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(false)}
                className="btn btn-ghost btn-icon btn-sm"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ background: 'var(--badge-red-bg)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 'var(--radius-md)', padding: '1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                <strong style={{ color: 'var(--accent-danger)', display: 'block', marginBottom: '0.35rem' }}>
                  ⚠ Warning: Permanent Log Deletion
                </strong>
                This action will permanently delete local dispatch records and rider delivery history.
              </div>

              {/* Scope Selector */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                  Choose Deletion Scope:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <div
                    onClick={() => setDeleteScope('ALL')}
                    style={{
                      padding: '0.75rem 0.85rem', borderRadius: 'var(--radius-md)',
                      border: deleteScope === 'ALL' ? '2px solid var(--accent-danger)' : '1px solid var(--border-subtle)',
                      background: deleteScope === 'ALL' ? 'var(--badge-red-bg)' : 'var(--bg-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>All Logs ({orders.length})</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Purge every local delivery record</div>
                  </div>

                  <div
                    onClick={() => setDeleteScope('DELIVERED_ONLY')}
                    style={{
                      padding: '0.75rem 0.85rem', borderRadius: 'var(--radius-md)',
                      border: deleteScope === 'DELIVERED_ONLY' ? '2px solid var(--accent-danger)' : '1px solid var(--border-subtle)',
                      background: deleteScope === 'DELIVERED_ONLY' ? 'var(--badge-red-bg)' : 'var(--bg-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>Delivered Only</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Keep active / on-road deliveries</div>
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Type <strong style={{ color: 'var(--accent-danger)', fontFamily: 'monospace' }}>DELETE</strong> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={e => setDeleteConfirmText(e.target.value)}
                  placeholder="Type DELETE here…"
                  autoFocus
                  className="form-input"
                  style={{ fontFamily: 'monospace', fontSize: '0.95rem' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowDeleteAllModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAllOrders}
                  disabled={deleteConfirmText !== 'DELETE' || deleteLoading}
                  className="btn btn-danger"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}
                >
                  <Trash2 size={14} /> {deleteLoading ? 'Deleting…' : 'Delete Delivery Logs'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

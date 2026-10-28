/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  Package, Truck, Search, Plus, RefreshCw, CheckCircle2, AlertTriangle,
  Printer, Share2, ExternalLink, ArrowRight, ShieldCheck, Clock,
  MapPin, Phone, User, Calendar, IndianRupee, Layers, Navigation,
  Send, Eye, X, Check, Copy, Settings, Scale, Zap, Info, Filter,
  Building2, Hash, FileText, ArrowUpRight, Trash2, Store
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import LocalDeliveryManager from '../components/delivery/LocalDeliveryManager';
import StoreManagementHub from '../components/store/StoreManagementHub';

const fmtCurr = (v) => {
  if (typeof window !== 'undefined' && (
    localStorage.getItem('busysync_hide_sale_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_all_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_numbers') === 'true' ||
    document.documentElement.getAttribute('data-hide-sales') === 'true' ||
    document.documentElement.getAttribute('data-hide-numbers') === 'true'
  )) {
    return '₹ ••••••';
  }
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
};

const fmtDate = (d) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return String(d);
  }
};

const COURIER_THEMES = {
  DELHIVERY: { name: 'Delhivery', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.3)' },
  INDIAPOST: { name: 'India Post', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.3)' },
  BLUEDART:  { name: 'Blue Dart', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)', border: 'rgba(56, 189, 248, 0.3)' },
  DTDC:      { name: 'DTDC', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.3)' },
  SHADOWFAX: { name: 'Shadowfax', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(168, 85, 247, 0.3)' },
  SHIPROCKET:{ name: 'Shiprocket Gateway', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.12)', border: 'rgba(236, 72, 153, 0.3)' }
};

const STATUS_CONFIG = {
  MANIFESTED:       { label: 'Manifested', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)' },
  PICKED_UP:        { label: 'Picked Up', color: '#818cf8', bg: 'rgba(129, 140, 248, 0.12)' },
  IN_TRANSIT:       { label: 'In Transit', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)' },
  OUT_FOR_DELIVERY: { label: 'Out for Delivery', color: '#f97316', bg: 'rgba(249, 115, 22, 0.12)' },
  DELIVERED:        { label: 'Delivered', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)' },
  RTO:              { label: 'Returned (RTO)', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)' }
};

export default function OnlineDelivery({ initialTab = 'mini_store' }) {
  const { token, user } = useAuth();

  // Navigation Tabs: 'mini_store', 'local_dispatch', 'shipments', 'dispatch_wizard', 'rate_calc', 'settings'
  const [activeTab, setActiveTab] = useState(initialTab || 'mini_store');

  // Core Data
  const [stats, setStats] = useState(null);
  const [shipments, setShipments] = useState([]);
  const [readyVouchers, setReadyVouchers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modals
  const [trackingShipment, setTrackingShipment] = useState(null);
  const [labelShipment, setLabelShipment] = useState(null);

  // Dispatch Form State
  const [dispatchForm, setDispatchForm] = useState({
    voucherId: null,
    vchCode: '',
    vchNo: '',
    partyName: '',
    partyPhone: '',
    deliveryAddress: '',
    destinationPincode: '',
    originPincode: '444001',
    weightKg: 1.0,
    lengthCm: 20,
    widthCm: 15,
    heightCm: 10,
    paymentMode: 'PREPAID',
    codAmount: 0,
    selectedQuote: null
  });

  const [availableQuotes, setAvailableQuotes] = useState([]);
  const [calculatingQuotes, setCalculatingQuotes] = useState(false);
  const [bookingShipment, setBookingShipment] = useState(false);

  // Multi-Selection & Deletion State
  const [selectedShipmentIds, setSelectedShipmentIds] = useState(new Set());
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteScope, setDeleteScope] = useState('company'); // 'company' | 'all'
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Dispatch Mode: 'busy_bill' (Select from BUSY Invoices) vs 'manual' (Custom Consignment)
  const [dispatchMode, setDispatchMode] = useState('busy_bill');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [quickLookupNo, setQuickLookupNo] = useState('');
  const [searchingVouchers, setSearchingVouchers] = useState(false);

  // Standalone Rate Calculator State
  const [calcForm, setCalcForm] = useState({
    originPincode: '444001',
    destinationPincode: '400001',
    weightKg: 1.5,
    lengthCm: 20,
    widthCm: 15,
    heightCm: 10,
    paymentMode: 'PREPAID',
    codAmount: 1500
  });
  const [calcQuotes, setCalcQuotes] = useState(null);
  const [calcLoading, setCalcLoading] = useState(false);

  // ── Search & Filter Vouchers ───────────────────────────────────────────────
  const handleSearchVouchers = async (query = '') => {
    setSearchingVouchers(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const q = encodeURIComponent(query.trim());
      const res = await fetch(`/api/delivery/vouchers-ready?search=${q}&limit=50`, { headers });
      const data = await res.json();
      if (data.success) {
        setReadyVouchers(data.vouchers || []);
      }
    } catch (err) {
      console.error('Error searching vouchers:', err);
    } finally {
      setSearchingVouchers(false);
    }
  };

  const handleLookupBill = async (e) => {
    if (e) e.preventDefault();
    if (!quickLookupNo?.trim()) {
      toast.error('Please enter an invoice number to lookup.');
      return;
    }
    setSearchingVouchers(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const q = encodeURIComponent(quickLookupNo.trim());
      const res = await fetch(`/api/delivery/vouchers-ready?vchNo=${q}&limit=1`, { headers });
      const data = await res.json();
      if (data.success && data.vouchers?.length > 0) {
        selectVoucherForDispatch(data.vouchers[0]);
      } else {
        toast.error(`Bill #${quickLookupNo} not found in database.`);
      }
    } catch {
      toast.error('Error looking up bill.');
    } finally {
      setSearchingVouchers(false);
    }
  };

  const handleResetToManual = () => {
    setDispatchMode('manual');
    setDispatchForm({
      voucherId: null,
      vchCode: '',
      vchNo: '',
      partyName: '',
      partyPhone: '',
      deliveryAddress: '',
      destinationPincode: '',
      originPincode: settings?.defaultOriginPincode || '444001',
      weightKg: 1.0,
      lengthCm: 20,
      widthCm: 15,
      heightCm: 10,
      paymentMode: 'PREPAID',
      codAmount: 0,
      selectedQuote: null
    });
    setAvailableQuotes([]);
    toast('Switched to Custom / Manual Consignment mode.');
  };

  // ── Multi-Selection & Deletion Handlers ─────────────────────────────────────
  const handleToggleSelectAll = () => {
    if (selectedShipmentIds.size === filteredShipments.length && filteredShipments.length > 0) {
      setSelectedShipmentIds(new Set());
    } else {
      setSelectedShipmentIds(new Set(filteredShipments.map(s => s.id)));
    }
  };

  const handleToggleSelectOne = (id) => {
    setSelectedShipmentIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDeleteSingle = async (shipment) => {
    if (!window.confirm(`Delete shipment record for AWB ${shipment.awbNumber}?`)) {
      return;
    }
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/delivery/shipments/${shipment.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Shipment ${shipment.awbNumber} deleted successfully.`);
        setSelectedShipmentIds(prev => {
          const next = new Set(prev);
          next.delete(shipment.id);
          return next;
        });
        fetchAllData();
      } else {
        toast.error(data.error || 'Failed to delete shipment');
      }
    } catch {
      toast.error('Error deleting shipment.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedShipmentIds);
    if (ids.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${ids.length} selected shipments?`)) {
      return;
    }
    setDeleteLoading(true);
    try {
      const res = await fetch('/api/delivery/delete-selected', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ids })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Deleted ${data.result?.count || ids.length} shipments.`);
        setSelectedShipmentIds(new Set());
        fetchAllData();
      } else {
        toast.error(data.error || 'Failed to delete selected shipments');
      }
    } catch {
      toast.error('Error deleting selected shipments.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleDeleteAll = async () => {
    setDeleteLoading(true);
    try {
      const res = await fetch('/api/delivery/delete-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ scope: deleteScope })
      });
      const data = await res.json();
      if (data.success) {
        toast.success('All shipments deleted successfully.');
        setSelectedShipmentIds(new Set());
        setShowDeleteAllModal(false);
        setDeleteConfirmText('');
        fetchAllData();
      } else {
        toast.error(data.error || 'Failed to delete shipments');
      }
    } catch {
      toast.error('Error deleting shipments.');
    } finally {
      setDeleteLoading(false);
    }
  };

  // ── Fetch Initial Data ──────────────────────────────────────────────────────
  const fetchAllData = async () => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };

      const [statsRes, shipRes, vouchRes, setRes] = await Promise.all([
        fetch('/api/delivery/stats', { headers }).then(r => r.json()),
        fetch('/api/delivery/shipments', { headers }).then(r => r.json()),
        fetch('/api/delivery/vouchers-ready', { headers }).then(r => r.json()),
        fetch('/api/delivery/settings', { headers }).then(r => r.json())
      ]);

      if (statsRes.success) setStats(statsRes.stats);
      if (shipRes.success) setShipments(shipRes.shipments);
      if (vouchRes.success) setReadyVouchers(vouchRes.vouchers);
      if (setRes.success) {
        setSettings(setRes.settings);
        if (setRes.settings?.defaultOriginPincode) {
          setDispatchForm(f => ({ ...f, originPincode: setRes.settings.defaultOriginPincode }));
          setCalcForm(f => ({ ...f, originPincode: setRes.settings.defaultOriginPincode }));
        }
      }
    } catch (err) {
      console.error('Error fetching delivery data:', err);
      toast.error('Failed to load delivery module data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [token]);

  // ── Calculate Quotes for Dispatch Wizard ─────────────────────────────────────
  const fetchQuotesForDispatch = async (formOverride) => {
    const f = formOverride || dispatchForm;
    if (!f.destinationPincode || f.destinationPincode.length < 6) return;

    setCalculatingQuotes(true);
    try {
      const res = await fetch('/api/delivery/rate-calculator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          originPincode: f.originPincode || settings?.defaultOriginPincode || '444001',
          destinationPincode: f.destinationPincode,
          weightKg: f.weightKg,
          dimensions: { lengthCm: f.lengthCm, widthCm: f.widthCm, heightCm: f.heightCm },
          paymentMode: f.paymentMode,
          codAmount: f.codAmount
        })
      });
      const data = await res.json();
      if (data.success && data.result?.quotes) {
        setAvailableQuotes(data.result.quotes);
        if (data.result.quotes.length > 0) {
          // Pre-select lowest price or popular option
          setDispatchForm(curr => ({ ...curr, selectedQuote: data.result.quotes[0] }));
        }
      }
    } catch (err) {
      console.error('Error fetching quotes:', err);
    } finally {
      setCalculatingQuotes(false);
    }
  };

  // Trigger rate calculation when destination pincode or weight changes in Dispatch Form
  useEffect(() => {
    if (activeTab === 'dispatch_wizard' && dispatchForm.destinationPincode?.length === 6) {
      const timer = setTimeout(() => {
        fetchQuotesForDispatch();
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [
    dispatchForm.destinationPincode,
    dispatchForm.originPincode,
    dispatchForm.weightKg,
    dispatchForm.paymentMode,
    dispatchForm.codAmount,
    activeTab
  ]);

  // ── Populate from BUSY Voucher ──────────────────────────────────────────────
  const selectVoucherForDispatch = (vch) => {
    // Extract pincode from address if present
    const pinMatch = (vch.address || '').match(/\b[1-9][0-9]{5}\b/);
    const destPin = pinMatch ? pinMatch[0] : '';

    // Estimate weight based on total items
    const totalItemsCount = vch.items?.length || 1;
    const estWeight = Math.max(1.0, totalItemsCount * 0.8);

    const updated = {
      voucherId: vch.id,
      vchCode: vch.vchCode,
      vchNo: vch.vchNo || `VCH-${vch.id}`,
      partyName: vch.partyName || 'Customer',
      partyPhone: vch.mobileNo || '',
      deliveryAddress: vch.address || 'Address provided at counter',
      destinationPincode: destPin || '400001',
      originPincode: settings?.defaultOriginPincode || '444001',
      weightKg: estWeight,
      lengthCm: 25,
      widthCm: 15,
      heightCm: 12,
      paymentMode: 'PREPAID',
      codAmount: 0,
      selectedQuote: null
    };

    setDispatchForm(updated);
    setActiveTab('dispatch_wizard');
    if (destPin) {
      fetchQuotesForDispatch(updated);
    }
    toast.success(`Imported BUSY Bill #${vch.vchNo || vch.id} for dispatch!`);
  };

  // ── Book Shipment ───────────────────────────────────────────────────────────
  const handleBookShipment = async () => {
    if (!dispatchForm.partyName || !dispatchForm.deliveryAddress || !dispatchForm.destinationPincode) {
      toast.error('Please enter party name, delivery address, and a valid 6-digit pincode.');
      return;
    }
    if (!dispatchForm.selectedQuote) {
      toast.error('Please select a courier partner from the quote list.');
      return;
    }

    setBookingShipment(true);
    try {
      const payload = {
        voucherId: dispatchForm.voucherId,
        vchCode: dispatchForm.vchCode,
        vchNo: dispatchForm.vchNo,
        partyName: dispatchForm.partyName,
        partyPhone: dispatchForm.partyPhone,
        deliveryAddress: dispatchForm.deliveryAddress,
        destinationPincode: dispatchForm.destinationPincode,
        originPincode: dispatchForm.originPincode,
        courierPartner: dispatchForm.selectedQuote.partnerId,
        serviceType: dispatchForm.selectedQuote.serviceType,
        shippingCost: dispatchForm.selectedQuote.totalCost,
        weightKg: dispatchForm.weightKg,
        lengthCm: dispatchForm.lengthCm,
        widthCm: dispatchForm.widthCm,
        heightCm: dispatchForm.heightCm,
        paymentMode: dispatchForm.paymentMode,
        codAmount: dispatchForm.codAmount
      };

      const res = await fetch('/api/delivery/create-shipment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        toast.success(`AWB Generated: ${data.shipment.awbNumber}! (${data.shipment.courierPartner})`);
        setLabelShipment(data.shipment);
        fetchAllData();
        setActiveTab('shipments');
      } else {
        toast.error(data.error || 'Failed to create shipment.');
      }
    } catch (err) {
      toast.error('Server error creating shipment.');
    } finally {
      setBookingShipment(false);
    }
  };

  // ── Run Standalone Rate Calculator ──────────────────────────────────────────
  const handleRunRateCalculator = async (e) => {
    if (e) e.preventDefault();
    if (!calcForm.destinationPincode || calcForm.destinationPincode.length < 6) {
      toast.error('Please enter a valid 6-digit destination pincode.');
      return;
    }

    setCalcLoading(true);
    try {
      const res = await fetch('/api/delivery/rate-calculator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          originPincode: calcForm.originPincode,
          destinationPincode: calcForm.destinationPincode,
          weightKg: calcForm.weightKg,
          dimensions: { lengthCm: calcForm.lengthCm, widthCm: calcForm.widthCm, heightCm: calcForm.heightCm },
          paymentMode: calcForm.paymentMode,
          codAmount: calcForm.codAmount
        })
      });
      const data = await res.json();
      if (data.success) {
        setCalcQuotes(data.result);
      } else {
        toast.error(data.error || 'Failed to calculate rates.');
      }
    } catch {
      toast.error('Error fetching courier quotes.');
    } finally {
      setCalcLoading(false);
    }
  };

  // ── Advance Shipment Status (Scan Simulator) ────────────────────────────────
  const handleAdvanceStatus = async (shipment) => {
    try {
      const res = await fetch(`/api/delivery/advance-status/${shipment.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`AWB ${shipment.awbNumber} advanced to ${data.shipment.status}`);
        fetchAllData();
        if (trackingShipment?.id === shipment.id) {
          setTrackingShipment(data.shipment);
        }
      }
    } catch {
      toast.error('Failed to update status.');
    }
  };

  // ── Send WhatsApp Notification ──────────────────────────────────────────────
  const handleSendWhatsApp = async (shipment) => {
    try {
      const res = await fetch(`/api/delivery/send-whatsapp/${shipment.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`WhatsApp tracking alert sent to ${shipment.partyPhone}!`);
        fetchAllData();
      } else {
        toast.error(data.error || 'Failed to send WhatsApp.');
      }
    } catch {
      toast.error('Error sending WhatsApp message.');
    }
  };

  // ── Sync to BUSY Voucher ────────────────────────────────────────────────────
  const handleSyncToBusy = async (shipment) => {
    try {
      const res = await fetch(`/api/delivery/sync-to-busy/${shipment.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`AWB ${shipment.awbNumber} successfully synced to BUSY invoice!`);
        fetchAllData();
      } else {
        toast.error(data.error || 'Failed to sync to BUSY.');
      }
    } catch {
      toast.error('Error syncing to BUSY.');
    }
  };

  // ── Filtered Shipments ──────────────────────────────────────────────────────
  const filteredShipments = useMemo(() => {
    return shipments.filter(s => {
      const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        (s.awbNumber && s.awbNumber.toLowerCase().includes(q)) ||
        (s.partyName && s.partyName.toLowerCase().includes(q)) ||
        (s.vchNo && s.vchNo.toLowerCase().includes(q)) ||
        (s.courierPartner && s.courierPartner.toLowerCase().includes(q));
      return matchesStatus && matchesSearch;
    });
  }, [shipments, statusFilter, searchQuery]);

  return (
    <div style={{ padding: '1.5rem', maxWidth: 1400, margin: '0 auto', color: 'var(--text-primary)' }}>
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ padding: '0.55rem', borderRadius: 10, background: 'linear-gradient(135deg, #ef4444, #f97316)', color: '#fff' }}>
              <Truck size={22} />
            </div>
            <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
              Online Delivery &amp; Courier Suite
            </h1>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.55rem', borderRadius: 6, background: 'rgba(56,189,248,0.12)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.25)' }}>
              MULTI-COURIER HUB
            </span>
          </div>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            Dispatch parcels via Delhivery, India Post, Blue Dart, DTDC &amp; Shadowfax directly from BUSY bills with live AWB tracking &amp; automated WhatsApp alerts.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem' }}>
          <button
            onClick={() => setActiveTab('dispatch_wizard')}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.6rem 1.1rem', borderRadius: 8,
              background: '#ef4444', color: '#fff', border: 'none',
              fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)'
            }}
          >
            <Plus size={16} /> New Dispatch
          </button>
          <button
            onClick={fetchAllData}
            disabled={loading}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.6rem 1rem', borderRadius: 8,
              background: 'var(--bg-secondary)', color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)', fontWeight: 600, fontSize: '0.85rem',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* ── KPI Stat Cards ──────────────────────────────────────────────────── */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '1rem 1.25rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Total Shipped</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.2rem', color: '#38bdf8' }}>{stats.totalShipments}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Parcels booked via portal</div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '1rem 1.25rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>In Transit / Out</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.2rem', color: '#f59e0b' }}>
              {stats.inTransit + stats.outForDelivery}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Currently on vehicle route</div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '1rem 1.25rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Delivered</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.2rem', color: '#10b981' }}>{stats.delivered}</div>
            <div style={{ fontSize: '0.72rem', color: '#10b981', marginTop: '0.2rem', fontWeight: 600 }}>{stats.deliverySuccessRate}% Success Rate</div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '1rem 1.25rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Pending COD Remittance</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.2rem', color: '#f97316' }}>{fmtCurr(stats.codPending)}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>From courier collections</div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '1rem 1.25rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Total Freight Spend</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.2rem', color: 'var(--text-primary)' }}>{fmtCurr(stats.totalShippingSpend)}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Net shipping charges</div>
          </div>
        </div>
      )}

      {/* ── Main Navigation Tabs ────────────────────────────────────────────── */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)', gap: '1.5rem', marginBottom: '1.5rem', overflowX: 'auto' }}>
        {[
          { id: 'mini_store', label: '📱 WhatsApp Mini-Store', icon: <Store size={16} /> },
          { id: 'local_dispatch', label: '🛵 Delivery Boys & Dispatch', icon: <Truck size={16} /> },
          { id: 'shipments', label: '📦 All Couriers & Tracking', icon: <Package size={16} /> },
          { id: 'dispatch_wizard', label: '⚡ 1-Click Courier Dispatch', icon: <Zap size={16} /> },
          { id: 'rate_calc', label: '⚖️ Rate & Freight Calculator', icon: <Scale size={16} /> },
          { id: 'settings', label: '⚙️ Courier API & Warehouse Config', icon: <Settings size={16} /> }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.5rem',
              padding: '0.75rem 0.2rem',
              background: 'none', border: 'none',
              borderBottom: activeTab === tab.id ? '2px solid #ef4444' : '2px solid transparent',
              color: activeTab === tab.id ? '#ef4444' : 'var(--text-secondary)',
              fontWeight: activeTab === tab.id ? 700 : 500,
              fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.15s',
              whiteSpace: 'nowrap'
            }}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* ── TAB 0: WHATSAPP MINI-STORE & DIGITAL CATALOG ──────────────────── */}
      {activeTab === 'mini_store' && (
        <StoreManagementHub />
      )}

      {/* ── TAB 1: LOCAL IN-HOUSE DELIVERY BOYS & DISPATCH ────────────────── */}
      {activeTab === 'local_dispatch' && (
        <LocalDeliveryManager
          readyVouchers={readyVouchers}
          onRefreshVouchers={fetchAllData}
        />
      )}

      {/* ── TAB 1: SHIPMENTS & TRACKING ─────────────────────────────────────── */}
      {activeTab === 'shipments' && (
        <div>
          {/* Controls Bar & Selection Toolbar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
              {/* Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '0.45rem 0.8rem', width: 320 }}>
                <Search size={16} color="var(--text-tertiary)" />
                <input
                  type="text"
                  placeholder="Search AWB, Customer, Bill No..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-primary)', outline: 'none', width: '100%', fontSize: '0.85rem' }}
                />
              </div>

              {/* Select All Checkbox */}
              {filteredShipments.length > 0 && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.4rem 0.65rem', background: 'var(--bg-secondary)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <input
                    type="checkbox"
                    checked={filteredShipments.length > 0 && selectedShipmentIds.size === filteredShipments.length}
                    onChange={handleToggleSelectAll}
                    style={{ accentColor: '#ef4444', width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <span>Select All ({filteredShipments.length})</span>
                </label>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              {/* Status Pills */}
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {['ALL', 'MANIFESTED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RTO'].map(st => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    style={{
                      padding: '0.4rem 0.75rem', borderRadius: 20,
                      background: statusFilter === st ? '#ef4444' : 'var(--bg-secondary)',
                      color: statusFilter === st ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer'
                    }}
                  >
                    {st.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>

              {/* Delete All Shipments Button */}
              {shipments.length > 0 && (
                <button
                  onClick={() => setShowDeleteAllModal(true)}
                  title="Wipe and clear all shipment records"
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.4rem',
                    padding: '0.45rem 0.85rem', borderRadius: 8,
                    background: 'rgba(239, 68, 68, 0.08)', color: '#ef4444',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  <Trash2 size={14} /> Delete All Shipments
                </button>
              )}
            </div>
          </div>

          {/* Floating / Sticky Selected Actions Banner */}
          {selectedShipmentIds.size > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem 1rem', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: 10, marginBottom: '1rem', animation: 'fadeIn 0.2s ease' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#ef4444' }}>
                  ✓ {selectedShipmentIds.size} of {filteredShipments.length} Shipments Selected
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  onClick={handleDeleteSelected}
                  disabled={deleteLoading}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.35rem',
                    padding: '0.4rem 0.9rem', borderRadius: 6,
                    background: '#ef4444', color: '#fff', border: 'none',
                    fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(239, 68, 68, 0.35)'
                  }}
                >
                  <Trash2 size={14} /> {deleteLoading ? 'Deleting…' : `Delete Selected (${selectedShipmentIds.size})`}
                </button>
                <button
                  onClick={() => setSelectedShipmentIds(new Set())}
                  style={{ padding: '0.4rem 0.75rem', borderRadius: 6, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Clear Selection
                </button>
              </div>
            </div>
          )}

          {/* Shipments Table / Cards */}
          {filteredShipments.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3.5rem 1rem', background: 'var(--bg-secondary)', borderRadius: 12, border: '1px dashed var(--border-subtle)' }}>
              <Package size={40} color="var(--text-tertiary)" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
              <div style={{ fontWeight: 600, fontSize: '1rem' }}>No shipments found</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.25rem', marginBottom: '1rem' }}>
                Dispatch your first parcel from existing BUSY bills or punch a manual consignment.
              </div>
              <button
                onClick={() => setActiveTab('dispatch_wizard')}
                style={{ padding: '0.55rem 1.2rem', borderRadius: 8, background: '#ef4444', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer' }}
              >
                Book Dispatch Now
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {filteredShipments.map(s => {
                const courierTheme = COURIER_THEMES[s.courierPartner] || COURIER_THEMES.DELHIVERY;
                const statusMeta = STATUS_CONFIG[s.status] || STATUS_CONFIG.MANIFESTED;

                return (
                  <div
                    key={s.id}
                    style={{
                      background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)',
                      borderRadius: 12, padding: '1.1rem 1.25rem',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      gap: '1.25rem', flexWrap: 'wrap', transition: 'border-color 0.15s'
                    }}
                  >
                    {/* Left: Checkbox + Courier Badge + AWB + Party */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                      <input
                        type="checkbox"
                        checked={selectedShipmentIds.has(s.id)}
                        onChange={() => handleToggleSelectOne(s.id)}
                        style={{ accentColor: '#ef4444', width: 17, height: 17, cursor: 'pointer' }}
                      />
                      <div
                        style={{
                          padding: '0.65rem 0.9rem', borderRadius: 10,
                          background: courierTheme.bg, border: `1px solid ${courierTheme.border}`,
                          textAlign: 'center', minWidth: 90
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: '0.85rem', color: courierTheme.color }}>
                          {courierTheme.name}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                          {s.serviceType}
                        </div>
                      </div>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <span style={{ fontWeight: 800, fontSize: '1.05rem', fontFamily: 'monospace', letterSpacing: '0.04em' }}>
                            {s.awbNumber}
                          </span>
                          <span
                            style={{
                              fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem',
                              borderRadius: 4, background: statusMeta.bg, color: statusMeta.color
                            }}
                          >
                            {statusMeta.label}
                          </span>
                          {s.busySynced ? (
                            <span style={{ fontSize: '0.68rem', fontWeight: 600, color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                              <CheckCircle2 size={12} /> BUSY Synced
                            </span>
                          ) : null}
                        </div>

                        <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
                          {s.partyName} {s.partyPhone ? <span style={{ fontWeight: 400, color: 'var(--text-secondary)', fontSize: '0.8rem' }}>({s.partyPhone})</span> : null}
                        </div>

                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <MapPin size={13} /> {s.destinationPincode} • {s.deliveryAddress.substring(0, 48)}…
                        </div>
                      </div>
                    </div>

                    {/* Middle: Weight, Payment & Pricing */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Weight / Mode</div>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', marginTop: '0.15rem' }}>
                          {s.weightKg} Kg • <span style={{ color: s.paymentMode === 'COD' ? '#f59e0b' : '#10b981' }}>{s.paymentMode}</span>
                        </div>
                        {s.paymentMode === 'COD' && (
                          <div style={{ fontSize: '0.72rem', color: '#f59e0b', fontWeight: 600 }}>COD: {fmtCurr(s.codAmount)}</div>
                        )}
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Freight Cost</div>
                        <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                          {fmtCurr(s.shippingCost)}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Bill #{s.vchNo || '—'}</div>
                      </div>
                    </div>

                    {/* Right Action Buttons */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => setTrackingShipment(s)}
                        title="Live Tracking Details"
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.35rem',
                          padding: '0.45rem 0.75rem', borderRadius: 6,
                          background: 'rgba(56,189,248,0.1)', color: '#38bdf8',
                          border: '1px solid rgba(56,189,248,0.3)', fontSize: '0.78rem',
                          fontWeight: 600, cursor: 'pointer'
                        }}
                      >
                        <Eye size={13} /> Track
                      </button>

                      <button
                        onClick={() => setLabelShipment(s)}
                        title="Print 4x6 Thermal Label"
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.35rem',
                          padding: '0.45rem 0.75rem', borderRadius: 6,
                          background: 'var(--bg-primary)', color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)', fontSize: '0.78rem',
                          fontWeight: 600, cursor: 'pointer'
                        }}
                      >
                        <Printer size={13} /> Label
                      </button>

                      <button
                        onClick={() => handleSendWhatsApp(s)}
                        title="Send WhatsApp Dispatch Notice"
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.35rem',
                          padding: '0.45rem 0.75rem', borderRadius: 6,
                          background: 'rgba(34,197,94,0.1)', color: '#22c55e',
                          border: '1px solid rgba(34,197,94,0.3)', fontSize: '0.78rem',
                          fontWeight: 600, cursor: 'pointer'
                        }}
                      >
                        <Send size={13} /> WhatsApp
                      </button>

                      {!s.busySynced && (
                        <button
                          onClick={() => handleSyncToBusy(s)}
                          title="Sync AWB to BUSY Voucher"
                          style={{
                            display: 'flex', alignItems: 'center', gap: '0.35rem',
                            padding: '0.45rem 0.75rem', borderRadius: 6,
                            background: 'rgba(168,85,247,0.1)', color: '#a855f7',
                            border: '1px solid rgba(168,85,247,0.3)', fontSize: '0.78rem',
                            fontWeight: 600, cursor: 'pointer'
                          }}
                        >
                          <Zap size={13} /> Sync BUSY
                        </button>
                      )}

                      <button
                        onClick={() => handleAdvanceStatus(s)}
                        title="Simulate Next Hub Checkpoint Scan"
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.35rem',
                          padding: '0.45rem 0.65rem', borderRadius: 6,
                          background: 'var(--bg-primary)', color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)', fontSize: '0.75rem',
                          cursor: 'pointer'
                        }}
                      >
                        Next Hub →
                      </button>

                      <button
                        onClick={() => handleDeleteSingle(s)}
                        title="Delete this shipment"
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          padding: '0.45rem 0.65rem', borderRadius: 6,
                          background: 'rgba(239,68,68,0.08)', color: '#ef4444',
                          border: '1px solid rgba(239,68,68,0.25)', fontSize: '0.75rem',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: 1-CLICK DISPATCH FROM BUSY BILLS ─────────────────────────── */}
      {activeTab === 'dispatch_wizard' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(350px, 1fr) minmax(420px, 1.2fr)', gap: '1.5rem', alignItems: 'start' }}>
          {/* Left: Pending Invoices from BUSY & Manual Option */}
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '1.25rem' }}>
            {/* Mode Selector */}
            <div style={{ display: 'flex', gap: '0.4rem', padding: '0.25rem', background: 'var(--bg-primary)', borderRadius: 8, marginBottom: '1rem', border: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setDispatchMode('busy_bill')}
                style={{
                  flex: 1, padding: '0.45rem', borderRadius: 6, border: 'none',
                  background: dispatchMode === 'busy_bill' ? '#ef4444' : 'transparent',
                  color: dispatchMode === 'busy_bill' ? '#fff' : 'var(--text-secondary)',
                  fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem'
                }}
              >
                <FileText size={13} /> BUSY Sales Invoices
              </button>
              <button
                type="button"
                onClick={handleResetToManual}
                style={{
                  flex: 1, padding: '0.45rem', borderRadius: 6, border: 'none',
                  background: dispatchMode === 'manual' ? '#ef4444' : 'transparent',
                  color: dispatchMode === 'manual' ? '#fff' : 'var(--text-secondary)',
                  fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem'
                }}
              >
                <Plus size={13} /> Custom Consignment
              </button>
            </div>

            {dispatchMode === 'busy_bill' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Select BUSY Invoice</h3>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Click any invoice to auto-fill customer &amp; parcel details</div>
                  </div>
                  <span style={{ fontSize: '0.7rem', background: 'rgba(239,68,68,0.1)', color: '#ef4444', padding: '0.2rem 0.5rem', borderRadius: 4, fontWeight: 700 }}>
                    {readyVouchers.length} READY
                  </span>
                </div>

                {/* Search Bar */}
                <div style={{ marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '0.4rem 0.65rem' }}>
                    <Search size={14} color="var(--text-tertiary)" />
                    <input
                      type="text"
                      placeholder="Search Bill #, Party Name, Phone..."
                      value={invoiceSearch}
                      onChange={e => {
                        setInvoiceSearch(e.target.value);
                        handleSearchVouchers(e.target.value);
                      }}
                      style={{ background: 'none', border: 'none', color: 'var(--text-primary)', outline: 'none', width: '100%', fontSize: '0.8rem' }}
                    />
                    {invoiceSearch && (
                      <button
                        onClick={() => {
                          setInvoiceSearch('');
                          handleSearchVouchers('');
                        }}
                        style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 0 }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick Exact Bill Lookup */}
                <form onSubmit={handleLookupBill} style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.85rem' }}>
                  <input
                    type="text"
                    placeholder="Quick Lookup Bill # (e.g. 4467)"
                    value={quickLookupNo}
                    onChange={e => setQuickLookupNo(e.target.value)}
                    style={{ flex: 1, padding: '0.4rem 0.65rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                  />
                  <button
                    type="submit"
                    disabled={searchingVouchers}
                    style={{ padding: '0.4rem 0.75rem', borderRadius: 6, background: 'rgba(56,189,248,0.12)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.3)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    {searchingVouchers ? '…' : 'Lookup'}
                  </button>
                </form>

                {/* Voucher Cards List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: 440, overflowY: 'auto' }}>
                  {readyVouchers.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem 1rem', background: 'var(--bg-primary)', borderRadius: 8, border: '1px dashed var(--border-subtle)', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                      <div style={{ marginBottom: '0.5rem' }}>No bills found matching query.</div>
                      <button
                        onClick={() => {
                          setInvoiceSearch('');
                          handleSearchVouchers('');
                        }}
                        style={{ padding: '0.4rem 0.8rem', borderRadius: 6, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.75rem', cursor: 'pointer', marginRight: '0.5rem' }}
                      >
                        Clear Filter
                      </button>
                      <button
                        onClick={handleResetToManual}
                        style={{ padding: '0.4rem 0.8rem', borderRadius: 6, background: '#ef4444', border: 'none', color: '#fff', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Enter Manually
                      </button>
                    </div>
                  ) : (
                    readyVouchers.map(v => {
                      const isSelected = dispatchForm.voucherId === v.id;
                      return (
                        <div
                          key={v.id}
                          onClick={() => selectVoucherForDispatch(v)}
                          style={{
                            padding: '0.75rem 0.9rem', borderRadius: 8,
                            background: isSelected ? 'rgba(239,68,68,0.08)' : 'var(--bg-primary)',
                            border: isSelected ? '2px solid #ef4444' : '1px solid var(--border-subtle)',
                            cursor: 'pointer', transition: 'all 0.15s'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                              Bill #{v.vchNo || v.id}
                            </span>
                            <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#10b981' }}>
                              {fmtCurr(v.totalAmt)}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                            {v.partyName || 'Customer'}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.15rem', display: 'flex', justifyContent: 'space-between' }}>
                            <span>{fmtDate(v.date)} • {v.items?.length || 0} Items</span>
                            {v.mobileNo && <span>📞 {v.mobileNo}</span>}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div style={{ padding: '1.25rem', background: 'var(--bg-primary)', borderRadius: 8, border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                <Package size={32} color="#ef4444" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Custom Consignment Mode</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.35rem', lineHeight: 1.5 }}>
                  Enter any custom Bill #, Party Name, Phone, and Delivery Address directly in the shipping form on the right.
                </div>
                <button
                  onClick={() => setDispatchMode('busy_bill')}
                  style={{ marginTop: '1rem', padding: '0.45rem 0.9rem', borderRadius: 6, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  ← Back to BUSY Invoices
                </button>
              </div>
            )}
          </div>

          {/* Right: Dispatch Config & Live Courier Rate Matrix */}
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Package size={18} color="#ef4444" /> Package &amp; Shipping Details
              </h3>
              {dispatchForm.vchNo && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.25)', borderRadius: 6, padding: '0.2rem 0.6rem' }}>
                  <FileText size={13} color="#38bdf8" />
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#38bdf8' }}>
                    Bill #{dispatchForm.vchNo}
                  </span>
                </div>
              )}
            </div>

            {/* Bill Reference Row */}
            <div style={{ marginBottom: '0.85rem' }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Invoice / Bill Reference No
              </label>
              <input
                type="text"
                value={dispatchForm.vchNo}
                onChange={e => setDispatchForm(f => ({ ...f, vchNo: e.target.value }))}
                placeholder="e.g. 26-27/POS04467 or Custom Bill #"
                style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 700 }}
              />
            </div>

            {/* Consignee Details */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Customer / Party Name *
                </label>
                <input
                  type="text"
                  value={dispatchForm.partyName}
                  onChange={e => setDispatchForm(f => ({ ...f, partyName: e.target.value }))}
                  placeholder="e.g. Ramesh Patel"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Customer Phone (for WhatsApp updates)
                </label>
                <input
                  type="text"
                  value={dispatchForm.partyPhone}
                  onChange={e => setDispatchForm(f => ({ ...f, partyPhone: e.target.value }))}
                  placeholder="e.g. 9876543210"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>
            </div>

            <div style={{ marginBottom: '0.85rem' }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Delivery Address *
              </label>
              <textarea
                rows={2}
                value={dispatchForm.deliveryAddress}
                onChange={e => setDispatchForm(f => ({ ...f, deliveryAddress: e.target.value }))}
                placeholder="Full delivery street address..."
                style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem', resize: 'vertical' }}
              />
            </div>

            {/* Pincodes & Dimensions */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Destination Pincode *
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={dispatchForm.destinationPincode}
                  onChange={e => setDispatchForm(f => ({ ...f, destinationPincode: e.target.value }))}
                  placeholder="e.g. 400001"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 700 }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Weight (Kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={dispatchForm.weightKg}
                  onChange={e => setDispatchForm(f => ({ ...f, weightKg: parseFloat(e.target.value) || 1.0 }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Payment Mode
                </label>
                <select
                  value={dispatchForm.paymentMode}
                  onChange={e => setDispatchForm(f => ({ ...f, paymentMode: e.target.value }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                >
                  <option value="PREPAID">Prepaid (Paid)</option>
                  <option value="COD">Cash on Delivery (COD)</option>
                </select>
              </div>
            </div>

            {dispatchForm.paymentMode === 'COD' && (
              <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'rgba(245,158,11,0.08)', borderRadius: 8, border: '1px solid rgba(245,158,11,0.2)' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#f59e0b', marginBottom: '0.25rem' }}>
                  Amount to Collect from Customer (₹)
                </label>
                <input
                  type="number"
                  value={dispatchForm.codAmount}
                  onChange={e => setDispatchForm(f => ({ ...f, codAmount: parseFloat(e.target.value) || 0 }))}
                  placeholder="Enter COD Amount"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.5rem 0.75rem', borderRadius: 6, background: 'var(--bg-primary)', border: '1px solid rgba(245,158,11,0.4)', color: 'var(--text-primary)', fontSize: '0.9rem', fontWeight: 700 }}
                />
              </div>
            )}

            {/* Courier Rate Comparison Matrix */}
            <div style={{ marginTop: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)', letterSpacing: '0.04em' }}>
                  Choose Courier Partner ({availableQuotes.length} Available)
                </span>
                {calculatingQuotes && <span style={{ fontSize: '0.75rem', color: '#ef4444' }}>Fetching live rates…</span>}
              </div>

              {availableQuotes.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', background: 'var(--bg-primary)', borderRadius: 8, border: '1px dashed var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Enter a 6-digit destination pincode to compare live rates from Delhivery, India Post, Blue Dart &amp; DTDC.
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', maxHeight: 280, overflowY: 'auto', marginBottom: '1.25rem' }}>
                  {availableQuotes.map((q, idx) => {
                    const isSelected = dispatchForm.selectedQuote?.partnerName === q.partnerName;
                    const courierTheme = COURIER_THEMES[q.partnerId] || COURIER_THEMES.DELHIVERY;

                    return (
                      <div
                        key={idx}
                        onClick={() => setDispatchForm(f => ({ ...f, selectedQuote: q }))}
                        style={{
                          padding: '0.75rem 0.85rem', borderRadius: 8,
                          background: isSelected ? courierTheme.bg : 'var(--bg-primary)',
                          border: isSelected ? `2px solid ${courierTheme.color}` : '1px solid var(--border-subtle)',
                          cursor: 'pointer', transition: 'all 0.15s', position: 'relative'
                        }}
                      >
                        {q.tag && (
                          <span style={{ position: 'absolute', top: 6, right: 6, fontSize: '0.62rem', fontWeight: 700, padding: '0.1rem 0.35rem', borderRadius: 4, background: courierTheme.color, color: '#fff' }}>
                            {q.tag}
                          </span>
                        )}

                        <div style={{ fontWeight: 800, fontSize: '0.88rem', color: courierTheme.color }}>
                          {q.partnerName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                          Est: {q.estDays}
                        </div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: '0.4rem', color: 'var(--text-primary)' }}>
                          ₹{q.totalCost}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Book & Print Button */}
            <button
              onClick={handleBookShipment}
              disabled={bookingShipment || !dispatchForm.selectedQuote}
              style={{
                width: '100%', padding: '0.85rem', borderRadius: 8,
                background: !dispatchForm.selectedQuote ? 'rgba(239,68,68,0.3)' : '#ef4444',
                color: '#fff', border: 'none', fontWeight: 800, fontSize: '0.95rem',
                cursor: !dispatchForm.selectedQuote ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                boxShadow: dispatchForm.selectedQuote ? '0 4px 16px rgba(239, 68, 68, 0.4)' : 'none'
              }}
            >
              {bookingShipment ? (
                <><RefreshCw size={18} className="spin" /> Generating AWB &amp; Booking…</>
              ) : (
                <><Zap size={18} /> Book Dispatch via {dispatchForm.selectedQuote?.partnerName || 'Courier'}</>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ── TAB 3: RATE & FREIGHT CALCULATOR ─────────────────────────────────── */}
      {activeTab === 'rate_calc' && (
        <div style={{ maxWidth: 850, margin: '0 auto', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1.5rem' }}>
            <Scale size={24} color="#ef4444" />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>Courier Freight Rate &amp; Serviceability Calculator</h2>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Instant rate quotes comparing Delhivery, India Post, Blue Dart, DTDC &amp; Shadowfax</div>
            </div>
          </div>

          <form onSubmit={handleRunRateCalculator}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Origin Warehouse Pincode
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={calcForm.originPincode}
                  onChange={e => setCalcForm(f => ({ ...f, originPincode: e.target.value }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.9rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.9rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Destination Pincode *
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={calcForm.destinationPincode}
                  onChange={e => setCalcForm(f => ({ ...f, destinationPincode: e.target.value }))}
                  placeholder="e.g. 110001"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.9rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.9rem', fontWeight: 700 }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Weight (Kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={calcForm.weightKg}
                  onChange={e => setCalcForm(f => ({ ...f, weightKg: parseFloat(e.target.value) || 1.0 }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.8rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>L (cm)</label>
                <input
                  type="number"
                  value={calcForm.lengthCm}
                  onChange={e => setCalcForm(f => ({ ...f, lengthCm: parseFloat(e.target.value) || 15 }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.8rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>W (cm)</label>
                <input
                  type="number"
                  value={calcForm.widthCm}
                  onChange={e => setCalcForm(f => ({ ...f, widthCm: parseFloat(e.target.value) || 10 }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.8rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>H (cm)</label>
                <input
                  type="number"
                  value={calcForm.heightCm}
                  onChange={e => setCalcForm(f => ({ ...f, heightCm: parseFloat(e.target.value) || 10 }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.8rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={calcLoading}
              style={{
                width: '100%', padding: '0.75rem', borderRadius: 8,
                background: '#ef4444', color: '#fff', border: 'none',
                fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem'
              }}
            >
              {calcLoading ? <RefreshCw size={16} className="spin" /> : <Search size={16} />}
              Calculate &amp; Compare Courier Rates
            </button>
          </form>

          {/* Results Grid */}
          {calcQuotes && (
            <div style={{ marginTop: '2rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Delivery Zone: <span style={{ color: '#38bdf8' }}>{calcQuotes.zoneInfo?.name}</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Chargeable Weight: <strong>{calcQuotes.chargeableWeightKg} Kg</strong>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                {calcQuotes.quotes?.map((q, i) => {
                  const courierTheme = COURIER_THEMES[q.partnerId] || COURIER_THEMES.DELHIVERY;
                  return (
                    <div
                      key={i}
                      style={{
                        padding: '1rem', borderRadius: 10,
                        background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)',
                        borderTop: `3px solid ${courierTheme.color}`
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.95rem', color: courierTheme.color }}>
                          {q.partnerName}
                        </span>
                        {q.tag && (
                          <span style={{ fontSize: '0.65rem', fontWeight: 700, padding: '0.15rem 0.4rem', borderRadius: 4, background: courierTheme.bg, color: courierTheme.color }}>
                            {q.tag}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                        {q.serviceType}
                      </div>

                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0.65rem 0 0.35rem' }}>
                        ₹{q.totalCost}
                      </div>

                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Clock size={13} /> Est. Delivery: <strong>{q.estDays}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: COURIER API & WAREHOUSE CONFIG ───────────────────────────── */}
      {activeTab === 'settings' && settings && (
        <div style={{ maxWidth: 800, margin: '0 auto', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '2rem' }}>
          <h2 style={{ margin: '0 0 1.25rem', fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Settings size={22} color="#ef4444" /> Courier Partner API &amp; Warehouse Address
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Default Origin Warehouse Pincode
              </label>
              <input
                type="text"
                value={settings.defaultOriginPincode || ''}
                onChange={e => setSettings(s => ({ ...s, defaultOriginPincode: e.target.value }))}
                style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.8rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.9rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Warehouse / Shipper Name
              </label>
              <input
                type="text"
                value={settings.warehouseName || ''}
                onChange={e => setSettings(s => ({ ...s, warehouseName: e.target.value }))}
                style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.8rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.9rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Warehouse Pickup Address (Printed on Labels)
              </label>
              <textarea
                rows={2}
                value={settings.warehouseAddress || ''}
                onChange={e => setSettings(s => ({ ...s, warehouseAddress: e.target.value }))}
                style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.8rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.9rem' }}
              />
            </div>

            {/* Partner Credentials */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1.25rem' }}>
              <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700 }}>Direct API Credentials (Optional)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ padding: '0.85rem', background: 'var(--bg-primary)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#ef4444' }}>Delhivery B2C API Key</div>
                  <input
                    type="password"
                    placeholder="Enter Delhivery Token"
                    value={settings.activePartners?.DELHIVERY?.apiKey || ''}
                    onChange={e => setSettings(s => ({
                      ...s,
                      activePartners: { ...s.activePartners, DELHIVERY: { ...s.activePartners.DELHIVERY, apiKey: e.target.value } }
                    }))}
                    style={{ marginTop: '0.4rem', width: '100%', boxSizing: 'border-box', padding: '0.5rem', borderRadius: 6, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                  />
                </div>

                <div style={{ padding: '0.85rem', background: 'var(--bg-primary)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#f59e0b' }}>India Post Contract Customer ID</div>
                  <input
                    type="text"
                    placeholder="Enter Speed Post Customer ID"
                    value={settings.activePartners?.INDIAPOST?.customerId || ''}
                    onChange={e => setSettings(s => ({
                      ...s,
                      activePartners: { ...s.activePartners, INDIAPOST: { ...s.activePartners.INDIAPOST, customerId: e.target.value } }
                    }))}
                    style={{ marginTop: '0.4rem', width: '100%', boxSizing: 'border-box', padding: '0.5rem', borderRadius: 6, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                  />
                </div>
              </div>
            </div>

            <button
              onClick={async () => {
                try {
                  const res = await fetch('/api/delivery/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                    body: JSON.stringify(settings)
                  });
                  const data = await res.json();
                  if (data.success) {
                    toast.success('Delivery settings saved successfully!');
                  }
                } catch {
                  toast.error('Failed to save settings.');
                }
              }}
              style={{
                padding: '0.75rem', borderRadius: 8, background: '#ef4444',
                color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer', marginTop: '0.5rem'
              }}
            >
              Save Configuration
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL 1: LIVE TRACKING TIMELINE MODAL ───────────────────────────── */}
      {trackingShipment && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 16, width: 560, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.7)' }}>
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Navigation size={20} color="#38bdf8" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>AWB Tracking: {trackingShipment.awbNumber}</h3>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Courier: {trackingShipment.courierPartner} ({trackingShipment.serviceType})
                  </div>
                </div>
              </div>
              <button onClick={() => setTrackingShipment(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.5rem' }}>
              {/* Status Header Box */}
              <div style={{ padding: '1rem', borderRadius: 10, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Current Status</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: STATUS_CONFIG[trackingShipment.status]?.color || '#38bdf8', marginTop: '0.2rem' }}>
                    {STATUS_CONFIG[trackingShipment.status]?.label || trackingShipment.status}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Estimated Delivery</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, marginTop: '0.2rem' }}>
                    {fmtDate(trackingShipment.estDeliveryDate)}
                  </div>
                </div>
              </div>

              {/* Timeline Items */}
              <div style={{ position: 'relative', paddingLeft: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Vertical connecting line */}
                <div style={{ position: 'absolute', left: '0.55rem', top: '0.5rem', bottom: '0.5rem', width: 2, background: 'var(--border-subtle)' }} />

                {(trackingShipment.trackingEvents || []).map((ev, idx) => (
                  <div key={idx} style={{ position: 'relative' }}>
                    <div
                      style={{
                        position: 'absolute', left: '-1.75rem', top: '0.15rem',
                        width: 12, height: 12, borderRadius: '50%',
                        background: idx === (trackingShipment.trackingEvents.length - 1) ? '#10b981' : '#38bdf8',
                        border: '2px solid var(--bg-secondary)'
                      }}
                    />
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {ev.status} • <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>{ev.location}</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                      {ev.message}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                      {new Date(ev.timestamp).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: '1.75rem', display: 'flex', gap: '0.65rem' }}>
                <button
                  onClick={() => handleAdvanceStatus(trackingShipment)}
                  style={{
                    flex: 1, padding: '0.65rem', borderRadius: 8, background: '#38bdf8',
                    color: '#000', border: 'none', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem'
                  }}
                >
                  Simulate Next Checkpoint Scan
                </button>
                <button
                  onClick={() => handleSendWhatsApp(trackingShipment)}
                  style={{
                    padding: '0.65rem 1rem', borderRadius: 8, background: '#22c55e',
                    color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem',
                    display: 'flex', alignItems: 'center', gap: '0.4rem'
                  }}
                >
                  <Send size={15} /> WhatsApp Alert
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: 4×6 THERMAL SHIPPING LABEL PRINT MODAL ────────────────── */}
      {labelShipment && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', color: '#000', borderRadius: 12, width: 440, padding: '1.5rem', boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '2px solid #000', paddingBottom: '0.65rem' }}>
              <div>
                <span style={{ fontSize: '1.25rem', fontWeight: 900, letterSpacing: '0.05em' }}>
                  {labelShipment.courierPartner}
                </span>
                <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 700, background: '#000', color: '#fff', padding: '0.15rem 0.4rem', borderRadius: 4 }}>
                  {labelShipment.serviceType}
                </span>
              </div>
              <button onClick={() => setLabelShipment(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#000' }}>
                <X size={20} />
              </button>
            </div>

            {/* Barcode Simulation */}
            <div style={{ textAlign: 'center', margin: '1rem 0', padding: '0.75rem', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 8 }}>
              {/* CSS Code128 pattern simulation */}
              <div style={{ display: 'flex', justifyContent: 'center', height: 48, gap: 2, marginBottom: '0.35rem' }}>
                {[3,1,2,4,1,3,2,1,4,2,3,1,2,4,1,2,3,2,1,4,2,1,3,4,1,2,3,1].map((w, i) => (
                  <div key={i} style={{ width: w, background: '#000', height: '100%' }} />
                ))}
              </div>
              <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '1.1rem', letterSpacing: '0.12em' }}>
                {labelShipment.awbNumber}
              </div>
            </div>

            {/* Deliver To Box */}
            <div style={{ border: '2px solid #000', borderRadius: 6, padding: '0.75rem', marginBottom: '0.85rem' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase' }}>DELIVER TO:</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '0.15rem' }}>{labelShipment.partyName}</div>
              <div style={{ fontSize: '0.82rem', marginTop: '0.2rem', lineHeight: 1.4 }}>{labelShipment.deliveryAddress}</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 900, marginTop: '0.35rem' }}>
                PIN: {labelShipment.destinationPincode}
              </div>
              {labelShipment.partyPhone && (
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginTop: '0.15rem' }}>Phone: {labelShipment.partyPhone}</div>
              )}
            </div>

            {/* Shipper & Payment Row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '0.75rem', border: '1px solid #94a3b8', borderRadius: 6, padding: '0.65rem', marginBottom: '1rem', fontSize: '0.75rem' }}>
              <div>
                <div style={{ fontWeight: 800, textTransform: 'uppercase' }}>RETURN ADDRESS / SHIPPED BY:</div>
                <div style={{ fontWeight: 700, marginTop: '0.15rem' }}>{settings?.warehouseName || 'BusySync Shipper'}</div>
                <div>{settings?.warehouseAddress || 'Main Central Warehouse'}</div>
                <div>PIN: {labelShipment.originPincode}</div>
              </div>

              <div style={{ borderLeft: '1px solid #cbd5e1', paddingLeft: '0.65rem' }}>
                <div style={{ fontWeight: 800 }}>MODE: {labelShipment.paymentMode}</div>
                {labelShipment.paymentMode === 'COD' ? (
                  <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#dc2626', marginTop: '0.2rem' }}>
                    COD: ₹{labelShipment.codAmount}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#16a34a', marginTop: '0.2rem' }}>
                    PREPAID (PAID)
                  </div>
                )}
                <div style={{ marginTop: '0.25rem' }}>Wt: <strong>{labelShipment.weightKg} Kg</strong></div>
                <div>Bill #{labelShipment.vchNo || '—'}</div>
              </div>
            </div>

            {/* Print & Close Buttons */}
            <div style={{ display: 'flex', gap: '0.65rem' }}>
              <button
                onClick={() => window.print()}
                style={{
                  flex: 1, padding: '0.65rem', borderRadius: 6, background: '#000',
                  color: '#fff', border: 'none', fontWeight: 800, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem'
                }}
              >
                <Printer size={16} /> Print 4×6 Thermal Label
              </button>
              <button
                onClick={() => setLabelShipment(null)}
                style={{
                  padding: '0.65rem 1rem', borderRadius: 6, background: '#f1f5f9',
                  color: '#000', border: '1px solid #cbd5e1', fontWeight: 700, cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: DELETE ALL SHIPMENTS CONFIRMATION MODAL ──────────────── */}
      {showDeleteAllModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}>
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 16, width: 480, overflow: 'hidden', boxShadow: '0 24px 64px rgba(0,0,0,0.7)' }}>
            <div style={{ background: 'rgba(239,68,68,0.08)', padding: '1.25rem 1.5rem', borderBottom: '1px solid rgba(239,68,68,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <AlertTriangle size={20} color="#ef4444" />
                <span style={{ fontWeight: 800, color: '#ef4444', fontSize: '1.05rem' }}>
                  Delete All Shipments
                </span>
              </div>
              <button onClick={() => setShowDeleteAllModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                <strong style={{ color: '#ef4444', display: 'block', marginBottom: '0.35rem' }}>
                  ⚠ Warning: This action cannot be undone.
                </strong>
                This will permanently delete all {shipments.length} shipment records, AWB tracking logs, and generated delivery manifests.
              </div>

              {/* Deletion Scope Selector */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                  Select Scope:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <div
                    onClick={() => setDeleteScope('company')}
                    style={{
                      padding: '0.65rem 0.8rem', borderRadius: 8,
                      border: deleteScope === 'company' ? '2px solid #ef4444' : '1px solid var(--border-subtle)',
                      background: deleteScope === 'company' ? 'rgba(239,68,68,0.08)' : 'var(--bg-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>Active Company</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Clear only this company's parcels</div>
                  </div>

                  <div
                    onClick={() => setDeleteScope('all')}
                    style={{
                      padding: '0.65rem 0.8rem', borderRadius: 8,
                      border: deleteScope === 'all' ? '2px solid #ef4444' : '1px solid var(--border-subtle)',
                      background: deleteScope === 'all' ? 'rgba(239,68,68,0.08)' : 'var(--bg-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>All Shipments</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Wipe all across the system</div>
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Type <strong style={{ color: '#ef4444', fontFamily: 'monospace' }}>DELETE</strong> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={e => setDeleteConfirmText(e.target.value)}
                  placeholder="Type DELETE here…"
                  autoFocus
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.9rem',
                    background: 'var(--bg-primary)', border: `1px solid ${deleteConfirmText === 'DELETE' ? '#ef4444' : 'var(--border-subtle)'}`,
                    borderRadius: 8, color: 'var(--text-primary)', fontFamily: 'monospace', fontSize: '0.95rem'
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  onClick={() => setShowDeleteAllModal(false)}
                  style={{ padding: '0.6rem 1.1rem', background: 'transparent', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteAll}
                  disabled={deleteConfirmText !== 'DELETE' || deleteLoading}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.45rem',
                    padding: '0.6rem 1.3rem',
                    background: deleteConfirmText === 'DELETE' ? '#ef4444' : 'rgba(239,68,68,0.2)',
                    color: deleteConfirmText === 'DELETE' ? '#fff' : 'rgba(239,68,68,0.4)',
                    border: 'none', borderRadius: 8, fontWeight: 700, fontSize: '0.85rem',
                    cursor: deleteConfirmText === 'DELETE' ? 'pointer' : 'not-allowed'
                  }}
                >
                  <Trash2 size={14} /> {deleteLoading ? 'Deleting…' : 'Delete All Shipments'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

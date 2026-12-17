/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  Package, Truck, Search, Plus, RefreshCw, CheckCircle2, AlertTriangle,
  Printer, Share2, ExternalLink, ArrowRight, ShieldCheck, Clock,
  MapPin, Phone, User, Calendar, IndianRupee, Layers, Navigation,
  Send, Eye, X, Check, Copy, Settings, Scale, Zap, Info, Filter,
  Building2, Hash, FileText, ArrowUpRight, Trash2, Store, CheckCheck,
  ChevronRight
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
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
  DELHIVERY:  { name: 'Delhivery', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)', border: 'rgba(239, 68, 68, 0.25)' },
  INDIAPOST:  { name: 'India Post', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)', border: 'rgba(245, 158, 11, 0.25)' },
  BLUEDART:   { name: 'Blue Dart', color: '#0284c7', bg: 'rgba(2, 132, 199, 0.1)', border: 'rgba(2, 132, 199, 0.25)' },
  DTDC:       { name: 'DTDC', color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)', border: 'rgba(16, 185, 129, 0.25)' },
  SHADOWFAX:  { name: 'Shadowfax', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.1)', border: 'rgba(139, 92, 246, 0.25)' },
  SHIPROCKET: { name: 'Shiprocket', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.1)', border: 'rgba(236, 72, 153, 0.25)' }
};

const STATUS_CONFIG = {
  MANIFESTED:       { label: 'Manifested', badgeClass: 'badge-sky', color: '#0284c7' },
  PICKED_UP:        { label: 'Picked Up', badgeClass: 'badge-purple', color: '#7c3aed' },
  IN_TRANSIT:       { label: 'In Transit', badgeClass: 'badge-amber', color: '#d97706' },
  OUT_FOR_DELIVERY: { label: 'Out for Delivery', badgeClass: 'badge-orange', color: '#ea580c' },
  DELIVERED:        { label: 'Delivered', badgeClass: 'badge-success', color: '#059669' },
  RTO:              { label: 'Returned (RTO)', badgeClass: 'badge-danger', color: '#dc2626' }
};

export default function OnlineDelivery({ initialTab = 'shipments' }) {
  const { token, user } = useAuth();
  const location = useLocation();
  const queryTab = new URLSearchParams(location.search).get('tab');

  // Navigation Tabs: 'shipments', 'dispatch_wizard', 'local_dispatch', 'mini_store', 'rate_calc', 'settings'
  const [activeTab, setActiveTab] = useState(queryTab || initialTab || 'shipments');

  useEffect(() => {
    const t = new URLSearchParams(location.search).get('tab');
    if (t) setActiveTab(t);
  }, [location.search]);

  // Core Data
  const [stats, setStats] = useState(null);
  const [shipments, setShipments] = useState([]);
  const [readyVouchers, setReadyVouchers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Copy Feedback
  const [copiedAwb, setCopiedAwb] = useState(null);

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
    const pinMatch = (vch.address || '').match(/\b[1-9][0-9]{5}\b/);
    const destPin = pinMatch ? pinMatch[0] : '';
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
      } else {
        toast.error('Failed to update status.');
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

  // ── Copy AWB Helper ────────────────────────────────────────────────────────
  const handleCopyAwb = (awb) => {
    navigator.clipboard.writeText(awb);
    setCopiedAwb(awb);
    toast.success(`AWB ${awb} copied to clipboard!`);
    setTimeout(() => setCopiedAwb(null), 2000);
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
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '3.5rem' }}>
      
      {/* ── TOP HERO HEADER ─────────────────────────────────────────────────── */}
      <div className="delivery-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem' }}>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 'var(--radius-lg)',
            background: 'var(--badge-blue-bg)',
            color: 'var(--accent-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Truck size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <h1 className="page-title" style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800 }}>
                Online Delivery &amp; Courier Suite
              </h1>
              <span className="badge badge-sky" style={{ letterSpacing: '0.04em', fontWeight: 700 }}>
                MULTI-COURIER &amp; DISPATCH HUB
              </span>
            </div>
            <p className="page-subtitle" style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem' }}>
              Automated multi-carrier dispatch (Delhivery, India Post, Blue Dart, DTDC, Shadowfax) from BUSY bills with live AWB tracking &amp; customer WhatsApp alerts.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            onClick={() => setActiveTab('dispatch_wizard')}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}
          >
            <Plus size={16} /> New Dispatch
          </button>
          <button
            onClick={fetchAllData}
            disabled={loading}
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* ── KPI METRICS CARDS ───────────────────────────────────────────────── */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          
          <div className="stat-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div className="stat-label">Total Shipped</div>
                <div className="stat-value" style={{ color: 'var(--accent-info)' }}>{stats.totalShipments}</div>
                <div className="stat-delta">Parcels booked via portal</div>
              </div>
              <div className="stat-icon blue">
                <Package size={20} />
              </div>
            </div>
          </div>

          <div className="stat-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div className="stat-label">In Transit / Out</div>
                <div className="stat-value" style={{ color: 'var(--accent-warning)' }}>
                  {stats.inTransit + stats.outForDelivery}
                </div>
                <div className="stat-delta">Currently on vehicle route</div>
              </div>
              <div className="stat-icon amber">
                <Truck size={20} />
              </div>
            </div>
          </div>

          <div className="stat-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div className="stat-label">Delivered</div>
                <div className="stat-value" style={{ color: 'var(--accent-success)' }}>{stats.delivered}</div>
                <div className="stat-delta" style={{ color: 'var(--accent-success)', fontWeight: 600 }}>
                  {stats.deliverySuccessRate}% Success Rate
                </div>
              </div>
              <div className="stat-icon green">
                <CheckCircle2 size={20} />
              </div>
            </div>
          </div>

          <div className="stat-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div className="stat-label">Pending COD Remittance</div>
                <div className="stat-value" style={{ color: 'var(--badge-amber-text)' }}>
                  {fmtCurr(stats.codPending)}
                </div>
                <div className="stat-delta">From courier collections</div>
              </div>
              <div className="stat-icon purple">
                <IndianRupee size={20} />
              </div>
            </div>
          </div>

          <div className="stat-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div className="stat-label">Total Freight Spend</div>
                <div className="stat-value" style={{ color: 'var(--text-primary)' }}>
                  {fmtCurr(stats.totalShippingSpend)}
                </div>
                <div className="stat-delta">Net shipping charges</div>
              </div>
              <div className="stat-icon sky">
                <Scale size={20} />
              </div>
            </div>
          </div>

        </div>
      )}

      {/* ── UNIFIED NAVIGATION TABS ─────────────────────────────────────────── */}
      <div className="delivery-nav-bar">
        {[
          { id: 'shipments', label: 'All Couriers & Tracking', icon: <Package size={16} />, badge: shipments.length },
          { id: 'dispatch_wizard', label: '1-Click Courier Dispatch', icon: <Zap size={16} /> },
          { id: 'local_dispatch', label: 'Delivery Boys & Dispatch', icon: <Truck size={16} /> },
          { id: 'mini_store', label: 'WhatsApp Mini-Store', icon: <Store size={16} /> },
          { id: 'rate_calc', label: 'Rate & Freight Calculator', icon: <Scale size={16} /> },
          { id: 'settings', label: 'Courier API & Warehouse Config', icon: <Settings size={16} /> }
        ].map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`delivery-nav-pill ${isActive ? 'active' : ''}`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span style={{
                  fontSize: '0.72rem',
                  padding: '0.1rem 0.45rem',
                  borderRadius: 9999,
                  background: isActive ? 'rgba(255,255,255,0.25)' : 'var(--glass-bg-active)',
                  color: isActive ? '#fff' : 'var(--text-secondary)',
                  fontWeight: 700
                }}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: ALL COURIERS & SHIPMENTS TRACKING ─────────────────────────── */}
      {activeTab === 'shipments' && (
        <div>
          {/* Controls Bar & Selection Toolbar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              {/* Search */}
              <div style={{ position: 'relative', width: 320 }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search AWB, Customer, Bill No..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="form-input"
                  style={{ paddingLeft: '2.3rem', fontSize: '0.85rem' }}
                />
              </div>

              {/* Select All Checkbox */}
              {filteredShipments.length > 0 && (
                <label style={{
                  display: 'flex', alignItems: 'center', gap: '0.5rem',
                  fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)',
                  cursor: 'pointer', padding: '0.5rem 0.85rem',
                  background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)', userSelect: 'none'
                }}>
                  <input
                    type="checkbox"
                    checked={filteredShipments.length > 0 && selectedShipmentIds.size === filteredShipments.length}
                    onChange={handleToggleSelectAll}
                    style={{ accentColor: 'var(--accent-primary)', width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <span>Select All ({filteredShipments.length})</span>
                </label>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              {/* Status Pills */}
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {['ALL', 'MANIFESTED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RTO'].map(st => {
                  const isCur = statusFilter === st;
                  return (
                    <button
                      key={st}
                      onClick={() => setStatusFilter(st)}
                      className={`btn btn-sm ${isCur ? 'btn-primary' : 'btn-ghost'}`}
                      style={{ fontSize: '0.75rem', borderRadius: 20 }}
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  );
                })}
              </div>

              {/* Delete All Shipments Button */}
              {shipments.length > 0 && (
                <button
                  onClick={() => setShowDeleteAllModal(true)}
                  title="Wipe and clear all shipment records"
                  className="btn btn-sm btn-ghost"
                  style={{ color: 'var(--accent-danger)', borderColor: 'rgba(239, 68, 68, 0.3)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Trash2 size={14} /> Clear All
                </button>
              )}
            </div>
          </div>

          {/* Floating / Sticky Selected Actions Banner */}
          {selectedShipmentIds.size > 0 && (
            <div className="delivery-selection-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <CheckCircle2 size={18} color="var(--accent-primary)" />
                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                  <strong>{selectedShipmentIds.size}</strong> of {filteredShipments.length} Shipments Selected
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <button
                  onClick={handleDeleteSelected}
                  disabled={deleteLoading}
                  className="btn btn-sm btn-danger"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Trash2 size={14} /> {deleteLoading ? 'Deleting…' : `Delete (${selectedShipmentIds.size})`}
                </button>
                <button
                  onClick={() => setSelectedShipmentIds(new Set())}
                  className="btn btn-sm btn-secondary"
                >
                  Clear Selection
                </button>
              </div>
            </div>
          )}

          {/* Shipments List */}
          {filteredShipments.length === 0 ? (
            <div className="content-card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', borderStyle: 'dashed' }}>
              <Package size={44} color="var(--text-tertiary)" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text-primary)' }}>No shipments found</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.25rem', marginBottom: '1.25rem' }}>
                Dispatch your first parcel from existing BUSY bills or punch a custom manual consignment.
              </div>
              <button
                onClick={() => setActiveTab('dispatch_wizard')}
                className="btn btn-primary"
              >
                Book Dispatch Now
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {filteredShipments.map(s => {
                const courierTheme = COURIER_THEMES[s.courierPartner] || COURIER_THEMES.DELHIVERY;
                const statusMeta = STATUS_CONFIG[s.status] || STATUS_CONFIG.MANIFESTED;
                const isSelected = selectedShipmentIds.has(s.id);

                return (
                  <div
                    key={s.id}
                    className="delivery-shipment-card"
                    style={{ borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)' }}
                  >
                    {/* Left: Checkbox + Courier Badge + AWB + Party */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: 320, flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelectOne(s.id)}
                        style={{ accentColor: 'var(--accent-primary)', width: 18, height: 18, cursor: 'pointer' }}
                      />

                      {/* Courier Partner Pill */}
                      <div
                        className="delivery-courier-pill"
                        style={{
                          background: courierTheme.bg,
                          border: `1px solid ${courierTheme.border}`
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: '0.85rem', color: courierTheme.color }}>
                          {courierTheme.name}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                          {s.serviceType}
                        </div>
                      </div>

                      {/* AWB & Recipient Info */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: '1.05rem', fontFamily: 'monospace', letterSpacing: '0.04em', color: 'var(--text-primary)' }}>
                            {s.awbNumber}
                          </span>
                          
                          <button
                            onClick={() => handleCopyAwb(s.awbNumber)}
                            title="Copy AWB Number"
                            className="btn btn-ghost btn-icon btn-sm"
                            style={{ width: 24, height: 24, padding: 0 }}
                          >
                            {copiedAwb === s.awbNumber ? <CheckCheck size={14} color="var(--accent-success)" /> : <Copy size={13} />}
                          </button>

                          <span className={`badge ${statusMeta.badgeClass}`} style={{ fontSize: '0.72rem' }}>
                            {statusMeta.label}
                          </span>

                          {s.busySynced ? (
                            <span className="badge badge-success" style={{ fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              <CheckCircle2 size={12} /> BUSY Synced
                            </span>
                          ) : null}
                        </div>

                        <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.3rem' }}>
                          {s.partyName}
                          {s.partyPhone && (
                            <a
                              href={`tel:${s.partyPhone}`}
                              style={{ fontWeight: 400, color: 'var(--accent-primary)', fontSize: '0.82rem', marginLeft: '0.45rem', textDecoration: 'none' }}
                            >
                              ({s.partyPhone})
                            </a>
                          )}
                        </div>

                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <MapPin size={13} color="var(--text-tertiary)" />
                          <span><strong>{s.destinationPincode}</strong> • {s.deliveryAddress.substring(0, 52)}…</span>
                        </div>
                      </div>
                    </div>

                    {/* Middle: Weight, Payment & Pricing */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.75rem' }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Weight / Mode</div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', marginTop: '0.15rem' }}>
                          {s.weightKg} Kg • <span className={`badge ${s.paymentMode === 'COD' ? 'badge-amber' : 'badge-success'}`}>{s.paymentMode}</span>
                        </div>
                        {s.paymentMode === 'COD' && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--badge-amber-text)', fontWeight: 700, marginTop: '0.15rem' }}>
                            Collect: {fmtCurr(s.codAmount)}
                          </div>
                        )}
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Freight Cost</div>
                        <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                          {fmtCurr(s.shippingCost)}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Bill #{s.vchNo || '—'}</div>
                      </div>
                    </div>

                    {/* Right Action Buttons */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => setTrackingShipment(s)}
                        title="Live Tracking Details"
                        className="btn btn-sm btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <Eye size={13} color="var(--accent-info)" /> Track
                      </button>

                      <button
                        onClick={() => setLabelShipment(s)}
                        title="Print 4x6 Thermal Label"
                        className="btn btn-sm btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <Printer size={13} /> Label
                      </button>

                      <button
                        onClick={() => handleSendWhatsApp(s)}
                        title="Send WhatsApp Dispatch Notice"
                        className="btn btn-sm btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--accent-success)' }}
                      >
                        <Send size={13} /> WhatsApp
                      </button>

                      {!s.busySynced && (
                        <button
                          onClick={() => handleSyncToBusy(s)}
                          title="Sync AWB to BUSY Voucher"
                          className="btn btn-sm btn-secondary"
                          style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--badge-purple-text)' }}
                        >
                          <Zap size={13} /> Sync BUSY
                        </button>
                      )}

                      <button
                        onClick={() => handleAdvanceStatus(s)}
                        title="Simulate Next Hub Checkpoint Scan"
                        className="btn btn-sm btn-ghost"
                        style={{ fontSize: '0.75rem' }}
                      >
                        Next Hub →
                      </button>

                      <button
                        onClick={() => handleDeleteSingle(s)}
                        title="Delete this shipment"
                        className="btn btn-sm btn-ghost btn-icon"
                        style={{ color: 'var(--accent-danger)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: 1-CLICK COURIER DISPATCH WIZARD ──────────────────────────── */}
      {activeTab === 'dispatch_wizard' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(340px, 1fr) minmax(440px, 1.35fr)', gap: '1.5rem', alignItems: 'start' }}>
          
          {/* Left Column: Pending BUSY Invoices & Manual Consignment Switch */}
          <div className="content-card" style={{ padding: '1.25rem' }}>
            {/* Segmented Switch */}
            <div style={{ display: 'flex', gap: '0.4rem', padding: '0.3rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', marginBottom: '1.25rem', border: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setDispatchMode('busy_bill')}
                className={`btn btn-sm ${dispatchMode === 'busy_bill' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ flex: 1, fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
              >
                <FileText size={14} /> BUSY Sales Invoices
              </button>
              <button
                type="button"
                onClick={handleResetToManual}
                className={`btn btn-sm ${dispatchMode === 'manual' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ flex: 1, fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
              >
                <Plus size={14} /> Custom Consignment
              </button>
            </div>

            {dispatchMode === 'busy_bill' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Select BUSY Invoice</h3>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Click invoice to auto-fill consignee &amp; weight</div>
                  </div>
                  <span className="badge badge-sky" style={{ fontWeight: 700 }}>
                    {readyVouchers.length} READY
                  </span>
                </div>

                {/* Search Bar */}
                <div style={{ marginBottom: '0.75rem', position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    type="text"
                    placeholder="Search Bill #, Party Name, Phone..."
                    value={invoiceSearch}
                    onChange={e => {
                      setInvoiceSearch(e.target.value);
                      handleSearchVouchers(e.target.value);
                    }}
                    className="form-input"
                    style={{ paddingLeft: '2rem', paddingRight: '2rem', fontSize: '0.82rem' }}
                  />
                  {invoiceSearch && (
                    <button
                      onClick={() => {
                        setInvoiceSearch('');
                        handleSearchVouchers('');
                      }}
                      style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 0 }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Quick Exact Bill Lookup */}
                <form onSubmit={handleLookupBill} style={{ display: 'flex', gap: '0.4rem', marginBottom: '1rem' }}>
                  <input
                    type="text"
                    placeholder="Quick Lookup Bill # (e.g. 4467)"
                    value={quickLookupNo}
                    onChange={e => setQuickLookupNo(e.target.value)}
                    className="form-input"
                    style={{ flex: 1, fontSize: '0.8rem' }}
                  />
                  <button
                    type="submit"
                    disabled={searchingVouchers}
                    className="btn btn-secondary btn-sm"
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    {searchingVouchers ? '…' : 'Lookup'}
                  </button>
                </form>

                {/* Voucher Cards List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: 460, overflowY: 'auto' }}>
                  {readyVouchers.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem 1rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-subtle)', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                      <div style={{ marginBottom: '0.75rem' }}>No bills found matching query.</div>
                      <button
                        onClick={() => {
                          setInvoiceSearch('');
                          handleSearchVouchers('');
                        }}
                        className="btn btn-sm btn-secondary"
                        style={{ marginRight: '0.5rem' }}
                      >
                        Clear Filter
                      </button>
                      <button
                        onClick={handleResetToManual}
                        className="btn btn-sm btn-primary"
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
                            padding: '0.85rem 1rem',
                            borderRadius: 'var(--radius-md)',
                            background: isSelected ? 'var(--badge-blue-bg)' : 'var(--bg-primary)',
                            border: `1px solid ${isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                            cursor: 'pointer',
                            transition: 'all var(--transition-fast)'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                              Bill #{v.vchNo || v.id}
                            </span>
                            <span style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--accent-success)' }}>
                              {fmtCurr(v.totalAmt)}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
                            {v.partyName || 'Customer'}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem', display: 'flex', justifyContent: 'space-between' }}>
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
              <div style={{ padding: '1.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                <Package size={36} color="var(--accent-primary)" style={{ margin: '0 auto 0.65rem', display: 'block' }} />
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Custom Consignment Mode</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.4rem', lineHeight: 1.5 }}>
                  Enter any custom Bill #, Party Name, Phone, and Delivery Address directly in the form on the right.
                </div>
                <button
                  onClick={() => setDispatchMode('busy_bill')}
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: '1.25rem' }}
                >
                  ← Back to BUSY Invoices
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Dispatch Config & Live Courier Rate Matrix */}
          <div className="content-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Package size={20} color="var(--accent-primary)" /> Package &amp; Shipping Details
              </h3>
              {dispatchForm.vchNo && (
                <span className="badge badge-sky" style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <FileText size={13} /> Bill #{dispatchForm.vchNo}
                </span>
              )}
            </div>

            {/* Bill Reference Row */}
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">
                Invoice / Bill Reference No
              </label>
              <input
                type="text"
                value={dispatchForm.vchNo}
                onChange={e => setDispatchForm(f => ({ ...f, vchNo: e.target.value }))}
                placeholder="e.g. 26-27/POS04467 or Custom Bill #"
                className="form-input"
                style={{ fontWeight: 700 }}
              />
            </div>

            {/* Consignee Details */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Customer / Party Name *</label>
                <input
                  type="text"
                  value={dispatchForm.partyName}
                  onChange={e => setDispatchForm(f => ({ ...f, partyName: e.target.value }))}
                  placeholder="e.g. Ramesh Patel"
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Customer Phone (WhatsApp)</label>
                <input
                  type="text"
                  value={dispatchForm.partyPhone}
                  onChange={e => setDispatchForm(f => ({ ...f, partyPhone: e.target.value }))}
                  placeholder="e.g. 9876543210"
                  className="form-input"
                />
              </div>
            </div>

            {/* Address */}
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Delivery Address *</label>
              <textarea
                rows={2}
                value={dispatchForm.deliveryAddress}
                onChange={e => setDispatchForm(f => ({ ...f, deliveryAddress: e.target.value }))}
                placeholder="Full delivery street address with landmark..."
                className="form-input"
                style={{ resize: 'vertical' }}
              />
            </div>

            {/* Pincodes & Dimensions */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Destination PIN *</label>
                <input
                  type="text"
                  maxLength={6}
                  value={dispatchForm.destinationPincode}
                  onChange={e => setDispatchForm(f => ({ ...f, destinationPincode: e.target.value }))}
                  placeholder="e.g. 400001"
                  className="form-input"
                  style={{ fontWeight: 700 }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Weight (Kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={dispatchForm.weightKg}
                  onChange={e => setDispatchForm(f => ({ ...f, weightKg: parseFloat(e.target.value) || 1.0 }))}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Payment Mode</label>
                <select
                  value={dispatchForm.paymentMode}
                  onChange={e => setDispatchForm(f => ({ ...f, paymentMode: e.target.value }))}
                  className="form-select"
                >
                  <option value="PREPAID">Prepaid (Paid)</option>
                  <option value="COD">Cash on Delivery (COD)</option>
                </select>
              </div>
            </div>

            {/* COD Callout */}
            {dispatchForm.paymentMode === 'COD' && (
              <div style={{ marginBottom: '1.25rem', padding: '1rem', background: 'var(--badge-amber-bg)', borderRadius: 'var(--radius-md)', border: '1px solid var(--badge-amber-text)' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--badge-amber-text)', marginBottom: '0.35rem' }}>
                  Amount to Collect from Customer (₹)
                </label>
                <input
                  type="number"
                  value={dispatchForm.codAmount}
                  onChange={e => setDispatchForm(f => ({ ...f, codAmount: parseFloat(e.target.value) || 0 }))}
                  placeholder="Enter COD Amount"
                  className="form-input"
                  style={{ fontWeight: 800, fontSize: '1rem' }}
                />
              </div>
            )}

            {/* Courier Rate Comparison Matrix */}
            <div style={{ marginTop: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)', letterSpacing: '0.04em' }}>
                  Choose Courier Partner ({availableQuotes.length} Available)
                </span>
                {calculatingQuotes && <span style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: 600 }}>Fetching live rates…</span>}
              </div>

              {availableQuotes.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Enter a 6-digit destination pincode to compare live rates from Delhivery, India Post, Blue Dart &amp; DTDC.
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', maxHeight: 280, overflowY: 'auto', marginBottom: '1.5rem' }}>
                  {availableQuotes.map((q, idx) => {
                    const isSelected = dispatchForm.selectedQuote?.partnerName === q.partnerName;
                    const courierTheme = COURIER_THEMES[q.partnerId] || COURIER_THEMES.DELHIVERY;

                    return (
                      <div
                        key={idx}
                        onClick={() => setDispatchForm(f => ({ ...f, selectedQuote: q }))}
                        className={`delivery-quote-card ${isSelected ? 'selected' : ''}`}
                        style={{
                          background: isSelected ? courierTheme.bg : 'var(--bg-primary)',
                          border: isSelected ? `2px solid ${courierTheme.color}` : '1px solid var(--border-subtle)'
                        }}
                      >
                        {q.tag && (
                          <span style={{
                            position: 'absolute', top: 8, right: 8,
                            fontSize: '0.62rem', fontWeight: 700, padding: '0.15rem 0.45rem',
                            borderRadius: 4, background: courierTheme.color, color: '#fff'
                          }}>
                            {q.tag}
                          </span>
                        )}

                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.92rem', color: courierTheme.color }}>
                            {q.partnerName}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            Est: {q.estDays}
                          </div>
                        </div>

                        <div style={{ fontSize: '1.25rem', fontWeight: 900, marginTop: '0.65rem', color: 'var(--text-primary)' }}>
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
              className="btn btn-primary"
              style={{
                width: '100%', padding: '0.9rem', fontSize: '0.95rem', fontWeight: 800,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem'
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

      {/* ── TAB 3: LOCAL IN-HOUSE DELIVERY BOYS & DISPATCH ────────────────── */}
      {activeTab === 'local_dispatch' && (
        <LocalDeliveryManager
          readyVouchers={readyVouchers}
          onRefreshVouchers={fetchAllData}
        />
      )}

      {/* ── TAB 4: WHATSAPP MINI-STORE & DIGITAL CATALOG ──────────────────── */}
      {activeTab === 'mini_store' && (
        <StoreManagementHub />
      )}

      {/* ── TAB 5: STANDALONE RATE & FREIGHT CALCULATOR ─────────────────────── */}
      {activeTab === 'rate_calc' && (
        <div className="content-card" style={{ maxWidth: 850, margin: '0 auto', padding: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.75rem' }}>
            <div style={{ width: 44, height: 44, borderRadius: 'var(--radius-lg)', background: 'var(--badge-amber-bg)', color: 'var(--accent-warning)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Scale size={24} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>Courier Freight Rate &amp; Serviceability Calculator</h2>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Instant rate quotes comparing Delhivery, India Post, Blue Dart, DTDC &amp; Shadowfax</div>
            </div>
          </div>

          <form onSubmit={handleRunRateCalculator}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
              <div className="form-group">
                <label className="form-label">Origin Warehouse PIN</label>
                <input
                  type="text"
                  maxLength={6}
                  value={calcForm.originPincode}
                  onChange={e => setCalcForm(f => ({ ...f, originPincode: e.target.value }))}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Destination PIN *</label>
                <input
                  type="text"
                  maxLength={6}
                  value={calcForm.destinationPincode}
                  onChange={e => setCalcForm(f => ({ ...f, destinationPincode: e.target.value }))}
                  placeholder="e.g. 110001"
                  className="form-input"
                  style={{ fontWeight: 700 }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
              <div className="form-group">
                <label className="form-label">Weight (Kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={calcForm.weightKg}
                  onChange={e => setCalcForm(f => ({ ...f, weightKg: parseFloat(e.target.value) || 1.0 }))}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">L (cm)</label>
                <input
                  type="number"
                  value={calcForm.lengthCm}
                  onChange={e => setCalcForm(f => ({ ...f, lengthCm: parseFloat(e.target.value) || 15 }))}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">W (cm)</label>
                <input
                  type="number"
                  value={calcForm.widthCm}
                  onChange={e => setCalcForm(f => ({ ...f, widthCm: parseFloat(e.target.value) || 10 }))}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">H (cm)</label>
                <input
                  type="number"
                  value={calcForm.heightCm}
                  onChange={e => setCalcForm(f => ({ ...f, heightCm: parseFloat(e.target.value) || 10 }))}
                  className="form-input"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={calcLoading}
              className="btn btn-primary"
              style={{ width: '100%', padding: '0.85rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
            >
              {calcLoading ? <RefreshCw size={16} className="spin" /> : <Search size={16} />}
              Calculate &amp; Compare Courier Rates
            </button>
          </form>

          {/* Results Grid */}
          {calcQuotes && (
            <div style={{ marginTop: '2rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Delivery Zone: <span className="badge badge-sky">{calcQuotes.zoneInfo?.name}</span>
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Chargeable Weight: <strong>{calcQuotes.chargeableWeightKg} Kg</strong>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                {calcQuotes.quotes?.map((q, i) => {
                  const courierTheme = COURIER_THEMES[q.partnerId] || COURIER_THEMES.DELHIVERY;
                  return (
                    <div
                      key={i}
                      className="content-card"
                      style={{
                        padding: '1.15rem',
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

                      <div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--text-primary)', margin: '0.75rem 0 0.35rem' }}>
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

      {/* ── TAB 6: COURIER API & WAREHOUSE CONFIG ───────────────────────────── */}
      {activeTab === 'settings' && settings && (
        <div className="content-card" style={{ maxWidth: 800, margin: '0 auto', padding: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.75rem' }}>
            <div style={{ width: 44, height: 44, borderRadius: 'var(--radius-lg)', background: 'var(--badge-purple-bg)', color: 'var(--badge-purple-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Settings size={24} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>Courier Partner API &amp; Warehouse Address</h2>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Configure pickup origin pincode and courier integration keys</div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="form-group">
              <label className="form-label">Default Origin Warehouse PIN</label>
              <input
                type="text"
                value={settings.defaultOriginPincode || ''}
                onChange={e => setSettings(s => ({ ...s, defaultOriginPincode: e.target.value }))}
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Warehouse / Shipper Name</label>
              <input
                type="text"
                value={settings.warehouseName || ''}
                onChange={e => setSettings(s => ({ ...s, warehouseName: e.target.value }))}
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Warehouse Pickup Address (Printed on Labels)</label>
              <textarea
                rows={2}
                value={settings.warehouseAddress || ''}
                onChange={e => setSettings(s => ({ ...s, warehouseAddress: e.target.value }))}
                className="form-input"
              />
            </div>

            {/* Direct Partner Credentials */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1.25rem' }}>
              <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700 }}>Direct API Credentials (Optional)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ padding: '1rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#ef4444' }}>Delhivery B2C API Key</div>
                  <input
                    type="password"
                    placeholder="Enter Delhivery Token"
                    value={settings.activePartners?.DELHIVERY?.apiKey || ''}
                    onChange={e => setSettings(s => ({
                      ...s,
                      activePartners: { ...s.activePartners, DELHIVERY: { ...s.activePartners.DELHIVERY, apiKey: e.target.value } }
                    }))}
                    className="form-input"
                    style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}
                  />
                </div>

                <div style={{ padding: '1rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#f59e0b' }}>India Post Contract Customer ID</div>
                  <input
                    type="text"
                    placeholder="Enter Speed Post Customer ID"
                    value={settings.activePartners?.INDIAPOST?.customerId || ''}
                    onChange={e => setSettings(s => ({
                      ...s,
                      activePartners: { ...s.activePartners, INDIAPOST: { ...s.activePartners.INDIAPOST, customerId: e.target.value } }
                    }))}
                    className="form-input"
                    style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}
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
              className="btn btn-primary"
              style={{ marginTop: '0.75rem', padding: '0.85rem', fontWeight: 700 }}
            >
              Save Configuration
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL 1: LIVE TRACKING TIMELINE MODAL ───────────────────────────── */}
      {trackingShipment && (
        <div className="delivery-modal-overlay">
          <div className="delivery-modal-card" style={{ width: 560 }}>
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Navigation size={22} color="var(--accent-info)" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>AWB Tracking: {trackingShipment.awbNumber}</h3>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Courier: {trackingShipment.courierPartner} ({trackingShipment.serviceType})
                  </div>
                </div>
              </div>
              <button
                onClick={() => setTrackingShipment(null)}
                className="btn btn-ghost btn-icon btn-sm"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.5rem' }}>
              {/* Status Header Box */}
              <div style={{ padding: '1rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Current Status</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 900, color: STATUS_CONFIG[trackingShipment.status]?.color || 'var(--accent-info)', marginTop: '0.2rem' }}>
                    {STATUS_CONFIG[trackingShipment.status]?.label || trackingShipment.status}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Estimated Delivery</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, marginTop: '0.2rem' }}>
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
                        position: 'absolute', left: '-1.75rem', top: '0.2rem',
                        width: 12, height: 12, borderRadius: '50%',
                        background: idx === (trackingShipment.trackingEvents.length - 1) ? 'var(--accent-success)' : 'var(--accent-info)',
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

              <div style={{ marginTop: '1.75rem', display: 'flex', gap: '0.75rem' }}>
                <button
                  onClick={() => handleAdvanceStatus(trackingShipment)}
                  className="btn btn-secondary"
                  style={{ flex: 1, fontWeight: 700 }}
                >
                  Simulate Next Checkpoint Scan
                </button>
                <button
                  onClick={() => handleSendWhatsApp(trackingShipment)}
                  className="btn btn-success"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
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
        <div className="delivery-modal-overlay">
          <div style={{ background: '#fff', color: '#000', borderRadius: 'var(--radius-lg)', width: 440, padding: '1.5rem', boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '2px solid #000', paddingBottom: '0.65rem' }}>
              <div>
                <span style={{ fontSize: '1.25rem', fontWeight: 900, letterSpacing: '0.05em' }}>
                  {labelShipment.courierPartner}
                </span>
                <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 700, background: '#000', color: '#fff', padding: '0.15rem 0.4rem', borderRadius: 4 }}>
                  {labelShipment.serviceType}
                </span>
              </div>
              <button
                onClick={() => setLabelShipment(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#000' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Barcode Simulation */}
            <div style={{ textAlign: 'center', margin: '1rem 0', padding: '0.75rem', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 8 }}>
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
        <div className="delivery-modal-overlay">
          <div className="delivery-modal-card" style={{ width: 480 }}>
            <div style={{ background: 'var(--badge-red-bg)', padding: '1.25rem 1.5rem', borderBottom: '1px solid rgba(239,68,68,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <AlertTriangle size={20} color="var(--accent-danger)" />
                <span style={{ fontWeight: 800, color: 'var(--accent-danger)', fontSize: '1.05rem' }}>
                  Delete All Shipments
                </span>
              </div>
              <button
                onClick={() => setShowDeleteAllModal(false)}
                className="btn btn-ghost btn-icon btn-sm"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ background: 'var(--badge-red-bg)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 'var(--radius-md)', padding: '1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                <strong style={{ color: 'var(--accent-danger)', display: 'block', marginBottom: '0.35rem' }}>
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
                      padding: '0.75rem 0.85rem', borderRadius: 'var(--radius-md)',
                      border: deleteScope === 'company' ? '2px solid var(--accent-danger)' : '1px solid var(--border-subtle)',
                      background: deleteScope === 'company' ? 'var(--badge-red-bg)' : 'var(--bg-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>Active Company</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Clear only this company's parcels</div>
                  </div>

                  <div
                    onClick={() => setDeleteScope('all')}
                    style={{
                      padding: '0.75rem 0.85rem', borderRadius: 'var(--radius-md)',
                      border: deleteScope === 'all' ? '2px solid var(--accent-danger)' : '1px solid var(--border-subtle)',
                      background: deleteScope === 'all' ? 'var(--badge-red-bg)' : 'var(--bg-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>All Shipments</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Wipe all across the system</div>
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
                  onClick={() => setShowDeleteAllModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteAll}
                  disabled={deleteConfirmText !== 'DELETE' || deleteLoading}
                  className="btn btn-danger"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}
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

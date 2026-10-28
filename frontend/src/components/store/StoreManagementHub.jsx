/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import QRCode from 'react-qr-code';
import toast from 'react-hot-toast';
import {
  Store, ShoppingBag, QrCode, Printer, Share2, Copy, ExternalLink,
  RefreshCw, CheckCircle2, Clock, Truck, User, Phone, MapPin,
  IndianRupee, Tag, Settings, Send, Check, AlertCircle, Plus,
  ChevronRight, ArrowUpRight, Search, Filter, ShieldCheck, Sparkles,
  Smartphone, Eye
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const fmtCurr = (v) => {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
};

const fmtDate = (d) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return String(d);
  }
};

const STATUS_COLORS = {
  PENDING:    { label: 'Pending Approval', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.3)' },
  ACCEPTED:   { label: 'Accepted', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)', border: 'rgba(56, 189, 248, 0.3)' },
  PACKED:     { label: 'Packed & Ready', color: '#818cf8', bg: 'rgba(129, 140, 248, 0.12)', border: 'rgba(129, 140, 248, 0.3)' },
  DISPATCHED: { label: 'Out for Delivery', color: '#f97316', bg: 'rgba(249, 115, 22, 0.12)', border: 'rgba(249, 115, 22, 0.3)' },
  DELIVERED:  { label: 'Delivered', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.3)' },
  CANCELLED:  { label: 'Cancelled', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.3)' }
};
const STATUS_CONFIG = STATUS_COLORS;

export default function StoreManagementHub() {
  const { token, user } = useAuth();
  const companyCode = user?.companyCode || 'COMP0001';

  // Navigation tabs: 'standee_share', 'orders', 'settings'
  const [activeTab, setActiveTab] = useState('standee_share');

  // State
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState(null);
  const [orders, setOrders] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Assign driver modal state
  const [assignModalOrder, setAssignModalOrder] = useState(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');

  // Standee print ref
  const standeePrintRef = useRef(null);

  // Broadcast test phone
  const [broadcastTestPhone, setBroadcastTestPhone] = useState('');
  const [newAreaInput, setNewAreaInput] = useState('');

  // Store live URL
  const storeUrl = useMemo(() => {
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/store/${companyCode}`;
    }
    return `http://localhost:5173/store/${companyCode}`;
  }, [companyCode]);

  // Fetch settings & drivers & orders
  const loadStoreData = async () => {
    setLoading(true);
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      // 1. Settings
      const setRes = await fetch(`/api/store/settings?companyCode=${companyCode}`, { headers });
      const setData = await setRes.json();
      if (setData.success) setSettings(setData.settings);

      // 2. Orders
      const ordRes = await fetch(`/api/store/orders?companyCode=${companyCode}`, { headers });
      const ordData = await ordRes.json();
      if (ordData.success) setOrders(ordData.orders || []);

      // 3. Delivery Drivers (for assigning orders)
      const drvRes = await fetch('/api/delivery/drivers', { headers });
      const drvData = await drvRes.json();
      if (drvData.success) setDrivers(drvData.drivers || []);
    } catch (err) {
      console.error('Error loading store data:', err);
      toast.error('Failed to refresh mini-store data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStoreData();
  }, [companyCode]);

  // Copy Store Link
  const copyStoreLink = () => {
    navigator.clipboard.writeText(storeUrl);
    toast.success('Live Store Link copied to clipboard!', { icon: '📋' });
  };

  // Broadcast Message Text
  const broadcastText = useMemo(() => {
    const name = settings?.storeName || 'Shubham Krushi Kendra';
    return `Namaste! 🙏\nAb aap *${name}* se sabhi zaroori samaan ghar baithe aasani se mangwa sakte hain.\n\n👇 *Hamara Digital Catalog dekhein aur 1-Click me Order karein:*\n${storeUrl}\n\n✓ Tez Home Delivery\n✓ Live Stock & Best Rates\n✓ WhatsApp Par Live Tracking`;
  }, [settings?.storeName, storeUrl]);

  const copyBroadcastText = () => {
    navigator.clipboard.writeText(broadcastText);
    toast.success('WhatsApp broadcast text copied!', { icon: '💬' });
  };

  const sendTestBroadcast = () => {
    const clean = broadcastTestPhone.replace(/[^0-9]/g, '');
    if (clean.length < 10) {
      toast.error('Enter a valid 10-digit customer mobile number');
      return;
    }
    const target = clean.length === 10 ? `91${clean}` : clean;
    const url = `https://wa.me/${target}?text=${encodeURIComponent(broadcastText)}`;
    window.open(url, '_blank');
  };

  // Print Countertop Standee
  const handlePrintStandee = () => {
    window.print();
  };

  // Order status update
  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      const res = await fetch(`/api/store/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ status: newStatus, sendWhatsApp: true })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Order marked as ${newStatus}`);
        setOrders(prev => prev.map(o => o.orderId === orderId ? data.order : o));
      } else {
        toast.error(data.error || 'Failed to update order status');
      }
    } catch (err) {
      console.error('Update status error:', err);
      toast.error('Failed to update status');
    }
  };

  // Assign Order to Delivery Boy
  const handleAssignDriver = async () => {
    if (!assignModalOrder || !selectedDriverId) {
      toast.error('Please select a delivery boy');
      return;
    }
    const driver = drivers.find(d => d.id === selectedDriverId);
    if (!driver) return;

    try {
      const res = await fetch(`/api/store/orders/${assignModalOrder.orderId}/assign-delivery`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          driverId: driver.id,
          driverName: driver.name,
          driverPhone: driver.phone,
          vehicleNo: driver.vehicleNo,
          sendWhatsApp: true
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Order assigned to ${driver.name} and dispatched!`);
        setAssignModalOrder(null);
        setSelectedDriverId('');
        loadStoreData();
      } else {
        toast.error(data.error || 'Failed to assign driver');
      }
    } catch (err) {
      console.error('Assign driver error:', err);
      toast.error('Failed to assign driver');
    }
  };

  // Convert to Busy BDS Voucher
  const handleConvertBusy = async (order) => {
    try {
      const res = await fetch(`/api/store/orders/${order.orderId}/convert-bds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Converted to Busy Sales Bill #${data.result?.vchNo || order.orderId}!`);
        loadStoreData();
      } else {
        toast.error(data.error || 'Failed to convert to Busy bill');
      }
    } catch (err) {
      console.error('Convert busy error:', err);
      toast.error('Busy conversion error');
    }
  };

  // Save Settings
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/store/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(settings)
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Mini-store settings saved successfully!');
        setSettings(data.settings);
      } else {
        toast.error(data.error || 'Failed to save settings');
      }
    } catch (err) {
      console.error('Save settings error:', err);
      toast.error('Failed to save settings');
    }
  };

  // Filtered orders
  const filteredOrders = useMemo(() => {
    let result = [...orders];
    if (statusFilter !== 'ALL') {
      result = result.filter(o => o.status === statusFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(o => 
        o.orderId.toLowerCase().includes(q) ||
        o.customer.name.toLowerCase().includes(q) ||
        o.customer.phone.includes(q) ||
        (o.customer.area && o.customer.area.toLowerCase().includes(q))
      );
    }
    return result;
  }, [orders, statusFilter, searchQuery]);

  // Order Metrics
  const metrics = useMemo(() => {
    const total = orders.length;
    const pending = orders.filter(o => o.status === 'PENDING').length;
    const dispatched = orders.filter(o => o.status === 'DISPATCHED').length;
    const delivered = orders.filter(o => o.status === 'DELIVERED').length;
    const revenue = orders.filter(o => o.status === 'DELIVERED').reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    return { total, pending, dispatched, delivered, revenue };
  }, [orders]);

  return (
    <div style={{ color: '#f8fafc', padding: '4px 0 24px 0' }}>

      {/* TOP HEADER & LIVE STORE LINK BANNER */}
      <div style={{
        background: 'linear-gradient(135deg, #1e1b4b 0%, #1e293b 100%)',
        border: '1px solid rgba(99, 102, 241, 0.3)',
        borderRadius: 16,
        padding: '20px 24px',
        marginBottom: 20,
        boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 14,
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 4px 16px rgba(16, 185, 129, 0.3)'
          }}>
            <Store size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#f8fafc' }}>
                WhatsApp Mini-Store & Digital Catalog
              </h1>
              <span style={{
                background: settings?.isOpen ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                color: settings?.isOpen ? '#34d399' : '#ef4444',
                border: settings?.isOpen ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)',
                padding: '2px 8px',
                borderRadius: 20,
                fontSize: '0.72rem',
                fontWeight: 700
              }}>
                {settings?.isOpen ? '● Live & Open' : '● Paused'}
              </span>
            </div>
            <p style={{ margin: '3px 0 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
              Your branded mobile storefront: customers browse live Busy stock and place orders directly on WhatsApp.
            </p>
          </div>
        </div>

        {/* Live Link Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{
            background: 'rgba(0, 0, 0, 0.4)',
            border: '1px solid #334155',
            borderRadius: 10,
            padding: '6px 12px',
            fontSize: '0.82rem',
            color: '#38bdf8',
            fontWeight: 600,
            maxWidth: 320,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}>
            {storeUrl}
          </div>

          <button
            onClick={copyStoreLink}
            style={{
              background: '#334155',
              color: '#f8fafc',
              border: 'none',
              padding: '8px 14px',
              borderRadius: 10,
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer'
            }}
          >
            <Copy size={14} /> Copy Link
          </button>

          <a
            href={storeUrl}
            target="_blank"
            rel="noreferrer"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#ffffff',
              padding: '8px 16px',
              borderRadius: 10,
              fontSize: '0.82rem',
              fontWeight: 800,
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
            }}
          >
            <ExternalLink size={14} /> Open Storefront
          </a>

          <button
            onClick={loadStoreData}
            disabled={loading}
            style={{
              background: '#1e293b',
              color: '#94a3b8',
              border: '1px solid #334155',
              padding: '8px',
              borderRadius: 10,
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* NAVIGATION TABS */}
      <div style={{
        display: 'flex',
        gap: 8,
        borderBottom: '1px solid #1f2937',
        marginBottom: 20,
        paddingBottom: 4
      }}>
        <button
          onClick={() => setActiveTab('standee_share')}
          style={{
            background: activeTab === 'standee_share' ? '#6366f1' : 'transparent',
            color: activeTab === 'standee_share' ? '#fff' : '#94a3b8',
            border: 'none',
            padding: '10px 18px',
            borderRadius: 10,
            fontSize: '0.88rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            cursor: 'pointer',
            transition: 'all 0.15s'
          }}
        >
          <QrCode size={16} /> QR Standee & WhatsApp Broadcast
        </button>

        <button
          onClick={() => setActiveTab('orders')}
          style={{
            background: activeTab === 'orders' ? '#6366f1' : 'transparent',
            color: activeTab === 'orders' ? '#fff' : '#94a3b8',
            border: 'none',
            padding: '10px 18px',
            borderRadius: 10,
            fontSize: '0.88rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            cursor: 'pointer',
            transition: 'all 0.15s'
          }}
        >
          <ShoppingBag size={16} /> Digital Store Orders
          {metrics.pending > 0 && (
            <span style={{
              background: '#ef4444',
              color: '#fff',
              fontSize: '0.72rem',
              fontWeight: 800,
              padding: '1px 6px',
              borderRadius: 10
            }}>
              {metrics.pending}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          style={{
            background: activeTab === 'settings' ? '#6366f1' : 'transparent',
            color: activeTab === 'settings' ? '#fff' : '#94a3b8',
            border: 'none',
            padding: '10px 18px',
            borderRadius: 10,
            fontSize: '0.88rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            cursor: 'pointer',
            transition: 'all 0.15s'
          }}
        >
          <Settings size={16} /> Storefront Settings
        </button>
      </div>

      {/* ── TAB 1: QR STANDEE & WHATSAPP BROADCAST ───────────────────────────── */}
      {activeTab === 'standee_share' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 480px) 1fr', gap: 24, alignItems: 'start' }}>
          
          {/* Printable Countertop Standee Card */}
          <div style={{
            background: '#111827',
            border: '1px solid #1f2937',
            borderRadius: 16,
            padding: 24
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
                  Printable Tabletop QR Standee
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                  Place on billing counter or dining tables for customers to scan & order.
                </p>
              </div>
              <button
                onClick={handlePrintStandee}
                style={{
                  background: '#4f46e5',
                  color: '#fff',
                  border: 'none',
                  padding: '8px 14px',
                  borderRadius: 8,
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer'
                }}
              >
                <Printer size={15} /> Print Standee
              </button>
            </div>

            {/* STANDEE PREVIEW (ACTUAL PRINT TARGET) */}
            <div
              ref={standeePrintRef}
              className="busysync-standee-card"
              style={{
                background: '#ffffff',
                color: '#0f172a',
                borderRadius: 16,
                padding: '24px 20px',
                textAlign: 'center',
                boxShadow: '0 8px 30px rgba(0,0,0,0.25)',
                border: '3px solid #10b981',
                position: 'relative'
              }}
            >
              {/* Standee Header */}
              <div style={{
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                margin: '-24px -20px 18px -20px',
                padding: '16px 20px',
                borderTopLeftRadius: 13,
                borderTopRightRadius: 13
              }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                  SCAN & ORDER ON WHATSAPP
                </div>
                <h2 style={{ margin: '4px 0 0 0', fontSize: '1.35rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
                  {settings?.storeName || 'SHUBHAM KRUSHI KENDRA'}
                </h2>
                <div style={{ fontSize: '0.75rem', opacity: 0.9, marginTop: 2 }}>
                  {settings?.tagline || 'Direct Live Stock & Fast Home Delivery'}
                </div>
              </div>

              {/* QR Code Container */}
              <div style={{
                display: 'inline-block',
                padding: 14,
                background: '#f8fafc',
                borderRadius: 16,
                border: '2px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                marginBottom: 14
              }}>
                <QRCode value={storeUrl} size={180} />
              </div>

              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>
                📱 Open Camera & Point at QR Code
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 14 }}>
                Browse live catalog, prices, and send order in 1 click!
              </div>

              {/* Feature Points */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 8,
                textAlign: 'left',
                background: '#f1f5f9',
                padding: '10px 14px',
                borderRadius: 10,
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#334155',
                marginBottom: 14
              }}>
                <div>✓ 100% Contactless</div>
                <div>✓ Live In-Stock Items</div>
                <div>✓ Express Home Delivery</div>
                <div>✓ Pay via Cash or UPI</div>
              </div>

              {/* Footer Phone & Address */}
              <div style={{ fontSize: '0.72rem', color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
                📞 WhatsApp Orders: <strong>{settings?.phone || '8928313708'}</strong>
                {settings?.address && <div>📍 {settings.address}, {settings.city}</div>}
              </div>
            </div>
          </div>

          {/* WhatsApp Broadcast Hub */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            
            {/* 1-Click WhatsApp Broadcast Card */}
            <div style={{
              background: '#111827',
              border: '1px solid #1f2937',
              borderRadius: 16,
              padding: 24
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <div style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: 'rgba(37, 211, 102, 0.15)',
                  color: '#25d366',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Share2 size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
                    Customer WhatsApp Broadcast Message
                  </h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                    Send this message to your customer groups or individuals to drive online orders.
                  </p>
                </div>
              </div>

              <div style={{
                background: '#0d131f',
                border: '1px solid #1e293b',
                borderRadius: 12,
                padding: 16,
                fontFamily: 'monospace',
                fontSize: '0.82rem',
                color: '#cbd5e1',
                whiteSpace: 'pre-line',
                lineHeight: 1.5,
                marginBottom: 16
              }}>
                {broadcastText}
              </div>

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 18 }}>
                <button
                  onClick={copyBroadcastText}
                  style={{
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid #334155',
                    padding: '10px 18px',
                    borderRadius: 10,
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer'
                  }}
                >
                  <Copy size={15} /> Copy Broadcast Message
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(broadcastText)}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    background: 'linear-gradient(135deg, #25d366 0%, #128c7e 100%)',
                    color: '#ffffff',
                    padding: '10px 20px',
                    borderRadius: 10,
                    fontSize: '0.85rem',
                    fontWeight: 800,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    boxShadow: '0 4px 12px rgba(37, 211, 102, 0.3)'
                  }}
                >
                  <Send size={15} /> Share to WhatsApp Contacts
                </a>
              </div>

              {/* Direct Send to a Customer */}
              <div style={{
                background: '#1e293b',
                borderRadius: 12,
                padding: '14px 16px',
                border: '1px solid #334155'
              }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 8 }}>
                  Direct Send to a Specific Customer Number:
                </span>
                <div style={{ display: 'flex', gap: 10 }}>
                  <input
                    type="tel"
                    placeholder="e.g. 9876543210"
                    value={broadcastTestPhone}
                    onChange={(e) => setBroadcastTestPhone(e.target.value)}
                    style={{
                      flex: 1,
                      background: '#0d131f',
                      border: '1px solid #334155',
                      borderRadius: 10,
                      padding: '8px 12px',
                      color: '#f8fafc',
                      fontSize: '0.85rem',
                      outline: 'none'
                    }}
                  />
                  <button
                    onClick={sendTestBroadcast}
                    style={{
                      background: '#10b981',
                      color: '#fff',
                      border: 'none',
                      padding: '8px 16px',
                      borderRadius: 10,
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Send on WhatsApp ➔
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Tips */}
            <div style={{
              background: 'rgba(99, 102, 241, 0.08)',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              borderRadius: 16,
              padding: 20
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#818cf8', fontWeight: 700, fontSize: '0.9rem', marginBottom: 8 }}>
                <Sparkles size={16} /> How to get 10x more orders:
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.82rem', color: '#94a3b8', lineHeight: 1.6 }}>
                <li>Put the printed standee at the billing counter so every walk-in customer scans it.</li>
                <li>Add the digital catalog link ({storeUrl}) to your WhatsApp Business profile and Instagram bio.</li>
                <li>When sending monthly ledger balance or invoice PDFs to customers, include your store link at the bottom.</li>
              </ul>
            </div>

          </div>
        </div>
      )}

      {/* ── TAB 2: STORE ORDERS MANAGEMENT ───────────────────────────────────── */}
      {activeTab === 'orders' && (
        <div>
          {/* Order Metrics Strip */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
            marginBottom: 20
          }}>
            <div style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>Total Orders</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#f8fafc', marginTop: 4 }}>{metrics.total}</div>
            </div>
            <div style={{ background: '#111827', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: '0.75rem', color: '#fbbf24', fontWeight: 600 }}>Pending Approval</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#fbbf24', marginTop: 4 }}>{metrics.pending}</div>
            </div>
            <div style={{ background: '#111827', border: '1px solid rgba(249, 115, 22, 0.3)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: '0.75rem', color: '#f97316', fontWeight: 600 }}>Out for Delivery</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#f97316', marginTop: 4 }}>{metrics.dispatched}</div>
            </div>
            <div style={{ background: '#111827', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: '0.75rem', color: '#34d399', fontWeight: 600 }}>Delivered Revenue</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#34d399', marginTop: 4 }}>{fmtCurr(metrics.revenue)}</div>
            </div>
          </div>

          {/* Search & Filters */}
          <div style={{
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            marginBottom: 16,
            flexWrap: 'wrap'
          }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
              <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search orders by customer, mobile, or order ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  background: '#111827',
                  border: '1px solid #1f2937',
                  borderRadius: 10,
                  padding: '10px 14px 10px 38px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
              {['ALL', 'PENDING', 'ACCEPTED', 'PACKED', 'DISPATCHED', 'DELIVERED', 'CANCELLED'].map(st => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer',
                      background: active ? '#6366f1' : '#1e293b',
                      color: active ? '#fff' : '#94a3b8'
                    }}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Orders Feed */}
          {filteredOrders.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '60px 20px',
              background: '#111827',
              borderRadius: 16,
              border: '1px dashed #374151'
            }}>
              <ShoppingBag size={40} color="#64748b" style={{ margin: '0 auto 12px auto' }} />
              <h3 style={{ fontSize: '1.1rem', color: '#f8fafc', margin: '0 0 6px 0' }}>No store orders yet</h3>
              <p style={{ fontSize: '0.85rem', color: '#94a3b8', margin: 0 }}>
                Orders placed by customers through your WhatsApp Mini-Store will automatically appear here.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {filteredOrders.map(order => {
                const st = STATUS_CONFIG[order.status] || { label: order.status, color: '#94a3b8', bg: '#1e293b', border: '#334155' };
                return (
                  <div
                    key={order.orderId}
                    style={{
                      background: '#111827',
                      border: '1px solid #1f2937',
                      borderRadius: 14,
                      padding: 18,
                      boxShadow: '0 4px 16px rgba(0,0,0,0.2)'
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: '1rem', fontWeight: 800, color: '#38bdf8' }}>
                            #{order.orderId}
                          </span>
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 6,
                            background: st.bg,
                            color: st.color,
                            border: `1px solid ${st.border || 'transparent'}`
                          }}>
                            {st.label}
                          </span>
                          {order.source === 'WHATSAPP_LINK' && (
                            <span style={{
                              fontSize: '0.70rem',
                              fontWeight: 700,
                              background: 'rgba(37, 211, 102, 0.15)',
                              color: '#25d366',
                              padding: '2px 6px',
                              borderRadius: 4
                            }}>
                              WhatsApp Cart
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 3 }}>
                          Placed {fmtDate(order.createdAt)} • {order.orderType === 'PICKUP' ? '🏪 Self Store Pickup' : '🛵 Home Delivery'}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f8fafc' }}>
                          {fmtCurr(order.grandTotal)}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          {order.paymentMode} • {order.items.length} items
                        </div>
                      </div>
                    </div>

                    {/* Customer & Address Details */}
                    <div style={{
                      background: '#0d131f',
                      border: '1px solid #1e293b',
                      borderRadius: 10,
                      padding: '10px 14px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 16,
                      fontSize: '0.8rem',
                      marginBottom: 12
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <User size={14} color="#94a3b8" />
                        <strong style={{ color: '#f8fafc' }}>{order.customer.name}</strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Phone size={14} color="#94a3b8" />
                        <a
                          href={`https://wa.me/91${order.customer.phone.replace(/[^0-9]/g, '').slice(-10)}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: '#38bdf8', textDecoration: 'none' }}
                        >
                          {order.customer.phone}
                        </a>
                      </div>
                      {order.customer.address && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <MapPin size={14} color="#94a3b8" />
                          <span style={{ color: '#94a3b8' }}>
                            {order.customer.address}{order.customer.area ? `, ${order.customer.area}` : ''}
                          </span>
                        </div>
                      )}
                      {order.driverName && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f97316' }}>
                          <Truck size={14} /> Driver: <strong>{order.driverName}</strong>
                        </div>
                      )}
                    </div>

                    {/* Ordered Items Preview */}
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: 14 }}>
                      <strong style={{ color: '#f8fafc' }}>Items: </strong>
                      {order.items.map(it => `${it.name} (${it.qty} ${it.unit})`).join(' • ')}
                      {order.customer.instructions && (
                        <div style={{ marginTop: 4, color: '#fbbf24', fontSize: '0.75rem' }}>
                          Note: "{order.customer.instructions}"
                        </div>
                      )}
                    </div>

                    {/* Quick Order Actions */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', borderTop: '1px solid #1f2937', paddingTop: 12 }}>
                      
                      {order.status === 'PENDING' && (
                        <button
                          onClick={() => handleUpdateStatus(order.orderId, 'ACCEPTED')}
                          style={{
                            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                            color: '#ffffff',
                            border: 'none',
                            padding: '6px 14px',
                            borderRadius: 8,
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer'
                          }}
                        >
                          <Check size={14} /> Accept Order
                        </button>
                      )}

                      {order.status === 'ACCEPTED' && (
                        <button
                          onClick={() => handleUpdateStatus(order.orderId, 'PACKED')}
                          style={{
                            background: '#4f46e5',
                            color: '#ffffff',
                            border: 'none',
                            padding: '6px 14px',
                            borderRadius: 8,
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer'
                          }}
                        >
                          <ShoppingBag size={14} /> Mark Packed
                        </button>
                      )}

                      {/* Assign to Delivery Driver */}
                      {order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && (
                        <button
                          onClick={() => setAssignModalOrder(order)}
                          style={{
                            background: '#1e293b',
                            color: '#f97316',
                            border: '1px solid rgba(249, 115, 22, 0.3)',
                            padding: '6px 12px',
                            borderRadius: 8,
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer'
                          }}
                        >
                          <Truck size={14} />
                          {order.driverName ? 'Reassign Driver' : 'Assign Delivery Boy'}
                        </button>
                      )}

                      {/* Convert to Busy Sales Invoice */}
                      <button
                        onClick={() => handleConvertBusy(order)}
                        disabled={order.busySynced}
                        style={{
                          background: order.busySynced ? 'rgba(16, 185, 129, 0.1)' : '#1e293b',
                          color: order.busySynced ? '#34d399' : '#38bdf8',
                          border: order.busySynced ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid #334155',
                          padding: '6px 12px',
                          borderRadius: 8,
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          cursor: order.busySynced ? 'default' : 'pointer'
                        }}
                      >
                        <CheckCircle2 size={14} />
                        {order.busySynced ? 'Synced to Busy' : 'Convert to Busy Bill'}
                      </button>

                      {/* Mark Delivered */}
                      {order.status === 'DISPATCHED' && (
                        <button
                          onClick={() => handleUpdateStatus(order.orderId, 'DELIVERED')}
                          style={{
                            background: '#10b981',
                            color: '#fff',
                            border: 'none',
                            padding: '6px 12px',
                            borderRadius: 8,
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          Mark Delivered
                        </button>
                      )}

                      {/* Customer WhatsApp Chat */}
                      <a
                        href={`https://wa.me/91${order.customer.phone.replace(/[^0-9]/g, '').slice(-10)}?text=${encodeURIComponent(`Namaste ${order.customer.name}! Regarding your order #${order.orderId} at ${settings?.storeName || 'our store'}...`)}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          background: 'rgba(37, 211, 102, 0.1)',
                          color: '#25d366',
                          border: '1px solid rgba(37, 211, 102, 0.3)',
                          padding: '6px 12px',
                          borderRadius: 8,
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          marginLeft: 'auto'
                        }}
                      >
                        <Send size={13} /> WhatsApp
                      </a>

                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: STOREFRONT SETTINGS ──────────────────────────────────────── */}
      {activeTab === 'settings' && settings && (
        <form onSubmit={handleSaveSettings} style={{
          background: '#111827',
          border: '1px solid #1f2937',
          borderRadius: 16,
          padding: 24,
          maxWidth: 720
        }}>
          <h3 style={{ margin: '0 0 4px 0', fontSize: '1.1rem', fontWeight: 800, color: '#f8fafc' }}>
            Storefront & WhatsApp Mini-Store Settings
          </h3>
          <p style={{ margin: '0 0 20px 0', fontSize: '0.8rem', color: '#94a3b8' }}>
            Configure your public digital storefront branding, UPI payment ID, delivery fees, and order alerts.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                Store Display Name *
              </label>
              <input
                type="text"
                value={settings.storeName || ''}
                onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 10,
                  padding: '10px 12px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                Store Tagline / Slogan
              </label>
              <input
                type="text"
                value={settings.tagline || ''}
                onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 10,
                  padding: '10px 12px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                Store WhatsApp Order Phone (Receives Orders) *
              </label>
              <input
                type="tel"
                value={settings.phone || ''}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 10,
                  padding: '10px 12px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                Store UPI ID for Scan & Pay (VPA) *
              </label>
              <input
                type="text"
                value={settings.upiId || ''}
                onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                placeholder="e.g. 8928313708@okaxis"
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 10,
                  padding: '10px 12px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 16 }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                Min Order Amount (₹)
              </label>
              <input
                type="number"
                value={settings.minOrderAmount || 100}
                onChange={(e) => setSettings({ ...settings, minOrderAmount: parseFloat(e.target.value) || 0 })}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 10,
                  padding: '10px 12px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                Standard Delivery Fee (₹)
              </label>
              <input
                type="number"
                value={settings.deliveryFee || 30}
                onChange={(e) => setSettings({ ...settings, deliveryFee: parseFloat(e.target.value) || 0 })}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 10,
                  padding: '10px 12px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                Free Delivery Above (₹)
              </label>
              <input
                type="number"
                value={settings.freeDeliveryAbove || 500}
                onChange={(e) => setSettings({ ...settings, freeDeliveryAbove: parseFloat(e.target.value) || 0 })}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 10,
                  padding: '10px 12px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
              Announcement Promo Banner (Top of storefront)
            </label>
            <input
              type="text"
              value={settings.bannerText || ''}
              onChange={(e) => setSettings({ ...settings, bannerText: e.target.value })}
              style={{
                width: '100%',
                background: '#1e293b',
                border: '1px solid #334155',
                borderRadius: 10,
                padding: '10px 12px',
                color: '#f8fafc',
                fontSize: '0.85rem',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* Toggle Switches */}
          <div style={{
            background: '#1e293b',
            borderRadius: 12,
            padding: '14px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            marginBottom: 20
          }}>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <div>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#f8fafc' }}>Accept Online Orders (Store Open)</span>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block' }}>When turned off, customers can browse but not place orders.</span>
              </div>
              <input
                type="checkbox"
                checked={settings.isOpen !== false}
                onChange={(e) => setSettings({ ...settings, isOpen: e.target.checked })}
                style={{ width: 18, height: 18, accentColor: '#10b981' }}
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <div>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#f8fafc' }}>Instant WhatsApp Alert to Store Owner</span>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block' }}>Send a WhatsApp alert to your phone when a new order arrives.</span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoAlertStoreOwnerWhatsApp !== false}
                onChange={(e) => setSettings({ ...settings, autoAlertStoreOwnerWhatsApp: e.target.checked })}
                style={{ width: 18, height: 18, accentColor: '#10b981' }}
              />
            </label>
          </div>

          <button
            type="submit"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#ffffff',
              border: 'none',
              padding: '12px 24px',
              borderRadius: 10,
              fontSize: '0.9rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
            }}
          >
            Save Storefront Settings
          </button>
        </form>
      )}

      {/* ASSIGN DRIVER MODAL */}
      {assignModalOrder && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.8)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          zIndex: 110
        }}>
          <div style={{
            background: '#111827',
            border: '1px solid #374151',
            borderRadius: 16,
            width: '100%',
            maxWidth: 440,
            padding: 24,
            boxShadow: '0 20px 50px rgba(0,0,0,0.6)'
          }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '1.15rem', fontWeight: 800, color: '#f8fafc' }}>
              Assign to Delivery Boy
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.8rem', color: '#94a3b8' }}>
              Order #{assignModalOrder.orderId} for {assignModalOrder.customer.name} ({fmtCurr(assignModalOrder.grandTotal)})
            </p>

            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 6 }}>
                Select Delivery Driver:
              </label>
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 10,
                  padding: '10px 12px',
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  outline: 'none'
                }}
              >
                <option value="">-- Choose Driver --</option>
                {drivers.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.phone || 'No Phone'}) • {d.vehicleNo || 'Bike'}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setAssignModalOrder(null)}
                style={{
                  background: '#1e293b',
                  color: '#94a3b8',
                  border: '1px solid #334155',
                  padding: '8px 16px',
                  borderRadius: 8,
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAssignDriver}
                style={{
                  background: '#f97316',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 18px',
                  borderRadius: 8,
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Assign & Dispatch
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}


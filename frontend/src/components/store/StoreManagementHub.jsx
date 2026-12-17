/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import QRCode from 'react-qr-code';
import toast from 'react-hot-toast';
import {
  Store, ShoppingBag, QrCode, Printer, Share2, Copy, ExternalLink,
  RefreshCw, CheckCircle2, Clock, Truck, User, Phone, MapPin,
  IndianRupee, Tag, Settings, Send, Check, AlertCircle, Plus,
  ChevronRight, ArrowUpRight, Search, Filter, ShieldCheck, Sparkles,
  Smartphone, Eye, Zap, ArrowLeft, MessageSquare, CheckCheck, Trash2,
  Globe, Wifi, Lock, Link as LinkIcon, X, Download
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

const STATUS_BADGES = {
  PENDING:    { label: 'Pending Approval', badgeClass: 'badge-warning' },
  ACCEPTED:   { label: 'Accepted', badgeClass: 'badge-info' },
  PACKED:     { label: 'Packed & Ready', badgeClass: 'badge-sky' },
  DISPATCHED: { label: 'Out for Delivery', badgeClass: 'badge-amber' },
  DELIVERED:  { label: 'Delivered', badgeClass: 'badge-success' },
  CANCELLED:  { label: 'Cancelled', badgeClass: 'badge-danger' }
};

export default function StoreManagementHub() {
  const { token, user } = useAuth();
  const companyCode = user?.companyCode || '';

  // Navigation tabs: 'orders', 'standee_share', 'settings'
  const [activeTab, setActiveTab] = useState('orders');

  // State
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState(null);
  const [orders, setOrders] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Online Link & Public Outside-LAN Tunnel State
  const [linkData, setLinkData] = useState(null);
  const [selectedLinkMode, setSelectedLinkMode] = useState('ONLINE'); // 'ONLINE' (Outside LAN) | 'LAN' (In-store Wi-Fi)
  const [generatingOnlineLink, setGeneratingOnlineLink] = useState(false);
  const [showDomainModal, setShowDomainModal] = useState(false);
  const [domainTab, setDomainTab] = useState('QUICK'); // 'QUICK' | 'LOCALTUNNEL' | 'NAMED' | 'CUSTOM'
  const [customSubdomain, setCustomSubdomain] = useState('');
  const [customCfToken, setCustomCfToken] = useState('');
  const [customDomainUrl, setCustomDomainUrl] = useState('');
  const [savingDomain, setSavingDomain] = useState(false);

  // Modals & Action States
  const [assignModalOrder, setAssignModalOrder] = useState(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [convertingOrderId, setConvertingOrderId] = useState(null);
  const [verifyingOrderId, setVerifyingOrderId] = useState(null);
  const [pickupOtpInputs, setPickupOtpInputs] = useState({});

  // Standee print ref
  const standeePrintRef = useRef(null);

  // Broadcast state & promotional templates
  const [broadcastPreset, setBroadcastPreset] = useState('CATALOG'); // 'CATALOG' | 'NEW_ARRIVALS' | 'DISCOUNT_SALE' | 'FREE_DELIVERY'
  const [broadcastTestPhone, setBroadcastTestPhone] = useState('');
  const [newAreaInput, setNewAreaInput] = useState('');

  // Store live URL (dynamically resolves Outside LAN HTTPS public link or In-store LAN link)
  const storeUrl = useMemo(() => {
    if (selectedLinkMode === 'LAN' && linkData?.lanUrl) {
      return linkData.lanUrl;
    }
    if (selectedLinkMode === 'ONLINE' && linkData?.onlineUrl) {
      return linkData.onlineUrl;
    }
    if (linkData?.activeUrl) {
      return linkData.activeUrl;
    }
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/store/${companyCode}`;
    }
    return `http://localhost:5173/store/${companyCode}`;
  }, [selectedLinkMode, linkData, companyCode]);

  // Fetch settings & drivers & orders & online tunnel links
  const loadStoreData = async () => {
    setLoading(true);
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const [setRes, ordRes, drvRes, linkRes] = await Promise.all([
        fetch(`/api/store/settings?companyCode=${companyCode}`, { headers }).catch(() => null),
        fetch(`/api/store/orders?companyCode=${companyCode}`, { headers }).catch(() => null),
        fetch('/api/delivery/drivers', { headers }).catch(() => null),
        fetch(`/api/store/online-link?companyCode=${companyCode}`, { headers }).catch(() => null)
      ]);

      if (setRes) {
        const setData = await setRes.json();
        if (setData.success) setSettings(setData.settings);
      }
      if (ordRes) {
        const ordData = await ordRes.json();
        if (ordData.success) setOrders(ordData.orders || []);
      }
      if (drvRes) {
        const drvData = await drvRes.json();
        if (drvData.success) setDrivers(drvData.drivers || []);
      }
      if (linkRes) {
        const linkJson = await linkRes.json();
        if (linkJson.success) {
          setLinkData(linkJson);
          if (linkJson.tunnelStatus?.localtunnelSubdomain) {
            setCustomSubdomain(linkJson.tunnelStatus.localtunnelSubdomain);
          }
          if (linkJson.tunnelStatus?.configuredBaseUrl) {
            setCustomDomainUrl(linkJson.tunnelStatus.configuredBaseUrl);
          }
          if (linkJson.tunnelStatus?.tunnelType) {
            setDomainTab(linkJson.tunnelStatus.tunnelType);
          }
        }
      }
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

  // 1-Click Generate or Reconnect Online Link (Outside LAN)
  const handleGenerateOnlineLink = async (customOpts = {}) => {
    setGeneratingOnlineLink(true);
    try {
      const res = await fetch('/api/store/online-link/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          companyCode,
          tunnelType: customOpts.tunnelType || 'QUICK',
          subdomain: customOpts.subdomain,
          customUrl: customOpts.baseUrl
        })
      });
      const data = await res.json();
      if (data.success) {
        setLinkData(prev => ({
          ...prev,
          ...data,
          onlineUrl: data.onlineUrl,
          lanUrl: data.lanUrl,
          isOutsideLanReady: data.isOutsideLanReady,
          tunnelStatus: data.tunnelStatus
        }));
        setSelectedLinkMode('ONLINE');
        toast.success('🌐 Online Link Active! Outside-LAN shoppers can connect.', { icon: '🚀', duration: 4000 });
      } else {
        toast.error(data.error || 'Failed to generate online tunnel link');
      }
    } catch (err) {
      toast.error('Error connecting online tunnel: ' + err.message);
    } finally {
      setGeneratingOnlineLink(false);
    }
  };

  // Save Permanent Domain & Lock Storefront
  const handleSavePermanentDomain = async () => {
    setSavingDomain(true);
    try {
      const res = await fetch('/api/store/online-link/permanent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          companyCode,
          tunnelType: domainTab,
          subdomain: customSubdomain,
          token: customCfToken,
          baseUrl: customDomainUrl,
          lockPermanent: true
        })
      });
      const data = await res.json();
      if (data.success) {
        setLinkData(prev => ({
          ...prev,
          onlineUrl: data.onlineUrl,
          tunnelStatus: data.tunnelStatus,
          isOutsideLanReady: true
        }));
        setSelectedLinkMode('ONLINE');
        setShowDomainModal(false);
        toast.success('Permanent Domain Saved & Locked! Store link will remain fixed.', { icon: '🔒', duration: 4500 });
      } else {
        toast.error(data.error || 'Failed to save permanent domain');
      }
    } catch (err) {
      toast.error('Error saving permanent domain: ' + err.message);
    } finally {
      setSavingDomain(false);
    }
  };

  // Copy Store Link
  const copyStoreLink = () => {
    navigator.clipboard?.writeText(storeUrl);
    toast.success('Live Store Link copied to clipboard!', { icon: '📋' });
  };

  // Download Standee QR Code as crisp 1000x1000 PNG for printing or WhatsApp Status
  const handleDownloadQrPng = () => {
    try {
      const container = document.getElementById('store-standee-qr-svg');
      const svg = container?.querySelector('svg');
      if (!svg) {
        toast.error('Could not locate QR code element');
        return;
      }
      const svgData = new XMLSerializer().serializeToString(svg);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();
      canvas.width = 1000;
      canvas.height = 1000;

      img.onload = () => {
        // Draw white background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 1000, 1000);
        // Draw QR code centered with 80px margin
        ctx.drawImage(img, 80, 80, 840, 840);
        const pngUrl = canvas.toDataURL('image/png');
        const downloadLink = document.createElement('a');
        downloadLink.href = pngUrl;
        downloadLink.download = `${(settings?.storeName || 'BusySync_Store').replace(/[^a-zA-Z0-9_-]/g, '_')}_QR.png`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
        toast.success('High-Resolution QR Code PNG downloaded!', { icon: '🖼️' });
      };

      img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
    } catch (err) {
      console.error('Download QR error:', err);
      toast.error('Failed to generate PNG image: ' + err.message);
    }
  };

  // Broadcast Message Text with multiple preset promotional templates
  const broadcastText = useMemo(() => {
    const name = settings?.storeName || 'BusySync Digital Store';
    if (broadcastPreset === 'NEW_ARRIVALS') {
      return `✨ *ताजा स्टॉक आला आहे! (Fresh Arrivals)* ✨\n\n*${name}* मध्ये नवीन वस्तू आणि लोकप्रिय ब्रँड्सचा नवा स्टॉक उपलब्ध झाला आहे.\n\n👇 *नवीन स्टॉक पाहण्यासाठी आणि घरबसल्या ऑर्डर करण्यासाठी खालील लिंकवर क्लिक करा:*\n${storeUrl}\n\n✓ थेट गोडाउन स्टॉक\n✓ योग्य आणि पारदर्शक भाव\n✓ जलद होम डिलिव्हरी`;
    }
    if (broadcastPreset === 'DISCOUNT_SALE') {
      return `🔥 *धमाका ऑफर & स्पेशल डिस्काउंट!* 🔥\n\n*${name}* कडून आमच्या नियमित ग्राहकांसाठी खास सवलतीचे दर लागू करण्यात आले आहेत.\n\n👇 *कॅटलॉग तपासा आणि आजच बचत करा:*\n${storeUrl}\n\n✓ भरपूर बचत आणि उत्तम दर्जा\n✓ 1-क्लिक व्हॉट्सअॅप बुकिंग\n✓ घरपोच डिलिव्हरी`;
    }
    if (broadcastPreset === 'FREE_DELIVERY') {
      return `🚚 *मोफत होम डिलिव्हरी ऑफर!* 🚚\n\n*${name}* वरून किमान खरेदीवर आता संपूर्ण परिसरात मोफत घरपोच डिलिव्हरी उपलब्ध आहे.\n\n👇 *आता लगेच ऑर्डर करा:*\n${storeUrl}\n\n✓ दुकानात गर्दी टाळा\n✓ व्हॉट्सअॅपवर थेट ट्रॅकिंग`;
    }
    // Default: CATALOG
    return `Namaste! 🙏\nAb aap *${name}* se sabhi zaroori samaan ghar baithe aasani se mangwa sakte hain.\n\n👇 *Hamara Digital Catalog dekhein aur 1-Click me Order karein:*\n${storeUrl}\n\n✓ Tez Home Delivery\n✓ Live Stock & Best Rates\n✓ WhatsApp Par Live Tracking`;
  }, [settings?.storeName, storeUrl, broadcastPreset]);

  const copyBroadcastText = () => {
    navigator.clipboard?.writeText(broadcastText);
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

  // Order status update
  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      const res = await fetch(`/api/store/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Order #${orderId} marked as ${newStatus}!`);
        loadStoreData();
      } else {
        toast.error(data.error || 'Failed to update order status');
      }
    } catch (err) {
      console.error('Update status error:', err);
      toast.error('Failed to update status');
    }
  };

  // Assign Driver
  const handleAssignDriver = async (e) => {
    e.preventDefault();
    if (!assignModalOrder || !selectedDriverId) return;

    const drv = drivers.find(d => String(d.id) === String(selectedDriverId));
    try {
      const res = await fetch(`/api/store/orders/${assignModalOrder.orderId}/assign-delivery`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          driverId: selectedDriverId,
          driverName: drv ? drv.name : 'Delivery Executive',
          sendWhatsApp: true
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Dispatched to ${drv?.name || 'Driver'} via Local Delivery Manager!`);
        setAssignModalOrder(null);
        setSelectedDriverId('');
        loadStoreData();
      } else {
        toast.error(data.error || 'Failed to assign driver');
      }
    } catch (err) {
      console.error('Assign driver error:', err);
      toast.error('Failed to dispatch order');
    }
  };

  // 1-Click Convert Order ➔ BUSY Sales Order (Punch in BUSY)
  const handleConvertBusy = async (order) => {
    setConvertingOrderId(order.orderId);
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
        toast.success(`⚡ Punched in BUSY as Sales Bill #${data.result?.vchNo || order.orderId}!`, { duration: 4000 });
        loadStoreData();
      } else {
        toast.error(data.error || 'Failed to punch into BUSY');
      }
    } catch (err) {
      console.error('Convert busy error:', err);
      toast.error('BUSY punch error: ' + err.message);
    } finally {
      setConvertingOrderId(null);
    }
  };

  // Verify Click & Collect Store Pickup OTP (under 15s handover)
  const handleVerifyPickupOtp = async (orderId) => {
    const otp = pickupOtpInputs[orderId];
    if (!otp || String(otp).trim().length !== 4) {
      toast.error('Please enter the 4-digit pickup code shown on customer screen');
      return;
    }
    setVerifyingOrderId(orderId);
    try {
      const res = await fetch(`/api/store/orders/${orderId}/verify-pickup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ otp: String(otp).trim() })
      });
      const data = await res.json();
      if (data.success) {
        toast.success('✅ Store Pickup Code Verified! Goods handed over in 15 seconds.', { duration: 4000 });
        setPickupOtpInputs(prev => ({ ...prev, [orderId]: '' }));
        loadStoreData();
      } else {
        toast.error(data.error || 'Invalid Pickup Code');
      }
    } catch (err) {
      toast.error('Verification failed: ' + err.message);
    } finally {
      setVerifyingOrderId(null);
    }
  };

  // Print Standee
  const handlePrintStandee = () => {
    window.print();
  };

  // Save Settings
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/store/settings?companyCode=${companyCode}`, {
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
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '3rem' }}>

      {/* ── TOP HERO HEADER & SYSTEM UI ACTIONS ── */}
      <div className="store-hub-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{
            width: 48,
            height: 48,
            borderRadius: 'var(--radius-lg)',
            background: 'var(--badge-green-bg)',
            color: 'var(--badge-green-text)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Store size={26} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <h1 className="page-title" style={{ margin: 0, fontSize: '1.35rem' }}>
                WhatsApp Mini-Store & Digital Catalog
              </h1>
              <span className={`badge ${settings?.isOpen ? 'badge-success' : 'badge-danger'}`}>
                {settings?.isOpen ? '● Live & Open' : '● Paused'}
              </span>
            </div>
            <p className="page-subtitle" style={{ margin: '0.2rem 0 0 0' }}>
              Your branded mobile storefront: customers browse live BUSY ERP stock and place orders directly on WhatsApp.
            </p>
          </div>
        </div>

        {/* Action Controls & Multi-Channel Link Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.45rem' }}>
          
          {/* Link Mode Switcher Pills */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            background: 'var(--bg-secondary)',
            padding: '3px',
            borderRadius: '999px',
            border: '1px solid var(--border-subtle)'
          }}>
            <button
              type="button"
              onClick={() => setSelectedLinkMode('ONLINE')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.3rem 0.75rem',
                borderRadius: '999px',
                fontSize: '0.74rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: selectedLinkMode === 'ONLINE' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
                color: selectedLinkMode === 'ONLINE' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
              title="Public HTTPS Link accessible anywhere outside shop LAN (over 4G, 5G, or home Wi-Fi)"
            >
              <Globe size={13} />
              <span>Outside LAN (Internet)</span>
              {linkData?.isOutsideLanReady && (
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#a7f3d0' }} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSelectedLinkMode('LAN')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.3rem 0.75rem',
                borderRadius: '999px',
                fontSize: '0.74rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: selectedLinkMode === 'LAN' ? 'var(--bg-elevated)' : 'transparent',
                color: selectedLinkMode === 'LAN' ? 'var(--text-primary)' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
              title="Countertop Local Wi-Fi link for devices connected to shop network"
            >
              <Wifi size={13} />
              <span>In-Shop Local Wi-Fi</span>
            </button>
          </div>

          {/* Active URL & Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{
              background: 'var(--bg-primary)',
              border: selectedLinkMode === 'ONLINE' ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.38rem 0.75rem',
              fontSize: '0.78rem',
              color: selectedLinkMode === 'ONLINE' ? '#10b981' : 'var(--text-primary)',
              fontWeight: 600,
              maxWidth: 280,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }} title={storeUrl}>
              {selectedLinkMode === 'ONLINE' ? <Globe size={13} /> : <Wifi size={13} />}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{storeUrl}</span>
            </div>

            <button
              onClick={copyStoreLink}
              className="btn btn-secondary btn-sm"
              title="Copy active storefront link"
            >
              <Copy size={13} /> Copy Link
            </button>

            <a
              href={storeUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary btn-sm"
              style={{ textDecoration: 'none' }}
              title="Open Digital Catalog in new tab"
            >
              <ExternalLink size={13} /> Open Store
            </a>

            {/* 1-Click Generate / Reconnect Online Link */}
            <button
              onClick={() => handleGenerateOnlineLink()}
              disabled={generatingOnlineLink}
              className="btn btn-secondary btn-sm"
              style={{
                background: 'rgba(16, 185, 129, 0.1)',
                borderColor: 'rgba(16, 185, 129, 0.3)',
                color: '#10b981',
                fontWeight: 600
              }}
              title="Generate fresh Cloudflare public link or reconnect outside-LAN tunnel"
            >
              <Zap size={13} className={generatingOnlineLink ? 'animate-spin' : ''} />
              <span>{generatingOnlineLink ? 'Connecting...' : (linkData?.isOutsideLanReady ? 'Reconnect Tunnel' : '⚡ Generate Online Link')}</span>
            </button>

            {/* Custom Domain / Fixed Link Settings */}
            <button
              onClick={() => setShowDomainModal(true)}
              className="btn btn-ghost btn-sm"
              title="Configure permanent custom domain or fixed subdomain (e.g. *.loca.lt or cloudflare)"
            >
              <Settings size={14} />
            </button>

            <button
              onClick={loadStoreData}
              disabled={loading}
              className="btn btn-ghost btn-sm"
              title="Refresh Data"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* ── UNIFIED NAVIGATION PILL TABS ── */}
      <div style={{
        display: 'flex',
        gap: '0.5rem',
        borderBottom: '1px solid var(--border-subtle)',
        marginBottom: '1.5rem',
        paddingBottom: '0.6rem'
      }}>
        <button
          onClick={() => setActiveTab('orders')}
          className={`duration-pill-btn ${activeTab === 'orders' ? 'active' : ''}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
        >
          <ShoppingBag size={15} /> Digital Store Orders
          {metrics.pending > 0 && (
            <span style={{
              background: 'var(--accent-danger)',
              color: '#fff',
              fontSize: '0.70rem',
              fontWeight: 800,
              padding: '1px 6px',
              borderRadius: 10
            }}>
              {metrics.pending}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('standee_share')}
          className={`duration-pill-btn ${activeTab === 'standee_share' ? 'active' : ''}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
        >
          <QrCode size={15} /> QR Standee & WhatsApp Broadcast
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`duration-pill-btn ${activeTab === 'settings' ? 'active' : ''}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
        >
          <Settings size={15} /> Storefront Settings
        </button>
      </div>

      {/* ── TAB 1: STORE ORDERS MANAGEMENT ── */}
      {activeTab === 'orders' && (
        <div>
          {/* Order Metrics Strip - Matched System UI Stat Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '1rem',
            marginBottom: '1.5rem'
          }}>
            <div className="stat-card">
              <div className="stat-icon blue"><ShoppingBag size={20} /></div>
              <div className="stat-body">
                <div className="stat-label">Total Store Orders</div>
                <div className="stat-value">{metrics.total}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon amber"><Clock size={20} /></div>
              <div className="stat-body">
                <div className="stat-label">Pending Approval</div>
                <div className="stat-value" style={{ color: 'var(--accent-warning)' }}>{metrics.pending}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon purple"><Truck size={20} /></div>
              <div className="stat-body">
                <div className="stat-label">Out for Delivery</div>
                <div className="stat-value" style={{ color: 'var(--badge-purple-text)' }}>{metrics.dispatched}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon green"><IndianRupee size={20} /></div>
              <div className="stat-body">
                <div className="stat-label">Delivered Revenue</div>
                <div className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmtCurr(metrics.revenue)}</div>
              </div>
            </div>
          </div>

          {/* Search & Filters Card */}
          <div className="content-card" style={{ padding: '0.85rem 1.15rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 280px' }}>
              <Search size={15} color="var(--text-tertiary)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search orders by customer, mobile, or order ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  paddingLeft: '34px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Filter Pills with Live Order Pipeline Counts */}
            <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: 'All Orders', count: orders.length },
                { id: 'PENDING', label: 'Pending', count: metrics.pending },
                { id: 'ACCEPTED', label: 'Accepted', count: orders.filter(o => o.status === 'ACCEPTED').length },
                { id: 'PACKED', label: 'Packed', count: orders.filter(o => o.status === 'PACKED').length },
                { id: 'DISPATCHED', label: 'Out for Delivery', count: metrics.dispatched },
                { id: 'DELIVERED', label: 'Delivered', count: metrics.delivered },
                { id: 'CANCELLED', label: 'Cancelled', count: orders.filter(o => o.status === 'CANCELLED').length }
              ].map(st => {
                const active = statusFilter === st.id;
                return (
                  <button
                    key={st.id}
                    onClick={() => setStatusFilter(st.id)}
                    className={`duration-pill-btn ${active ? 'active' : ''}`}
                    style={{
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.74rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    <span>{st.label}</span>
                    <span style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '0.05rem 0.35rem',
                      borderRadius: '999px',
                      background: active ? 'rgba(255,255,255,0.25)' : 'var(--bg-secondary)',
                      color: active ? '#ffffff' : (st.count > 0 && st.id === 'PENDING' ? 'var(--accent-warning)' : 'var(--text-tertiary)')
                    }}>
                      {st.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Orders Feed */}
          {filteredOrders.length === 0 ? (
            <div className="content-card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', borderStyle: 'dashed' }}>
              <ShoppingBag size={42} color="var(--text-tertiary)" style={{ margin: '0 auto 0.75rem auto' }} />
              <h3 style={{ fontSize: '1.05rem', margin: '0 0 0.35rem 0', color: 'var(--text-primary)' }}>No store orders yet</h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
                Orders placed by customers through your WhatsApp Mini-Store will automatically appear here.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {filteredOrders.map(order => {
                const st = STATUS_BADGES[order.status] || { label: order.status, badgeClass: 'badge-neutral' };
                return (
                  <div key={order.orderId} className="store-order-card">
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          #{order.orderId}
                        </span>
                        <span className={`badge ${st.badgeClass}`}>
                          {st.label}
                        </span>
                        <span className="badge badge-neutral" style={{ fontSize: '0.70rem' }}>
                          {order.orderType === 'PICKUP' ? '🏪 Store Pickup' : '🛵 Home Delivery'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                          {fmtDate(order.createdAt)}
                        </span>
                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {fmtCurr(order.grandTotal)}
                        </div>
                      </div>
                    </div>

                    {/* Click & Collect Store Pickup OTP Banner */}
                    {order.orderType === 'PICKUP' && (
                      <div style={{
                        marginBottom: '0.85rem',
                        padding: '0.75rem 1rem',
                        background: 'var(--badge-amber-bg)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '0.75rem'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Store size={18} color="var(--accent-warning)" />
                          <div>
                            <span style={{ fontSize: '0.72rem', color: 'var(--badge-amber-text)', fontWeight: 600, display: 'block' }}>
                              CLICK & COLLECT STORE PICKUP
                            </span>
                            <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                              Pickup Code: <strong style={{ color: 'var(--accent-info)', fontSize: '1rem', letterSpacing: '0.12em' }}>{order.pickupOtp || '----'}</strong>
                            </span>
                          </div>
                        </div>

                        {order.status !== 'DELIVERED' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <input
                              type="text"
                              maxLength={4}
                              placeholder="4-digit OTP"
                              value={pickupOtpInputs[order.orderId] || ''}
                              onChange={(e) => setPickupOtpInputs({ ...pickupOtpInputs, [order.orderId]: e.target.value.replace(/[^0-9]/g, '') })}
                              style={{
                                width: 85,
                                padding: '0.35rem 0.5rem',
                                fontSize: '0.82rem',
                                textAlign: 'center',
                                fontWeight: 700,
                                letterSpacing: '0.1em'
                              }}
                            />
                            <button
                              onClick={() => handleVerifyPickupOtp(order.orderId)}
                              disabled={verifyingOrderId === order.orderId}
                              className="btn btn-success btn-sm"
                            >
                              {verifyingOrderId === order.orderId ? 'Verifying...' : '⚡ Verify & Handover (15s)'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Customer & Address Details */}
                    <div style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.65rem 0.85rem',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '1rem',
                      fontSize: '0.82rem',
                      marginBottom: '0.75rem'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <User size={14} color="var(--text-tertiary)" />
                        <strong style={{ color: 'var(--text-primary)' }}>{order.customer.name}</strong>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Phone size={14} color="var(--text-tertiary)" />
                        <a
                          href={`https://wa.me/91${order.customer.phone.replace(/[^0-9]/g, '').slice(-10)}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: 'var(--accent-primary)', textDecoration: 'none' }}
                        >
                          {order.customer.phone}
                        </a>
                      </div>

                      {order.customer.address && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <MapPin size={14} color="var(--text-tertiary)" />
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {order.customer.address}{order.customer.area ? `, ${order.customer.area}` : ''}
                          </span>
                        </div>
                      )}

                      {order.driverName && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--badge-amber-text)' }}>
                          <Truck size={14} /> Driver: <strong>{order.driverName}</strong>
                        </div>
                      )}
                    </div>

                    {/* Ordered Items Preview */}
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>Items: </strong>
                      {order.items.map(it => `${it.name} (${it.qty} ${it.unit})`).join(' • ')}
                      {order.customer.instructions && (
                        <div style={{ marginTop: '0.25rem', color: 'var(--accent-warning)', fontSize: '0.75rem' }}>
                          Note: "{order.customer.instructions}"
                        </div>
                      )}
                    </div>

                    {/* Quick Order Actions - System UI Buttons */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                      
                      {order.status === 'PENDING' && (
                        <button
                          onClick={() => handleUpdateStatus(order.orderId, 'ACCEPTED')}
                          className="btn btn-success btn-sm"
                        >
                          <Check size={14} /> Accept Order
                        </button>
                      )}

                      {order.status === 'ACCEPTED' && (
                        <button
                          onClick={() => handleUpdateStatus(order.orderId, 'PACKED')}
                          className="btn btn-primary btn-sm"
                        >
                          <ShoppingBag size={14} /> Mark Packed
                        </button>
                      )}

                      {/* Assign to Delivery Driver */}
                      {order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && order.orderType !== 'PICKUP' && (
                        <button
                          onClick={() => setAssignModalOrder(order)}
                          className="btn btn-secondary btn-sm"
                        >
                          <Truck size={14} />
                          {order.driverName ? 'Reassign Driver' : 'Assign Delivery Boy'}
                        </button>
                      )}

                      {/* 1-Click Convert Order ➔ BUSY Sales Order */}
                      <button
                        onClick={() => handleConvertBusy(order)}
                        disabled={order.busySynced || convertingOrderId === order.orderId}
                        title="Automatically creates Sales Order / Invoice voucher in BUSY ERP"
                        className={`btn btn-sm ${order.busySynced ? 'btn-ghost' : 'btn-primary'}`}
                      >
                        {convertingOrderId === order.orderId ? (
                          <RefreshCw size={14} className="animate-spin" />
                        ) : order.busySynced ? (
                          <CheckCircle2 size={14} color="var(--accent-success)" />
                        ) : (
                          <Zap size={14} color="#fde047" />
                        )}
                        {order.busySynced ? `✅ Synced in BUSY (#${order.busyVchNo || order.orderId})` : '⚡ Punch in BUSY'}
                      </button>

                      {/* Mark Delivered */}
                      {order.status === 'DISPATCHED' && (
                        <button
                          onClick={() => handleUpdateStatus(order.orderId, 'DELIVERED')}
                          className="btn btn-success btn-sm"
                        >
                          Mark Delivered
                        </button>
                      )}

                      {/* Customer WhatsApp Chat */}
                      <a
                        href={`https://wa.me/91${order.customer.phone.replace(/[^0-9]/g, '').slice(-10)}?text=${encodeURIComponent(`Namaste ${order.customer.name}! Regarding your order #${order.orderId} at ${settings?.storeName || 'our store'}...`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-ghost btn-sm"
                        style={{ marginLeft: 'auto', textDecoration: 'none' }}
                      >
                        <Send size={13} color="#25d366" /> WhatsApp
                      </a>

                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: QR STANDEE & WHATSAPP BROADCAST ── */}
      {activeTab === 'standee_share' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 460px) 1fr', gap: '1.5rem', alignItems: 'start' }}>
          
          {/* Printable Countertop Standee Card */}
          <div className="content-card" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="content-card-title" style={{ margin: 0 }}>
                  Tabletop QR Standee
                </h3>
                <p className="page-subtitle" style={{ margin: '0.2rem 0 0 0' }}>
                  Place on billing counter for customers to scan & order.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <button
                  onClick={handleDownloadQrPng}
                  className="btn btn-secondary btn-sm"
                  title="Download high-resolution 1000x1000 QR Code image for print or WhatsApp status"
                >
                  <Download size={14} /> Download PNG
                </button>
                <button
                  onClick={handlePrintStandee}
                  className="btn btn-primary btn-sm"
                  title="Print Counter Standee Tent Card"
                >
                  <Printer size={14} /> Print Standee
                </button>
              </div>
            </div>

            {/* Standee Target Link Indicator */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: selectedLinkMode === 'ONLINE' ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-secondary)',
              border: selectedLinkMode === 'ONLINE' ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.45rem 0.75rem',
              marginBottom: '1rem',
              fontSize: '0.74rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: selectedLinkMode === 'ONLINE' ? '#10b981' : 'var(--text-primary)', fontWeight: 600 }}>
                {selectedLinkMode === 'ONLINE' ? <Globe size={14} /> : <Wifi size={14} />}
                <span>Active Target: <b>{selectedLinkMode === 'ONLINE' ? 'Outside LAN Public HTTPS' : 'In-Shop Local Wi-Fi'}</b></span>
              </div>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                {selectedLinkMode === 'ONLINE' ? 'Scan & order on 4G/5G' : 'Shop Wi-Fi only'}
              </span>
            </div>

            {/* STANDEE PREVIEW (ACTUAL PRINT TARGET) */}
            <div
              ref={standeePrintRef}
              className="busysync-standee-card"
              style={{
                background: '#ffffff',
                color: '#0f172a',
                borderRadius: 'var(--radius-lg)',
                padding: '1.5rem',
                textAlign: 'center',
                boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
                border: '3px solid #10b981',
                position: 'relative'
              }}
            >
              {/* Standee Header */}
              <div style={{
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                margin: '-1.5rem -1.5rem 1.25rem -1.5rem',
                padding: '1rem 1.25rem',
                borderTopLeftRadius: 10,
                borderTopRightRadius: 10
              }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                  SCAN & ORDER ON WHATSAPP
                </div>
                <h2 style={{ margin: '0.25rem 0 0 0', fontSize: '1.3rem', fontWeight: 900 }}>
                  {settings?.storeName || 'BUSYSYNC DIGITAL STORE'}
                </h2>
                <div style={{ fontSize: '0.75rem', opacity: 0.9, marginTop: 2 }}>
                  {settings?.tagline || 'Direct Live Stock & Fast Home Delivery'}
                </div>
              </div>

              {/* QR Code Container */}
              <div
                id="store-standee-qr-svg"
                style={{
                  display: 'inline-block',
                  padding: 12,
                  background: '#f8fafc',
                  borderRadius: 14,
                  border: '2px solid #e2e8f0',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                  marginBottom: 12
                }}
              >
                <QRCode value={storeUrl} size={170} />
              </div>

              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a', marginBottom: 2 }}>
                📱 Open Camera & Point at QR Code
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 12 }}>
                Browse live catalog, prices, and send order in 1 click!
              </div>

              {/* Feature Points */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 6,
                textAlign: 'left',
                background: '#f1f5f9',
                padding: '0.65rem 0.85rem',
                borderRadius: 8,
                fontSize: '0.72rem',
                color: '#334155',
                fontWeight: 600
              }}>
                <div>✓ Live Godown Stock</div>
                <div>✓ Instant UPI QR</div>
                <div>✓ 1-Click WhatsApp Push</div>
                <div>✓ Express Home Delivery</div>
              </div>

              <div style={{ marginTop: 10, fontSize: '0.70rem', color: '#94a3b8' }}>
                Powered by BusySync Digital Mini-Store
              </div>
            </div>
          </div>

          {/* WhatsApp Viral Broadcast Tool */}
          <div className="content-card" style={{ padding: '1.25rem' }}>
            <h3 className="content-card-title" style={{ margin: '0 0 0.25rem 0' }}>
              WhatsApp Customer Broadcast
            </h3>
            <p className="page-subtitle" style={{ margin: '0 0 1rem 0' }}>
              Send your digital store catalog directly to customers on WhatsApp.
            </p>

            {/* Outside LAN Notice Banner */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: 'rgba(59, 130, 246, 0.1)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              borderRadius: 'var(--radius-md)',
              padding: '0.45rem 0.75rem',
              marginBottom: '1rem',
              fontSize: '0.74rem',
              color: '#3b82f6',
              fontWeight: 500
            }}>
              <Globe size={14} style={{ flexShrink: 0 }} />
              <span>Includes public outside-LAN catalog link. Customers can order from home via mobile internet (4G / 5G).</span>
            </div>

            {/* Promotional Campaign Templates Selector */}
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.4rem' }}>
                Choose Campaign Template Preset:
              </label>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {[
                  { id: 'CATALOG', label: '🏷️ General Catalog' },
                  { id: 'NEW_ARRIVALS', label: '✨ Fresh Arrivals' },
                  { id: 'DISCOUNT_SALE', label: '🔥 Discount Offers' },
                  { id: 'FREE_DELIVERY', label: '🚚 Free Delivery' }
                ].map(tmpl => {
                  const active = broadcastPreset === tmpl.id;
                  return (
                    <button
                      key={tmpl.id}
                      type="button"
                      onClick={() => setBroadcastPreset(tmpl.id)}
                      className={`duration-pill-btn ${active ? 'active' : ''}`}
                      style={{ fontSize: '0.74rem', padding: '0.3rem 0.65rem' }}
                    >
                      {tmpl.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Broadcast Message Preview
              </label>
              <textarea
                rows={6}
                value={broadcastText}
                readOnly
                style={{
                  width: '100%',
                  resize: 'none',
                  fontSize: '0.82rem',
                  lineHeight: 1.45,
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', marginBottom: '1.5rem' }}>
              <button
                onClick={copyBroadcastText}
                className="btn btn-secondary btn-sm"
              >
                <Copy size={13} /> Copy Message
              </button>
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Test Send to Customer Mobile Number
              </label>
              <div style={{ display: 'flex', gap: '0.65rem' }}>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={broadcastTestPhone}
                  onChange={(e) => setBroadcastTestPhone(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button
                  onClick={sendTestBroadcast}
                  className="btn btn-success btn-sm"
                >
                  <Send size={13} /> Open WhatsApp
                </button>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* ── TAB 3: STOREFRONT SETTINGS ── */}
      {activeTab === 'settings' && settings && (
        <form onSubmit={handleSaveSettings} className="content-card" style={{ padding: '1.5rem', maxWidth: 720 }}>
          <h3 className="content-card-title" style={{ margin: '0 0 0.25rem 0' }}>
            Storefront & WhatsApp Mini-Store Settings
          </h3>
          <p className="page-subtitle" style={{ margin: '0 0 1.25rem 0' }}>
            Configure your public digital storefront branding, UPI payment ID, delivery fees, and order policies.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Store Display Name *
              </label>
              <input
                type="text"
                value={settings.storeName || ''}
                onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Store Tagline / Slogan
              </label>
              <input
                type="text"
                value={settings.tagline || ''}
                onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Store WhatsApp Order Phone *
              </label>
              <input
                type="tel"
                value={settings.phone || ''}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Instant UPI ID for QR Payments
              </label>
              <input
                type="text"
                value={settings.upiId || ''}
                onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Min Order Amount (₹)
              </label>
              <input
                type="number"
                value={settings.minOrderAmount || 100}
                onChange={(e) => setSettings({ ...settings, minOrderAmount: parseFloat(e.target.value) || 0 })}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Delivery Charge (₹)
              </label>
              <input
                type="number"
                value={settings.deliveryFee || 30}
                onChange={(e) => setSettings({ ...settings, deliveryFee: parseFloat(e.target.value) || 0 })}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Free Delivery Above (₹)
              </label>
              <input
                type="number"
                value={settings.freeDeliveryAbove || 500}
                onChange={(e) => setSettings({ ...settings, freeDeliveryAbove: parseFloat(e.target.value) || 0 })}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          {/* Store Open/Pause Switch */}
          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '0.75rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1.5rem'
          }}>
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Storefront Active & Taking Orders
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                When switched off, catalog is view-only and checkout is paused.
              </div>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                className="custom-toggle"
                checked={settings.isOpen !== false}
                onChange={(e) => setSettings({ ...settings, isOpen: e.target.checked })}
              />
            </label>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.65rem' }}
          >
            Save Storefront Settings
          </button>
        </form>
      )}

      {/* ── DRIVER ASSIGNMENT MODAL ── */}
      {assignModalOrder && (
        <div className="modal-overlay">
          <div className="content-card" style={{ maxWidth: 440, width: '100%', padding: '1.5rem' }}>
            <h3 className="content-card-title" style={{ margin: '0 0 0.5rem 0' }}>
              Assign Delivery Executive
            </h3>
            <p className="page-subtitle" style={{ margin: '0 0 1.25rem 0' }}>
              Dispatch Order #{assignModalOrder.orderId} for {assignModalOrder.customer.name}
            </p>

            <form onSubmit={handleAssignDriver}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                  Select Delivery Driver
                </label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                  required
                >
                  <option value="">-- Choose Driver --</option>
                  {drivers.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.phone || 'No Phone'})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '0.65rem' }}>
                <button
                  type="button"
                  onClick={() => setAssignModalOrder(null)}
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 2 }}
                >
                  Confirm & Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── PERMANENT DOMAIN & TUNNEL SETUP MODAL ── */}
      {showDomainModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.7)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div className="content-card" style={{ maxWidth: 560, width: '100%', padding: '1.75rem', position: 'relative' }}>
            <button
              onClick={() => setShowDomainModal(false)}
              style={{
                position: 'absolute',
                top: '1.25rem',
                right: '1.25rem',
                background: 'none',
                border: 'none',
                color: 'var(--text-tertiary)',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.35rem' }}>
              <div style={{
                width: 38,
                height: 38,
                borderRadius: 'var(--radius-md)',
                background: 'rgba(16, 185, 129, 0.15)',
                color: '#10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Globe size={20} />
              </div>
              <div>
                <h3 className="content-card-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                  Online Storefront &amp; Outside-LAN Setup
                </h3>
                <p className="page-subtitle" style={{ margin: 0 }}>
                  Choose how outside customers connect to your live digital catalog over the internet.
                </p>
              </div>
            </div>

            {/* Current Tunnel Status Badge */}
            <div style={{
              margin: '1rem 0 1.25rem',
              padding: '0.65rem 0.85rem',
              borderRadius: 'var(--radius-md)',
              background: linkData?.isOutsideLanReady ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
              border: `1px solid ${linkData?.isOutsideLanReady ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.78rem'
            }}>
              <div>
                <span style={{ fontWeight: 700, color: linkData?.isOutsideLanReady ? '#10b981' : '#ef4444' }}>
                  {linkData?.isOutsideLanReady ? '● Tunnel Online (Ready for Outside LAN)' : '○ Tunnel Offline / Local Only'}
                </span>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                  Live Base URL: <b>{linkData?.onlineUrl || 'None'}</b>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleGenerateOnlineLink({ tunnelType: domainTab, subdomain: customSubdomain, baseUrl: customDomainUrl })}
                disabled={generatingOnlineLink}
                className="btn btn-secondary btn-sm"
              >
                <Zap size={12} className={generatingOnlineLink ? 'animate-spin' : ''} />
                <span>{generatingOnlineLink ? 'Connecting...' : 'Reconnect Now'}</span>
              </button>
            </div>

            {/* Domain Tabs */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '0.35rem',
              marginBottom: '1.25rem',
              background: 'var(--bg-secondary)',
              padding: '4px',
              borderRadius: 'var(--radius-md)'
            }}>
              {[
                { id: 'QUICK', label: '⚡ Cloudflare' },
                { id: 'LOCALTUNNEL', label: '🔗 Localtunnel' },
                { id: 'NAMED', label: '☁️ Zero Trust' },
                { id: 'CUSTOM', label: '🔒 Custom Domain' }
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDomainTab(t.id)}
                  style={{
                    padding: '0.45rem 0.25rem',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    borderRadius: 'var(--radius-sm)',
                    border: 'none',
                    cursor: 'pointer',
                    background: domainTab === t.id ? 'var(--bg-elevated)' : 'transparent',
                    color: domainTab === t.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: domainTab === t.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    textAlign: 'center',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab Contents */}
            {domainTab === 'QUICK' && (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: 1.5 }}>
                <p style={{ margin: '0 0 0.5rem 0' }}>
                  <b>Cloudflare Quick Tunnel (100% Free &amp; Automatic):</b>
                  Creates an instant, encrypted HTTPS link (*.trycloudflare.com). No domain registration or router port forwarding needed.
                </p>
                <div style={{ background: 'var(--bg-secondary)', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', fontSize: '0.75rem' }}>
                  💡 Best for instant testing or when you want an immediate outside-LAN link with 1 click.
                </div>
              </div>
            )}

            {domainTab === 'LOCALTUNNEL' && (
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                  Choose Your Fixed Permanent Subdomain:
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <input
                    type="text"
                    value={customSubdomain}
                    onChange={(e) => setCustomSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="e.g. shreeji-store or myshop"
                    style={{ flex: 1, padding: '0.55rem 0.75rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                  />
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>.loca.lt</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.45rem' }}>
                  Generates permanent URL: <b>https://{customSubdomain || 'yourstore'}.loca.lt/store/{companyCode}</b>
                </div>
              </div>
            )}

            {domainTab === 'NAMED' && (
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                  Cloudflare Zero Trust Tunnel Token:
                </label>
                <input
                  type="password"
                  value={customCfToken}
                  onChange={(e) => setCustomCfToken(e.target.value)}
                  placeholder="Paste Cloudflare Tunnel Token (eyJhIj...)"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                />
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.45rem' }}>
                  Permanent, zero-downtime tunnel hosted directly on your domain via Cloudflare Zero Trust.
                </div>
              </div>
            )}

            {domainTab === 'CUSTOM' && (
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                  Custom Domain or Reverse Proxy Base URL:
                </label>
                <input
                  type="url"
                  value={customDomainUrl}
                  onChange={(e) => setCustomDomainUrl(e.target.value)}
                  placeholder="https://order.mycompany.com or https://store.myshop.in"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.75rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                />
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.45rem' }}>
                  Use if you have an external static IP, nginx reverse proxy, or Cloudflare DNS record pointing to this PC.
                </div>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end', borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <button
                type="button"
                onClick={() => setShowDomainModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePermanentDomain}
                disabled={savingDomain}
                className="btn btn-primary btn-sm"
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  fontWeight: 700
                }}
              >
                {savingDomain ? 'Saving & Connecting...' : '💾 Save & Connect Domain'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

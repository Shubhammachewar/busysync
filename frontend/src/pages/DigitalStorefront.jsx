/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'react-qr-code';
import toast, { Toaster } from 'react-hot-toast';
import {
  ShoppingBag, Search, Plus, Minus, Trash2, CheckCircle2, 
  MapPin, Phone, MessageSquare, Clock, ArrowRight, ShieldCheck, 
  Sparkles, ExternalLink, RefreshCw, X, ChevronRight, AlertCircle,
  Truck, IndianRupee, Store, Check, Copy, Share2, Info, ArrowLeft,
  Filter, Tag, QrCode, Smartphone
} from 'lucide-react';

const fmtCurr = (v) => {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
};

export default function DigitalStorefront() {
  const { companyCode: routeCode } = useParams();
  const [searchParams] = useSearchParams();
  const activeCompanyCode = routeCode || searchParams.get('comp') || '';

  // Catalog State
  const [loading, setLoading] = useState(true);
  const [storeData, setStoreData] = useState(null);
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('DEFAULT'); // 'DEFAULT', 'PRICE_ASC', 'PRICE_DESC', 'DISCOUNT'

  // Cart State (stored in localStorage for returning shoppers)
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem(`busysync_cart_${activeCompanyCode}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // UI Drawers / Modals
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [orderPlacedSuccess, setOrderPlacedSuccess] = useState(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [customerParty, setCustomerParty] = useState(null);
  const [showPartyLoginModal, setShowPartyLoginModal] = useState(false);
  const [partyLoginPhone, setPartyLoginPhone] = useState('');
  const [customerUtr, setCustomerUtr] = useState('');

  // Customer Checkout Form
  const [customer, setCustomer] = useState(() => {
    try {
      return {
        name: localStorage.getItem('busysync_shopper_name') || '',
        phone: localStorage.getItem('busysync_shopper_phone') || '',
        address: localStorage.getItem('busysync_shopper_address') || '',
        area: localStorage.getItem('busysync_shopper_area') || '',
        pincode: localStorage.getItem('busysync_shopper_pincode') || '',
        instructions: ''
      };
    } catch {
      return { name: '', phone: '', address: '', area: '', pincode: '', instructions: '' };
    }
  });
  const [orderType, setOrderType] = useState('DELIVERY'); // 'DELIVERY' | 'PICKUP'
  const [paymentMode, setPaymentMode] = useState('COD'); // 'COD' | 'UPI_QR' | 'PICKUP'

  // Save cart changes
  useEffect(() => {
    try {
      localStorage.setItem(`busysync_cart_${activeCompanyCode}`, JSON.stringify(cart));
    } catch (_) {}
  }, [cart, activeCompanyCode]);

  // Fetch store catalog (with support for dynamic B2B / wholesale pricing)
  const fetchCatalog = async (phoneQuery = '') => {
    setLoading(true);
    try {
      const ph = phoneQuery || customer.phone || '';
      const params = new URLSearchParams();
      if (ph) params.set('phone', ph);

      const res = await fetch(`/api/store/${encodeURIComponent(activeCompanyCode)}/catalog?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setStoreData(data.store);
        setItems(data.items || []);
        setCategories(data.categories || []);
        setCustomerParty(data.customerParty || null);
        if (data.customerParty && !customer.name) {
          setCustomer(prev => ({ ...prev, name: data.customerParty.name, phone: data.customerParty.phone || prev.phone }));
        }
        if (data.store?.pincode && !customer.pincode) {
          setCustomer(prev => ({ ...prev, pincode: data.store.pincode }));
        }
      } else {
        toast.error(data.error || 'Failed to load store catalog');
      }
    } catch (err) {
      console.error('Fetch catalog error:', err);
      toast.error('Unable to connect to store server. Please refresh.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalog();
  }, [activeCompanyCode]);

  // Handle Party Login for Wholesale / Farmer B2B pricing
  const handlePartyLogin = (e) => {
    e?.preventDefault();
    const clean = partyLoginPhone.replace(/[^0-9]/g, '');
    if (clean.length < 10) {
      toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    setCustomer(prev => ({ ...prev, phone: clean }));
    try {
      localStorage.setItem('busysync_shopper_phone', clean);
    } catch (_) {}
    fetchCatalog(clean);
    setShowPartyLoginModal(false);
    toast.success('Checking party pricing from BUSY ERP...', { icon: '🔍' });
  };

  // Cart operations
  const addToCart = (item) => {
    setCart(prev => {
      const existing = prev[item.itemCode] || { ...item, qty: 0 };
      return {
        ...prev,
        [item.itemCode]: {
          ...existing,
          qty: existing.qty + 1
        }
      };
    });
    toast.success(`Added ${item.name} to cart`, { duration: 1500, position: 'bottom-center' });
  };

  const updateCartQty = (itemCode, delta) => {
    setCart(prev => {
      const current = prev[itemCode];
      if (!current) return prev;
      const nextQty = current.qty + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[itemCode];
        return copy;
      }
      return {
        ...prev,
        [itemCode]: { ...current, qty: nextQty }
      };
    });
  };

  const removeCartItem = (itemCode) => {
    setCart(prev => {
      const copy = { ...prev };
      delete copy[itemCode];
      return copy;
    });
  };

  const clearCart = () => {
    setCart({});
  };

  // Cart Totals calculation
  const cartItems = useMemo(() => Object.values(cart), [cart]);
  const cartItemCount = useMemo(() => cartItems.reduce((sum, it) => sum + it.qty, 0), [cartItems]);
  const subtotal = useMemo(() => {
    return cartItems.reduce((sum, it) => sum + (it.qty * (it.salePrice || 0)), 0);
  }, [cartItems]);

  const totalMrp = useMemo(() => {
    return cartItems.reduce((sum, it) => sum + (it.qty * (it.mrp || it.salePrice || 0)), 0);
  }, [cartItems]);

  const totalSavings = useMemo(() => {
    return Math.max(0, totalMrp - subtotal);
  }, [totalMrp, subtotal]);

  const freeDeliveryThreshold = storeData?.freeDeliveryAbove || 500;
  const deliveryFee = useMemo(() => {
    if (orderType === 'PICKUP') return 0;
    if (subtotal >= freeDeliveryThreshold) return 0;
    return storeData?.deliveryFee || 30;
  }, [orderType, subtotal, freeDeliveryThreshold, storeData?.deliveryFee]);

  const grandTotal = useMemo(() => {
    return Math.round((subtotal + deliveryFee) * 100) / 100;
  }, [subtotal, deliveryFee]);

  const amountNeededForFreeDelivery = useMemo(() => {
    if (orderType === 'PICKUP' || subtotal >= freeDeliveryThreshold) return 0;
    return freeDeliveryThreshold - subtotal;
  }, [orderType, subtotal, freeDeliveryThreshold]);

  // Filtered & sorted items
  const filteredItems = useMemo(() => {
    let result = [...items];

    if (selectedCategory && selectedCategory !== 'ALL') {
      result = result.filter(it => it.category === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(it => 
        it.name.toLowerCase().includes(q) ||
        (it.itemCode && it.itemCode.toLowerCase().includes(q)) ||
        (it.category && it.category.toLowerCase().includes(q))
      );
    }

    if (inStockOnly) {
      result = result.filter(it => it.stock > 0);
    }

    if (sortBy === 'PRICE_ASC') {
      result.sort((a, b) => (a.salePrice || 0) - (b.salePrice || 0));
    } else if (sortBy === 'PRICE_DESC') {
      result.sort((a, b) => (b.salePrice || 0) - (a.salePrice || 0));
    } else if (sortBy === 'DISCOUNT') {
      result.sort((a, b) => (b.discountPct || 0) - (a.discountPct || 0));
    }

    return result;
  }, [items, selectedCategory, searchQuery, inStockOnly, sortBy]);

  // Dynamic UPI Payment Link & QR String
  const upiPayString = useMemo(() => {
    const upi = (storeData?.upiId || '').trim();
    if (!upi) return '';
    const storeName = encodeURIComponent(storeData?.name || 'BusySync Merchant');
    return `upi://pay?pa=${upi}&pn=${storeName}&am=${grandTotal.toFixed(2)}&cu=INR&tn=MiniStoreOrder`;
  }, [storeData?.upiId, storeData?.name, grandTotal]);

  // 1-Tap Shareable Product Poster / Card on WhatsApp
  const handleShareProductWhatsApp = (item) => {
    const storeName = storeData?.name || 'BusySync Digital Mini-Store';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const baseUrl = (storeData?.publicBaseUrl && !storeData.publicBaseUrl.includes('localhost'))
      ? storeData.publicBaseUrl
      : (origin.includes('localhost') ? 'https://passbook.busysync.in' : origin);
    const storeUrl = `${baseUrl}/store/${encodeURIComponent(activeCompanyCode)}?item=${encodeURIComponent(item.itemCode)}`;
    const discountText = item.mrp > item.salePrice ? ` (MRP: ~₹${item.mrp}~ | ${item.discountPct}% OFF)` : '';
    const stockBadge = item.stock > 5 ? `🟢 In Stock (${item.stock} units)` : (item.stock > 0 ? `🟡 Only ${item.stock} left!` : '🔴 Out of Stock (Pre-order Available)');

    const message = 
`✨ *${storeName}* - खास ऑफर!
━━━━━━━━━━━━━━━━━━━━
🛍️ *${item.name}*
💵 विशेष किंमत: *${fmtCurr(item.salePrice)}*${discountText}
📦 पॅकिंग: ${item.unit}
📊 शिल्लक स्टॉक: ${stockBadge}
━━━━━━━━━━━━━━━━━━━━
👉 थेट ऑर्डर करण्यासाठी खालील लिंकवर क्लिक करा:
${storeUrl}

_ऑर्डर करा आणि घरपोच जलद डिलिव्हरी मिळवा!_`;

    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    try {
      navigator.clipboard?.writeText(storeUrl);
    } catch (_) {}
    window.open(waUrl, '_blank');
    toast.success(`Opening WhatsApp to share ${item.name}!`, { icon: '📤' });
  };

  // Validation
  const validateCustomer = () => {
    if (!customer.name.trim()) {
      toast.error('Please enter your full name');
      return false;
    }
    const cleanPh = customer.phone.replace(/[^0-9]/g, '');
    if (cleanPh.length < 10) {
      toast.error('Please enter a valid 10-digit mobile number');
      return false;
    }
    if (orderType === 'DELIVERY' && !customer.address.trim()) {
      toast.error('Please enter your delivery address');
      return false;
    }
    if (subtotal < (storeData?.minOrderAmount || 100)) {
      toast.error(`Minimum order amount is ₹${storeData?.minOrderAmount || 100}`);
      return false;
    }
    return true;
  };

  // Remember customer details
  const saveCustomerPreferences = () => {
    try {
      localStorage.setItem('busysync_shopper_name', customer.name);
      localStorage.setItem('busysync_shopper_phone', customer.phone);
      localStorage.setItem('busysync_shopper_address', customer.address);
      localStorage.setItem('busysync_shopper_area', customer.area);
      localStorage.setItem('busysync_shopper_pincode', customer.pincode);
    } catch (_) {}
  };

  // Build Pre-formatted Marathi / English Order Summary ready to send on WhatsApp
  const formatWhatsAppOrderSummary = (orderId, pickupOtp = null) => {
    const itemsLines = cartItems.map((it, idx) => 
      `${idx + 1}. ${it.name} (${it.unit}) x ${it.qty} = ₹${(it.qty * it.salePrice).toLocaleString('en-IN')}`
    ).join('\n');

    const deliveryMarathi = orderType === 'PICKUP' ? 'स्टोअर पिकअप' : 'होम डिलिव्हरी';

    return `🛒 *नवीन ऑर्डर!*\n` +
`━━━━━━━━━━━━━━━━━━━━\n` +
itemsLines +
`\n━━━━━━━━━━━━━━━━━━━━\n` +
`💵 *एकूण: ₹${grandTotal.toLocaleString('en-IN')}* | डिलिव्हरी: *${deliveryMarathi}*\n` +
(orderType === 'PICKUP' && pickupOtp ? `🔑 *पिकअप कोड (OTP): ${pickupOtp}*\n` : '') +
`👤 *ग्राहक:* ${customer.name.trim()} (📞 ${customer.phone.trim()})\n` +
(orderType === 'DELIVERY' ? `📍 *पत्ता:* ${customer.address.trim()}${customer.area ? `, ${customer.area.trim()}` : ''}\n` : '') +
`💳 *पेमेंट:* ${paymentMode === 'UPI_QR' ? `Instant UPI ${customerUtr ? `(UTR: ${customerUtr})` : ''}` : (paymentMode === 'COD' ? 'Cash on Delivery' : paymentMode)}\n` +
(customer.instructions ? `📝 *टीप:* ${customer.instructions}\n` : '') +
`━━━━━━━━━━━━━━━━━━━━\n` +
`⚡ _BusySync WhatsApp Mini-Store_`;
  };

  // 1-Click WhatsApp Order Push Handler
  const handleWhatsAppOrder = async () => {
    if (!validateCustomer()) return;
    saveCustomerPreferences();
    setSubmittingOrder(true);

    try {
      const res = await fetch(`/api/store/${encodeURIComponent(activeCompanyCode)}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer,
          items: cartItems,
          orderType,
          paymentMode,
          source: 'WHATSAPP_LINK',
          utrNumber: customerUtr,
          notes: customer.instructions
        })
      });
      const data = await res.json();
      const orderId = data.orderId || `ORD-${Date.now().toString().slice(-4)}`;
      const pickupOtp = data.order?.pickupOtp || data.pickupOtp || (orderType === 'PICKUP' ? '4829' : null);

      const message = formatWhatsAppOrderSummary(orderId, pickupOtp);
      const merchantPhone = (storeData?.phone || '').replace(/[^0-9]/g, '');
      const targetPhone = merchantPhone ? (merchantPhone.length === 10 ? `91${merchantPhone}` : merchantPhone) : '';
      const waUrl = targetPhone ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;

      clearCart();
      setShowCheckoutModal(false);
      setShowCartDrawer(false);
      setOrderPlacedSuccess({
        orderId,
        grandTotal,
        paymentMode,
        customer,
        orderType,
        pickupOtp,
        waUrl,
        rawMessage: message
      });

      // Automatically open customer's WhatsApp with pre-formatted order summary
      window.open(waUrl, '_blank');
    } catch (err) {
      console.error('WhatsApp order error:', err);
      toast.error('Failed to submit order. Please try again.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Direct Web Checkout Handler
  const handleDirectWebOrder = async () => {
    if (!validateCustomer()) return;
    saveCustomerPreferences();
    setSubmittingOrder(true);

    try {
      const res = await fetch(`/api/store/${encodeURIComponent(activeCompanyCode)}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer,
          items: cartItems,
          orderType,
          paymentMode,
          source: 'WEB_CATALOG',
          utrNumber: customerUtr,
          notes: customer.instructions
        })
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to submit order');
      }

      const orderId = data.orderId;
      const pickupOtp = data.order?.pickupOtp || data.pickupOtp || (orderType === 'PICKUP' ? '4829' : null);
      const message = formatWhatsAppOrderSummary(orderId, pickupOtp);
      const merchantPhone = (storeData?.phone || '').replace(/[^0-9]/g, '');
      const targetPhone = merchantPhone ? (merchantPhone.length === 10 ? `91${merchantPhone}` : merchantPhone) : '';
      const waUrl = targetPhone ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;

      clearCart();
      setShowCheckoutModal(false);
      setShowCartDrawer(false);
      setOrderPlacedSuccess({
        orderId: data.orderId,
        grandTotal,
        paymentMode,
        customer,
        orderType,
        pickupOtp,
        waUrl,
        rawMessage: message
      });
      toast.success('Order placed successfully!');
    } catch (err) {
      console.error('Direct order error:', err);
      toast.error(err.message || 'Failed to place order');
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-primary, #09090b)',
      color: 'var(--text-primary, #f4f4f5)',
      fontFamily: 'var(--font-body, "Inter", -apple-system, sans-serif)',
      paddingBottom: cartItemCount > 0 ? 110 : 40
    }}>
      <Toaster position="top-center" />

      {/* ── TOP NOTIFICATION / PROMO BAR ── */}
      <div style={{
        background: 'linear-gradient(90deg, #1d4ed8 0%, #2563eb 50%, #0284c7 100%)',
        color: '#ffffff',
        padding: '7px 16px',
        fontSize: '0.80rem',
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        letterSpacing: '0.01em',
        textAlign: 'center'
      }}>
        <Sparkles size={14} />
        <span>{storeData?.bannerText || '⚡ Free express home delivery & 1-click WhatsApp ordering available!'}</span>
      </div>

      {/* ── STORE HERO HEADER (MATCHED SYSTEM UI) ── */}
      <header style={{
        padding: '1.25rem 1rem',
        maxWidth: 1140,
        margin: '0 auto'
      }}>
        <div className="content-card" style={{ padding: '1.25rem 1.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-xl)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
            
            {/* Store Branding */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <div style={{
                width: 58,
                height: 58,
                borderRadius: 'var(--radius-lg)',
                background: 'var(--badge-green-bg)',
                color: 'var(--badge-green-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: 'var(--shadow-sm)',
                flexShrink: 0
              }}>
                <Store size={30} />
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <h1 className="page-title" style={{ margin: 0, fontSize: '1.4rem' }}>
                    {storeData?.name || 'BusySync Digital Mini-Store'}
                  </h1>
                  <span className="badge badge-success">
                    <ShieldCheck size={12} /> Verified Merchant
                  </span>
                </div>
                
                <p className="page-subtitle" style={{ margin: '0.2rem 0 0 0', fontSize: '0.84rem' }}>
                  {storeData?.tagline || 'Direct Live Inventory & WhatsApp Home Delivery'}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6, fontSize: '0.78rem', color: 'var(--text-tertiary)', flexWrap: 'wrap' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={13} color="var(--text-secondary)" />
                    {storeData?.address ? `${storeData.address}, ${storeData.city || ''} ${storeData.pincode || ''}` : 'Main Market Yard'}
                  </span>
                  {storeData?.gstin && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Tag size={13} color="var(--text-secondary)" /> GSTIN: {storeData.gstin}
                    </span>
                  )}
                </div>

                {/* B2B Dynamic Pricing Tier Indicator / Login */}
                <div style={{ marginTop: 8 }}>
                  {customerParty ? (
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      background: 'var(--badge-sky-bg)',
                      border: '1px solid var(--border-subtle)',
                      padding: '3px 10px',
                      borderRadius: 20
                    }}>
                      <span style={{ fontSize: '0.76rem', color: 'var(--badge-sky-text)', fontWeight: 800 }}>
                        🏷️ {customerParty.tierName} Dynamic Pricing Active ({customerParty.name})
                      </span>
                      <button
                        onClick={() => {
                          setCustomerParty(null);
                          fetchCatalog('');
                          toast('Switched to default retail prices');
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-tertiary)',
                          fontSize: '0.70rem',
                          cursor: 'pointer',
                          padding: '0 2px',
                          textDecoration: 'underline'
                        }}
                      >
                        [Log out]
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setShowPartyLoginModal(true)}
                      className="btn btn-secondary btn-sm"
                      style={{ borderRadius: 20, padding: '0.25rem 0.75rem', fontSize: '0.75rem' }}
                    >
                      <Tag size={12} /> Wholesale Dealer / Farmer Login (Special Rates)
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Action Pills on Header Right */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {/* Share Storefront Button */}
              <button
                type="button"
                onClick={() => {
                  const origin = typeof window !== 'undefined' ? window.location.origin : '';
                  const baseUrl = (storeData?.publicBaseUrl && !storeData.publicBaseUrl.includes('localhost'))
                    ? storeData.publicBaseUrl
                    : (origin.includes('localhost') ? 'https://passbook.busysync.in' : origin);
                  const shareUrl = `${baseUrl}/store/${encodeURIComponent(activeCompanyCode)}`;
                  const shareMsg = `Namaste! 🙏\nCheck out *${storeData?.name || 'BusySync Store'}* digital catalog & live stock online:\n${shareUrl}`;
                  if (navigator.share) {
                    navigator.share({ title: storeData?.name || 'Store Catalog', text: shareMsg, url: shareUrl }).catch(() => {});
                  } else {
                    navigator.clipboard?.writeText(shareUrl);
                    toast.success('Store link copied to clipboard!', { icon: '📋' });
                    window.open(`https://wa.me/?text=${encodeURIComponent(shareMsg)}`, '_blank');
                  }
                }}
                className="btn btn-secondary btn-sm"
                title="Share store catalog with customers & friends"
              >
                <Share2 size={14} color="#3b82f6" /> Share Store
              </button>

              {storeData?.phone && (
                <a
                  href={`https://wa.me/91${storeData.phone.replace(/[^0-9]/g, '').slice(-10)}?text=${encodeURIComponent(`Namaste ${storeData.name}! I am browsing your digital store catalog.`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  <MessageSquare size={14} color="#25d366" /> WhatsApp Store
                </a>
              )}

              {cartItemCount > 0 && (
                <button
                  onClick={() => setShowCartDrawer(true)}
                  className="btn btn-primary btn-sm"
                >
                  <ShoppingBag size={14} /> Cart ({cartItemCount}) • {fmtCurr(subtotal)}
                </button>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT CONTAINER ── */}
      <main style={{ maxWidth: 1140, margin: '0 auto', padding: '0 1rem' }}>
        
        {/* ── SEARCH & FILTER CONTROLS BAR ── */}
        <div className="content-card" style={{ padding: '0.85rem 1.15rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search size={15} color="var(--text-tertiary)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search products by name, brand or category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                paddingLeft: '34px',
                paddingRight: searchQuery ? '30px' : '12px',
                boxSizing: 'border-box'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'flex',
                  alignItems: 'center'
                }}
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{ fontSize: '0.82rem' }}
            >
              <option value="DEFAULT">Sort: Recommended</option>
              <option value="PRICE_ASC">Price: Low to High</option>
              <option value="PRICE_DESC">Price: High to Low</option>
              <option value="DISCOUNT">Biggest Discount %</option>
            </select>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.80rem', fontWeight: 600, color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                className="custom-toggle"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
              />
              <span>In-Stock Only</span>
            </label>
          </div>
        </div>

        {/* ── CATEGORY PILL NAVIGATION BAR ── */}
        {categories.length > 0 && (
          <div style={{
            display: 'flex',
            gap: '0.5rem',
            overflowX: 'auto',
            paddingBottom: '0.75rem',
            marginBottom: '1.25rem',
            scrollbarWidth: 'none'
          }}>
            {categories.map(cat => {
              const active = selectedCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`store-category-pill ${active ? 'active' : ''}`}
                >
                  <span>{cat.name === 'ALL' ? 'All Products' : cat.name}</span>
                  {cat.count > 0 && (
                    <span style={{
                      fontSize: '0.70rem',
                      opacity: 0.85,
                      padding: '1px 5px',
                      borderRadius: 10,
                      background: active ? 'rgba(255,255,255,0.2)' : 'var(--border-subtle)'
                    }}>
                      {cat.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* ── PRODUCT CATALOG GRID (MATCHED SYSTEM UI) ── */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '4rem 1rem' }}>
            <div className="loader" style={{ margin: '0 auto 1rem auto' }}></div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Loading live stock from BUSY ERP...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="content-card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', borderStyle: 'dashed' }}>
            <ShoppingBag size={40} color="var(--text-tertiary)" style={{ margin: '0 auto 0.75rem auto' }} />
            <h3 style={{ fontSize: '1.05rem', margin: '0 0 0.35rem 0', color: 'var(--text-primary)' }}>No products found</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
              Try adjusting your search query or category filters.
            </p>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: '1rem'
          }}>
            {filteredItems.map(item => {
              const inCartItem = cart[item.itemCode];
              const qtyInCart = inCartItem ? inCartItem.qty : 0;

              return (
                <div key={item.id || item.itemCode} className="product-card-unified">
                  <div>
                    {/* Category Pill & Real-Time Godown Stock Badges directly from BUSY */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem', flexWrap: 'wrap', gap: 6 }}>
                      <span className="badge badge-neutral" style={{ fontSize: '0.68rem' }}>
                        {item.category}
                      </span>

                      {item.stock > 5 ? (
                        <span className="badge badge-success" style={{ fontSize: '0.70rem' }}>
                          🟢 In Stock ({item.stock} {item.unit} in {item.godownName || 'Main Godown'})
                        </span>
                      ) : item.stock > 0 ? (
                        <span className="badge badge-warning" style={{ fontSize: '0.70rem' }}>
                          🟡 Low Stock (Only {item.stock} left!)
                        </span>
                      ) : (
                        <span className="badge badge-danger" style={{ fontSize: '0.70rem' }}>
                          🔴 Out of Stock
                        </span>
                      )}
                    </div>

                    {/* Product Name & Pack Size */}
                    <h3 style={{
                      margin: '0 0 4px 0',
                      fontSize: '0.96rem',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      lineHeight: 1.35,
                      minHeight: 40
                    }}>
                      {item.name}
                    </h3>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: 12 }}>
                      Pack Size: <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{item.unit}</span>
                      {item.hsnCode && <span> • HSN: {item.hsnCode}</span>}
                    </div>
                  </div>

                  {/* Pricing Block & Add to Cart Controls */}
                  <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                    {/* Customer-Specific Dynamic Pricing Tier tag */}
                    {item.isB2BDiscounted && (
                      <div style={{ marginBottom: 6 }}>
                        <span className="badge badge-info" style={{ fontSize: '0.68rem', padding: '2px 6px' }}>
                          🏷️ {item.priceTier} Rate (Retail: {fmtCurr(item.retailSalePrice)})
                        </span>
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                      <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {fmtCurr(item.salePrice)}
                      </span>
                      {item.mrp > item.salePrice && (
                        <span style={{ fontSize: '0.80rem', color: 'var(--text-tertiary)', textDecoration: 'line-through' }}>
                          {fmtCurr(item.mrp)}
                        </span>
                      )}
                      {item.discountPct > 0 && (
                        <span className="badge badge-success" style={{ fontSize: '0.68rem', padding: '1px 5px' }}>
                          {item.discountPct}% OFF
                        </span>
                      )}
                    </div>

                    {/* Dual Action: Add / Pre-order + 1-Tap Share on WhatsApp */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {qtyInCart === 0 ? (
                        item.stock <= 0 ? (
                          <button
                            onClick={() => {
                              addToCart(item);
                              toast.success(`Pre-order booked for ${item.name}! Packed on fresh arrival.`, { icon: '📦' });
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 1, color: 'var(--accent-warning)', border: '1px solid var(--border-subtle)' }}
                          >
                            <Sparkles size={14} /> Pre-order
                          </button>
                        ) : (
                          <button
                            onClick={() => addToCart(item)}
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1 }}
                          >
                            <Plus size={15} /> ADD TO CART
                          </button>
                        )
                      ) : (
                        <div style={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--accent-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '3px 6px'
                        }}>
                          <button
                            onClick={() => updateCartQty(item.itemCode, -1)}
                            className="btn btn-ghost btn-sm"
                            style={{ width: 28, height: 28, padding: 0 }}
                          >
                            <Minus size={13} />
                          </button>
                          <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                            {qtyInCart}
                          </span>
                          <button
                            onClick={() => updateCartQty(item.itemCode, 1)}
                            className="btn btn-primary btn-sm"
                            style={{ width: 28, height: 28, padding: 0 }}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      )}

                      {/* 1-Tap Share on WhatsApp */}
                      <button
                        onClick={() => handleShareProductWhatsApp(item)}
                        title="Share Product Poster on WhatsApp"
                        className="btn btn-ghost btn-sm"
                        style={{ border: '1px solid var(--border-subtle)', whiteSpace: 'nowrap' }}
                      >
                        <MessageSquare size={14} color="#25d366" /> Share
                      </button>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}

      </main>

      {/* ── FLOATING BOTTOM CART BAR (SYSTEM UI ELEVATED GLASS PILL) ── */}
      {cartItemCount > 0 && !showCartDrawer && !showCheckoutModal && !orderPlacedSuccess && (
        <div className="store-floating-cart-bar">
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span className="badge badge-info" style={{ fontSize: '0.72rem' }}>
                {cartItemCount} {cartItemCount === 1 ? 'ITEM' : 'ITEMS'}
              </span>
              <span style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {fmtCurr(subtotal)}
              </span>
            </div>
            {totalSavings > 0 && (
              <div style={{ fontSize: '0.70rem', color: 'var(--accent-success)', fontWeight: 600 }}>
                ✓ You save {fmtCurr(totalSavings)} on this order
              </div>
            )}
          </div>

          <button
            onClick={() => setShowCartDrawer(true)}
            className="btn btn-primary btn-sm"
            style={{ borderRadius: 'var(--radius-lg)', padding: '0.6rem 1.25rem' }}
          >
            <span>View Cart & Checkout</span>
            <ChevronRight size={15} />
          </button>
        </div>
      )}

      {/* ── CART DRAWER MODAL (MATCHED SYSTEM UI) ── */}
      {showCartDrawer && (
        <div className="modal-overlay" style={{ justifyContent: 'flex-end', padding: 0 }}>
          <div style={{
            width: '100%',
            maxWidth: 460,
            background: 'var(--bg-secondary)',
            borderLeft: '1px solid var(--border-subtle)',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-lg)'
          }}>
            {/* Header */}
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShoppingBag size={18} color="var(--accent-primary)" />
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Your Shopping Cart ({cartItemCount})
                </h2>
              </div>
              <button
                onClick={() => setShowCartDrawer(false)}
                className="btn btn-ghost btn-sm"
                style={{ padding: 4 }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Free Delivery Bar */}
            {amountNeededForFreeDelivery > 0 ? (
              <div style={{
                background: 'var(--badge-amber-bg)',
                borderBottom: '1px solid var(--border-subtle)',
                padding: '0.55rem 1rem',
                fontSize: '0.76rem',
                color: 'var(--badge-amber-text)',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                <Truck size={15} />
                <span>Add <strong>{fmtCurr(amountNeededForFreeDelivery)}</strong> more to unlock <strong>FREE Delivery</strong>!</span>
              </div>
            ) : (
              <div style={{
                background: 'var(--badge-green-bg)',
                borderBottom: '1px solid var(--border-subtle)',
                padding: '0.55rem 1rem',
                fontSize: '0.76rem',
                color: 'var(--badge-green-text)',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                <CheckCircle2 size={15} />
                <span>🎉 Unlocked <strong>FREE Delivery</strong> on this order!</span>
              </div>
            )}

            {/* Items List */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.25rem' }}>
              {cartItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-secondary)' }}>
                  <ShoppingBag size={40} style={{ margin: '0 auto 0.75rem auto', opacity: 0.5 }} />
                  <p>Your shopping cart is empty</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {cartItems.map(item => (
                    <div
                      key={item.itemCode}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '0.75rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          {item.unit} • {fmtCurr(item.salePrice)}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          onClick={() => updateCartQty(item.itemCode, -1)}
                          className="btn btn-ghost btn-sm"
                          style={{ width: 26, height: 26, padding: 0 }}
                        >
                          <Minus size={12} />
                        </button>
                        <span style={{ fontSize: '0.82rem', fontWeight: 800, minWidth: 18, textAlign: 'center' }}>
                          {item.qty}
                        </span>
                        <button
                          onClick={() => updateCartQty(item.itemCode, 1)}
                          className="btn btn-primary btn-sm"
                          style={{ width: 26, height: 26, padding: 0 }}
                        >
                          <Plus size={12} />
                        </button>
                        <button
                          onClick={() => removeCartItem(item.itemCode)}
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-danger)', width: 26, height: 26, padding: 0 }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Summary & Checkout CTA */}
            {cartItems.length > 0 && (
              <div style={{
                padding: '1rem 1.25rem',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--bg-secondary)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 4 }}>
                  <span>Subtotal:</span>
                  <span>{fmtCurr(subtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 4 }}>
                  <span>Delivery Fee:</span>
                  <span style={{ color: deliveryFee === 0 ? 'var(--accent-success)' : 'var(--text-primary)' }}>
                    {deliveryFee === 0 ? 'FREE' : fmtCurr(deliveryFee)}
                  </span>
                </div>
                {totalSavings > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--accent-success)', marginBottom: 6 }}>
                    <span>Savings:</span>
                    <span>- {fmtCurr(totalSavings)}</span>
                  </div>
                )}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 800,
                  fontSize: '1.05rem',
                  color: 'var(--text-primary)',
                  paddingTop: 8,
                  borderTop: '1px solid var(--border-subtle)',
                  marginBottom: 12
                }}>
                  <span>Grand Total:</span>
                  <span style={{ color: 'var(--accent-info)' }}>{fmtCurr(grandTotal)}</span>
                </div>

                <button
                  onClick={() => {
                    setShowCartDrawer(false);
                    setShowCheckoutModal(true);
                  }}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '0.75rem', fontSize: '0.90rem' }}
                >
                  Proceed to Checkout <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CHECKOUT MODAL (MATCHED SYSTEM UI) ── */}
      {showCheckoutModal && (
        <div className="modal-overlay">
          <div className="content-card" style={{ maxWidth: 520, width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: 0 }}>
            {/* Modal Header */}
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-secondary)'
            }}>
              <div>
                <h3 className="content-card-title" style={{ margin: 0, fontSize: '1.1rem' }}>
                  Complete Your Order
                </h3>
                <p className="page-subtitle" style={{ margin: '0.2rem 0 0 0' }}>
                  Fast WhatsApp Order Push & Instant BUSY Sync
                </p>
              </div>
              <button
                onClick={() => setShowCheckoutModal(false)}
                className="btn btn-ghost btn-sm"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem' }}>
              
              {/* Step 1: Order Type (Delivery vs Store Pickup) */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.45rem' }}>
                  1. Choose Order Method
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <button
                    type="button"
                    onClick={() => setOrderType('DELIVERY')}
                    style={{
                      background: orderType === 'DELIVERY' ? 'var(--badge-green-bg)' : 'var(--bg-primary)',
                      border: orderType === 'DELIVERY' ? '2px solid var(--accent-success)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.75rem',
                      color: orderType === 'DELIVERY' ? 'var(--accent-success)' : 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <Truck size={18} />
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>Home Delivery</div>
                      <div style={{ fontSize: '0.70rem', color: 'var(--text-tertiary)' }}>Direct to door</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderType('PICKUP')}
                    style={{
                      background: orderType === 'PICKUP' ? 'var(--badge-sky-bg)' : 'var(--bg-primary)',
                      border: orderType === 'PICKUP' ? '2px solid var(--accent-info)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.75rem',
                      color: orderType === 'PICKUP' ? 'var(--accent-info)' : 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <Store size={18} />
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>Store Pickup</div>
                      <div style={{ fontSize: '0.70rem', color: 'var(--text-tertiary)' }}>Click & Collect in 15s</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Step 2: Customer Contact & Delivery Details */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.45rem' }}>
                  2. Contact & Address Details
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '0.65rem' }}>
                  <div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: 2 }}>Full Name *</span>
                    <input
                      type="text"
                      placeholder="e.g. Ramesh Patel"
                      value={customer.name}
                      onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                      style={{ width: '100%', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: 2 }}>Mobile (WhatsApp) *</span>
                    <input
                      type="tel"
                      placeholder="e.g. 9876543210"
                      value={customer.phone}
                      onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                      style={{ width: '100%', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                {orderType === 'DELIVERY' && (
                  <>
                    <div style={{ marginBottom: '0.65rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: 2 }}>Delivery Address *</span>
                      <textarea
                        rows={2}
                        placeholder="House / Street / Landmark"
                        value={customer.address}
                        onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                        style={{ width: '100%', resize: 'none', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '0.65rem' }}>
                      <div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: 2 }}>Area / Colony</span>
                        <input
                          type="text"
                          placeholder="e.g. Shivaji Nagar"
                          value={customer.area}
                          onChange={(e) => setCustomer({ ...customer, area: e.target.value })}
                          style={{ width: '100%', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: 2 }}>Pincode</span>
                        <input
                          type="text"
                          placeholder="e.g. 444001"
                          value={customer.pincode}
                          onChange={(e) => setCustomer({ ...customer, pincode: e.target.value })}
                          style={{ width: '100%', boxSizing: 'border-box' }}
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: 2 }}>Special Delivery Notes (Optional)</span>
                  <input
                    type="text"
                    placeholder="e.g. Call on arrival, leave with security"
                    value={customer.instructions}
                    onChange={(e) => setCustomer({ ...customer, instructions: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* Step 3: Payment Method */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.45rem' }}>
                  3. Payment Method
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('COD')}
                    style={{
                      background: paymentMode === 'COD' ? 'var(--badge-green-bg)' : 'var(--bg-primary)',
                      border: paymentMode === 'COD' ? '2px solid var(--accent-success)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.75rem',
                      color: paymentMode === 'COD' ? 'var(--accent-success)' : 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <IndianRupee size={18} />
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {orderType === 'PICKUP' ? 'Pay at Counter' : 'Cash on Delivery'}
                      </div>
                      <div style={{ fontSize: '0.70rem', color: 'var(--text-tertiary)' }}>Pay cash or UPI upon handover</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMode('UPI_QR')}
                    style={{
                      background: paymentMode === 'UPI_QR' ? 'var(--badge-sky-bg)' : 'var(--bg-primary)',
                      border: paymentMode === 'UPI_QR' ? '2px solid var(--accent-info)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.75rem',
                      color: paymentMode === 'UPI_QR' ? 'var(--accent-info)' : 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <QrCode size={18} />
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>Instant UPI / QR</div>
                      <div style={{ fontSize: '0.70rem', color: 'var(--text-tertiary)' }}>GPay, PhonePe, Paytm</div>
                    </div>
                  </button>
                </div>

                {/* Instant Dynamic UPI Apps & UTR */}
                {paymentMode === 'UPI_QR' && (
                  <div style={{
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '1rem',
                    textAlign: 'center',
                    marginBottom: '0.75rem'
                  }}>
                    {storeData?.upiId ? (
                      <>
                        <div style={{
                          display: 'inline-block',
                          background: '#ffffff',
                          padding: 10,
                          borderRadius: 10,
                          boxShadow: 'var(--shadow-sm)'
                        }}>
                          <QRCode value={upiPayString} size={125} />
                        </div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: 8 }}>
                          Scan to Pay exact {fmtCurr(grandTotal)}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: 2 }}>
                          UPI ID: <strong style={{ color: 'var(--accent-info)' }}>{storeData.upiId}</strong>
                        </div>

                        {/* Instant Dynamic Intent Buttons */}
                        <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                          <a
                            href={`upi://pay?pa=${encodeURIComponent(storeData.upiId)}&pn=${encodeURIComponent(storeData?.name || 'BusySync Merchant')}&am=${grandTotal.toFixed(2)}&cu=INR&tn=MiniStoreOrder`}
                            className="btn btn-secondary btn-sm"
                            style={{ textDecoration: 'none' }}
                          >
                            <Smartphone size={13} color="#4285f4" /> GPay
                          </a>

                          <a
                            href={`phonepe://pay?pa=${encodeURIComponent(storeData.upiId)}&pn=${encodeURIComponent(storeData?.name || 'BusySync Merchant')}&am=${grandTotal.toFixed(2)}&cu=INR&tn=MiniStoreOrder`}
                            className="btn btn-secondary btn-sm"
                            style={{ textDecoration: 'none' }}
                          >
                            <Smartphone size={13} color="#673ab7" /> PhonePe
                          </a>

                          <a
                            href={`paytmmp://pay?pa=${encodeURIComponent(storeData.upiId)}&pn=${encodeURIComponent(storeData?.name || 'BusySync Merchant')}&am=${grandTotal.toFixed(2)}&cu=INR&tn=MiniStoreOrder`}
                            className="btn btn-secondary btn-sm"
                            style={{ textDecoration: 'none' }}
                          >
                            <Smartphone size={13} color="#00baf2" /> Paytm
                          </a>
                        </div>
                      </>
                    ) : (
                      <div style={{ padding: '0.75rem', background: 'var(--bg-secondary)', borderRadius: '0.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        ⚠️ UPI Payment not configured by merchant. Please select Cash on Delivery or Pay at Counter.
                      </div>
                    )}

                    {/* Auto-UTR Confirmation Input */}
                    <div style={{ marginTop: 12, textAlign: 'left' }}>
                      <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: 2, fontWeight: 600 }}>
                        12-Digit UPI Transaction Reference / UTR
                      </label>
                      <input
                        type="text"
                        maxLength={12}
                        placeholder="e.g. 429810398210"
                        value={customerUtr}
                        onChange={(e) => setCustomerUtr(e.target.value.replace(/[^0-9]/g, ''))}
                        style={{ width: '100%', boxSizing: 'border-box', letterSpacing: '0.08em' }}
                      />
                      {customerUtr.length === 12 && (
                        <div style={{ fontSize: '0.70rem', color: 'var(--accent-success)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <CheckCircle2 size={12} /> 12-digit UTR captured for auto-reconciliation
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Order Total Review */}
              <div style={{
                background: 'var(--bg-primary)',
                borderRadius: 'var(--radius-md)',
                padding: '0.75rem 1rem',
                fontSize: '0.82rem',
                border: '1px solid var(--border-subtle)',
                marginBottom: '1rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', marginBottom: 2 }}>
                  <span>Subtotal ({cartItemCount} items):</span>
                  <span>{fmtCurr(subtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', marginBottom: 2 }}>
                  <span>Delivery Charge:</span>
                  <span style={{ color: deliveryFee === 0 ? 'var(--accent-success)' : 'var(--text-primary)' }}>
                    {deliveryFee === 0 ? 'FREE' : fmtCurr(deliveryFee)}
                  </span>
                </div>
                {totalSavings > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--accent-success)', marginBottom: 4 }}>
                    <span>Savings:</span>
                    <span>- {fmtCurr(totalSavings)}</span>
                  </div>
                )}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 800,
                  fontSize: '1rem',
                  color: 'var(--text-primary)',
                  paddingTop: 6,
                  borderTop: '1px solid var(--border-subtle)'
                }}>
                  <span>Final Total to Pay:</span>
                  <span style={{ color: 'var(--accent-info)' }}>{fmtCurr(grandTotal)}</span>
                </div>
              </div>

            </div>

            {/* Modal Actions: DUAL WORKFLOW */}
            <div style={{
              padding: '1rem 1.25rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-secondary)',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0.65rem'
            }}>
              <button
                type="button"
                onClick={handleWhatsAppOrder}
                disabled={submittingOrder}
                className="btn btn-success"
                style={{ padding: '0.70rem' }}
              >
                <MessageSquare size={16} /> 1-Click WhatsApp
              </button>

              <button
                type="button"
                onClick={handleDirectWebOrder}
                disabled={submittingOrder}
                className="btn btn-primary"
                style={{ padding: '0.70rem' }}
              >
                <CheckCircle2 size={16} /> Place Web Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ORDER SUCCESS MODAL (MATCHED SYSTEM UI) ── */}
      {orderPlacedSuccess && (
        <div className="modal-overlay">
          <div className="content-card" style={{ maxWidth: 460, width: '100%', padding: '1.75rem', textAlign: 'center' }}>
            <div style={{
              width: 58,
              height: 58,
              borderRadius: '50%',
              background: 'var(--badge-green-bg)',
              color: 'var(--badge-green-text)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1rem auto'
            }}>
              <Check size={32} />
            </div>

            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
              Order Received!
            </h2>
            <p className="page-subtitle" style={{ margin: '0 0 1.25rem 0' }}>
              Thank you, <strong>{orderPlacedSuccess.customer?.name}</strong>! Your order is being packed.
            </p>

            {/* Click & Collect Express Pickup Pass */}
            {orderPlacedSuccess.orderType === 'PICKUP' && (
              <div className="store-pickup-pass">
                <div style={{ fontSize: '0.75rem', color: 'var(--accent-info)', fontWeight: 800, letterSpacing: '0.08em', marginBottom: 2 }}>
                  ⚡ CLICK & COLLECT EXPRESS PICKUP PASS
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 8 }}>
                  काउंटरवर हा 4-अंकी कोड दाखवून 15 सेकंदात पार्सल मिळवा
                </div>

                {/* 4-Digit Glowing OTP */}
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '4px 18px',
                  background: 'var(--badge-sky-bg)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: 8
                }}>
                  <span style={{ fontSize: '1.85rem', fontWeight: 900, color: 'var(--accent-info)', letterSpacing: '0.20em' }}>
                    {orderPlacedSuccess.pickupOtp || '4829'}
                  </span>
                </div>

                {/* Barcode / QR display */}
                <div style={{
                  display: 'inline-block',
                  background: '#ffffff',
                  padding: 8,
                  borderRadius: 8,
                  boxShadow: 'var(--shadow-sm)',
                  marginBottom: 6
                }}>
                  <QRCode value={`PICKUP:${orderPlacedSuccess.orderId}:${orderPlacedSuccess.pickupOtp || '4829'}`} size={100} />
                </div>

                <div style={{ fontSize: '0.70rem', color: 'var(--text-tertiary)' }}>
                  Counter staff will scan this code to hand over packed goods in under 15 seconds.
                </div>
              </div>
            )}

            <div style={{
              background: 'var(--bg-primary)',
              borderRadius: 'var(--radius-md)',
              padding: '0.85rem 1rem',
              textAlign: 'left',
              marginBottom: '1.25rem',
              border: '1px solid var(--border-subtle)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 4 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Order Number:</span>
                <span style={{ color: 'var(--accent-info)', fontWeight: 800 }}>#{orderPlacedSuccess.orderId}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 4 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Total Payable:</span>
                <span style={{ color: 'var(--accent-success)', fontWeight: 800 }}>{fmtCurr(orderPlacedSuccess.grandTotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 4 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Order Method:</span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                  {orderPlacedSuccess.orderType === 'PICKUP' ? 'Store Pickup' : 'Home Delivery'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Payment Mode:</span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{orderPlacedSuccess.paymentMode}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {orderPlacedSuccess.waUrl && (
                <a
                  href={orderPlacedSuccess.waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-success"
                  style={{ textDecoration: 'none', padding: '0.70rem' }}
                >
                  <MessageSquare size={16} /> WhatsApp वर पाठवा (Push on WhatsApp)
                </a>
              )}

              <button
                onClick={() => {
                  setOrderPlacedSuccess(null);
                  fetchCatalog();
                }}
                className="btn btn-secondary"
                style={{ padding: '0.70rem' }}
              >
                Continue Browsing Store
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── WHOLESALE DEALER / FARMER PARTY LOGIN MODAL ── */}
      {showPartyLoginModal && (
        <div className="modal-overlay">
          <div className="content-card" style={{ maxWidth: 420, width: '100%', padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Tag size={18} color="var(--accent-info)" />
                <h3 className="content-card-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                  B2B Dealer / Farmer Login
                </h3>
              </div>
              <button
                onClick={() => setShowPartyLoginModal(false)}
                className="btn btn-ghost btn-sm"
              >
                <X size={16} />
              </button>
            </div>

            <p className="page-subtitle" style={{ margin: '0 0 1.25rem 0' }}>
              Enter your registered mobile number from <strong>BUSY ERP</strong> to automatically unlock party-specific wholesale discounts and dealer price lists.
            </p>

            <form onSubmit={handlePartyLogin}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem', fontWeight: 600 }}>
                  Registered Mobile Number
                </label>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={partyLoginPhone}
                  onChange={(e) => setPartyLoginPhone(e.target.value)}
                  autoFocus
                  style={{ width: '100%', boxSizing: 'border-box', letterSpacing: '0.04em' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.65rem' }}>
                <button
                  type="button"
                  onClick={() => setShowPartyLoginModal(false)}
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
                  Apply B2B Pricing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

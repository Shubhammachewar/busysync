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
  const activeCompanyCode = routeCode || searchParams.get('comp') || 'COMP0001';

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

  // Fetch store catalog
  const fetchCatalog = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/store/${encodeURIComponent(activeCompanyCode)}/catalog`);
      const data = await res.json();
      if (data.success) {
        setStoreData(data.store);
        setItems(data.items || []);
        setCategories(data.categories || []);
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
    const upi = storeData?.upiId || '8928313708@okaxis';
    const storeName = encodeURIComponent(storeData?.name || 'BusySync Merchant');
    return `upi://pay?pa=${upi}&pn=${storeName}&am=${grandTotal.toFixed(2)}&cu=INR&tn=MiniStoreOrder`;
  }, [storeData?.upiId, storeData?.name, grandTotal]);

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

  // 1-Click WhatsApp Order Handler
  const handleWhatsAppOrder = async () => {
    if (!validateCustomer()) return;
    saveCustomerPreferences();
    setSubmittingOrder(true);

    try {
      // 1. Submit order to backend
      const res = await fetch(`/api/store/${encodeURIComponent(activeCompanyCode)}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer,
          items: cartItems,
          orderType,
          paymentMode,
          source: 'WHATSAPP_LINK',
          notes: customer.instructions
        })
      });
      const data = await res.json();
      const orderId = data.orderId || `ORD-${Date.now().toString().slice(-4)}`;

      // 2. Build structured WhatsApp message
      const itemsList = cartItems.map((it, idx) => 
        `${idx + 1}. *${it.name}* (${it.unit})\n   ${it.qty} × ₹${it.salePrice} = *₹${(it.qty * it.salePrice).toFixed(2)}*`
      ).join('\n\n');

      const message = 
`🛍️ *NEW ORDER FROM DIGITAL STORE*
━━━━━━━━━━━━━━━━━━━━
Order ID: *#${orderId}*
👤 *Customer:* ${customer.name.trim()}
📞 *Mobile:* ${customer.phone.trim()}
📍 *Address:* ${customer.address.trim()}${customer.area ? `, ${customer.area.trim()}` : ''}
🚚 *Order Type:* ${orderType === 'PICKUP' ? '🏪 Self Store Pickup' : '🛵 Home Delivery'}
💳 *Payment:* ${paymentMode === 'UPI_QR' ? '⚡ UPI / Scan & Pay' : (paymentMode === 'COD' ? '💵 Cash on Delivery' : paymentMode)}
━━━━━━━━━━━━━━━━━━━━
📦 *ITEMS ORDERED:*
${itemsList}
━━━━━━━━━━━━━━━━━━━━
Subtotal: ₹${subtotal.toFixed(2)}
Delivery Fee: ${deliveryFee === 0 ? 'FREE' : `₹${deliveryFee.toFixed(2)}`}
${totalSavings > 0 ? `💰 Total Savings: ₹${totalSavings.toFixed(2)}\n` : ''}*GRAND TOTAL: ₹${grandTotal.toFixed(2)}*
━━━━━━━━━━━━━━━━━━━━
${customer.instructions ? `📝 *Special Note:* ${customer.instructions}\n` : ''}⚡ _Order placed via BusySync WhatsApp Mini-Store_`;

      const merchantPhone = (storeData?.phone || '8928313708').replace(/[^0-9]/g, '');
      const targetPhone = merchantPhone.length === 10 ? `91${merchantPhone}` : merchantPhone;
      const waUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(message)}`;

      // Clear cart & trigger success
      clearCart();
      setShowCheckoutModal(false);
      setShowCartDrawer(false);
      setOrderPlacedSuccess({
        orderId,
        grandTotal,
        paymentMode,
        customer,
        waUrl
      });

      // Open WhatsApp in new tab/app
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
          notes: customer.instructions
        })
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to submit order');
      }

      clearCart();
      setShowCheckoutModal(false);
      setShowCartDrawer(false);
      setOrderPlacedSuccess({
        orderId: data.orderId,
        grandTotal,
        paymentMode,
        customer,
        waUrl: null
      });
      toast.success('Order placed successfully!');
    } catch (err) {
      console.error('Direct order error:', err);
      toast.error(err.message || 'Failed to place order');
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Category Icon & Color Hash
  const getCategoryColor = (catName = '') => {
    const colors = [
      '#6366f1', '#10b981', '#f59e0b', '#ec4899', 
      '#38bdf8', '#8b5cf6', '#14b8a6', '#f97316'
    ];
    let hash = 0;
    for (let i = 0; i < catName.length; i++) hash += catName.charCodeAt(i);
    return colors[hash % colors.length];
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: '#0b0f19',
      color: '#f8fafc',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      paddingBottom: cartItemCount > 0 ? 110 : 40
    }}>
      <Toaster position="top-center" />

      {/* TOP NOTIFICATION / PROMO BAR */}
      <div style={{
        background: 'linear-gradient(90deg, #4f46e5 0%, #7c3aed 50%, #2563eb 100%)',
        color: '#ffffff',
        padding: '8px 16px',
        fontSize: '0.82rem',
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        letterSpacing: '0.01em',
        textAlign: 'center'
      }}>
        <Sparkles size={15} />
        <span>{storeData?.bannerText || '⚡ Free express home delivery & 1-click WhatsApp ordering available!'}</span>
      </div>

      {/* STORE HERO HEADER */}
      <header style={{
        background: '#111827',
        borderBottom: '1px solid #1f2937',
        padding: '24px 20px',
        position: 'relative'
      }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            
            {/* Store Branding */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 64,
                height: 64,
                borderRadius: 16,
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 24px rgba(16, 185, 129, 0.25)',
                color: '#fff',
                fontSize: 28,
                fontWeight: 800,
                flexShrink: 0
              }}>
                <Store size={32} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: '#f8fafc', letterSpacing: '-0.02em' }}>
                    {storeData?.name || 'BusySync Mini-Store'}
                  </h1>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#34d399',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    padding: '2px 8px',
                    borderRadius: 20,
                    fontSize: '0.72rem',
                    fontWeight: 700
                  }}>
                    <ShieldCheck size={12} /> Verified Merchant
                  </span>
                </div>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
                  {storeData?.tagline || 'Direct Live Inventory & WhatsApp Home Delivery'}
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8, fontSize: '0.78rem', color: '#64748b', flexWrap: 'wrap' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={13} color="#94a3b8" />
                    {storeData?.address ? `${storeData.address}, ${storeData.city || ''} ${storeData.pincode || ''}` : 'Akola Market'}
                  </span>
                  {storeData?.gstin && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Tag size={13} color="#94a3b8" /> GSTIN: {storeData.gstin}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Merchant Contact Action Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {storeData?.phone && (
                <>
                  <a
                    href={`tel:${storeData.phone}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: '#1f2937',
                      color: '#f8fafc',
                      border: '1px solid #374151',
                      padding: '8px 14px',
                      borderRadius: 10,
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      textDecoration: 'none',
                      transition: 'all 0.2s'
                    }}
                  >
                    <Phone size={14} color="#38bdf8" /> Call Store
                  </a>
                  <a
                    href={`https://wa.me/91${storeData.phone.replace(/[^0-9]/g, '').slice(-10)}?text=${encodeURIComponent(`Namaste ${storeData.name}! I am browsing your digital store catalog.`)}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: 'rgba(37, 211, 102, 0.15)',
                      color: '#25d366',
                      border: '1px solid rgba(37, 211, 102, 0.35)',
                      padding: '8px 14px',
                      borderRadius: 10,
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      textDecoration: 'none',
                      transition: 'all 0.2s'
                    }}
                  >
                    <MessageSquare size={14} /> WhatsApp Us
                  </a>
                </>
              )}

              {/* Status Badge */}
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: storeData?.isOpen ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                color: storeData?.isOpen ? '#10b981' : '#ef4444',
                padding: '8px 14px',
                borderRadius: 10,
                fontSize: '0.82rem',
                fontWeight: 700,
                border: storeData?.isOpen ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
              }}>
                <span style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: storeData?.isOpen ? '#10b981' : '#ef4444',
                  boxShadow: storeData?.isOpen ? '0 0 8px #10b981' : 'none'
                }} />
                {storeData?.isOpen ? 'Open For Orders' : 'Store Closed'}
              </div>
            </div>

          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '20px 16px' }}>

        {/* SEARCH & FILTERS BAR (STICKY) */}
        <div style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          background: 'rgba(11, 15, 25, 0.95)',
          backdropFilter: 'blur(10px)',
          padding: '12px 0 16px 0',
          borderBottom: '1px solid rgba(31, 41, 55, 0.6)'
        }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={18} color="#94a3b8" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search products by name, brand, or code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: 12,
                  padding: '12px 14px 12px 42px',
                  color: '#f8fafc',
                  fontSize: '0.9rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer'
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* In-Stock Filter Toggle */}
            <button
              onClick={() => setInStockOnly(!inStockOnly)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: inStockOnly ? 'rgba(16, 185, 129, 0.2)' : '#1e293b',
                color: inStockOnly ? '#34d399' : '#94a3b8',
                border: inStockOnly ? '1px solid #10b981' : '1px solid #334155',
                padding: '11px 16px',
                borderRadius: 12,
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <Check size={14} color={inStockOnly ? '#34d399' : 'transparent'} />
              In-Stock Only
            </button>

            {/* Sort Selector */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{
                background: '#1e293b',
                border: '1px solid #334155',
                borderRadius: 12,
                padding: '11px 14px',
                color: '#f8fafc',
                fontSize: '0.82rem',
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="DEFAULT">Recommended</option>
              <option value="PRICE_ASC">Price: Low to High</option>
              <option value="PRICE_DESC">Price: High to Low</option>
              <option value="DISCOUNT">Biggest Discount</option>
            </select>
          </div>

          {/* HORIZONTAL CATEGORY PILLS */}
          <div style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            paddingTop: 12,
            scrollbarWidth: 'none',
            msOverflowStyle: 'none'
          }}>
            <button
              onClick={() => setSelectedCategory('ALL')}
              style={{
                padding: '7px 14px',
                borderRadius: 20,
                fontSize: '0.78rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s',
                background: selectedCategory === 'ALL' ? '#6366f1' : '#1e293b',
                color: selectedCategory === 'ALL' ? '#fff' : '#94a3b8'
              }}
            >
              All Items ({items.length})
            </button>
            {categories.filter(c => c.name !== 'ALL').map(cat => {
              const active = selectedCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  onClick={() => setSelectedCategory(cat.name)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 20,
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.15s',
                    background: active ? '#6366f1' : '#1e293b',
                    color: active ? '#fff' : '#94a3b8'
                  }}
                >
                  {cat.name} ({cat.count})
                </button>
              );
            })}
          </div>
        </div>

        {/* LOADING SPINNER */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '80px 20px' }}>
            <div style={{
              width: 48,
              height: 48,
              border: '3px solid rgba(99, 102, 241, 0.2)',
              borderTopColor: '#6366f1',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
              margin: '0 auto 16px auto'
            }} />
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#f8fafc' }}>
              Loading Live Products...
            </div>
            <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: 4 }}>
              Connecting directly to BusySync catalog
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          /* EMPTY STATE */
          <div style={{
            textAlign: 'center',
            padding: '60px 20px',
            background: '#111827',
            borderRadius: 16,
            border: '1px dashed #374151',
            marginTop: 20
          }}>
            <ShoppingBag size={48} color="#64748b" style={{ margin: '0 auto 12px auto' }} />
            <h3 style={{ fontSize: '1.15rem', color: '#f8fafc', margin: '0 0 6px 0' }}>No products found</h3>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8', margin: '0 0 16px 0' }}>
              Try searching for a different keyword or select another category.
            </p>
            <button
              onClick={() => { setSearchQuery(''); setSelectedCategory('ALL'); setInStockOnly(false); }}
              style={{
                background: '#6366f1',
                color: '#fff',
                border: 'none',
                padding: '9px 18px',
                borderRadius: 10,
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          /* PRODUCT GRID */
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 16,
            marginTop: 18
          }}>
            {filteredItems.map(item => {
              const inCartItem = cart[item.itemCode];
              const qtyInCart = inCartItem ? inCartItem.qty : 0;
              const catColor = getCategoryColor(item.category);

              return (
                <div
                  key={item.id || item.itemCode}
                  style={{
                    background: '#131b2e',
                    border: '1px solid #1e293b',
                    borderRadius: 16,
                    padding: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'transform 0.15s, border-color 0.15s',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                >
                  {/* Category Pill & In-Stock indicator */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: `${catColor}20`,
                        color: catColor,
                        border: `1px solid ${catColor}40`
                      }}>
                        {item.category}
                      </span>
                      {item.stock > 0 ? (
                        <span style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 3 }}>
                          <Check size={12} /> {item.stock <= 5 ? `Only ${item.stock} left` : 'In Stock'}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 600 }}>
                          Out of Stock
                        </span>
                      )}
                    </div>

                    {/* Product Name & Pack Size */}
                    <h3 style={{
                      margin: '0 0 4px 0',
                      fontSize: '0.98rem',
                      fontWeight: 700,
                      color: '#f8fafc',
                      lineHeight: 1.35,
                      minHeight: 40
                    }}>
                      {item.name}
                    </h3>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 12 }}>
                      Pack Size: <span style={{ color: '#94a3b8', fontWeight: 600 }}>{item.unit}</span>
                      {item.hsnCode && <span> • HSN: {item.hsnCode}</span>}
                    </div>
                  </div>

                  {/* Pricing Block & Add to Cart Controls */}
                  <div style={{ paddingTop: 10, borderTop: '1px solid #1e293b' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
                      <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f8fafc' }}>
                        {fmtCurr(item.salePrice)}
                      </span>
                      {item.mrp > item.salePrice && (
                        <span style={{ fontSize: '0.82rem', color: '#64748b', textDecoration: 'line-through' }}>
                          {fmtCurr(item.mrp)}
                        </span>
                      )}
                      {item.discountPct > 0 && (
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: '#34d399',
                          background: 'rgba(16, 185, 129, 0.15)',
                          padding: '1px 6px',
                          borderRadius: 4
                        }}>
                          {item.discountPct}% OFF
                        </span>
                      )}
                    </div>

                    {/* Add Button or Counter */}
                    {qtyInCart === 0 ? (
                      <button
                        onClick={() => addToCart(item)}
                        disabled={item.stock <= 0 && false}
                        style={{
                          width: '100%',
                          background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                          color: '#fff',
                          border: 'none',
                          padding: '10px 14px',
                          borderRadius: 10,
                          fontSize: '0.88rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          cursor: 'pointer',
                          transition: 'opacity 0.2s',
                          boxShadow: '0 4px 12px rgba(99, 102, 241, 0.25)'
                        }}
                      >
                        <Plus size={16} /> ADD TO CART
                      </button>
                    ) : (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: '#1e293b',
                        border: '1px solid #4f46e5',
                        borderRadius: 10,
                        padding: '4px 8px'
                      }}>
                        <button
                          onClick={() => updateCartQty(item.itemCode, -1)}
                          style={{
                            background: '#334155',
                            color: '#f8fafc',
                            border: 'none',
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                          }}
                        >
                          <Minus size={15} />
                        </button>
                        <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#f8fafc' }}>
                          {qtyInCart}
                        </span>
                        <button
                          onClick={() => updateCartQty(item.itemCode, 1)}
                          style={{
                            background: '#4f46e5',
                            color: '#ffffff',
                            border: 'none',
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                          }}
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* FLOATING CART BAR (WHEN CART HAS ITEMS) */}
      {cartItemCount > 0 && !showCartDrawer && !showCheckoutModal && !orderPlacedSuccess && (
        <div style={{
          position: 'fixed',
          bottom: 18,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'calc(100% - 32px)',
          maxWidth: 650,
          background: 'linear-gradient(135deg, #1e1b4b 0%, #1e293b 100%)',
          border: '1px solid rgba(99, 102, 241, 0.4)',
          borderRadius: 16,
          padding: '12px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          boxShadow: '0 12px 36px rgba(0, 0, 0, 0.6), 0 0 20px rgba(99, 102, 241, 0.3)',
          zIndex: 90
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{
                background: '#4f46e5',
                color: '#fff',
                fontSize: '0.75rem',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: 12
              }}>
                {cartItemCount} {cartItemCount === 1 ? 'ITEM' : 'ITEMS'}
              </span>
              <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f8fafc' }}>
                {fmtCurr(subtotal)}
              </span>
            </div>
            {totalSavings > 0 && (
              <div style={{ fontSize: '0.72rem', color: '#34d399', fontWeight: 600, marginTop: 2 }}>
                ✓ You are saving {fmtCurr(totalSavings)} on this order
              </div>
            )}
          </div>

          <button
            onClick={() => setShowCartDrawer(true)}
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#ffffff',
              border: 'none',
              padding: '12px 22px',
              borderRadius: 12,
              fontSize: '0.92rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
            }}
          >
            <span>View Cart</span>
            <ChevronRight size={18} />
          </button>
        </div>
      )}

      {/* CART DRAWER / MODAL */}
      {showCartDrawer && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          justifyContent: 'flex-end',
          zIndex: 100
        }}>
          <div style={{
            width: '100%',
            maxWidth: 480,
            background: '#111827',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '-8px 0 32px rgba(0,0,0,0.5)'
          }}>
            {/* Header */}
            <div style={{
              padding: '18px 20px',
              borderBottom: '1px solid #1f2937',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ShoppingBag size={20} color="#6366f1" />
                <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#f8fafc' }}>
                  Your Shopping Cart ({cartItemCount})
                </h2>
              </div>
              <button
                onClick={() => setShowCartDrawer(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Free Delivery Bar */}
            {amountNeededForFreeDelivery > 0 ? (
              <div style={{
                background: 'rgba(245, 158, 11, 0.1)',
                borderBottom: '1px solid rgba(245, 158, 11, 0.2)',
                padding: '10px 16px',
                fontSize: '0.78rem',
                color: '#fbbf24',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                <Truck size={16} />
                <span>Add <strong>{fmtCurr(amountNeededForFreeDelivery)}</strong> more to get <strong>FREE Delivery</strong>!</span>
              </div>
            ) : (
              <div style={{
                background: 'rgba(16, 185, 129, 0.12)',
                borderBottom: '1px solid rgba(16, 185, 129, 0.2)',
                padding: '10px 16px',
                fontSize: '0.78rem',
                color: '#34d399',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                <CheckCircle2 size={16} />
                <span>🎉 Yay! You have unlocked <strong>FREE Delivery</strong>!</span>
              </div>
            )}

            {/* Items List */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
              {cartItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                  <ShoppingBag size={42} style={{ margin: '0 auto 12px auto' }} />
                  <p>Your cart is empty</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {cartItems.map(item => (
                    <div
                      key={item.itemCode}
                      style={{
                        background: '#1f2937',
                        border: '1px solid #374151',
                        borderRadius: 12,
                        padding: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>
                          {item.unit} • {fmtCurr(item.salePrice)}
                        </div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#38bdf8', marginTop: 4 }}>
                          {fmtCurr(item.qty * item.salePrice)}
                        </div>
                      </div>

                      {/* Quantity Controls */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          background: '#111827',
                          borderRadius: 8,
                          padding: 2
                        }}>
                          <button
                            onClick={() => updateCartQty(item.itemCode, -1)}
                            style={{
                              background: '#374151',
                              color: '#fff',
                              border: 'none',
                              width: 26,
                              height: 26,
                              borderRadius: 6,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            <Minus size={13} />
                          </button>
                          <span style={{ width: 28, textAlign: 'center', fontSize: '0.85rem', fontWeight: 700 }}>
                            {item.qty}
                          </span>
                          <button
                            onClick={() => updateCartQty(item.itemCode, 1)}
                            style={{
                              background: '#4f46e5',
                              color: '#fff',
                              border: 'none',
                              width: 26,
                              height: 26,
                              borderRadius: 6,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <button
                          onClick={() => removeCartItem(item.itemCode)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#ef4444',
                            cursor: 'pointer',
                            padding: 4
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Summary & Checkout Button */}
            {cartItems.length > 0 && (
              <div style={{
                padding: '16px 20px',
                borderTop: '1px solid #1f2937',
                background: '#131b2e'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#94a3b8', marginBottom: 6 }}>
                  <span>Items Subtotal:</span>
                  <span style={{ color: '#f8fafc', fontWeight: 600 }}>{fmtCurr(subtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#94a3b8', marginBottom: 6 }}>
                  <span>Estimated Delivery Fee:</span>
                  <span style={{ color: deliveryFee === 0 ? '#10b981' : '#f8fafc', fontWeight: 600 }}>
                    {deliveryFee === 0 ? 'FREE' : fmtCurr(deliveryFee)}
                  </span>
                </div>
                {totalSavings > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: '#34d399', marginBottom: 8 }}>
                    <span>Total Discount Savings:</span>
                    <span>- {fmtCurr(totalSavings)}</span>
                  </div>
                )}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '1.15rem',
                  fontWeight: 800,
                  color: '#f8fafc',
                  paddingTop: 8,
                  borderTop: '1px solid #1e293b',
                  marginBottom: 16
                }}>
                  <span>Estimated Total:</span>
                  <span style={{ color: '#38bdf8' }}>{fmtCurr(grandTotal)}</span>
                </div>

                <button
                  onClick={() => {
                    setShowCartDrawer(false);
                    setShowCheckoutModal(true);
                  }}
                  style={{
                    width: '100%',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: '#ffffff',
                    border: 'none',
                    padding: '13px',
                    borderRadius: 12,
                    fontSize: '0.95rem',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    boxShadow: '0 4px 16px rgba(16, 185, 129, 0.35)'
                  }}
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight size={18} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHECKOUT & SUBMISSION MODAL */}
      {showCheckoutModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.8)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          zIndex: 110,
          overflowY: 'auto'
        }}>
          <div style={{
            background: '#111827',
            border: '1px solid #374151',
            borderRadius: 20,
            width: '100%',
            maxWidth: 620,
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 24px 64px rgba(0,0,0,0.7)',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '18px 22px',
              borderBottom: '1px solid #1f2937',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#131b2e'
            }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#f8fafc' }}>
                  Complete Your Order
                </h2>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                  {storeData?.name || 'BusySync Merchant'} • {cartItemCount} items • {fmtCurr(grandTotal)}
                </p>
              </div>
              <button
                onClick={() => setShowCheckoutModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px 22px' }}>
              
              {/* Order Delivery Type Selection */}
              <div style={{ marginBottom: 18 }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 8, textTransform: 'uppercase' }}>
                  1. Delivery Option
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setOrderType('DELIVERY')}
                    style={{
                      background: orderType === 'DELIVERY' ? 'rgba(99, 102, 241, 0.15)' : '#1e293b',
                      border: orderType === 'DELIVERY' ? '2px solid #6366f1' : '1px solid #334155',
                      borderRadius: 12,
                      padding: '12px 14px',
                      color: orderType === 'DELIVERY' ? '#818cf8' : '#94a3b8',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <Truck size={20} color={orderType === 'DELIVERY' ? '#818cf8' : '#94a3b8'} />
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>Home Delivery</div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                        {deliveryFee === 0 ? 'FREE Delivery' : `+ ₹${deliveryFee} delivery fee`}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderType('PICKUP')}
                    style={{
                      background: orderType === 'PICKUP' ? 'rgba(16, 185, 129, 0.15)' : '#1e293b',
                      border: orderType === 'PICKUP' ? '2px solid #10b981' : '1px solid #334155',
                      borderRadius: 12,
                      padding: '12px 14px',
                      color: orderType === 'PICKUP' ? '#34d399' : '#94a3b8',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <Store size={20} color={orderType === 'PICKUP' ? '#34d399' : '#94a3b8'} />
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>Store Pickup</div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Collect from shop counter</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Customer Contact Details Form */}
              <div style={{ marginBottom: 18 }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 8, textTransform: 'uppercase' }}>
                  2. Contact & Address Details
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 10 }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Full Name *</span>
                    <input
                      type="text"
                      placeholder="e.g. Ramesh Patel"
                      value={customer.name}
                      onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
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
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Mobile Number (WhatsApp) *</span>
                    <input
                      type="tel"
                      placeholder="e.g. 9876543210"
                      value={customer.phone}
                      onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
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

                {orderType === 'DELIVERY' && (
                  <>
                    <div style={{ marginBottom: 10 }}>
                      <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Delivery Address (Flat / House / Street / Landmark) *</span>
                      <textarea
                        rows={2}
                        placeholder="e.g. Flat 301, Shree Ganesh Apt, Behind Bus Stand"
                        value={customer.address}
                        onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                        style={{
                          width: '100%',
                          background: '#1e293b',
                          border: '1px solid #334155',
                          borderRadius: 10,
                          padding: '10px 12px',
                          color: '#f8fafc',
                          fontSize: '0.85rem',
                          outline: 'none',
                          boxSizing: 'border-box',
                          resize: 'none'
                        }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 10 }}>
                      <div>
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Area / Colony</span>
                        <input
                          type="text"
                          placeholder="e.g. Shivaji Nagar"
                          value={customer.area}
                          onChange={(e) => setCustomer({ ...customer, area: e.target.value })}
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
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Pincode</span>
                        <input
                          type="text"
                          placeholder="e.g. 444001"
                          value={customer.pincode}
                          onChange={(e) => setCustomer({ ...customer, pincode: e.target.value })}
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
                  </>
                )}

                <div>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Special Delivery Notes (Optional)</span>
                  <input
                    type="text"
                    placeholder="e.g. Please deliver before 4 PM, call on arrival"
                    value={customer.instructions}
                    onChange={(e) => setCustomer({ ...customer, instructions: e.target.value })}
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

              {/* Payment Mode Selection */}
              <div style={{ marginBottom: 18 }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 8, textTransform: 'uppercase' }}>
                  3. Payment Method
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('COD')}
                    style={{
                      background: paymentMode === 'COD' ? 'rgba(16, 185, 129, 0.15)' : '#1e293b',
                      border: paymentMode === 'COD' ? '2px solid #10b981' : '1px solid #334155',
                      borderRadius: 12,
                      padding: '10px 12px',
                      color: paymentMode === 'COD' ? '#34d399' : '#94a3b8',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <IndianRupee size={18} />
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f8fafc' }}>
                        {orderType === 'PICKUP' ? 'Pay on Pickup' : 'Cash on Delivery'}
                      </div>
                      <div style={{ fontSize: '0.70rem', color: '#94a3b8' }}>Pay cash or UPI to driver</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMode('UPI_QR')}
                    style={{
                      background: paymentMode === 'UPI_QR' ? 'rgba(56, 189, 248, 0.15)' : '#1e293b',
                      border: paymentMode === 'UPI_QR' ? '2px solid #38bdf8' : '1px solid #334155',
                      borderRadius: 12,
                      padding: '10px 12px',
                      color: paymentMode === 'UPI_QR' ? '#38bdf8' : '#94a3b8',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <QrCode size={18} />
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f8fafc' }}>Instant UPI / QR</div>
                      <div style={{ fontSize: '0.70rem', color: '#94a3b8' }}>Scan & Pay via any app</div>
                    </div>
                  </button>
                </div>

                {/* Live UPI QR Code Drawer if UPI selected */}
                {paymentMode === 'UPI_QR' && (
                  <div style={{
                    background: '#0d131f',
                    border: '1px solid #1e293b',
                    borderRadius: 14,
                    padding: 16,
                    textAlign: 'center',
                    marginBottom: 10
                  }}>
                    <div style={{
                      display: 'inline-block',
                      background: '#ffffff',
                      padding: 12,
                      borderRadius: 12,
                      boxShadow: '0 8px 24px rgba(0,0,0,0.4)'
                    }}>
                      <QRCode value={upiPayString} size={135} />
                    </div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f8fafc', marginTop: 10 }}>
                      Scan to Pay exact {fmtCurr(grandTotal)}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 2 }}>
                      UPI ID: <strong style={{ color: '#38bdf8' }}>{storeData?.upiId || '8928313708@okaxis'}</strong>
                    </div>

                    {/* Mobile UPI Intent Button */}
                    <div style={{ marginTop: 12 }}>
                      <a
                        href={upiPayString}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: '#38bdf8',
                          color: '#0f172a',
                          padding: '8px 16px',
                          borderRadius: 8,
                          fontSize: '0.78rem',
                          fontWeight: 800,
                          textDecoration: 'none'
                        }}
                      >
                        <Smartphone size={14} /> Open UPI App (GPay / PhonePe / Paytm)
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Order Summary Box */}
              <div style={{
                background: '#1e293b',
                borderRadius: 12,
                padding: '12px 16px',
                fontSize: '0.85rem',
                border: '1px solid #334155'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', marginBottom: 4 }}>
                  <span>Subtotal ({cartItemCount} items):</span>
                  <span style={{ color: '#f8fafc' }}>{fmtCurr(subtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', marginBottom: 4 }}>
                  <span>Delivery Charge:</span>
                  <span style={{ color: deliveryFee === 0 ? '#10b981' : '#f8fafc' }}>
                    {deliveryFee === 0 ? 'FREE' : fmtCurr(deliveryFee)}
                  </span>
                </div>
                {totalSavings > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#34d399', marginBottom: 6 }}>
                    <span>Savings:</span>
                    <span>- {fmtCurr(totalSavings)}</span>
                  </div>
                )}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 800,
                  fontSize: '1.05rem',
                  color: '#f8fafc',
                  paddingTop: 8,
                  borderTop: '1px solid #334155'
                }}>
                  <span>Final Total to Pay:</span>
                  <span style={{ color: '#38bdf8' }}>{fmtCurr(grandTotal)}</span>
                </div>
              </div>

            </div>

            {/* Modal Actions: DUAL WORKFLOW */}
            <div style={{
              padding: '16px 22px',
              borderTop: '1px solid #1f2937',
              background: '#131b2e',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12
            }}>
              {/* Button A: 1-Click WhatsApp Order */}
              <button
                type="button"
                onClick={handleWhatsAppOrder}
                disabled={submittingOrder}
                style={{
                  background: 'linear-gradient(135deg, #25d366 0%, #128c7e 100%)',
                  color: '#ffffff',
                  border: 'none',
                  padding: '12px 14px',
                  borderRadius: 12,
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: submittingOrder ? 'not-allowed' : 'pointer',
                  opacity: submittingOrder ? 0.7 : 1,
                  boxShadow: '0 4px 14px rgba(37, 211, 102, 0.35)'
                }}
              >
                <MessageSquare size={17} />
                <span>Order via WhatsApp</span>
              </button>

              {/* Button B: Direct Web Order */}
              <button
                type="button"
                onClick={handleDirectWebOrder}
                disabled={submittingOrder}
                style={{
                  background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                  color: '#ffffff',
                  border: 'none',
                  padding: '12px 14px',
                  borderRadius: 12,
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: submittingOrder ? 'not-allowed' : 'pointer',
                  opacity: submittingOrder ? 0.7 : 1,
                  boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
                }}
              >
                <CheckCircle2 size={17} />
                <span>Place Online Order</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ORDER PLACED SUCCESS MODAL */}
      {orderPlacedSuccess && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.85)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          zIndex: 120
        }}>
          <div style={{
            background: '#111827',
            border: '1px solid #10b981',
            borderRadius: 24,
            width: '100%',
            maxWidth: 500,
            padding: '32px 24px',
            textAlign: 'center',
            boxShadow: '0 24px 64px rgba(16, 185, 129, 0.25)'
          }}>
            <div style={{
              width: 72,
              height: 72,
              borderRadius: '50%',
              background: 'rgba(16, 185, 129, 0.15)',
              border: '2px solid #10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto',
              color: '#10b981'
            }}>
              <Check size={40} />
            </div>

            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#f8fafc', margin: '0 0 6px 0' }}>
              Order Received!
            </h2>
            <p style={{ fontSize: '0.88rem', color: '#94a3b8', margin: '0 0 20px 0' }}>
              Thank you, <strong>{orderPlacedSuccess.customer?.name}</strong>! Your order has been placed with <strong>{storeData?.name}</strong>.
            </p>

            <div style={{
              background: '#1e293b',
              borderRadius: 14,
              padding: '16px',
              textAlign: 'left',
              marginBottom: 20
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: 6 }}>
                <span style={{ color: '#94a3b8' }}>Order Number:</span>
                <span style={{ color: '#38bdf8', fontWeight: 800 }}>#{orderPlacedSuccess.orderId}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: 6 }}>
                <span style={{ color: '#94a3b8' }}>Total Payable:</span>
                <span style={{ color: '#10b981', fontWeight: 800 }}>{fmtCurr(orderPlacedSuccess.grandTotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: 6 }}>
                <span style={{ color: '#94a3b8' }}>Payment Mode:</span>
                <span style={{ color: '#f8fafc', fontWeight: 600 }}>{orderPlacedSuccess.paymentMode}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: '#94a3b8' }}>Estimated Delivery:</span>
                <span style={{ color: '#fbbf24', fontWeight: 600 }}>30 – 45 Mins</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {orderPlacedSuccess.waUrl && (
                <a
                  href={orderPlacedSuccess.waUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    background: 'linear-gradient(135deg, #25d366 0%, #128c7e 100%)',
                    color: '#ffffff',
                    padding: '12px',
                    borderRadius: 12,
                    fontSize: '0.9rem',
                    fontWeight: 800,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8
                  }}
                >
                  <MessageSquare size={18} /> Chat with Store on WhatsApp
                </a>
              )}

              <button
                onClick={() => {
                  setOrderPlacedSuccess(null);
                  fetchCatalog();
                }}
                style={{
                  background: '#1e293b',
                  color: '#f8fafc',
                  border: '1px solid #334155',
                  padding: '12px',
                  borderRadius: 12,
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Continue Browsing Store
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

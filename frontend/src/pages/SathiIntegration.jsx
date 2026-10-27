import React, { useState, useEffect } from 'react';
import { 
  Leaf, Search, CheckCircle, PackageSearch, 
  RefreshCw, Send, Save, ArrowRight, ShieldCheck, FileText, Settings, Key,
  AlertCircle, ListChecks
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const SathiIntegration = () => {
  const { _selectedCompany } = useAuth();
  const [activeTab, setActiveTab] = useState('pending');
  const [isLoading, setIsLoading] = useState(false);
  const [apiResponse, setApiResponse] = useState(null);

  // Helper to load/save from localStorage
  const loadLocal = (key, fallback) => localStorage.getItem(key) || fallback;
  const saveLocal = (key, value) => localStorage.setItem(key, value);

  // Settings Form
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [enableAutoPush, setEnableAutoPush] = useState(false);
  const [enableAutoReceive, setEnableAutoReceive] = useState(false);

  // Auto-Push Tracking
  const [pendingAutoSales, setPendingAutoSales] = useState([]);

  // Pending Orders Form
  const [searchBuyerCode, setSearchBuyerCode] = useState(loadLocal('sathi_buyerCode', ''));
  const [orders, setOrders] = useState([]);
  const [selectedOrders, setSelectedOrders] = useState(new Set()); // For Bulk Process

  // Mark Received Form
  const [mrVoucher, setMrVoucher] = useState('');
  const [mrOwnerCode, setMrOwnerCode] = useState(loadLocal('sathi_ownerCode', ''));
  const [mrStateCode, setMrStateCode] = useState(loadLocal('sathi_stateCode', '27'));
  const [mrLocationCode, setMrLocationCode] = useState(loadLocal('sathi_locationCode', ''));

  // View Orders Form
  const [viewVoucher, setViewVoucher] = useState('');
  const [viewOwnerCode, setViewOwnerCode] = useState(loadLocal('sathi_ownerCode', ''));
  const [viewStateCode, setViewStateCode] = useState(loadLocal('sathi_stateCode', '27'));
  const [viewLocationCode, setViewLocationCode] = useState(loadLocal('sathi_locationCode', ''));
  const [viewDetails, setViewDetails] = useState(null);

  // Create Sale Form
  const [saleBuyerCode, setSaleBuyerCode] = useState('');
  const [saleOwnerCode, setSaleOwnerCode] = useState(loadLocal('sathi_ownerCode', ''));
  const [saleLocationCode, setSaleLocationCode] = useState(loadLocal('sathi_locationCode', ''));
  const [saleRole, _setSaleRole] = useState('DEALER');
  const [saleIsRetail, setSaleIsRetail] = useState('N');
  const [saleBuyerRole, _setSaleBuyerRole] = useState('DEALER');
  const [saleType, setSaleType] = useState('NORMAL');
  const [saleVillage, setSaleVillage] = useState(loadLocal('sathi_village', ''));
  const [saleLots, setSaleLots] = useState([{ lotNum: '', quantity: 1, packingSize: '30' }]);

  const BASE_URL = `/api/sathi`;

  // Fetch Settings on Mount
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    fetch(`${BASE_URL}/settings`)
      .then(r => r.json())
      .then(data => {
        if (data) {
          setClientId(data.clientId || '');
          setClientSecret(data.clientSecret || '');
          setEnableAutoPush(!!data.enableAutoPush);
          setEnableAutoReceive(!!data.enableAutoReceive);
        }
      })
      .catch(console.error);
  }, [BASE_URL]);

  useEffect(() => {
    if (activeTab === 'auto_push') {
      setIsLoading(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
      fetch(`${BASE_URL}/pending-sales`)
        .then(r => r.json())
        .then(data => {
          if (data && data.success) {
            setPendingAutoSales(data.data || []);
          }
        })
        .finally(() => setIsLoading(false));
    }
  }, [activeTab, BASE_URL]);

  const showResult = (data) => {
    setApiResponse(data);
    setTimeout(() => setApiResponse(null), 8000);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, clientSecret, enableAutoPush, enableAutoReceive })
      });
      const data = await res.json();
      showResult({ success: res.ok, message: data.message || 'Settings saved' });
    } catch (err) {
      showResult({ success: false, message: err.message });
    }
    setIsLoading(false);
  };

  const handleFetchPending = async (e) => {
    e.preventDefault();
    if (!searchBuyerCode) return;
    saveLocal('sathi_buyerCode', searchBuyerCode);
    setIsLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/getOrderDetailsByBuyerCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerCode: searchBuyerCode, stateCode: mrStateCode })
      });
      const data = await res.json();
      if (res.ok && data.statusCode === 200) {
        setOrders(data.data || []);
        setSelectedOrders(new Set()); // Reset selections
        showResult({ success: true, message: data.message || 'Orders fetched successfully' });
      } else {
        showResult({ success: false, message: data.message || 'Failed to fetch orders' });
      }
    } catch (err) {
      showResult({ success: false, message: err.message });
    }
    setIsLoading(false);
  };

  // Toggle order checkbox
  const toggleOrderSelection = (voucherNumber) => {
    const newSet = new Set(selectedOrders);
    if (newSet.has(voucherNumber)) newSet.delete(voucherNumber);
    else newSet.add(voucherNumber);
    setSelectedOrders(newSet);
  };

  const toggleAllOrders = () => {
    if (selectedOrders.size === orders.length) setSelectedOrders(new Set());
    else setSelectedOrders(new Set(orders.map(o => o.voucherNumber)));
  };

  const handleBulkProcess = async () => {
    if (selectedOrders.size === 0) return;
    setIsLoading(true);
    let successCount = 0;
    
    // Save defaults
    saveLocal('sathi_ownerCode', mrOwnerCode);
    saveLocal('sathi_stateCode', mrStateCode);
    saveLocal('sathi_locationCode', mrLocationCode);

    for (let voucherNumber of selectedOrders) {
      try {
        const payload = { voucherNumber, ownerCode: mrOwnerCode, stateCode: mrStateCode, locationCode: mrLocationCode };
        const res = await fetch(`${BASE_URL}/markSathiReceiptByVoucherNumber`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok && data.statusCode === 200) successCount++;
      } catch (err) {
        console.error('Error processing voucher', voucherNumber, err);
      }
    }
    
    setIsLoading(false);
    showResult({ 
      success: successCount === selectedOrders.size, 
      message: `Processed ${successCount} out of ${selectedOrders.size} selected orders successfully.` 
    });
    
    // Re-fetch pending orders to refresh list
    handleFetchPending({ preventDefault: () => {} });
  };

  const handleMarkReceived = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    saveLocal('sathi_ownerCode', mrOwnerCode);
    saveLocal('sathi_stateCode', mrStateCode);
    saveLocal('sathi_locationCode', mrLocationCode);
    
    try {
      const payload = {
        voucherNumber: mrVoucher,
        ownerCode: mrOwnerCode,
        stateCode: mrStateCode,
        locationCode: mrLocationCode
      };
      const res = await fetch(`${BASE_URL}/markSathiReceiptByVoucherNumber`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.statusCode === 200) {
        showResult({ success: true, message: data.message || 'Lot details fetched and updated successfully' });
      } else {
        showResult({ success: false, message: data.message || 'Failed to update' });
      }
    } catch (err) {
      showResult({ success: false, message: err.message });
    }
    setIsLoading(false);
  };

  const handleViewOrders = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    saveLocal('sathi_ownerCode', viewOwnerCode);
    saveLocal('sathi_stateCode', viewStateCode);
    saveLocal('sathi_locationCode', viewLocationCode);
    try {
      const payload = {
        voucherNumber: viewVoucher,
        ownerCode: viewOwnerCode,
        stateCode: viewStateCode,
        locationCode: viewLocationCode
      };
      const res = await fetch(`${BASE_URL}/fetchVoucherDetailsByBuyerCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.statusCode === 200) {
        setViewDetails(data.data || []);
        showResult({ success: true, message: data.message || 'Lot details fetched successfully' });
      } else {
        showResult({ success: false, message: data.message || 'Failed to fetch details' });
      }
    } catch (err) {
      showResult({ success: false, message: err.message });
    }
    setIsLoading(false);
  };

  const handlePushSale = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    saveLocal('sathi_ownerCode', saleOwnerCode);
    saveLocal('sathi_locationCode', saleLocationCode);
    saveLocal('sathi_village', saleVillage);

    try {
      const payload = {
        buyerCode: saleBuyerCode,
        ownerCode: saleOwnerCode,
        locationCode: saleLocationCode,
        sellerRole: saleRole,
        isRetailSell: saleIsRetail,
        buyerRole: saleBuyerRole,
        discountType: null,
        discount: null,
        saleType: saleType,
        selfTransfer: "N",
        spaCode: null,
        villageName: saleVillage,
        lotTypeStockDetails: saleLots.map(l => ({ ...l, quantity: Number(l.quantity) }))
      };
      const res = await fetch(`${BASE_URL}/createSathiSaleOrder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.statusCode === 200) {
        showResult({ success: true, message: data.message || 'Create Order successfully' });
      } else {
        showResult({ success: false, message: data.message || 'Failed to create sale order' });
      }
    } catch (err) {
      showResult({ success: false, message: err.message });
    }
    setIsLoading(false);
  };

  const addLot = () => setSaleLots([...saleLots, { lotNum: '', quantity: 1, packingSize: '30' }]);
  const updateLot = (idx, field, val) => {
    const newLots = [...saleLots];
    newLots[idx][field] = val;
    setSaleLots(newLots);
  };
  const removeLot = (idx) => setSaleLots(saleLots.filter((_, i) => i !== idx));

  const tabs = [
    { id: 'pending', label: 'Pending Orders', icon: <Search size={16} /> },
    { id: 'mark_received', label: 'Mark Received', icon: <CheckCircle size={16} /> },
    { id: 'view_orders', label: 'View Received', icon: <PackageSearch size={16} /> },
    { id: 'create_sale', label: 'Manual Push Sale', icon: <Send size={16} /> },
    { id: 'auto_push', label: 'Auto-Push Tracker', icon: <ListChecks size={16} /> },
    { id: 'settings', label: 'API Config', icon: <Settings size={16} /> },
  ];

  return (
    <div className="page-wrapper animate-fade-in">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Leaf color="var(--accent-success)" size={24} /> 
            SATHI Portal Integration
          </h1>
          <span className="page-subtitle">
            Seamlessly synchronize your ERP sales invoices, purchase orders, and lot details with the DA&FW SATHI Phase 2 Portal.
          </span>
        </div>
        <div className="page-header-right">
          <div className={`badge ${clientId ? 'badge-green' : 'badge-amber'}`} style={{ padding: '0.4rem 0.75rem' }}>
            {clientId ? <ShieldCheck size={14} /> : <AlertCircle size={14} />}
            {clientId ? 'API Configured' : 'Needs Configuration'}
          </div>
        </div>
      </div>

      {apiResponse && (
        <div style={{
          marginBottom: '1.25rem',
          padding: '0.85rem 1.25rem',
          borderRadius: 'var(--radius-md)',
          background: apiResponse.success ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
          border: `1px solid ${apiResponse.success ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
          color: apiResponse.success ? 'var(--accent-success)' : 'var(--accent-danger)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          fontSize: '0.85rem',
          fontWeight: 600
        }}>
          {apiResponse.success ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
          {apiResponse.message}
        </div>
      )}

      {/* TABS */}
      <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.75rem', marginBottom: '1.25rem', borderBottom: 'var(--border-subtle)' }}>
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.65rem 1.25rem',
              background: activeTab === tab.id ? 'var(--glass-bg-active)' : 'transparent',
              color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-secondary)',
              border: activeTab === tab.id ? 'var(--border-strong)' : '1px solid transparent',
              borderRadius: 'var(--radius-md)',
              fontWeight: activeTab === tab.id ? 600 : 500,
              fontSize: '0.85rem',
              cursor: 'pointer',
              transition: 'all var(--transition-fast)',
              whiteSpace: 'nowrap'
            }}
          >
            {React.cloneElement(tab.icon, { color: activeTab === tab.id ? 'var(--accent-primary)' : 'currentColor' })}
            {tab.label}
          </button>
        ))}
      </div>

      <div className="dashboard-grid">
        
        {/* Tab 1: Pending Orders */}
        {activeTab === 'pending' && (
          <div className="col-12 content-card">
            <div className="content-card-header">
              <div className="content-card-title">
                <Search size={16} className="text-gradient" /> 
                Fetch Pending Orders (getOrderDetailsByBuyerCode)
              </div>
            </div>
            <div className="content-card-body">
              <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Retrieve details of orders created by sellers that have not yet been received in your system. Select multiple orders to process them in bulk.
              </p>
              
              <form onSubmit={handleFetchPending} style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
                <div style={{ flex: 1, minWidth: '250px', maxWidth: '400px' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Your Buyer Code (ownerCode)</label>
                  <input 
                    type="text" 
                    value={searchBuyerCode}
                    onChange={(e) => setSearchBuyerCode(e.target.value)}
                    placeholder="e.g. LCCD2021120006"
                    required
                    style={{ width: '100%' }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary" disabled={isLoading}>
                    {isLoading ? <RefreshCw className="loader" size={16} /> : <Search size={16} />}
                    Fetch Orders
                  </button>
                </div>
              </form>

              {orders.length > 0 && (
                <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {selectedOrders.size} of {orders.length} orders selected
                  </div>
                  {selectedOrders.size > 0 && (
                    <button onClick={handleBulkProcess} disabled={isLoading} className="btn btn-success btn-sm">
                      {isLoading ? <RefreshCw className="loader" size={14} /> : <ListChecks size={14} />} Process Selected Orders
                    </button>
                  )}
                </div>
              )}

              {orders.length > 0 && (
                <div className="table-responsive" style={{ border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '40px' }}>
                          <input type="checkbox" checked={selectedOrders.size === orders.length && orders.length > 0} onChange={toggleAllOrders} />
                        </th>
                        <th>Voucher Number</th>
                        <th>Date</th>
                        <th>Seller Name</th>
                        <th className="text-right">Amount (₹)</th>
                        <th className="text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((order, idx) => (
                        <tr key={idx} className={`hover-row ${selectedOrders.has(order.voucherNumber) ? 'selected-row' : ''}`} style={selectedOrders.has(order.voucherNumber) ? { background: 'var(--glass-bg-active)' } : {}}>
                          <td>
                            <input 
                              type="checkbox" 
                              checked={selectedOrders.has(order.voucherNumber)} 
                              onChange={() => toggleOrderSelection(order.voucherNumber)} 
                            />
                          </td>
                          <td style={{ fontWeight: 600 }}>{order.voucherNumber}</td>
                          <td className="muted">{order.voucherDate}</td>
                          <td>{order.sellerName}</td>
                          <td className="text-right accent-blue">₹{order.totalBillPrice}</td>
                          <td className="text-center">
                            <button 
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setMrVoucher(order.voucherNumber);
                                setActiveTab('mark_received');
                              }}
                            >
                              Process <ArrowRight size={14} />
                            </button>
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

        {/* Tab 2: Mark Received */}
        {activeTab === 'mark_received' && (
          <div className="col-12 content-card">
            <div className="content-card-header">
              <div className="content-card-title">
                <CheckCircle size={16} style={{ color: 'var(--accent-success)' }} /> 
                Mark Order as Received (markSathiReceiptByVoucherNumber)
              </div>
            </div>
            <div className="content-card-body">
              <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Pull lot details from Sathi Phase 2 and mark the pending order as received to save information into your database.
              </p>
              
              <form onSubmit={handleMarkReceived}>
                <div className="page-grid" style={{ marginBottom: '2rem' }}>
                  <div className="pg-6">
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Voucher Number</label>
                    <input type="text" value={mrVoucher} onChange={e => setMrVoucher(e.target.value)} required placeholder="e.g. BLCCD2021..." style={{ width: '100%' }} />
                  </div>
                  <div className="pg-6">
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Owner Code</label>
                    <input type="text" value={mrOwnerCode} onChange={e => setMrOwnerCode(e.target.value)} required placeholder="e.g. LCCD2021120007" style={{ width: '100%' }} />
                  </div>
                  <div className="pg-6">
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>State Code</label>
                    <input type="text" value={mrStateCode} onChange={e => setMrStateCode(e.target.value)} required placeholder="e.g. 27" style={{ width: '100%' }} />
                  </div>
                  <div className="pg-6">
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Location Code</label>
                    <input type="text" value={mrLocationCode} onChange={e => setMrLocationCode(e.target.value)} required placeholder="e.g. LCCD2021120007" style={{ width: '100%' }} />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                   <button type="submit" disabled={isLoading} className="btn btn-success">
                     {isLoading ? <RefreshCw className="loader" size={16} /> : <Save size={16} />} 
                     Update & Mark Received
                   </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Tab 3: View Received */}
        {activeTab === 'view_orders' && (
          <div className="col-12 content-card">
            <div className="content-card-header">
              <div className="content-card-title">
                <PackageSearch size={16} style={{ color: 'var(--accent-warning)' }} /> 
                View Received Orders (fetchVoucherDetailsByBuyerCode)
              </div>
            </div>
            <div className="content-card-body">
              <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Re-fetch previously received orders without changing their status in the Sathi system. Useful if you failed to save order details initially.
              </p>
              
              <form onSubmit={handleViewOrders} style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
                <div style={{ flex: 1, minWidth: '200px' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Voucher Number</label>
                  <input type="text" value={viewVoucher} onChange={e => setViewVoucher(e.target.value)} required placeholder="Enter Voucher Number..." style={{ width: '100%' }} />
                </div>
                <div style={{ flex: 1, minWidth: '150px' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Owner Code</label>
                  <input type="text" value={viewOwnerCode} onChange={e => setViewOwnerCode(e.target.value)} required placeholder="LCCD..." style={{ width: '100%' }} />
                </div>
                <div style={{ flex: 1, minWidth: '100px' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>State Code</label>
                  <input type="text" value={viewStateCode} onChange={e => setViewStateCode(e.target.value)} required placeholder="27" style={{ width: '100%' }} />
                </div>
                <div style={{ flex: 1, minWidth: '150px' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Location Code</label>
                  <input type="text" value={viewLocationCode} onChange={e => setViewLocationCode(e.target.value)} required placeholder="LCCD..." style={{ width: '100%' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', minWidth: '120px' }}>
                  <button type="submit" disabled={isLoading} className="btn btn-secondary" style={{ width: '100%' }}>
                    {isLoading ? <RefreshCw className="loader" size={16} /> : <Search size={16} />} Fetch
                  </button>
                </div>
              </form>

              {viewDetails && (Array.isArray(viewDetails) ? viewDetails : [viewDetails]).length > 0 && (
                <div className="table-responsive" style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', marginTop: '1rem' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        {Object.keys((Array.isArray(viewDetails) ? viewDetails : [viewDetails])[0] || {}).map((key, idx) => (
                          <th key={idx}>{key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(Array.isArray(viewDetails) ? viewDetails : [viewDetails]).map((row, rowIndex) => (
                        <tr key={rowIndex} className="hover-row">
                          {Object.values(row || {}).map((val, colIndex) => (
                            <td key={colIndex}>
                              {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {viewDetails && (Array.isArray(viewDetails) ? viewDetails : [viewDetails]).length === 0 && (
                <div style={{ padding: '2rem', textAlign: 'center', background: 'var(--bg-primary)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--border-strong)' }}>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>No data found for this voucher.</p>
                </div>
              )}
              
              {!viewDetails && (
                <div style={{ padding: '3rem', textAlign: 'center', background: 'var(--bg-primary)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--border-strong)' }}>
                  <FileText size={32} color="var(--text-tertiary)" style={{ marginBottom: '1rem', display: 'inline-block' }} />
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Enter a voucher number to view lot details.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Create Sale */}
        {activeTab === 'create_sale' && (
          <div className="col-12 content-card">
            <div className="content-card-header">
              <div className="content-card-title">
                <Send size={16} className="text-gradient" /> 
                Push Sale Order to Sathi (createSathiSaleOrder)
              </div>
            </div>
            <div className="content-card-body">
              <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Send sale/transaction details to Sathi Phase 2. Ensures proper lot segregation and tracking.
              </p>

              <form onSubmit={handlePushSale}>
                <div style={{ background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', padding: '1.5rem', borderRadius: 'var(--radius-lg)', marginBottom: '1.5rem' }}>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--accent-primary)', marginBottom: '1.25rem' }}>Transaction Details</h3>
                  <div className="page-grid" style={{ marginBottom: '1rem' }}>
                    <div className="pg-4">
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Buyer Code</label>
                      <input type="text" value={saleBuyerCode} onChange={e => setSaleBuyerCode(e.target.value)} required placeholder="LCCD2021120007" style={{ width: '100%' }} />
                    </div>
                    <div className="pg-4">
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Owner Code</label>
                      <input type="text" value={saleOwnerCode} onChange={e => setSaleOwnerCode(e.target.value)} required placeholder="LCCD2021120006" style={{ width: '100%' }} />
                    </div>
                    <div className="pg-4">
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Location Code</label>
                      <input type="text" value={saleLocationCode} onChange={e => setSaleLocationCode(e.target.value)} required placeholder="LCCD2021120006" style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div className="page-grid">
                    <div className="pg-4">
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Sale Type</label>
                      <select value={saleType} onChange={e => setSaleType(e.target.value)} style={{ width: '100%' }}>
                        <option value="NORMAL">NORMAL</option>
                        <option value="OTHER">OTHER</option>
                      </select>
                    </div>
                    <div className="pg-4">
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Is Retail Sell?</label>
                      <select value={saleIsRetail} onChange={e => setSaleIsRetail(e.target.value)} style={{ width: '100%' }}>
                        <option value="N">No</option>
                        <option value="Y">Yes</option>
                      </select>
                    </div>
                    <div className="pg-4">
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Village Name</label>
                      <input type="text" value={saleVillage} onChange={e => setSaleVillage(e.target.value)} required placeholder="e.g. Shirdi" style={{ width: '100%' }} />
                    </div>
                  </div>
                </div>

                <div style={{ background: 'var(--bg-primary)', border: 'var(--border-subtle)', padding: '1.5rem', borderRadius: 'var(--radius-lg)', marginBottom: '2rem' }}>
                  <div className="flex-between" style={{ marginBottom: '1rem' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>Lot Type Stock Details</h3>
                    <button type="button" onClick={addLot} className="btn btn-secondary btn-sm">+ Add Lot</button>
                  </div>
                  
                  <div className="table-responsive">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Lot Number</th>
                          <th className="text-right">Quantity</th>
                          <th className="text-right">Packing Size</th>
                          <th className="text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {saleLots.map((lot, idx) => (
                          <tr key={idx}>
                            <td style={{ padding: '0.5rem' }}>
                              <input type="text" value={lot.lotNum} onChange={e => updateLot(idx, 'lotNum', e.target.value)} required placeholder="MAR25-..." style={{ width: '100%' }} />
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <input type="number" value={lot.quantity} onChange={e => updateLot(idx, 'quantity', e.target.value)} required min="1" style={{ width: '100%', textAlign: 'right' }} />
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <input type="text" value={lot.packingSize} onChange={e => updateLot(idx, 'packingSize', e.target.value)} required placeholder="30" style={{ width: '100%', textAlign: 'right' }} />
                            </td>
                            <td style={{ padding: '0.5rem', textAlign: 'center' }}>
                              {saleLots.length > 1 && (
                                <button type="button" onClick={() => removeLot(idx)} className="btn btn-ghost btn-sm" style={{ color: 'var(--accent-danger)' }}>&times;</button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                   <button type="submit" disabled={isLoading} className="btn btn-primary">
                     {isLoading ? <RefreshCw className="loader" size={16} /> : <Send size={16} />} 
                     Push Sale Order
                   </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Tab 5: Auto Push Tracker */}
        {activeTab === 'auto_push' && (
          <div className="col-12 content-card">
            <div className="content-card-header">
              <div className="content-card-title">
                <ListChecks size={16} className="text-gradient" /> 
                Pending Sales (Auto-Push Tracker)
              </div>
            </div>
            <div className="content-card-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', margin: 0 }}>
                  This tab displays all local Sales Vouchers that contain SATHI-related batches but haven't been pushed yet.
                </p>
                <div className={`badge ${enableAutoPush ? 'badge-green' : 'badge-amber'}`}>
                  Auto-Push: {enableAutoPush ? 'Active' : 'Disabled (Enable in Settings)'}
                </div>
              </div>

              {pendingAutoSales.length > 0 ? (
                <div className="table-responsive" style={{ border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Voucher Code</th>
                        <th>Date</th>
                        <th>Party / Buyer</th>
                        <th className="text-right">Total Amount (₹)</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingAutoSales.map((sale, idx) => (
                        <tr key={idx} className="hover-row">
                          <td style={{ fontWeight: 600 }}>{sale.vchCode}</td>
                          <td className="muted">{new Date(sale.date).toLocaleDateString()}</td>
                          <td>{sale.partyName || sale.mobileNo || 'Unknown'}</td>
                          <td className="text-right accent-blue">₹{sale.totalAmt}</td>
                          <td>
                            {sale.sathiError ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <span className="badge badge-amber" style={{ padding: '0.3rem 0.6rem', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--accent-danger)' }}>Error</span>
                                <span style={{ fontSize: '0.75rem', color: 'var(--accent-danger)' }}>{sale.sathiError.message}</span>
                              </div>
                            ) : (
                              <span className="badge badge-amber" style={{ padding: '0.3rem 0.6rem' }}>Waiting</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ padding: '3rem', textAlign: 'center', background: 'var(--bg-primary)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--border-strong)' }}>
                  <CheckCircle size={32} color="var(--accent-success)" style={{ marginBottom: '1rem', display: 'inline-block' }} />
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>All local sales containing SATHI batches have been successfully pushed!</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 6: Settings */}
        {activeTab === 'settings' && (
          <div className="col-8 content-card">
            <div className="content-card-header">
              <div className="content-card-title">
                <Settings size={16} className="muted" /> 
                SATHI API Configuration
              </div>
            </div>
            <div className="content-card-body">
              <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', marginBottom: '2rem' }}>
                Configure your SATHI Dealer credentials and automation preferences.
              </p>

              <form onSubmit={handleSaveSettings}>
                <div style={{ background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', padding: '1rem', borderRadius: 'var(--radius-lg)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>Auto-Push Local Sales</h3>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>Automatically push Sales to SATHI when a local invoice contains a SATHI batch.</p>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: enableAutoPush ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                      {enableAutoPush ? 'Enabled' : 'Disabled'}
                    </span>
                    <input type="checkbox" checked={enableAutoPush} onChange={e => setEnableAutoPush(e.target.checked)} style={{ transform: 'scale(1.2)' }} />
                  </label>
                </div>

                <div style={{ background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', padding: '1rem', borderRadius: 'var(--radius-lg)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>Auto-Receive Inbound Orders</h3>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>Automatically fetch and accept inbound purchases assigned to your Dealer Code.</p>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: enableAutoReceive ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                      {enableAutoReceive ? 'Enabled' : 'Disabled'}
                    </span>
                    <input type="checkbox" checked={enableAutoReceive} onChange={e => setEnableAutoReceive(e.target.checked)} style={{ transform: 'scale(1.2)' }} />
                  </label>
                </div>

                <div style={{ marginBottom: '1.5rem' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>Dealer License Number (clientid)</label>
                  <input type="text" value={clientId} onChange={e => setClientId(e.target.value)} required placeholder="Enter Dealer License Number..." style={{ width: '100%' }} />
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.4rem' }}>Mandatory for the 'clientid' header.</p>
                </div>

                <div style={{ marginBottom: '2rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                    <Key size={14} style={{ color: 'var(--accent-warning)' }} /> Secret Key (clientsecret & apiKey)
                  </label>
                  <input type="password" value={clientSecret} onChange={e => setClientSecret(e.target.value)} required placeholder="Enter Secret Key provided by Sathi admin..." style={{ width: '100%' }} />
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.4rem' }}>Used for SHA-512 Hash Generation and HMAC-SHA512 Signature verification.</p>
                </div>

                <button type="submit" disabled={isLoading} className="btn btn-primary">
                  {isLoading ? <RefreshCw className="loader" size={16} /> : <Save size={16} />} 
                  Save Configuration
                </button>
              </form>
            </div>
          </div>
        )}

      </div>

      <style dangerouslySetInnerHTML={{__html: `
        /* Ensure loader spin animation works smoothly */
        .loader {
          animation: spin 1s linear infinite;
        }
        @keyframes spin { 
          to { transform: rotate(360deg); } 
        }
        input[type="checkbox"] {
          width: 16px;
          height: 16px;
          cursor: pointer;
          accent-color: var(--accent-primary);
        }
      `}} />
    </div>
  );
};

export default SathiIntegration;

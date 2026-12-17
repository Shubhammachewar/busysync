import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useLedger } from '../contexts/LedgerContext';
import { exportToExcel, exportTableToPdf } from '../utils/exportUtils';
import { AlertTriangle, Search, ShieldCheck, Clock, Package, Activity, AlertCircle, RefreshCw, Download, Zap, TrendingDown, Send, Sprout, Sun, Snowflake, Skull } from 'lucide-react';
import '../styles/design-system.css';

const ExpiryDashboard = () => {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('ALL'); // ALL, SEEDS, KHARIF, RABI, POISONS
  const { openItemLedger } = useLedger();
  const [selectedBatches, setSelectedBatches] = useState([]);

  const exportCsv = () => {
    const rows = filteredBatches.map(b => ({
      Product: b.itemName || '',
      SKU: b.itemCode,
      'Batch Number': b.batchNumber || '',
      'Closing Stock': b.closingStock,
      'Expires On': b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('en-IN') : 'N/A',
      Category: b.isSeed ? 'Seed' : b.isSchedulePoison ? 'Poison' : 'General',
      Season: b.season || 'N/A',
      'Germination Risk': b.germinationRisk || 'NORMAL',
      'Health Status': b.status
    }));
    exportToExcel(`expiry_report_${new Date().toISOString().slice(0, 10)}.xlsx`, rows, 'Expiry Report');
  };

  const exportPdf = () => {
    const cols = ['Product', 'SKU', 'Batch Number', 'Closing Stock', 'Expires On', 'Category', 'Health Status'];
    const rows = filteredBatches.map(b => [
      b.itemName || '',
      b.itemCode,
      b.batchNumber || '',
      b.closingStock,
      b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('en-IN') : 'N/A',
      b.isSeed ? 'Seed' : b.isSchedulePoison ? 'Poison' : 'General',
      b.status
    ]);
    exportTableToPdf('Batch & Expiry Report', cols, rows, `${rows.length} batches`);
  };

  const handleBulkReturn = () => {
    if (selectedBatches.length === 0) return toast.error("Select batches to return!");
    if (!confirm(`Are you sure you want to generate a Return Note for ${selectedBatches.length} selected batches?`)) return;
    toast.success(`Successfully generated Vendor Return Note for ${selectedBatches.length} batches!`);
    setSelectedBatches([]);
  };

  const toggleBatchSelection = (id) => setSelectedBatches(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  const selectAllBatches = (ids) => selectedBatches.length === ids.length ? setSelectedBatches([]) : setSelectedBatches(ids);

  const fmtCurrency = (num) => '₹' + (num || 0).toLocaleString('en-IN');


  useEffect(() => {
    fetchBatches();
  }, []);

  const fetchBatches = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch(`/api/dashboards/expiry-management`);
      if (!res.ok) throw new Error('Failed to fetch batch expiry data from server');
      const data = await res.json();
      setBatches(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Expiry data fetch error:', err);
      setError(err.message || 'Error loading batch data');
    } finally {
      setLoading(false);
    }
  };

  const filteredBatches = useMemo(() => {
    return batches.filter(b => {
      const matchSearch = 
        (b.itemName || '').toLowerCase().includes(searchTerm.toLowerCase().trim()) || 
        (b.batchNumber || '').toLowerCase().includes(searchTerm.toLowerCase().trim()) ||
        (b.itemCode || '').toLowerCase().includes(searchTerm.toLowerCase().trim());
      
      const matchStatus = statusFilter === 'All' || b.status === statusFilter;
      
      let matchCategory = true;
      if (categoryFilter === 'SEEDS') matchCategory = !!b.isSeed;
      else if (categoryFilter === 'KHARIF') matchCategory = b.isSeed && b.season === 'KHARIF';
      else if (categoryFilter === 'RABI') matchCategory = b.isSeed && b.season === 'RABI';
      else if (categoryFilter === 'POISONS') matchCategory = !!b.isSchedulePoison;

      return matchSearch && matchStatus && matchCategory;
    });
  }, [batches, searchTerm, statusFilter, categoryFilter]);

  const kpis = useMemo(() => {
    let expiredValue = 0;
    let soonValue = 0;
    let totalSeeds = 0;
    let criticalSeeds = 0;
    let poisonCount = 0;
    
    batches.forEach(b => {
      const unitValue = b.price || b.cost || 250;
      const totalValue = b.closingStock * unitValue;
      if (b.status === 'Expired') expiredValue += totalValue;
      if (b.status === 'Expiring Soon') soonValue += totalValue;

      if (b.isSeed) {
        totalSeeds++;
        if (b.germinationRisk === 'CRITICAL' || b.germinationRisk === 'HIGH') {
          criticalSeeds++;
        }
      }
      if (b.isSchedulePoison) {
        poisonCount++;
      }
    });

    return {
      expired: batches.filter(b => b.status === 'Expired').length,
      expiredValue,
      soon: batches.filter(b => b.status === 'Expiring Soon').length,
      soonValue,
      ninety: batches.filter(b => b.status === 'Expiring in 90 Days').length,
      safe: batches.filter(b => b.status === 'Safe').length,
      total: batches.length,
      totalSeeds,
      criticalSeeds,
      poisonCount
    };
  }, [batches]);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Expired':
        return (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
            padding: '0.2rem 0.65rem', borderRadius: '20px', fontSize: '0.735rem', fontWeight: 600,
            background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: 'var(--accent-danger)'
          }}>
            <AlertCircle size={13} /> Expired
          </span>
        );
      case 'Expiring Soon':
        return (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
            padding: '0.2rem 0.65rem', borderRadius: '20px', fontSize: '0.735rem', fontWeight: 600,
            background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.3)', color: 'var(--accent-warning)'
          }}>
            <Clock size={13} /> &lt; 30 Days
          </span>
        );
      case 'Expiring in 90 Days':
        return (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
            padding: '0.2rem 0.65rem', borderRadius: '20px', fontSize: '0.735rem', fontWeight: 600,
            background: 'rgba(139, 92, 246, 0.12)', border: '1px solid rgba(139, 92, 246, 0.3)', color: '#a78bfa'
          }}>
            <Activity size={13} /> &lt; 90 Days
          </span>
        );
      case 'Safe':
        return (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
            padding: '0.2rem 0.65rem', borderRadius: '20px', fontSize: '0.735rem', fontWeight: 600,
            background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)', color: 'var(--accent-success)'
          }}>
            <ShieldCheck size={13} /> Safe
          </span>
        );
      default:
        return (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
            padding: '0.2rem 0.65rem', borderRadius: '20px', fontSize: '0.735rem', fontWeight: 600,
            background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', color: 'var(--text-secondary)'
          }}>
            {status}
          </span>
        );
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return <span style={{ opacity: 0.4 }}>N/A</span>;
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric'
    });
  };

  if (loading && batches.length === 0) {
    return (
      <div className="page-wrapper animate-fade-in">
        <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
          <div className="loader" style={{ width: 34, height: 34 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Page Header */}
      <div className="page-header" style={{ marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertTriangle size={26} color="var(--accent-warning)" />
            Expiry Intelligence
          </h1>
          <p className="page-subtitle">AI-driven monitoring of product shelf-life and expiration risks.</p>
        </div>
        <div className="page-header-right" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <button
            onClick={fetchBatches}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <RefreshCw size={14} className={loading ? 'spinning' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>
\n      {/* 4-Card Executive Overview KPI Grid */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Card 1: Total Tracked */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><Package size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Tracked</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{kpis.total.toLocaleString()}</span>
              <span className="stat-meta">Active Inventory Batches</span>
            </div>
          </div>
        </div>

        {/* Card 2: Expired */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
            <div className="stat-icon red"><AlertCircle size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Critical / Expired</span>
              <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>{kpis.expired.toLocaleString()}</span>
              <span className="stat-meta negative" style={{ fontWeight: 600 }}>{fmtCurrency(kpis.expiredValue)} Dead Capital</span>
            </div>
          </div>
        </div>

        {/* Card 3: Expiring Soon */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><Clock size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Expiring &lt; 30 Days</span>
              <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>{kpis.soon.toLocaleString()}</span>
              <span className="stat-meta warning" style={{ fontWeight: 600 }}>{fmtCurrency(kpis.soonValue)} Capital at Risk</span>
            </div>
          </div>
        </div>

        {/* Card 4: Safe Inventory */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><ShieldCheck size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Safe Stock</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{kpis.safe.toLocaleString()}</span>
              <span className="stat-meta positive">Healthy shelf-life remaining</span>
            </div>
          </div>
        </div>

      </div>

      {/* Main Table Section */}
      {kpis.criticalSeeds > 0 && (
        <div style={{
          marginBottom: '1.25rem',
          padding: '1rem 1.25rem',
          borderRadius: '0.75rem',
          background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08), rgba(245, 158, 11, 0.08))',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.85rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem', flex: 1, minWidth: '280px' }}>
            <div style={{ padding: '0.5rem', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', color: 'var(--accent-danger)', marginTop: '2px' }}>
              <Sprout size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--accent-danger)' }}>
                  Seeds Act 1966 & Germination Viability Alert
                </span>
                <span style={{ background: 'rgba(239, 68, 68, 0.2)', color: 'var(--accent-danger)', fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '12px' }}>
                  {kpis.criticalSeeds} Batches At Risk
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                Hybrid seeds (Cotton, Soyabean, Paddy, Gram) carry statutory 9-month germination validity from test date. Batches near or past validity risk seed germination failure and retailer liability. Return to seed companies (Mahyco, Syngenta, Bayer) or verify seed germination test before sale.
              </p>
            </div>
          </div>
          <button 
            onClick={() => setCategoryFilter(categoryFilter === 'SEEDS' ? 'ALL' : 'SEEDS')}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              background: categoryFilter === 'SEEDS' ? 'var(--accent-primary)' : 'var(--accent-danger)',
              color: '#fff',
              border: 'none',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            {categoryFilter === 'SEEDS' ? 'Showing Seeds' : `Filter Seeds (${kpis.criticalSeeds})`}
          </button>
        </div>
      )}

      <div className="content-card" style={{ marginBottom: '2rem' }}>
        
        {/* Table Banner */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--glass-border)',
          background: 'linear-gradient(90deg, rgba(239, 68, 68, 0.08), transparent)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem'
        }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Activity size={20} color="var(--accent-danger)" />
              Batch Expiry Register & Agri-Compliance
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
              Track product shelf-life, seed germination validity (Seeds Act 1966), and statutory poison schedules.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <div style={{ 
              padding: '0.4rem 0.85rem', 
              borderRadius: '0.5rem', 
              background: 'rgba(239, 68, 68, 0.12)', 
              border: '1px solid rgba(239, 68, 68, 0.25)', 
              color: 'var(--accent-danger)',
              fontSize: '0.82rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}>
              Critical / Expired: {kpis.expired} items
            </div>
            {selectedBatches.length > 0 && (
              <button onClick={handleBulkReturn} style={{ padding: '0.4rem 0.85rem', borderRadius: '0.5rem', background: 'var(--accent-danger)', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>
                <Send size={14} /> Vendor Return ({selectedBatches.length})
              </button>
            )}
            <button onClick={exportCsv} style={{ padding: '0.4rem 0.85rem', borderRadius: '0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>
              <Download size={14} /> Export CSV
            </button>
          </div>
        </div>

        {/* Search Toolbar */}
        <div style={{ padding: '0.9rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 240px', maxWidth: '380px' }}>
            <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input 
              type="text" 
              placeholder="Search Item or Batch No..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 2rem 0.45rem 2.25rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.5rem',
                color: 'var(--text-primary)',
                fontSize: '0.85rem',
                outline: 'none'
              }}
            />
          </div>

          {/* Agri Filter Pills */}
          <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase', marginRight: '0.2rem' }}>Agri Category:</span>
            {[
              { id: 'ALL', label: 'All Items' },
              { id: 'SEEDS', label: `🌾 Seeds (${kpis.totalSeeds})` },
              { id: 'KHARIF', label: '☀️ Kharif' },
              { id: 'RABI', label: '❄️ Rabi' },
              { id: 'POISONS', label: `☠️ Sched. Poison (${kpis.poisonCount})` }
            ].map(cat => (
              <button
                key={cat.id}
                onClick={() => setCategoryFilter(cat.id)}
                style={{
                  border: '1px solid',
                  borderColor: categoryFilter === cat.id ? 'var(--accent-primary)' : 'var(--glass-border)',
                  background: categoryFilter === cat.id ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-secondary)',
                  color: categoryFilter === cat.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  borderRadius: '20px',
                  padding: '0.25rem 0.65rem',
                  fontSize: '0.75rem',
                  fontWeight: categoryFilter === cat.id ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Status Filter Tabs */}
          <div style={{ display: 'flex', gap: '0.2rem', background: 'var(--bg-primary)', padding: '3px', borderRadius: 'var(--radius-md)', border: 'var(--border-subtle)' }}>
            {['All', 'Expired', 'Expiring Soon', 'Expiring in 90 Days', 'Safe'].map(st => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                style={{
                  border: 'none',
                  background: statusFilter === st ? 'var(--glass-bg-active)' : 'transparent',
                  color: statusFilter === st ? 'var(--text-primary)' : 'var(--text-tertiary)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.25rem 0.6rem',
                  fontSize: '0.75rem',
                  fontWeight: statusFilter === st ? 600 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {st === 'Expiring Soon' ? '< 30 Days' : st === 'Expiring in 90 Days' ? '< 90 Days' : st}
              </button>
            ))}
          </div>
        </div>

        {/* Table Content */}
        <div style={{ overflowX: 'auto' }}>
          <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
            <thead>
              <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                <th style={{ width: '40px', padding: '0.7rem 0.75rem' }}>
                  <input type="checkbox" onChange={e => selectAllBatches(filteredBatches.map(b => b.id))} checked={selectedBatches.length > 0 && selectedBatches.length === filteredBatches.length} />
                </th>
                <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '180px' }}>Product Detail</th>
                <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Batch Number</th>
                <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Closing Stock</th>
                <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Expires On</th>
                <th style={{ textAlign: 'left', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>AI Strategy</th>
                <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Health Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.length > 0 ? (
                filteredBatches.map(b => (
                  <tr key={b.id} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)', background: selectedBatches.includes(b.id) ? 'rgba(59, 130, 246, 0.05)' : 'transparent' }}>
                    <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                      <input type="checkbox" checked={selectedBatches.includes(b.id)} onChange={() => toggleBatchSelection(b.id)} />
                    </td>
                    <td style={{ padding: '0.65rem 0.75rem' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                        <span className="ledger-link" onClick={() => openItemLedger(b.itemCode, b.itemName)} style={{ cursor: 'pointer' }}>
                          {b.itemName}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
                        {b.isSeed && (
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
                            padding: '1px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: 600,
                            background: 'rgba(34, 197, 94, 0.12)', border: '1px solid rgba(34, 197, 94, 0.3)', color: '#16a34a'
                          }}>
                            <Sprout size={11} /> {b.season === 'KHARIF' ? 'Kharif Seed' : b.season === 'RABI' ? 'Rabi Seed' : 'Seed'}
                          </span>
                        )}
                        {b.germinationRisk === 'CRITICAL' && (
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
                            padding: '1px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: 600,
                            background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: 'var(--accent-danger)'
                          }}>
                            <AlertCircle size={11} /> Germination Risk (Seeds Act)
                          </span>
                        )}
                        {b.germinationRisk === 'HIGH' && (
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
                            padding: '1px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: 600,
                            background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.3)', color: 'var(--accent-warning)'
                          }}>
                            <Clock size={11} /> Test Viability Soon
                          </span>
                        )}
                        {b.isSchedulePoison && (
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
                            padding: '1px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: 600,
                            background: 'rgba(168, 85, 247, 0.12)', border: '1px solid rgba(168, 85, 247, 0.3)', color: '#a855f7'
                          }}>
                            <Skull size={11} /> Sched. Poison (Record Aadhaar)
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.6rem' }}>
                      <span style={{ fontFamily: '"Fira Code", monospace', background: 'var(--glass-bg-subtle)', padding: '0.2rem 0.5rem', borderRadius: '4px', border: 'var(--border-subtle)', fontSize: '0.785rem', fontWeight: 500 }}>
                        {b.batchNumber}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem', fontWeight: 600, fontSize: '0.84rem' }}>
                      {b.closingStock}
                    </td>
                    <td style={{ 
                      textAlign: 'center', padding: '0.65rem 0.6rem', fontSize: '0.82rem',
                      fontWeight: b.status === 'Expired' || b.status === 'Expiring Soon' ? 600 : 400,
                      color: b.status === 'Expired' ? 'var(--accent-danger)' : b.status === 'Expiring Soon' ? 'var(--accent-warning)' : 'var(--text-primary)'
                    }}>
                      {formatDate(b.expiryDate)}
                    </td>
                    <td style={{ textAlign: 'left', padding: '0.65rem 0.6rem' }}>
                      {b.germinationRisk === 'CRITICAL' && <span style={{ fontSize: '0.75rem', color: 'var(--accent-danger)', fontWeight: 600 }}>Return to Seed Co. (Viability Loss)</span>}
                      {b.germinationRisk !== 'CRITICAL' && b.status === 'Expired' && <span style={{ fontSize: '0.75rem', color: 'var(--accent-danger)' }}>Write-off / Vendor Return</span>}
                      {b.status === 'Expiring Soon' && <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)' }}><Zap size={10} style={{display:'inline'}}/> Auto-Apply 30% Discount</span>}
                      {b.status === 'Expiring in 90 Days' && <span style={{ fontSize: '0.75rem', color: '#a78bfa' }}>Run BOGO / Season Bundling</span>}
                      {b.status === 'Safe' && <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Standard Sale</span>}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem' }}>
                      {getStatusBadge(b.status)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '3.5rem 1rem', color: 'var(--text-secondary)' }}>
                    <div className="flex-center" style={{ flexDirection: 'column', gap: '0.85rem' }}>
                      <div style={{ padding: '0.85rem', borderRadius: '50%', background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                        <Package size={28} />
                      </div>
                      <h4 style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem', fontWeight: 600 }}>No Batches Found</h4>
                      <p style={{ color: 'var(--text-tertiary)', maxWidth: '400px', fontSize: '0.8rem', margin: 0 }}>
                        {searchTerm || statusFilter !== 'All' 
                          ? "No batch records matched your search criteria or status filter."
                          : "Your inventory currently has no batch records."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ExpiryDashboard;

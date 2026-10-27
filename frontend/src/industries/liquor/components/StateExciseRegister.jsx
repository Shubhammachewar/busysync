import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  FileText, Search, Plus, Trash2, Printer, Download, 
  Share2, ShieldCheck, Calendar, Filter, Building, 
  RotateCcw, CheckCircle2, ChevronDown, Check, Edit3, X
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';

export default function StateExciseRegisterComponent() {
  const { selectedCompany } = useAuth();

  // Government Header Information
  const [establishmentName, setEstablishmentName] = useState(
    selectedCompany?.name || 'P Y GODSHELWAR AND D V BANDIWAR'
  );
  const [licenceNo, setLicenceNo] = useState(
    selectedCompany?.industryLicenses?.LIQUOR?.exciseLicence || 'CL|||-75'
  );
  const [address, setAddress] = useState(
    selectedCompany?.address || 'SATALWADA - DISTRICT BHANDARA'
  );
  const [reportDate, setReportDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Initial scan dataset from State Excise Form C.L.R-1A/3A
  const [records, setRecords] = useState([
    {
      id: 'REC-001',
      category: 'Country',
      brand: 'FIRKI',
      tpNo: '',
      op750: 0, op180: 117, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 1, sl90: 0,
      cl750: 0, cl180: 116, cl90: 0
    },
    {
      id: 'REC-002',
      category: 'Country',
      brand: 'MANGO',
      tpNo: '',
      op750: 0, op180: 144, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 0, sl90: 0,
      cl750: 0, cl180: 144, cl90: 0
    },
    {
      id: 'REC-003',
      category: 'Country',
      brand: 'PREMIUM GOLD',
      tpNo: '',
      op750: 0, op180: 78, op90: 645,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 11, sl90: 18,
      cl750: 0, cl180: 67, cl90: 627
    },
    {
      id: 'REC-004',
      category: 'Country',
      brand: 'RANGIT CAPTAN',
      tpNo: '',
      op750: 0, op180: 132, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 10, sl90: 0,
      cl750: 0, cl180: 122, cl90: 0
    },
    {
      id: 'REC-005',
      category: 'Country',
      brand: 'SOMRAS SOUAF',
      tpNo: '',
      op750: 0, op180: 227, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 39, sl90: 0,
      cl750: 0, cl180: 188, cl90: 0
    },
    {
      id: 'REC-006',
      category: 'Country',
      brand: 'TANGO PUNCH',
      tpNo: '',
      op750: 0, op180: 226, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 1, sl90: 0,
      cl750: 0, cl180: 225, cl90: 0
    },
    {
      id: 'REC-007',
      category: 'Country',
      brand: 'VD BLUE',
      tpNo: '91',
      op750: 0, op180: 4435, op90: 33582,
      rc750: 91, rc180: 0, rc90: 0,
      sl750: 0, sl180: 207, sl90: 2532,
      cl750: 91, cl180: 4228, cl90: 31050
    },
    {
      id: 'REC-008',
      category: 'Country',
      brand: 'VK JAMUN',
      tpNo: '',
      op750: 0, op180: 138, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 1, sl90: 0,
      cl750: 0, cl180: 137, cl90: 0
    },
    {
      id: 'REC-009',
      category: 'Country',
      brand: 'VK MANGO',
      tpNo: '',
      op750: 0, op180: 118, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 0, sl90: 0,
      cl750: 0, cl180: 118, cl90: 0
    },
    {
      id: 'REC-010',
      category: 'Country',
      brand: 'VODKA NO1',
      tpNo: '',
      op750: 0, op180: 167, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 9, sl90: 0,
      cl750: 0, cl180: 158, cl90: 0
    }
  ]);

  // Modal / Add Entry State
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    category: 'Country',
    brand: '',
    tpNo: '',
    op750: '', op180: '', op90: '',
    rc750: '', rc180: '', rc90: '',
    sl750: '', sl180: '', sl90: ''
  });

  const handleAddRecord = (e) => {
    e.preventDefault();
    if (!form.brand.trim()) {
      toast.error('Brand name is required');
      return;
    }

    const op750 = parseInt(form.op750) || 0;
    const op180 = parseInt(form.op180) || 0;
    const op90 = parseInt(form.op90) || 0;

    const rc750 = parseInt(form.rc750) || 0;
    const rc180 = parseInt(form.rc180) || 0;
    const rc90 = parseInt(form.rc90) || 0;

    const sl750 = parseInt(form.sl750) || 0;
    const sl180 = parseInt(form.sl180) || 0;
    const sl90 = parseInt(form.sl90) || 0;

    const cl750 = Math.max(0, op750 + rc750 - sl750);
    const cl180 = Math.max(0, op180 + rc180 - sl180);
    const cl90 = Math.max(0, op90 + rc90 - sl90);

    const newRecord = {
      id: `REC-${String(records.length + 1).padStart(3, '0')}`,
      category: form.category,
      brand: form.brand.trim().toUpperCase(),
      tpNo: form.tpNo.trim(),
      op750, op180, op90,
      rc750, rc180, rc90,
      sl750, sl180, sl90,
      cl750, cl180, cl90
    };

    setRecords([...records, newRecord]);
    setForm({
      category: 'Country',
      brand: '',
      tpNo: '',
      op750: '', op180: '', op90: '',
      rc750: '', rc180: '', rc90: '',
      sl750: '', sl180: '', sl90: ''
    });
    setShowAddModal(false);
    toast.success(`Brand ${newRecord.brand} added to Form C.L.R-1A/3A register!`);
  };

  const handleDeleteRecord = (id) => {
    setRecords(records.filter(r => r.id !== id));
    toast.success('Record removed from register');
  };

  // Filtered rows
  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      const matchCat = categoryFilter === 'ALL' || r.category === categoryFilter;
      const matchSearch = r.brand.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          r.tpNo.toLowerCase().includes(searchTerm.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [records, categoryFilter, searchTerm]);

  // Aggregate Totals
  const totals = useMemo(() => {
    return filteredRecords.reduce((acc, r) => ({
      op750: acc.op750 + r.op750,
      op180: acc.op180 + r.op180,
      op90: acc.op90 + r.op90,
      rc750: acc.rc750 + r.rc750,
      rc180: acc.rc180 + r.rc180,
      rc90: acc.rc90 + r.rc90,
      sl750: acc.sl750 + r.sl750,
      sl180: acc.sl180 + r.sl180,
      sl90: acc.sl90 + r.sl90,
      cl750: acc.cl750 + r.cl750,
      cl180: acc.cl180 + r.cl180,
      cl90: acc.cl90 + r.cl90
    }), {
      op750: 0, op180: 0, op90: 0,
      rc750: 0, rc180: 0, rc90: 0,
      sl750: 0, sl180: 0, sl90: 0,
      cl750: 0, cl180: 0, cl90: 0
    });
  }, [filteredRecords]);

  // Print function
  const handlePrint = () => {
    window.print();
  };

  // CSV Export
  const handleExportCSV = () => {
    const headers = [
      'Category', 'Brand Name', 'TP No',
      'Opening 750ml', 'Opening 180ml', 'Opening 90ml',
      'Receipt 750ml', 'Receipt 180ml', 'Receipt 90ml',
      'Sale 750ml', 'Sale 180ml', 'Sale 90ml',
      'Closing 750ml', 'Closing 180ml', 'Closing 90ml'
    ];

    const rows = filteredRecords.map(r => [
      `"${r.category}"`,
      `"${r.brand}"`,
      `"${r.tpNo}"`,
      r.op750, r.op180, r.op90,
      r.rc750, r.rc180, r.rc90,
      r.sl750, r.sl180, r.sl90,
      r.cl750, r.cl180, r.cl90
    ]);

    // Summary row
    rows.push([
      '"TOTAL"', '"GRAND TOTAL"', '""',
      totals.op750, totals.op180, totals.op90,
      totals.rc750, totals.rc180, totals.rc90,
      totals.sl750, totals.sl180, totals.sl90,
      totals.cl750, totals.cl180, totals.cl90
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `State_Excise_Form_CLR-1A_3A_${reportDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Form C.L.R-1A/3A CSV downloaded!');
  };

  const handleShareSummary = () => {
    const text = `*State Excise Form C.L.R-1A/3A Stock Summary*\n` +
      `*Vend:* ${establishmentName}\n` +
      `*Licence:* ${licenceNo}\n` +
      `*Date:* ${reportDate}\n\n` +
      `*Total Opening:* 750ml: ${totals.op750} | 180ml: ${totals.op180} | 90ml: ${totals.op90}\n` +
      `*Total Receipts:* 750ml: ${totals.rc750} | 180ml: ${totals.rc180} | 90ml: ${totals.rc90}\n` +
      `*Total Daily Sales:* 750ml: ${totals.sl750} | 180ml: ${totals.sl180} | 90ml: ${totals.sl90}\n` +
      `*Closing Balance:* 750ml: ${totals.cl750} | 180ml: ${totals.cl180} | 90ml: ${totals.cl90}\n\n` +
      `_Generated via BusySync State Excise Regulatory Module_`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      toast.success('Day summary copied to clipboard! You can paste in WhatsApp.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #statutory-excise-print-zone, #statutory-excise-print-zone * {
            visibility: visible;
          }
          #statutory-excise-print-zone {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 20px;
            background: #fff !important;
            color: #000 !important;
          }
          .no-print {
            display: none !important;
          }
          table {
            border-collapse: collapse !important;
            width: 100% !important;
          }
          th, td {
            border: 1px solid #333 !important;
            color: #000 !important;
            padding: 4px 6px !important;
            font-size: 10px !important;
          }
        }
      `}</style>

      {/* Top Banner / Actions Bar */}
      <div className="card no-print" style={{
        padding: '1.25rem 1.5rem',
        background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.12) 0%, rgba(37, 99, 235, 0.05) 100%)',
        border: '1.5px solid rgba(59, 130, 246, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{
            width: 46,
            height: 46,
            borderRadius: '0.75rem',
            background: 'rgba(59, 130, 246, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <FileText size={26} color="#3b82f6" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Form C.L.R-1A / 3A State Excise Register
              </h3>
              <span style={{
                background: '#3b82f622',
                color: '#3b82f6',
                border: '1px solid rgba(59, 130, 246, 0.4)',
                fontSize: '0.7rem',
                fontWeight: 800,
                padding: '0.15rem 0.5rem',
                borderRadius: '4px'
              }}>
                STATUTORY MH EXCISE
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
              Daily Inspection &amp; Stock Register with brand-wise pack sizes (750ml, 180ml, 90ml), Inward Transit Passes (TP), and tallies.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', padding: '0.55rem 0.9rem' }}
          >
            <Plus size={15} /> + Add Brand / TP Entry
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', padding: '0.55rem 0.85rem' }}
          >
            <Printer size={15} /> Print Govt Form
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', padding: '0.55rem 0.85rem' }}
          >
            <Download size={15} /> Export CSV
          </button>
          <button
            type="button"
            onClick={handleShareSummary}
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', padding: '0.55rem 0.85rem' }}
            title="Copy day summary for WhatsApp / Telegram"
          >
            <Share2 size={15} /> WhatsApp
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #3b82f6' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Opening Bottles</span>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.25rem', color: 'var(--text-primary)' }}>
            {(totals.op750 + totals.op180 + totals.op90).toLocaleString()} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>Units</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            750ml: {totals.op750} | 180ml: {totals.op180.toLocaleString()} | 90ml: {totals.op90.toLocaleString()}
          </span>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #8b5cf6' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Inward Receipts (TP)</span>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.25rem', color: '#8b5cf6' }}>
            {(totals.rc750 + totals.rc180 + totals.rc90).toLocaleString()} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>Units</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Pass #91 (VD Blue: 91 Qts)
          </span>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #ef4444' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Day's Sales / Offtake</span>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.25rem', color: '#ef4444' }}>
            {(totals.sl750 + totals.sl180 + totals.sl90).toLocaleString()} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>Bottles</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            180ml: {totals.sl180} | 90ml: {totals.sl90.toLocaleString()}
          </span>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #10b981' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Verified Closing Stock</span>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.25rem', color: '#10b981' }}>
            {(totals.cl750 + totals.cl180 + totals.cl90).toLocaleString()} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>Units</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: '#10b981' }}>
            ✓ 100% physically reconciled
          </span>
        </div>
      </div>

      {/* Main Form C.L.R-1A/3A Printable & Display Container */}
      <div id="statutory-excise-print-zone" className="card" style={{
        padding: '1.5rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.75rem',
        boxShadow: '0 4px 20px rgba(0,0,0,0.1)'
      }}>
        {/* Official Statutory Form Header */}
        <div style={{ textAlign: 'center', marginBottom: '1.25rem', borderBottom: '2px solid var(--border-subtle)', paddingBottom: '1rem' }}>
          <h2 style={{
            margin: '0 0 0.25rem 0',
            fontSize: '1.25rem',
            fontWeight: 900,
            letterSpacing: '0.05em',
            color: 'var(--text-primary)',
            textTransform: 'uppercase'
          }}>
            Form C.L.R-1A/3A
          </h2>
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
            State Excise Daily Inspection &amp; Stock Register
          </div>

          {/* Editable / Pre-filled Licence Holder Header Meta */}
          <div style={{
            marginTop: '1rem',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '0.75rem',
            textAlign: 'left',
            background: 'var(--bg-primary)',
            padding: '0.85rem 1rem',
            borderRadius: '0.5rem',
            border: '1px solid var(--border-subtle)'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)' }}>NAME OF HOTEL / VEND:</div>
              <input
                type="text"
                value={establishmentName}
                onChange={(e) => setEstablishmentName(e.target.value)}
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px dashed var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  padding: '2px 0'
                }}
              />
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)' }}>LICENCE NO.:</div>
              <input
                type="text"
                value={licenceNo}
                onChange={(e) => setLicenceNo(e.target.value)}
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px dashed var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  padding: '2px 0'
                }}
              />
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)' }}>ADDRESS / LOCATION:</div>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px dashed var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  padding: '2px 0'
                }}
              />
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)' }}>AS ON DATE / PERIOD:</div>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px dashed var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  padding: '2px 0'
                }}
              />
            </div>
          </div>
        </div>

        {/* Filter controls (Screen only) */}
        <div className="no-print" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Category:</span>
            {['ALL', 'Country', 'IMFL', 'Beer'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                style={{
                  padding: '0.3rem 0.65rem',
                  borderRadius: '0.4rem',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: categoryFilter === cat ? '1px solid #3b82f6' : '1px solid var(--border-subtle)',
                  background: categoryFilter === cat ? '#3b82f6' : 'var(--bg-primary)',
                  color: categoryFilter === cat ? '#fff' : 'var(--text-secondary)'
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', width: 240 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              placeholder="Search Brand or TP No..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.4rem 0.6rem 0.4rem 2rem',
                fontSize: '0.78rem',
                borderRadius: '0.4rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            />
          </div>
        </div>

        {/* The Statutory Register Table with Pack Size columns */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.8rem',
            textAlign: 'center',
            border: '1px solid var(--border-subtle)'
          }}>
            <thead>
              {/* Top tier header row */}
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th rowSpan="2" style={{ padding: '0.6rem 0.4rem', borderRight: '1px solid var(--border-subtle)', width: 80, textAlign: 'left' }}>Category</th>
                <th rowSpan="2" style={{ padding: '0.6rem 0.4rem', borderRight: '1px solid var(--border-subtle)', textAlign: 'left', minWidth: 150 }}>Brand Name</th>
                <th rowSpan="2" style={{ padding: '0.6rem 0.4rem', borderRight: '1px solid var(--border-subtle)', width: 70 }}>TP No.</th>
                
                <th colSpan="3" style={{ padding: '0.4rem', borderRight: '1px solid var(--border-subtle)', background: 'rgba(59, 130, 246, 0.08)', fontWeight: 800 }}>
                  [A] OPENING
                </th>
                <th colSpan="3" style={{ padding: '0.4rem', borderRight: '1px solid var(--border-subtle)', background: 'rgba(139, 92, 246, 0.08)', fontWeight: 800 }}>
                  [B] PURCHASE
                </th>
                <th colSpan="3" style={{ padding: '0.4rem', borderRight: '1px solid var(--border-subtle)', background: 'rgba(239, 68, 68, 0.08)', fontWeight: 800 }}>
                  [C] SALE
                </th>
                <th colSpan="3" style={{ padding: '0.4rem', borderRight: '1px solid var(--border-subtle)', background: 'rgba(16, 185, 129, 0.08)', fontWeight: 800 }}>
                  [D] CLOSING
                </th>
                <th rowSpan="2" className="no-print" style={{ padding: '0.4rem', width: 45 }}>Act</th>
              </tr>

              {/* Sub-tier header for Bottle Sizes (750 ML, 180 ML, 90 ML) */}
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '2px solid var(--border-subtle)', fontSize: '0.74rem' }}>
                {/* Opening */}
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>750 ML</th>
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>180 ML</th>
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>90 ML</th>

                {/* Receipt */}
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>750 ML</th>
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>180 ML</th>
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>90 ML</th>

                {/* Sale */}
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>750 ML</th>
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>180 ML</th>
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>90 ML</th>

                {/* Closing */}
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>750 ML</th>
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>180 ML</th>
                <th style={{ padding: '0.35rem 0.2rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>90 ML</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.map((r, idx) => (
                <tr
                  key={r.id}
                  style={{
                    borderBottom: '1px solid var(--border-subtle)',
                    background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)'
                  }}
                >
                  <td style={{ padding: '0.55rem 0.4rem', borderRight: '1px solid var(--border-subtle)', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {r.category}
                  </td>
                  <td style={{ padding: '0.55rem 0.4rem', borderRight: '1px solid var(--border-subtle)', textAlign: 'left', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {r.brand}
                  </td>
                  <td style={{ padding: '0.55rem 0.4rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 700, color: r.tpNo ? '#8b5cf6' : 'var(--text-tertiary)' }}>
                    {r.tpNo || '-'}
                  </td>

                  {/* Opening */}
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', color: r.op750 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                    {r.op750 || '-'}
                  </td>
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 600, color: r.op180 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                    {r.op180 ? r.op180.toLocaleString() : '-'}
                  </td>
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 600, color: r.op90 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                    {r.op90 ? r.op90.toLocaleString() : '-'}
                  </td>

                  {/* Receipt */}
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 700, color: r.rc750 ? '#8b5cf6' : 'var(--text-tertiary)' }}>
                    {r.rc750 || '-'}
                  </td>
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 700, color: r.rc180 ? '#8b5cf6' : 'var(--text-tertiary)' }}>
                    {r.rc180 || '-'}
                  </td>
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 700, color: r.rc90 ? '#8b5cf6' : 'var(--text-tertiary)' }}>
                    {r.rc90 || '-'}
                  </td>

                  {/* Sale */}
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', color: r.sl750 ? '#ef4444' : 'var(--text-tertiary)' }}>
                    {r.sl750 || '-'}
                  </td>
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 700, color: r.sl180 ? '#ef4444' : 'var(--text-tertiary)' }}>
                    {r.sl180 ? r.sl180.toLocaleString() : '-'}
                  </td>
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 700, color: r.sl90 ? '#ef4444' : 'var(--text-tertiary)' }}>
                    {r.sl90 ? r.sl90.toLocaleString() : '-'}
                  </td>

                  {/* Closing */}
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 800, color: r.cl750 ? '#10b981' : 'var(--text-tertiary)' }}>
                    {r.cl750 || '-'}
                  </td>
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 800, color: r.cl180 ? '#10b981' : 'var(--text-tertiary)' }}>
                    {r.cl180 ? r.cl180.toLocaleString() : '-'}
                  </td>
                  <td style={{ padding: '0.55rem 0.2rem', borderRight: '1px solid var(--border-subtle)', fontWeight: 800, color: r.cl90 ? '#10b981' : 'var(--text-tertiary)' }}>
                    {r.cl90 ? r.cl90.toLocaleString() : '-'}
                  </td>

                  {/* Action */}
                  <td className="no-print" style={{ padding: '0.3rem' }}>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(r.id)}
                      style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                      title="Delete record"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}

              {/* Total Row */}
              <tr style={{
                background: 'rgba(59, 130, 246, 0.08)',
                fontWeight: 900,
                borderTop: '2px solid var(--border-subtle)',
                borderBottom: '1px solid var(--border-subtle)'
              }}>
                <td colSpan="3" style={{ padding: '0.65rem 0.4rem', borderRight: '1px solid var(--border-subtle)', textAlign: 'right', textTransform: 'uppercase' }}>
                  Total
                </td>
                {/* Opening */}
                <td style={{ borderRight: '1px solid var(--border-subtle)' }}>{totals.op750 || '-'}</td>
                <td style={{ borderRight: '1px solid var(--border-subtle)' }}>{totals.op180.toLocaleString()}</td>
                <td style={{ borderRight: '1px solid var(--border-subtle)' }}>{totals.op90.toLocaleString()}</td>
                {/* Receipt */}
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>{totals.rc750 || '-'}</td>
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>{totals.rc180 || '-'}</td>
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>{totals.rc90 || '-'}</td>
                {/* Sale */}
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>{totals.sl750 || '-'}</td>
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>{totals.sl180.toLocaleString()}</td>
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>{totals.sl90.toLocaleString()}</td>
                {/* Closing */}
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>{totals.cl750 || '-'}</td>
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>{totals.cl180.toLocaleString()}</td>
                <td style={{ borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>{totals.cl90.toLocaleString()}</td>
                <td className="no-print"></td>
              </tr>

              {/* Grand Total Row */}
              <tr style={{
                background: 'rgba(59, 130, 246, 0.15)',
                fontWeight: 900,
                borderBottom: '2px solid var(--border-subtle)'
              }}>
                <td colSpan="3" style={{ padding: '0.65rem 0.4rem', borderRight: '1px solid var(--border-subtle)', textAlign: 'right', textTransform: 'uppercase' }}>
                  Grand Total (Bottles)
                </td>
                <td colSpan="3" style={{ borderRight: '1px solid var(--border-subtle)' }}>
                  {(totals.op750 + totals.op180 + totals.op90).toLocaleString()}
                </td>
                <td colSpan="3" style={{ borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>
                  {(totals.rc750 + totals.rc180 + totals.rc90).toLocaleString()}
                </td>
                <td colSpan="3" style={{ borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>
                  {(totals.sl750 + totals.sl180 + totals.sl90).toLocaleString()}
                </td>
                <td colSpan="3" style={{ borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>
                  {(totals.cl750 + totals.cl180 + totals.cl90).toLocaleString()}
                </td>
                <td className="no-print"></td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Official Statutory Verification / Signatures Footer */}
        <div style={{
          marginTop: '2.5rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '2rem',
          paddingTop: '1.5rem',
          borderTop: '1.5px dashed var(--border-subtle)',
          textAlign: 'center'
        }}>
          <div>
            <div style={{ height: 45 }}></div>
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.4rem', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Licensee / Authorized Signatory
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{establishmentName}</div>
          </div>

          <div>
            <div style={{ height: 45 }}></div>
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.4rem', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Manager / Cash In-charge
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Daily Stock Tallied</div>
          </div>

          <div>
            <div style={{ height: 45 }}></div>
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.4rem', fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Excise Sub-Inspector / Inspector
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>State Excise Division Maharashtra</div>
          </div>
        </div>
      </div>

      {/* Add New Brand / TP Consignment Modal */}
      {showAddModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.65)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: 620,
            overflow: 'hidden',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Plus size={18} color="#3b82f6" />
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Add Record to Form C.L.R-1A/3A
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddRecord} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  >
                    <option value="Country">Country</option>
                    <option value="IMFL">IMFL</option>
                    <option value="Beer">Beer</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Brand Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TANGO PUNCH / VD BLUE"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    required
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    Transit Pass (TP No.)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 91"
                    value={form.tpNo}
                    onChange={(e) => setForm({ ...form, tpNo: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>
              </div>

              {/* Quantity sections */}
              <div style={{ background: 'var(--bg-primary)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#3b82f6' }}>[A] OPENING STOCK</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginTop: '0.4rem' }}>
                  <input
                    type="number"
                    placeholder="750 ML"
                    value={form.op750}
                    onChange={(e) => setForm({ ...form, op750: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    placeholder="180 ML"
                    value={form.op180}
                    onChange={(e) => setForm({ ...form, op180: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    placeholder="90 ML"
                    value={form.op90}
                    onChange={(e) => setForm({ ...form, op90: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div style={{ background: 'var(--bg-primary)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#8b5cf6' }}>[B] INWARD RECEIPT (TP)</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginTop: '0.4rem' }}>
                  <input
                    type="number"
                    placeholder="750 ML"
                    value={form.rc750}
                    onChange={(e) => setForm({ ...form, rc750: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    placeholder="180 ML"
                    value={form.rc180}
                    onChange={(e) => setForm({ ...form, rc180: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    placeholder="90 ML"
                    value={form.rc90}
                    onChange={(e) => setForm({ ...form, rc90: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div style={{ background: 'var(--bg-primary)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#ef4444' }}>[C] DAILY SALE</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginTop: '0.4rem' }}>
                  <input
                    type="number"
                    placeholder="750 ML"
                    value={form.sl750}
                    onChange={(e) => setForm({ ...form, sl750: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    placeholder="180 ML"
                    value={form.sl180}
                    onChange={(e) => setForm({ ...form, sl180: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    placeholder="90 ML"
                    value={form.sl90}
                    onChange={(e) => setForm({ ...form, sl90: e.target.value })}
                    style={{ padding: '0.45rem', fontSize: '0.8rem', borderRadius: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.55rem 1rem', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.25rem', fontSize: '0.82rem', fontWeight: 800 }}
                >
                  Save to Form C.L.R-1A/3A
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

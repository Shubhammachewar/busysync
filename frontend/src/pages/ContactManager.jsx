/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, lazy, Suspense } from 'react';
import toast from 'react-hot-toast';
import { Search, Download, Users, Phone, MapPin, IndianRupee, ArrowUpDown, MessageSquare, X, BarChart2, CheckCircle2, Smartphone, } from 'lucide-react';
import { useLedger } from '../contexts/LedgerContext';
import { useAuth } from '../contexts/AuthContext';
import GoogleContactsModal from '../components/GoogleContactsModal';
import { downloadGoogleContactsCsv } from '../utils/googleContactsCsv';

const ContactAnalytics = lazy(() => import('../components/ContactAnalytics'));

const ContactManager = () => {
  const { selectedCompany } = useAuth();
  const { openPartyLedger } = useLedger();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'lastPurchaseDate', direction: 'desc' });
  const [showAnalytics, setShowAnalytics] = useState(false);

  // Group Management State
  const [allGroups, setAllGroups] = useState([]);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [selectedContact, setSelectedContact] = useState(null);
  const [contactGroups, setContactGroups] = useState([]);
  const [selectedGroupToAdd, setSelectedGroupToAdd] = useState('');
  const [isManagingGroup, setIsManagingGroup] = useState(false);

  // Google Contacts State
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [syncingContactCode, setSyncingContactCode] = useState(null);

  const handleSyncSingleContact = async (contact) => {
    if (!contact.mobileNo) {
      toast.error('This contact does not have a phone number.');
      return;
    }
    setSyncingContactCode(contact.masterCode || contact.id);
    try {
      const res = await fetch(`/api/crm/google-contacts/sync-single`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          masterCode: contact.masterCode,
          name: contact.partyName || contact.name,
          mobileNo: contact.mobileNo,
          address: contact.address || contact.town,
          aadharNo: contact.aadharNo,
          dob: contact.dob,
          anniversary: contact.anniversary,
          companyId: contact.companyId
        })
      });
      const data = await res.json();
      if (data.success) {
        if (data.alreadyExists) {
          toast.error(`ℹ️ "${contact.partyName}" already exists in Google Contacts.`);
        } else {
          toast.success(`✅ Successfully synced "${data.name || contact.partyName}" to Google Contacts!`);
        }
      } else {
        toast.error(`❌ Sync failed: ${data.error || 'Check Google Contacts connection.'}`);
      }
    } catch (e) {
      toast.error(`❌ Error: ${e.message}`);
    } finally {
      setSyncingContactCode(null);
    }
  };

  const formatDisplayNumber = (no) => {
    if (!no) return '';
    const clean = String(no).replace(/[^0-9]/g, '');
    return clean.length === 10 ? `91${clean}` : clean;
  };

  useEffect(() => {
    fetchContacts();
    fetchWhatsAppGroups();
  }, []);

  const fetchWhatsAppGroups = async () => {
    try {
      const res = await fetch(`/api/crm/whatsapp/groups`);
      if (res.ok) {
        const data = await res.json();
        setAllGroups(Array.isArray(data) ? data : []);
      } else {
        setAllGroups([]);
      }
    } catch (e) {
      console.error('Failed to fetch groups', e);
      setAllGroups([]);
    }
  };

  const handleManageGroups = async (contact) => {
    setSelectedContact(contact);
    setContactGroups([]);
    setShowGroupModal(true);
    setIsManagingGroup(true);
    try {
      const res = await fetch(`/api/crm/whatsapp/contact-groups/${formatDisplayNumber(contact.mobileNo)}`);
      if (res.ok) {
        const data = await res.json();
        setContactGroups(Array.isArray(data) ? data : []);
      } else {
        setContactGroups([]);
      }
    } catch (e) {
      console.error('Failed to fetch contact groups', e);
      setContactGroups([]);
    } finally {
      setIsManagingGroup(false);
    }
  };

  const handleAddContactToGroup = async () => {
    if (!selectedGroupToAdd || !selectedContact) return;
    try {
      const res = await fetch(`/api/crm/whatsapp/groups/${selectedGroupToAdd}/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNo: formatDisplayNumber(selectedContact.mobileNo) })
      });
      if (res.ok) {
        handleManageGroups(selectedContact);
        setSelectedGroupToAdd('');
      } else {
        const errorData = await res.json().catch(() => ({}));
        const errMsg = errorData.error || 'Failed to add to group. Ensure you are an Admin.';
        toast.error(`Error: ${errMsg}`);
      }
    } catch (e) {
      console.error('Add to group error', e);
      toast.error('Network error adding to group');
    }
  };

  const handleRemoveContactFromGroup = async (groupId) => {
    if (!selectedContact) return;
    if (!window.confirm('Remove contact from this group?')) return;
    try {
      const res = await fetch(`/api/crm/whatsapp/groups/${groupId}/remove`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNo: formatDisplayNumber(selectedContact.mobileNo) })
      });
      if (res.ok) {
        handleManageGroups(selectedContact);
      } else {
        const errorData = await res.json().catch(() => ({}));
        toast.error(`Error: ${errorData.error || 'Failed to remove from group.'}`);
      }
    } catch (e) {
      console.error('Remove from group error', e);
    }
  };

  const fetchContacts = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/dashboards/contact-manager`);
      const data = await res.json();
      setContacts(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
      setContacts([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortedContacts = React.useMemo(() => {
    let sortableContacts = [...contacts];
    if (sortConfig.key !== null) {
      sortableContacts.sort((a, b) => {
        let aValue = a[sortConfig.key];
        let bValue = b[sortConfig.key];

        if (sortConfig.key === 'lastPurchaseDate') {
          aValue = aValue ? new Date(aValue).getTime() : 0;
          bValue = bValue ? new Date(bValue).getTime() : 0;
        } else if (typeof aValue === 'string') {
          aValue = aValue.toLowerCase();
          bValue = (bValue || '').toLowerCase();
        }

        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return sortableContacts;
  }, [contacts, sortConfig]);

  const [selectedTownFilter, setSelectedTownFilter] = useState('ALL');

  const uniqueTowns = React.useMemo(() => {
    const set = new Set();
    contacts.forEach(c => {
      const town = (c.town || c.address || '').trim();
      if (town) set.add(town);
    });
    return Array.from(set).sort();
  }, [contacts]);

  const filteredContacts = React.useMemo(() => {
    return (sortedContacts || []).filter(c => {
      const townVal = (c.town || c.address || '').trim();
      if (selectedTownFilter !== 'ALL' && townVal !== selectedTownFilter) {
        return false;
      }
      const search = searchTerm.toLowerCase();
      return (
        (c.partyName || c.name || '').toLowerCase().includes(search) ||
        (c.mobileNo || '').includes(search) ||
        townVal.toLowerCase().includes(search)
      );
    });
  }, [sortedContacts, selectedTownFilter, searchTerm]);

  // Pagination Logic
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedTownFilter, sortConfig]);

  const paginatedContacts = React.useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredContacts.slice(start, start + itemsPerPage);
  }, [filteredContacts, currentPage]);
  
  const totalPages = Math.ceil(filteredContacts.length / itemsPerPage);

  const townAnalytics = React.useMemo(() => {
    const towns = {};
    contacts.forEach(c => {
      const town = c.town || 'Unassigned';
      if (!towns[town]) {
        towns[town] = { count: 0, totalRevenue: 0 };
      }
      towns[town].count += 1;
      towns[town].totalRevenue += (c.totalSpent || 0);
    });
    return Object.entries(towns)
      .map(([town, data]) => ({ town, ...data }))
      .sort((a, b) => b.totalRevenue - a.totalRevenue);
  }, [contacts]);

  const exportCSV = () => {
    const headers = ['Party Name', 'Mobile No', 'Town', 'Address', 'Last Purchase Date', 'Total Lifetime Value (INR)'];
    const csvRows = [headers.join(',')];

    filteredContacts.forEach(c => {
      const party = (c.partyName || c.name || 'Unknown Customer').replace(/"/g, '""');
      const mobile = (c.mobileNo || '').replace(/"/g, '""');
      const town = (c.town || '').replace(/"/g, '""');
      const addr = (c.address || '').replace(/"/g, '""');
      const lastDate = c.lastPurchaseDate ? new Date(c.lastPurchaseDate).toLocaleDateString('en-IN') : 'N/A';
      const spent = c.totalSpent || 0;

      csvRows.push(`"${party}","${mobile}","${town}","${addr}","${lastDate}","${spent}"`);
    });

    const csvContent = '\uFEFF' + csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contacts_directory_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleExportGoogleContactsCSV = () => {
    try {
      if (!filteredContacts || filteredContacts.length === 0) {
        toast.error('No contacts available to export.');
        return;
      }
      const res = downloadGoogleContactsCsv(filteredContacts, 'google_contacts_directory', {
        shopName: selectedCompany?.name || 'Customer',
        groupLabel: 'BusySync Customers',
        includeTownInName: true
      });
      toast.success(`✅ Downloaded ${res.exported} contacts in official Google Contacts CSV format!`);
    } catch (err) {
      toast.error(`❌ Export failed: ${err.message}`);
    }
  };

  const fmtCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);
  };

  const withMobileCount = React.useMemo(() => contacts.filter(c => c.mobileNo && c.mobileNo.trim()).length, [contacts]);
  const billedCustomerCount = React.useMemo(() => contacts.filter(c => (c.totalSpent || 0) > 0).length, [contacts]);
  const totalLifetimeRevenue = React.useMemo(() => contacts.reduce((sum, c) => sum + (c.totalSpent || 0), 0), [contacts]);
  const totalSpentThisYear = React.useMemo(() => contacts.reduce((sum, c) => sum + (c.spentThisYear || 0), 0), [contacts]);
  const totalSpentLastYear = React.useMemo(() => contacts.reduce((sum, c) => sum + (c.spentLastYear || 0), 0), [contacts]);

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Page Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Users size={26} color="var(--accent-primary)" />
            Customer Directory &amp; Village Report
          </h1>
          <p className="page-subtitle">All customer accounts, village-wise sales, credit limits, and total lifetime buying.</p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button 
            className="btn"
            onClick={() => setShowGoogleModal(true)}
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.45rem', 
              borderRadius: '0.5rem', 
              fontWeight: 600,
              background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
              color: '#ffffff',
              border: '1px solid rgba(59, 130, 246, 0.4)',
              boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)'
            }}
          >
            <Smartphone size={16} /> Google Contacts Sync
          </button>
          <button 
            className="btn"
            onClick={handleExportGoogleContactsCSV}
            title="Download Google Contacts compatible CSV ready to upload directly on contacts.google.com"
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.45rem', 
              borderRadius: '0.5rem', 
              fontWeight: 600,
              background: 'linear-gradient(135deg, #047857 0%, #059669 100%)',
              color: '#ffffff',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
            }}
          >
            <Download size={16} /> Google Contacts CSV
          </button>
          {!loading && contacts.length > 0 && (
            <button 
              className="btn btn-secondary"
              onClick={() => setShowAnalytics(!showAnalytics)}
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem', fontWeight: 600 }}
            >
              <BarChart2 size={16} />
              {showAnalytics ? 'Hide Analytics' : 'Show Analytics'}
            </button>
          )}
          <button 
            className="btn btn-secondary"
            onClick={exportCSV}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem', fontWeight: 600 }}
          >
            <Download size={16} /> Export Excel CSV
          </button>
        </div>
      </div>

      {/* 4-Card Executive Overview KPI Grid (Total Lifetime Value Featured) */}
      <div className="page-grid" style={{ marginBottom: '2rem', alignItems: 'stretch', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        
        {/* Card 1: Total Contacts */}
        <div className="item-stat-card-premium">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(59, 130, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-primary)' }}>
              <Users size={20} />
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Contacts</span>
            </div>
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {contacts.length}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.5rem', fontWeight: 500 }}>
            Active Directory
          </div>
        </div>

        {/* Card 2: Billed Customers */}
        <div className="item-stat-card-premium">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(139, 92, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b5cf6' }}>
              <CheckCircle2 size={20} />
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Billed Customers</span>
            </div>
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {billedCustomerCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#8b5cf6', marginTop: '0.5rem', fontWeight: 600 }}>
            {contacts.length > 0 ? Math.round((billedCustomerCount / contacts.length) * 100) : 0}% Active Buyers
          </div>
        </div>

        {/* Card 3: Total Lifetime Revenue Value */}
        <div className="item-stat-card-premium">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(34, 197, 94, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
              <IndianRupee size={20} />
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Lifetime Value</span>
            </div>
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#10b981', lineHeight: 1.2 }}>
            {fmtCurrency(totalLifetimeRevenue)}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.5rem', fontWeight: 500, display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ background: 'rgba(34, 197, 94, 0.08)', padding: '0.15rem 0.4rem', borderRadius: '4px', color: '#10b981' }}>
              This Yr: <strong>{fmtCurrency(totalSpentThisYear)}</strong>
            </span>
            <span style={{ background: 'var(--glass-bg-subtle)', padding: '0.15rem 0.4rem', borderRadius: '4px', border: '1px solid var(--glass-border)' }}>
              Last Yr: <strong>{fmtCurrency(totalSpentLastYear)}</strong>
            </span>
          </div>
        </div>

        {/* Card 4: Verified Mobile Numbers */}
        <div className="item-stat-card-premium">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(56, 189, 248, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8' }}>
              <Phone size={20} />
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Verified Mobile Numbers</span>
            </div>
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {withMobileCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#38bdf8', marginTop: '0.5rem', fontWeight: 600 }}>
            {contacts.length > 0 ? Math.round((withMobileCount / contacts.length) * 100) : 0}% Reachable
          </div>
        </div>

      </div>

      {!loading && contacts.length > 0 && showAnalytics && (
        <div style={{ marginBottom: '1.5rem' }}>
          <Suspense fallback={<div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>Loading charts...</div>}>
            <ContactAnalytics townAnalytics={townAnalytics} />
          </Suspense>
        </div>
      )}

      {/* Main Directory Content Card */}
      <div className="content-card">
        
        {/* Toolbar: Search */}
        <div style={{ 
          padding: '1.25rem 1.5rem', 
          background: 'var(--glass-bg-subtle)', 
          borderBottom: '1px solid var(--glass-border)',
          display: 'flex',
          justify: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', minWidth: '300px', flex: 1, maxWidth: '420px' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input 
                type="text" 
                placeholder="Search by customer name, town, or mobile number…" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.65rem 1rem 0.65rem 2.5rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--glass-border-strong)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  fontWeight: 500,
                  outline: 'none',
                  transition: 'border-color 0.2s',
                  boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)'
                }}
              />
            </div>

            {/* Town Filter Dropdown */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--bg-primary)', padding: '0.35rem 0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border-strong)', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)' }}>
              <MapPin size={16} color="var(--accent-primary)" />
              <select
                value={selectedTownFilter}
                onChange={(e) => setSelectedTownFilter(e.target.value)}
                style={{
                  padding: '0.3rem 0.5rem',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="ALL" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                  All Towns / Clusters ({uniqueTowns.length})
                </option>
                {uniqueTowns.map(t => (
                  <option key={t} value={t} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Showing <strong>{filteredContacts.length}</strong> of {contacts.length} contacts
          </div>
        </div>

        {/* Directory Table */}
        <div style={{ overflowX: 'auto' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
              <div className="loader" style={{ width: 34, height: 34 }} />
            </div>
          ) : (
            <table className="page-table">
              <thead>
                <tr>
                  <th style={{ paddingLeft: '1.5rem', cursor: 'pointer' }} onClick={() => handleSort('partyName')}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      Party Name
                      <ArrowUpDown size={12} color="var(--text-tertiary)" />
                    </div>
                  </th>
                  <th>Mobile Number</th>
                  <th>Town / Cluster</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => handleSort('lastPurchaseDate')}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      Last Purchase
                      <ArrowUpDown size={12} color="var(--text-tertiary)" />
                    </div>
                  </th>
                  <th style={{ textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('totalSpent')}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.3rem' }}>
                      Total Lifetime Value
                      <ArrowUpDown size={12} color="var(--text-tertiary)" />
                    </div>
                  </th>
                  <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>WhatsApp Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredContacts.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      No matching contacts found.
                    </td>
                  </tr>
                ) : (
                  (paginatedContacts || []).map(c => (
                    <tr key={c.id} className="table-row-hover">
                      
                      <td style={{ paddingLeft: '1.5rem' }}>
                        <span 
                          className="ledger-link"
                          onClick={() => openPartyLedger(c.accountCode, c.partyName || c.name)}
                          style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', cursor: 'pointer' }}
                        >
                          {c.partyName || c.name || 'Unknown Customer'}
                        </span>
                      </td>

                      <td>
                        {c.mobileNo ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                            <Phone size={14} color="var(--accent-primary)" />
                            {c.mobileNo}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>No mobile</span>
                        )}
                      </td>

                      <td>
                        <span 
                          onClick={() => setSelectedTownFilter((c.town || c.address || '').trim() || 'ALL')}
                          title="Click to filter directory by this town"
                          style={{
                            fontSize: '0.78rem',
                            padding: '0.25rem 0.65rem',
                            borderRadius: '0.4rem',
                            background: selectedTownFilter === (c.town || c.address || '').trim() ? 'rgba(59,130,246,0.15)' : 'var(--glass-bg-subtle)',
                            color: selectedTownFilter === (c.town || c.address || '').trim() ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            border: selectedTownFilter === (c.town || c.address || '').trim() ? '1px solid rgba(59,130,246,0.3)' : '1px solid var(--glass-border)',
                            cursor: 'pointer',
                            fontWeight: 600,
                            display: 'inline-block'
                          }}
                        >
                          {c.town || c.address || 'Unassigned'}
                        </span>
                      </td>

                      <td style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                        {c.lastPurchaseDate ? new Date(c.lastPurchaseDate).toLocaleDateString('en-IN') : 'N/A'}
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--accent-primary)' }}>
                          {fmtCurrency(c.totalSpent)}
                        </div>
                        {(c.spentThisYear > 0 || c.spentLastYear > 0) && (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', marginTop: '0.2rem', gap: '0.15rem' }}>
                            <span style={{ fontSize: '0.65rem', color: '#10b981', background: 'rgba(16,185,129,0.08)', padding: '0.1rem 0.35rem', borderRadius: '4px', fontWeight: 700 }}>
                              TY: {fmtCurrency(c.spentThisYear)}
                            </span>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', background: 'var(--bg-secondary)', padding: '0.1rem 0.35rem', borderRadius: '4px', fontWeight: 600 }}>
                              LY: {fmtCurrency(c.spentLastYear)}
                            </span>
                          </div>
                        )}
                      </td>

                      <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                          <button
                            onClick={() => handleSyncSingleContact(c)}
                            disabled={syncingContactCode === (c.masterCode || c.id)}
                            title="Sync this contact to Google Contacts"
                            style={{
                              background: 'rgba(59, 130, 246, 0.08)',
                              border: '1px solid rgba(59, 130, 246, 0.2)',
                              color: 'var(--accent-primary)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '0.4rem 0.75rem',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              transition: 'all 0.2s'
                            }}
                          >
                            <Smartphone size={14} />
                            {syncingContactCode === (c.masterCode || c.id) ? '...' : 'Google'}
                          </button>

                          <button
                            onClick={() => handleManageGroups(c)}
                            style={{
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--glass-border-strong)',
                              color: 'var(--text-primary)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '0.4rem 0.75rem',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              transition: 'all 0.2s'
                            }}
                          >
                            <MessageSquare size={14} color="#10b981" />
                            Groups
                          </button>
                        </div>
                      </td>

                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

      </div>

      {/* Group Modal */}
      {showGroupModal && selectedContact && (
        <div className="modal-overlay">
          <div style={{ width: '90%', maxWidth: '480px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border-strong)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', boxShadow: 'var(--shadow-lg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ color: 'var(--text-primary)', fontSize: '1.1rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <MessageSquare size={18} color="var(--accent-primary)" />
                  Manage WhatsApp Groups
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', margin: '0.2rem 0 0 0', fontWeight: 500 }}>
                  {selectedContact.partyName} ({selectedContact.mobileNo})
                </p>
              </div>
              <button onClick={() => setShowGroupModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 600, marginBottom: '0.5rem' }}>Add Contact to Group</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <select 
                    value={selectedGroupToAdd}
                    onChange={(e) => setSelectedGroupToAdd(e.target.value)}
                    style={{ flex: 1, padding: '0.5rem 0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border-strong)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', transition: 'border-color 0.2s', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)' }}
                  >
                    <option value="">-- Select WhatsApp Group --</option>
                    {(allGroups || []).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  <button className="btn btn-primary" onClick={handleAddContactToGroup} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    Add
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.35rem' }}>Current Group Memberships</label>
                {isManagingGroup ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>Loading groups...</div>
                ) : (!contactGroups || contactGroups.length === 0) ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.84rem', background: 'var(--glass-bg-subtle)', borderRadius: '0.5rem' }}>
                    Not a member of any connected WhatsApp groups yet.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '180px', overflowY: 'auto' }}>
                    {(contactGroups || []).map(g => (
                      <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.4rem' }}>
                        <span style={{ fontSize: '0.84rem', color: 'var(--text-primary)', fontWeight: 500 }}>{g.name}</span>
                        <button onClick={() => handleRemoveContactFromGroup(g.id)} style={{ background: 'none', border: 'none', color: 'var(--accent-danger)', cursor: 'pointer', padding: '0.2rem' }}>
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ marginTop: '0.5rem', display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={() => setShowGroupModal(false)} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.5rem 1rem', borderRadius: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Google Contacts Sync Modal */}
      <GoogleContactsModal 
        isOpen={showGoogleModal} 
        onClose={() => setShowGoogleModal(false)} 
        onSyncComplete={() => fetchContacts()}
      />

    </div>
  );
};

export default ContactManager;

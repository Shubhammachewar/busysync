/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Plus, Clock, Users, Calendar, Settings, Trash2, X, Layers, Zap } from 'lucide-react';

const CropScheduler = () => {
  const [activeTab, setActiveTab] = useState('templates');
  const [templates, setTemplates] = useState([]);
  const [activeSchedules, setActiveSchedules] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);

  // Forms
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [templateForm, setTemplateForm] = useState({ name: '', triggerItemCodes: '', messages: [] });
  const [assignForm, setAssignForm] = useState({ cropTemplateId: '', mobileNo: '', customerName: '' });
  const [itemSearchTerm, setItemSearchTerm] = useState('');

  useEffect(() => {
    const loadItems = async () => {
      try {
        const res = await fetch(`/api/crm/items`);
        const data = await res.json();
        setItems(data);
      } catch (e) {
        console.error(e);
      }
    };
    loadItems();
  }, []);

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  async function fetchData() {
    setLoading(true);
    try {
      if (activeTab === 'templates') {
        const res = await fetch(`/api/crop-scheduler/templates`);
        const data = await res.json();
        setTemplates(data || []);
      } else {
        const res = await fetch(`/api/crop-scheduler/active-schedules`);
        const data = await res.json();
        setActiveSchedules(data || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // --- TEMPLATE LOGIC ---
  const handleOpenTemplateModal = (template = null) => {
    if (template) {
      setEditingTemplate(template);
      setTemplateForm({
        name: template.name,
        triggerItemCodes: template.triggerItemCodes || '',
        messages: template.messages.map(m => ({ dayOffset: m.dayOffset, timeOfDay: m.timeOfDay || '09:00', messageTemplate: m.messageTemplate, mediaUrl: m.mediaUrl || '' }))
      });
    } else {
      setEditingTemplate(null);
      setTemplateForm({ name: '', triggerItemCodes: '', messages: [{ dayOffset: 0, timeOfDay: '09:00', messageTemplate: '', mediaUrl: '' }] });
    }
    setShowTemplateModal(true);
  };

  const handleAddMessage = () => {
    setTemplateForm(prev => ({
      ...prev,
      messages: [...prev.messages, { dayOffset: 0, timeOfDay: '09:00', messageTemplate: '', mediaUrl: '' }]
    }));
  };

  const handleMessageChange = (index, field, value) => {
    const newMessages = [...templateForm.messages];
    newMessages[index][field] = value;
    setTemplateForm({ ...templateForm, messages: newMessages });
  };

  const handleRemoveMessage = (index) => {
    const newMessages = [...templateForm.messages];
    newMessages.splice(index, 1);
    setTemplateForm({ ...templateForm, messages: newMessages });
  };

  const insertVariable = (index, variable) => {
    const newMessages = [...templateForm.messages];
    const currentMsg = newMessages[index].messageTemplate || '';
    newMessages[index].messageTemplate = currentMsg + variable;
    setTemplateForm({ ...templateForm, messages: newMessages });
  };

  const _handleFileUpload = (index, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = async () => {
      try {
        const res = await fetch(`/api/crop-scheduler/upload`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, base64Data: reader.result })
        });
        if (res.ok) {
          const data = await res.json();
          handleMessageChange(index, 'mediaUrl', data.mediaUrl);
        } else {
          toast.error("Upload failed");
        }
      } catch(e) {
        console.error(e);
        toast.error("Upload error");
      }
    };
  };

  const handleSaveTemplate = async () => {
    try {
      const method = editingTemplate ? 'PUT' : 'POST';
      const url = editingTemplate 
        ? `/api/crop-scheduler/templates/${editingTemplate.id}`
        : `/api/crop-scheduler/templates`;
      
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(templateForm)
      });
      if (res.ok) {
        setShowTemplateModal(false);
        fetchData();
      } else {
        const error = await res.json();
        toast.error('Error: ' + error.error);
      }
    } catch (e) {
      console.error(e);
      toast.error('Failed to save template');
    }
  };

  const handleDeleteTemplate = async (id) => {
    if (!window.confirm('Are you sure you want to delete this template?')) return;
    try {
      const res = await fetch(`/api/crop-scheduler/templates/${id}`, { method: 'DELETE' });
      if (res.ok) fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  // --- ASSIGN LOGIC ---
  const handleAssign = async () => {
    if (!assignForm.cropTemplateId || !assignForm.mobileNo) {
      toast.error('Please fill all required fields');
      return;
    }
    try {
      const res = await fetch(`/api/crop-scheduler/active-schedules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(assignForm)
      });
      if (res.ok) {
        setShowAssignModal(false);
        fetchData();
        setAssignForm({ cropTemplateId: '', mobileNo: '', customerName: '' });
      } else {
        const error = await res.json();
        toast.error('Error: ' + error.error);
      }
    } catch (e) {
      console.error(e);
      toast.error('Failed to assign schedule');
    }
  };

  const handleStatusChange = async (id, status) => {
    if (status === 'CANCELLED' && !window.confirm('Are you sure you want to cancel this schedule?')) return;
    try {
      const res = await fetch(`/api/crop-scheduler/active-schedules/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (res.ok) fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleShiftSchedule = async (id, days) => {
    try {
      const res = await fetch(`/api/crop-scheduler/active-schedules/${id}/shift`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days })
      });
      if (res.ok) fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteSchedule = async (id) => {
    if (!window.confirm('Are you sure you want to completely delete this farmer schedule?')) return;
    try {
      const res = await fetch(`/api/crop-scheduler/active-schedules/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const _handleTestSchedule = async (id) => {
    if (!window.confirm('This will send all messages in this schedule immediately. Proceed?')) return;
    try {
      const res = await fetch(`/api/crop-scheduler/active-schedules/${id}/test`, {
        method: 'POST'
      });
      const data = await res.json();
      if (res.ok) {
        toast.error(data.message || 'Test messages sent.');
      } else {
        toast.error(data.error || 'Failed to send test messages.');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error testing schedule.');
    }
  };

  const activeCount = activeSchedules.filter(s => s.status === 'ACTIVE').length;

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Page Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Calendar size={26} color="var(--accent-primary)" />
            Smart Crop Scheduler
          </h1>
          <p className="page-subtitle">Automate multi-day WhatsApp campaigns triggered by item purchases or manual enrollment.</p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          {activeTab === 'templates' ? (
            <button className="btn btn-primary" onClick={() => handleOpenTemplateModal()} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem', fontWeight: 600 }}>
              <Plus size={16} /> Create Template
            </button>
          ) : (
            <button className="btn btn-primary" onClick={() => setShowAssignModal(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem', fontWeight: 600 }}>
              <Plus size={16} /> Manual Enrollment
            </button>
          )}
        </div>
      </div>

      {/* 4-Card Overview KPI Grid */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Card 1: Templates */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><Layers size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Crop Templates</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{templates.length}</span>
              <span className="stat-meta">Configured Workflows</span>
            </div>
          </div>
        </div>

        {/* Card 2: Active Enrollments */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><Users size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Active Enrollments</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{activeCount}</span>
              <span className="stat-meta positive">Enrolled Farmers</span>
            </div>
          </div>
        </div>

        {/* Card 3: Total Schedules */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-info)' }}>
            <div className="stat-icon sky"><Clock size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Enrollment Logs</span>
              <span className="stat-value">{activeSchedules.length}</span>
              <span className="stat-meta">History Records</span>
            </div>
          </div>
        </div>

        {/* Card 4: Trigger Items */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><Zap size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Auto Item Triggers</span>
              <span className="stat-value">
                {templates.filter(t => t.triggerItemCodes).length}
              </span>
              <span className="stat-meta">Automated Billing Rules</span>
            </div>
          </div>
        </div>

      </div>

      {/* Main Content Card */}
      <div className="content-card">
        
        {/* Card Header Toolbar: Segmented Tabs */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.5rem',
          alignItems: 'center',
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--glass-border)',
          background: 'var(--glass-bg-subtle)'
        }}>
          <button
            onClick={() => setActiveTab('templates')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1.1rem',
              borderRadius: '0.5rem',
              fontSize: '0.84rem',
              fontWeight: activeTab === 'templates' ? 600 : 500,
              color: activeTab === 'templates' ? '#fff' : 'var(--text-secondary)',
              background: activeTab === 'templates' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            <Settings size={15} /> Crop Templates ({templates.length})
          </button>
          <button
            onClick={() => {
              setActiveTab('schedules');
              fetch(`/api/crop-scheduler/templates`).then(r => r.json()).then(setTemplates);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1.1rem',
              borderRadius: '0.5rem',
              fontSize: '0.84rem',
              fontWeight: activeTab === 'schedules' ? 600 : 500,
              color: activeTab === 'schedules' ? '#fff' : 'var(--text-secondary)',
              background: activeTab === 'schedules' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            <Users size={15} /> Active Enrollments ({activeSchedules.length})
          </button>
        </div>

        {/* Content Area */}
        <div style={{ padding: '1.5rem' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
              <div className="loader" style={{ width: 34, height: 34 }} />
            </div>
          ) : activeTab === 'templates' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.25rem' }}>
              {templates.length === 0 && <p style={{ color: 'var(--text-tertiary)', padding: '2rem', textAlign: 'center', gridColumn: '1 / -1' }}>No crop templates found. Click "+ Create Template" to get started.</p>}
              {templates.map(t => (
                <div key={t.id} style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>{t.name}</h3>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button onClick={() => handleOpenTemplateModal(t)} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--accent-primary)', padding: '0.35rem 0.6rem', borderRadius: '0.4rem', cursor: 'pointer', fontSize: '0.78rem' }}><Settings size={14} /></button>
                      <button onClick={() => handleDeleteTemplate(t.id)} style={{ background: 'rgba(239,68,68,0.12)', border: 'none', color: 'var(--accent-danger)', padding: '0.35rem 0.6rem', borderRadius: '0.4rem', cursor: 'pointer', fontSize: '0.78rem' }}><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Trigger Items:</strong> {t.triggerItemCodes ? t.triggerItemCodes.split(',').map(code => items.find(i => i.itemCode === code)?.name || 'Item').join(', ') : 'Manual Enrollment Only'}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Messages:</strong> {t.messages?.length || 0} scheduled steps
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Active Enrollments:</strong> {t._count?.activeSchedules || 0} farmers
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ paddingLeft: '1.5rem' }}>Farmer Details</th>
                    <th style={{ width: '250px' }}>Crop Lifecycle Progress</th>
                    <th>Timeline</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {activeSchedules.length === 0 && (
                    <tr><td colSpan="5" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>No active enrollments found.</td></tr>
                  )}
                  {activeSchedules.map(s => {
                    const maxDays = s.cropTemplate?.messages?.reduce((max, msg) => Math.max(max, msg.dayOffset), 0) || 1;
                    const daysElapsed = Math.floor((new Date() - new Date(s.startDate)) / (1000 * 60 * 60 * 24)) - (s.shiftedDays || 0);
                    const progressPercent = Math.min(100, Math.max(0, (daysElapsed / maxDays) * 100));
                    
                    return (
                    <tr key={s.id} className="table-row-hover">
                      <td style={{ paddingLeft: '1.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span>{s.customerName || 'Unknown Farmer'}</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 400 }}>{s.mobileNo}</span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingRight: '1rem' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>{s.cropTemplate?.name}</span>
                          <div style={{ width: '100%', height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${progressPercent}%`, background: 'var(--accent-primary)', transition: 'width 0.3s' }} />
                          </div>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Day {Math.max(0, daysElapsed)} of {maxDays}</span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>
                          <span>Started: {new Date(s.startDate).toLocaleDateString('en-IN')}</span>
                          {s.shiftedDays !== 0 && <span style={{ color: 'var(--accent-warning)', fontSize: '0.75rem' }}>Shifted: {s.shiftedDays}d</span>}
                        </div>
                      </td>
                      <td>
                        <span style={{ 
                          padding: '0.2rem 0.6rem', 
                          borderRadius: '0.4rem', 
                          fontSize: '0.75rem', 
                          fontWeight: 600,
                          background: s.status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.15)' : (s.status === 'PAUSED' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)'),
                          color: s.status === 'ACTIVE' ? 'var(--accent-success)' : (s.status === 'PAUSED' ? 'var(--accent-warning)' : 'var(--accent-danger)')
                        }}>
                          {s.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                          {s.status === 'ACTIVE' && (
                            <>
                              <button className="btn" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleShiftSchedule(s.id, -1)} title="Shift -1 Day">-1d</button>
                              <button className="btn" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleShiftSchedule(s.id, 1)} title="Shift +1 Day">+1d</button>
                              <button className="btn" style={{ background: 'rgba(245,158,11,0.12)', color: 'var(--accent-warning)', border: 'none', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleStatusChange(s.id, 'PAUSED')}>Pause</button>
                            </>
                          )}
                          {s.status === 'PAUSED' && (
                            <button className="btn" style={{ background: 'rgba(16,185,129,0.12)', color: 'var(--accent-success)', border: 'none', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleStatusChange(s.id, 'ACTIVE')}>Resume</button>
                          )}
                          {(s.status === 'ACTIVE' || s.status === 'PAUSED') && (
                            <button className="btn" style={{ background: 'rgba(239,68,68,0.12)', color: 'var(--accent-danger)', border: 'none', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleStatusChange(s.id, 'CANCELLED')}>Cancel</button>
                          )}
                          <button className="btn" style={{ background: 'rgba(239,68,68,0.12)', color: 'var(--accent-danger)', border: 'none', padding: '0.3rem 0.5rem', fontSize: '0.78rem' }} title="Delete Schedule" onClick={() => handleDeleteSchedule(s.id)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

      {/* Template Modal */}
      {showTemplateModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ width: '95%', maxWidth: '780px', maxHeight: '90vh', overflowY: 'auto', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1.75rem', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ color: 'var(--text-primary)', fontSize: '1.2rem', fontWeight: 600, margin: 0 }}>{editingTemplate ? 'Edit Crop Template' : 'Create Crop Template'}</h3>
              <button onClick={() => setShowTemplateModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.82rem', fontWeight: 600 }}>Template Name</label>
                <input type="text" style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }} value={templateForm.name} onChange={e => setTemplateForm({...templateForm, name: e.target.value})} placeholder="e.g. Tomato Growth Protocol" />
              </div>
              
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.82rem', fontWeight: 600 }}>Trigger Items</label>
                
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.6rem' }}>
                  {templateForm.triggerItemCodes ? templateForm.triggerItemCodes.split(',').filter(Boolean).map(code => {
                    const item = items.find(i => i.itemCode === code);
                    return (
                      <div key={code} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--accent-primary)', color: 'white', padding: '0.2rem 0.55rem', borderRadius: '4px', fontSize: '0.78rem' }}>
                        <span>{item ? item.name : code}</span>
                        <button 
                          onClick={() => {
                            const current = templateForm.triggerItemCodes.split(',').filter(Boolean);
                            const updated = current.filter(c => c !== code);
                            setTemplateForm({...templateForm, triggerItemCodes: updated.join(',')});
                          }}
                          style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: 0 }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    );
                  }) : (
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>No items selected (Manual-only template)</span>
                  )}
                </div>

                <div style={{ position: 'relative' }}>
                  <input 
                    type="text" 
                    placeholder="🔍 Search by name, group, or mfg..."
                    value={itemSearchTerm}
                    onChange={(e) => setItemSearchTerm(e.target.value)}
                    style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }}
                  />
                  {itemSearchTerm && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', maxHeight: '180px', overflowY: 'auto', zIndex: 10, marginTop: '0.3rem', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                      {items.filter(item => 
                        ((item.name && item.name.toLowerCase().includes(itemSearchTerm.toLowerCase())) || 
                         (item.parentGrp && item.parentGrp.toLowerCase().includes(itemSearchTerm.toLowerCase())) ||
                         (item.mfgData && item.mfgData.toLowerCase().includes(itemSearchTerm.toLowerCase()))) &&
                        !(templateForm.triggerItemCodes || '').split(',').includes(item.itemCode)
                      ).slice(0, 30).map(item => (
                        <div 
                          key={item.itemCode}
                          onClick={() => {
                            const current = templateForm.triggerItemCodes ? templateForm.triggerItemCodes.split(',').filter(Boolean) : [];
                            setTemplateForm({...templateForm, triggerItemCodes: [...current, item.itemCode].join(',')});
                            setItemSearchTerm('');
                          }}
                          style={{ padding: '0.5rem 0.75rem', cursor: 'pointer', borderBottom: '1px solid var(--glass-border)', fontSize: '0.8rem', color: 'var(--text-primary)', transition: 'background 0.2s' }}
                          onMouseOver={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
                          onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                        >
                          {item.name} <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', marginLeft: '0.3rem' }}>{item.parentGrp ? `[${item.parentGrp}] ` : ''}{item.mfgData ? `(${item.mfgData})` : ''}</span>
                        </div>
                      ))}
                      {items.filter(item => ((item.name && item.name.toLowerCase().includes(itemSearchTerm.toLowerCase())) || (item.parentGrp && item.parentGrp.toLowerCase().includes(itemSearchTerm.toLowerCase())) || (item.mfgData && item.mfgData.toLowerCase().includes(itemSearchTerm.toLowerCase())))).length === 0 && (
                        <div style={{ padding: '0.5rem 0.75rem', fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center' }}>No items found</div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ marginTop: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h4 style={{ color: 'var(--text-primary)', fontSize: '0.95rem', fontWeight: 600, margin: 0 }}>Scheduled Campaign Steps</h4>
                  <button onClick={handleAddMessage} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.3rem 0.65rem', fontSize: '0.78rem', borderRadius: '0.4rem', cursor: 'pointer' }}><Plus size={13} /> Add Step</button>
                </div>
                
                {templateForm.messages.map((msg, idx) => (
                  <div key={idx} style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.85rem', marginBottom: '0.75rem', display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                    <div style={{ flex: '0 0 110px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div>
                        <label style={{ display: 'block', marginBottom: '0.2rem', color: 'var(--text-secondary)', fontSize: '0.76rem' }}>Day Offset</label>
                        <input type="number" style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.4rem', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.82rem' }} value={msg.dayOffset} onChange={e => handleMessageChange(idx, 'dayOffset', parseInt(e.target.value) || 0)} />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: '0.2rem', color: 'var(--text-secondary)', fontSize: '0.76rem' }}>Time</label>
                        <input type="time" style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.4rem', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.82rem' }} value={msg.timeOfDay || '09:00'} onChange={e => handleMessageChange(idx, 'timeOfDay', e.target.value)} />
                      </div>
                    </div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                          <label style={{ display: 'block', color: 'var(--text-secondary)', fontSize: '0.76rem', fontWeight: 600 }}>Message Text</label>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <button type="button" onClick={() => insertVariable(idx, '{{customerName}}')} style={{ background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', padding: '0.15rem 0.4rem', borderRadius: '0.3rem', fontSize: '0.7rem', color: 'var(--text-primary)', cursor: 'pointer', transition: 'background 0.2s' }}>+ Name</button>
                            <button type="button" onClick={() => insertVariable(idx, '{{town}}')} style={{ background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', padding: '0.15rem 0.4rem', borderRadius: '0.3rem', fontSize: '0.7rem', color: 'var(--text-primary)', cursor: 'pointer', transition: 'background 0.2s' }}>+ Town</button>
                            <button type="button" onClick={() => insertVariable(idx, '{{purchaseItems}}')} style={{ background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', padding: '0.15rem 0.4rem', borderRadius: '0.3rem', fontSize: '0.7rem', color: 'var(--text-primary)', cursor: 'pointer', transition: 'background 0.2s' }}>+ Items</button>
                            <button type="button" onClick={() => insertVariable(idx, '{{cropName}}')} style={{ background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', padding: '0.15rem 0.4rem', borderRadius: '0.3rem', fontSize: '0.7rem', color: 'var(--text-primary)', cursor: 'pointer', transition: 'background 0.2s' }}>+ Crop</button>
                          </div>
                        </div>
                        <textarea style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.5rem 0.6rem', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.85rem', minHeight: '80px', outline: 'none' }} value={msg.messageTemplate} onChange={e => handleMessageChange(idx, 'messageTemplate', e.target.value)} placeholder="Type message here..." />
                      </div>
                    </div>
                    <button onClick={() => handleRemoveMessage(idx)} style={{ background: 'none', border: 'none', color: 'var(--accent-danger)', cursor: 'pointer', padding: '0.4rem' }}><Trash2 size={15} /></button>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button onClick={() => setShowTemplateModal(false)} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.5rem 1rem', borderRadius: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>Cancel</button>
                <button onClick={handleSaveTemplate} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>Save Template</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assign Modal */}
      {showAssignModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ width: '95%', maxWidth: '480px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1.5rem', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ color: 'var(--text-primary)', fontSize: '1.1rem', fontWeight: 600, margin: 0 }}>Manual Farmer Enrollment</h3>
              <button onClick={() => setShowAssignModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Crop Template *</label>
                <select style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }} value={assignForm.cropTemplateId} onChange={e => setAssignForm({...assignForm, cropTemplateId: e.target.value})}>
                  <option value="" style={{ color: '#0f172a' }}>Select a template...</option>
                  {templates.map(t => <option key={t.id} value={t.id} style={{ color: '#0f172a' }}>{t.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Mobile Number *</label>
                <input type="text" style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }} value={assignForm.mobileNo} onChange={e => setAssignForm({...assignForm, mobileNo: e.target.value})} placeholder="9876543210" />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Customer / Farmer Name</label>
                <input type="text" style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }} value={assignForm.customerName} onChange={e => setAssignForm({...assignForm, customerName: e.target.value})} />
              </div>
              <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button onClick={() => setShowAssignModal(false)} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.5rem 1rem', borderRadius: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>Cancel</button>
                <button onClick={handleAssign} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>Enroll Farmer</button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CropScheduler;

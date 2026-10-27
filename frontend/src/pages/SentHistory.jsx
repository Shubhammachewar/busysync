import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Search, History, Trash2, Send, ListTree, Zap, ScrollText, Clock, Play } from 'lucide-react';

const SentHistory = () => {
  const [activeTab, setActiveTab] = useState('SENT'); // 'SENT', 'QUEUE', 'BOT_LOGS', or 'SCHEDULED'
  
  const [logs, setLogs] = useState([]);
  const [queue, setQueue] = useState([]);
  const [botLogs, setBotLogs] = useState([]);
  const [scheduledList, setScheduledList] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, _setTypeFilter] = useState('ALL');
  
  const [sendingId, setSendingId] = useState(null);
  const [sendingAll, setSendingAll] = useState(false);
  const [stats, setStats] = useState({
    totalSystemMessages: 0,
    totalAllLogs: 0,
    totalSentLogs: 0,
    totalFailedLogs: 0,
    totalBotLogs: 0,
    totalPendingQueue: 0,
    sentToday: 0
  });

  useEffect(() => {
    fetchAccounts();
    fetchStats();
    fetchScheduledMessages();
  }, []);

  useEffect(() => {
    fetchStats();
    if (activeTab === 'SENT') {
      fetchLogs();
    } else if (activeTab === 'QUEUE') {
      fetchQueue();
    } else if (activeTab === 'BOT_LOGS') {
      fetchBotLogs();
    } else if (activeTab === 'SCHEDULED') {
      fetchScheduledMessages();
    }
  }, [activeTab]);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  const fetchScheduledMessages = async () => {
    try {
      const res = await fetch(`/api/dashboards/all-scheduled-messages`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data && data.schedules) {
        setScheduledList(data.schedules);
      }
    } catch (e) {
      console.error('Error fetching scheduled messages:', e);
    }
  };

  const handleTriggerSchedule = async (item) => {
    if (!item || !item.id) {
      toast.error('Error: Missing schedule ID');
      return;
    }
    try {
      const res = await fetch(`/api/dashboards/all-scheduled-messages/trigger`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ id: item.id, source: item.source, recipientPhone: item.recipientPhone })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || 'Schedule manually triggered and sent via WhatsApp!');
      } else {
        toast.error(data.error || 'Failed to trigger schedule');
      }
      fetchScheduledMessages();
    } catch {
      toast.error('Error triggering schedule.');
    }
  };

  const handleDeleteScheduleItem = async (item) => {
    if (!item || !item.id) {
      toast.error('Error: Missing schedule ID');
      return;
    }
    if (!window.confirm(`Are you sure you want to remove schedule: "${item.title || 'Selected Schedule'}"?`)) return;
    try {
      const res = await fetch(`/api/dashboards/all-scheduled-messages/${encodeURIComponent(item.id)}?source=${encodeURIComponent(item.source || '')}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || 'Schedule removed successfully');
        fetchScheduledMessages();
        fetchStats();
      } else {
        toast.error(data.error || 'Failed to remove schedule');
      }
    } catch (e) {
      console.error('Error removing schedule:', e);
      toast.error('Network error removing schedule');
    }
  };

  const handleClearAllSchedules = async () => {
    if (!window.confirm(`Are you sure you want to delete ALL ${scheduledList.length} system scheduled messages and recurring rules? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/dashboards/all-scheduled-messages/all`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || 'All scheduled messages and rules cleared successfully');
        fetchScheduledMessages();
        fetchStats();
      } else {
        toast.error(data.error || 'Failed to clear scheduled messages');
      }
    } catch (e) {
      console.error('Error clearing scheduled messages:', e);
      toast.error('Network error clearing scheduled messages');
    }
  };

  const handleClearPendingQueue = async () => {
    if (!window.confirm(`Are you sure you want to delete ALL ${queue.length} pending messages from the dispatch queue? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/dashboards/message-queue/all`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || 'Pending queue cleared successfully');
        fetchQueue();
        fetchStats();
      } else {
        toast.error(data.error || 'Failed to clear pending queue');
      }
    } catch (e) {
      console.error('Error clearing pending queue:', e);
      toast.error('Network error clearing pending queue');
    }
  };

  const fetchStats = async () => {
    try {
      const res = await fetch(`/api/dashboards/message-stats`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data && !data.error) {
        setStats(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchAccounts = async () => {
    try {
      const res = await fetch(`/api/dashboards/accounts`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      setAccounts(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  async function fetchLogs() {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboards/message-logs`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      setLogs(Array.isArray(data) ? data : []);
      fetchStats();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboards/message-queue`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      setQueue(Array.isArray(data) ? data : []);
      fetchStats();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchBotLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/chatbot-logs`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      setBotLogs(Array.isArray(data) ? data : []);
      fetchStats();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleClearAll = async () => {
    if (activeTab === 'BOT_LOGS') {
      if (!window.confirm('Are you sure you want to delete ALL chatbot logs? This cannot be undone.')) return;
      try {
        const res = await fetch(`/api/crm/chatbot-logs`, {
          method: 'DELETE',
          headers: getAuthHeaders()
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          toast.success('Chatbot logs cleared successfully');
          fetchBotLogs();
          fetchStats();
        } else {
          toast.error(data.error || 'Failed to clear chatbot logs');
        }
      } catch (e) {
        console.error(e);
        toast.error('Network error clearing chatbot logs');
      }
    } else {
      if (!window.confirm('Are you sure you want to delete all sent history logs? This cannot be undone.')) return;
      try {
        const res = await fetch(`/api/dashboards/message-logs`, {
          method: 'DELETE',
          headers: getAuthHeaders()
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          toast.success('Sent history logs cleared successfully');
          fetchLogs();
          fetchStats();
        } else {
          toast.error(data.error || 'Failed to clear message logs');
        }
      } catch (e) {
        console.error(e);
        toast.error('Network error clearing sent history logs');
      }
    }
  };

  const handleDeleteLog = async (id) => {
    if (!id) {
      toast.error('Error: Missing log ID');
      return;
    }
    try {
      const res = await fetch(`/api/dashboards/message-logs/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || 'Log deleted successfully');
        fetchLogs();
        fetchStats();
      } else {
        toast.error(data.error || 'Failed to delete log');
      }
    } catch (e) {
      console.error(e);
      toast.error('Network error deleting log');
    }
  };

  const handleDeleteQueue = async (id) => {
    if (!id) {
      toast.error('Error: Missing message ID');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this pending message from queue?')) return;
    try {
      const res = await fetch(`/api/dashboards/message-queue/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || 'Message removed from pending queue');
        fetchQueue();
        fetchStats();
      } else {
        toast.error(data.error || 'Failed to delete queue message');
      }
    } catch (e) {
      console.error(e);
      toast.error('Network error deleting queue message');
    }
  };

  const handleSendNow = async (id) => {
    if (!id) {
      toast.error('Error: Missing message ID');
      return;
    }
    setSendingId(id);
    try {
      const res = await fetch(`/api/dashboards/message-queue/send-now/${id}`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to send message');
      } else {
        toast.success(data.message || 'Message dispatched successfully');
      }
      fetchQueue();
      fetchStats();
    } catch (e) {
      console.error(e);
      toast.error('Network error sending message');
    } finally {
      setSendingId(null);
    }
  };

  const handleSendAll = async () => {
    if (!window.confirm('Are you sure you want to dispatch ALL pending messages right now?')) return;
    setSendingAll(true);
    try {
      const res = await fetch(`/api/dashboards/message-queue/send-all`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`Process finished: ${data.sent || 0} sent, ${data.failed || 0} failed.`);
      } else {
        toast.error(data.error || 'Failed to dispatch pending queue');
      }
      fetchQueue();
      fetchStats();
    } catch (e) {
      console.error(e);
      toast.error('Error sending queue');
    } finally {
      setSendingAll(false);
    }
  };

  const resolvePartyName = (phone, fallbackName) => {
    if (fallbackName && fallbackName !== 'Customer') return fallbackName;
    if (!phone) return fallbackName || 'Unknown';
    const cleanPhone = phone.replace(/\D/g, '');
    const acc = accounts.find(a => a.mobileNo && a.mobileNo.replace(/\D/g, '').endsWith(cleanPhone.slice(-10)));
    return acc ? acc.name : fallbackName || phone;
  };

  const rawData = activeTab === 'SENT' ? logs : activeTab === 'QUEUE' ? queue : activeTab === 'BOT_LOGS' ? botLogs : scheduledList;

  const filteredData = rawData.filter(item => {
    const term = searchTerm.toLowerCase();
    const phoneMatch = (item.recipientPhone || item.mobileNo || '').toLowerCase().includes(term);
    const contentMatch = (item.content || item.message || item.incomingMsg || item.replyMsg || item.title || '').toLowerCase().includes(term);
    const partyName = resolvePartyName(item.recipientPhone || item.mobileNo, item.customerName || item.partyName);
    const partyMatch = partyName.toLowerCase().includes(term);

    const matchesSearch = phoneMatch || contentMatch || partyMatch;

    if (activeTab === 'SENT' && typeFilter !== 'ALL') {
      return matchesSearch && (item.type || 'SYSTEM') === typeFilter;
    }

    return matchesSearch;
  });

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Page Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <History size={26} color="var(--accent-primary)" />
            <span>Messaging Audit & Queue Center</span>
            <span style={{
              background: 'rgba(16,185,129,0.15)',
              color: 'var(--accent-success)',
              border: '1px solid rgba(16,185,129,0.3)',
              borderRadius: '99px',
              padding: '0.2rem 0.75rem',
              fontSize: '0.8rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <Send size={13} /> {stats.totalSystemMessages.toLocaleString('en-IN')} WhatsApp Shares Delivered
            </span>
          </h1>
          <p className="page-subtitle">Track system-wide message counts, sent log history, pending dispatch queue, and chatbot logs.</p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {activeTab === 'SENT' && (
            <button
              className="btn"
              style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', border: '1px solid rgba(239, 68, 68, 0.25)', padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 600, borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: logs.length === 0 ? 'not-allowed' : 'pointer' }}
              onClick={handleClearAll}
              disabled={logs.length === 0}
            >
              <Trash2 size={14} /> Clear Sent History
            </button>
          )}

          {activeTab === 'BOT_LOGS' && (
            <button
              className="btn"
              style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', border: '1px solid rgba(239, 68, 68, 0.25)', padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 600, borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: botLogs.length === 0 ? 'not-allowed' : 'pointer' }}
              onClick={handleClearAll}
              disabled={botLogs.length === 0}
            >
              <Trash2 size={14} /> Clear Bot Logs
            </button>
          )}

          {activeTab === 'QUEUE' && (
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                className="btn"
                onClick={handleClearPendingQueue}
                disabled={queue.length === 0}
                style={{
                  background: 'rgba(239, 68, 68, 0.12)',
                  color: 'var(--accent-danger)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  padding: '0.5rem 1rem',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  borderRadius: '0.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  cursor: queue.length === 0 ? 'not-allowed' : 'pointer'
                }}
              >
                <Trash2 size={14} /> Delete All Pending ({queue.length})
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSendAll}
                disabled={queue.length === 0 || sendingAll}
                style={{ padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 600, borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              >
                <Send size={14} /> {sendingAll ? 'Dispatching Queue…' : 'Send All Pending Queue'}
              </button>
            </div>
          )}

          {activeTab === 'SCHEDULED' && (
            <button
              className="btn"
              onClick={handleClearAllSchedules}
              disabled={scheduledList.length === 0}
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                color: 'var(--accent-danger)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                padding: '0.5rem 1rem',
                fontSize: '0.82rem',
                fontWeight: 600,
                borderRadius: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                cursor: scheduledList.length === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              <Trash2 size={14} /> Delete All Schedules ({scheduledList.length})
            </button>
          )}
        </div>
      </div>

      {/* 4-Card Overview KPI Grid */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Card 1: Actual WhatsApp Shares Delivered */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><Send size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Actual WhatsApp Shares</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>
                {stats.totalSystemMessages.toLocaleString('en-IN')}
              </span>
              <span className="stat-meta positive">Delivered Outbound Reports & Messages</span>
            </div>
          </div>
        </div>

        {/* Card 2: Shared Today */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-info)' }}>
            <div className="stat-icon sky"><Zap size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Shared Today (24h)</span>
              <span className="stat-value" style={{ color: 'var(--accent-info)' }}>
                {stats.sentToday.toLocaleString('en-IN')}
              </span>
              <span className="stat-meta">Actual Dispatches Today</span>
            </div>
          </div>
        </div>

        {/* Card 3: Chatbot Auto-Replies */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><ScrollText size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Chatbot Interactions</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>
                {(stats.totalBotLogs || botLogs.length).toLocaleString('en-IN')}
              </span>
              <span className="stat-meta">Auto Replies Sent</span>
            </div>
          </div>
        </div>

        {/* Card 4: Pending Queue */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><ListTree size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Pending Queue</span>
              <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>
                {(stats.totalPendingQueue || queue.length).toLocaleString('en-IN')}
              </span>
              <span className="stat-meta">Scheduled Messages</span>
            </div>
          </div>
        </div>

      </div>

      {/* Main Content Card */}
      <div className="content-card">
        
        {/* Toolbar: Segmented Tabs */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.5rem',
          alignItems: 'center',
          justify: 'space-between',
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--glass-border)',
          background: 'var(--glass-bg-subtle)'
        }}>
          
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              onClick={() => setActiveTab('SENT')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1.1rem',
                borderRadius: '0.5rem',
                fontSize: '0.84rem',
                fontWeight: activeTab === 'SENT' ? 600 : 500,
                color: activeTab === 'SENT' ? '#fff' : 'var(--text-secondary)',
                background: activeTab === 'SENT' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              <History size={15} /> Sent History ({logs.length})
            </button>
            <button
              onClick={() => setActiveTab('QUEUE')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1.1rem',
                borderRadius: '0.5rem',
                fontSize: '0.84rem',
                fontWeight: activeTab === 'QUEUE' ? 600 : 500,
                color: activeTab === 'QUEUE' ? '#fff' : 'var(--text-secondary)',
                background: activeTab === 'QUEUE' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              <ListTree size={15} /> Pending Queue ({queue.length})
            </button>
            <button
              onClick={() => setActiveTab('BOT_LOGS')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1.1rem',
                borderRadius: '0.5rem',
                fontSize: '0.84rem',
                fontWeight: activeTab === 'BOT_LOGS' ? 600 : 500,
                color: activeTab === 'BOT_LOGS' ? '#fff' : 'var(--text-secondary)',
                background: activeTab === 'BOT_LOGS' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              <ScrollText size={15} /> Chatbot Logs ({botLogs.length})
            </button>
            <button
              onClick={() => setActiveTab('SCHEDULED')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1.1rem',
                borderRadius: '0.5rem',
                fontSize: '0.84rem',
                fontWeight: activeTab === 'SCHEDULED' ? 600 : 500,
                color: activeTab === 'SCHEDULED' ? '#fff' : 'var(--text-secondary)',
                background: activeTab === 'SCHEDULED' ? '#22c55e' : 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              <Clock size={15} /> System Scheduled Messages ({scheduledList.length})
            </button>
          </div>

          {/* Search Box */}
          <div style={{ position: 'relative', minWidth: '260px' }}>
            <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input 
              type="text" 
              placeholder="Search phone, party or content..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem 0.5rem 2.2rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.5rem',
                color: 'var(--text-primary)',
                fontSize: '0.83rem',
                outline: 'none'
              }}
            />
          </div>

        </div>

        {/* Content Table Area */}
        <div style={{ padding: '1.5rem', overflowX: 'auto' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
              <div className="loader" style={{ width: 34, height: 34 }} />
            </div>
          ) : activeTab === 'SENT' ? (
            <table className="page-table">
              <thead>
                <tr>
                  <th style={{ paddingLeft: '1.5rem' }}>Recipient Party</th>
                  <th>Mobile Number</th>
                  <th>Message Content</th>
                  <th>Sent Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length === 0 ? (
                  <tr><td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>No sent message logs found.</td></tr>
                ) : (
                  filteredData.map(log => (
                    <tr key={log.id} className="table-row-hover">
                      <td style={{ paddingLeft: '1.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {resolvePartyName(log.recipientPhone, 'Valued Customer')}
                      </td>
                      <td>{log.recipientPhone}</td>
                      <td style={{ maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {log.content || 'Attached PDF Document'}
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td>
                        <span style={{ padding: '0.2rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.74rem', fontWeight: 600, background: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-success)' }}>
                          SENT
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                        <button onClick={() => handleDeleteLog(log.id)} style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', border: 'none', borderRadius: '0.4rem', padding: '0.35rem 0.6rem', fontSize: '0.76rem', cursor: 'pointer' }}>
                          <Trash2 size={13} /> Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : activeTab === 'QUEUE' ? (
            <table className="page-table">
              <thead>
                <tr>
                  <th style={{ paddingLeft: '1.5rem' }}>Recipient Customer</th>
                  <th>Mobile Number</th>
                  <th>Item Details</th>
                  <th>Scheduled Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length === 0 ? (
                  <tr><td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>Queue is empty. No pending messages scheduled.</td></tr>
                ) : (
                  filteredData.map(item => (
                    <tr key={item.id} className="table-row-hover">
                      <td style={{ paddingLeft: '1.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {item.customerName || resolvePartyName(item.mobileNo, 'Customer')}
                      </td>
                      <td>{item.mobileNo}</td>
                      <td>{item.itemName || 'N/A'}</td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {new Date(item.scheduledDate).toLocaleString('en-IN')}
                      </td>
                      <td>
                        <span style={{ padding: '0.2rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.74rem', fontWeight: 600, background: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-warning)' }}>
                          PENDING
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center' }}>
                          <button onClick={() => handleSendNow(item.id)} disabled={sendingId === item.id} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.35rem 0.7rem', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>
                            <Send size={12} /> Send Now
                          </button>
                          <button onClick={() => handleDeleteQueue(item.id)} style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', border: 'none', borderRadius: '0.4rem', padding: '0.35rem 0.5rem', fontSize: '0.76rem', cursor: 'pointer' }}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : activeTab === 'BOT_LOGS' ? (
            <table className="page-table">
              <thead>
                <tr>
                  <th style={{ paddingLeft: '1.5rem' }}>Mobile Number</th>
                  <th>Incoming Query</th>
                  <th>Automated Bot Reply</th>
                  <th>Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length === 0 ? (
                  <tr><td colSpan="5" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>No chatbot interaction logs recorded.</td></tr>
                ) : (
                  filteredData.map(log => (
                    <tr key={log.id} className="table-row-hover">
                      <td style={{ paddingLeft: '1.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>{log.mobileNo}</td>
                      <td>{log.incomingMsg}</td>
                      <td style={{ maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.replyMsg}</td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{new Date(log.createdAt).toLocaleString('en-IN')}</td>
                      <td>
                        <span style={{ padding: '0.2rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.74rem', fontWeight: 600, background: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-success)' }}>
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="page-table">
              <thead>
                <tr>
                  <th style={{ paddingLeft: '1.5rem' }}>Schedule Type</th>
                  <th>Title / Advisory</th>
                  <th>Recipient Number</th>
                  <th>Execution Frequency</th>
                  <th>Last Sent</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length === 0 ? (
                  <tr><td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>No active system scheduled messages found.</td></tr>
                ) : (
                  filteredData.map(item => (
                    <tr key={item.id} className="table-row-hover">
                      <td style={{ paddingLeft: '1.5rem' }}>
                        <span style={{
                          padding: '0.2rem 0.65rem', borderRadius: '0.4rem', fontSize: '0.74rem', fontWeight: 700,
                          background: item.type === 'Stock Register' ? 'rgba(34, 197, 94, 0.15)' : item.type === 'Payment Reminder' ? 'rgba(167, 139, 250, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                          color: item.type === 'Stock Register' ? '#22c55e' : item.type === 'Payment Reminder' ? '#a78bfa' : '#3b82f6'
                        }}>
                          {item.type}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {item.title}
                      </td>
                      <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        +91 {item.recipientPhone || item.mobileNo || '—'}
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {item.frequency}
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                        {item.lastSentAt ? new Date(item.lastSentAt).toLocaleString('en-IN') : 'Never Sent Yet'}
                      </td>
                      <td>
                        <span style={{ padding: '0.2rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.74rem', fontWeight: 700, background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
                          {item.status || 'ACTIVE'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center' }}>
                          <button
                            onClick={() => handleTriggerSchedule(item)}
                            title="Trigger Schedule Now via WhatsApp"
                            style={{ background: '#22c55e', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.35rem 0.65rem', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                          >
                            <Play size={12} /> Trigger Now
                          </button>
                          <button
                            onClick={() => handleDeleteScheduleItem(item)}
                            title="Remove Schedule Rule"
                            style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', border: 'none', borderRadius: '0.4rem', padding: '0.35rem 0.5rem', fontSize: '0.76rem', cursor: 'pointer' }}
                          >
                            <Trash2 size={13} />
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

    </div>
  );
};

export default SentHistory;

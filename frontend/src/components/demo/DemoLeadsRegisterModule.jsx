import React, { useState, useEffect } from 'react';
import { Users, CheckCircle2, Clock, MessageSquare, RefreshCw, Search, ArrowRight, ShieldCheck, Zap } from 'lucide-react';
import toast from 'react-hot-toast';

const DemoLeadsRegisterModule = () => {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchLeads = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('busysync_token');
      const res = await fetch('/api/auth/demo/leads', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = await res.json();
      if (data && data.success) {
        setLeads(data.leads || []);
      } else {
        toast.error('Failed to load demo leads');
      }
    } catch {
      toast.error('Connection error fetching leads');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const filtered = leads.filter(l => {
    const term = searchTerm.toLowerCase();
    return (
      (l.name && l.name.toLowerCase().includes(term)) ||
      (l.phone && l.phone.includes(term)) ||
      (l.tenDigits && l.tenDigits.includes(term))
    );
  });

  const totalLeads = leads.length;
  const verifiedCount = leads.filter(l => l.verified).length;
  const convRate = totalLeads > 0 ? Math.round((verifiedCount / totalLeads) * 100) : 0;

  const formatDate = (isoStr) => {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Banner / Header */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(37, 99, 235, 0.08) 100%)',
        border: '1px solid rgba(16, 185, 129, 0.35)',
        borderRadius: '16px',
        padding: '1.25rem 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
          <div style={{
            width: 44,
            height: 44,
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)'
          }}>
            <Users size={22} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
              Live Product Tour Leads Register
            </h2>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Prospective merchants and accountants who requested demo access with WhatsApp verification
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchLeads}
          disabled={loading}
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '8px',
            padding: '0.5rem 0.95rem',
            fontSize: '0.8rem',
            fontWeight: 650,
            color: 'var(--text-primary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            boxShadow: 'var(--shadow-sm)'
          }}
        >
          <RefreshCw size={14} className={loading ? 'spinning' : ''} />
          <span>Refresh Leads</span>
        </button>
      </div>

      {/* KPI Stats Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Total Inquiries
          </span>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
            {totalLeads}
          </div>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>All-time demo tour sign-ups</span>
        </div>

        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Verified Prospects
          </span>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#10b981', marginTop: '0.2rem' }}>
            {verifiedCount}
          </div>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Completed WhatsApp OTP verification</span>
        </div>

        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            OTP Conversion Rate
          </span>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#3b82f6', marginTop: '0.2rem' }}>
            {convRate}%
          </div>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Verified leads conversion ratio</span>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '10px',
          padding: '0.55rem 0.85rem'
        }}>
          <Search size={16} style={{ color: 'var(--text-tertiary)' }} />
          <input
            type="search"
            placeholder="Search leads by name or mobile number..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              width: '100%',
              fontSize: '0.85rem',
              color: 'var(--text-primary)'
            }}
          />
        </div>
      </div>

      {/* Leads Table Card */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '14px',
        overflow: 'hidden',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
          <thead>
            <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ padding: '0.75rem 1.1rem', fontWeight: 750, color: 'var(--text-secondary)' }}>PROSPECT NAME</th>
              <th style={{ padding: '0.75rem 1.1rem', fontWeight: 750, color: 'var(--text-secondary)' }}>WHATSAPP MOBILE</th>
              <th style={{ padding: '0.75rem 1.1rem', fontWeight: 750, color: 'var(--text-secondary)' }}>STATUS</th>
              <th style={{ padding: '0.75rem 1.1rem', fontWeight: 750, color: 'var(--text-secondary)' }}>REQUESTED AT</th>
              <th style={{ padding: '0.75rem 1.1rem', fontWeight: 750, color: 'var(--text-secondary)', textAlign: 'right' }}>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="5" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  Loading prospective leads...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  No prospective leads matching your filter.
                </td>
              </tr>
            ) : (
              filtered.map((lead, idx) => {
                const phone = lead.phone || (lead.tenDigits ? `91${lead.tenDigits}` : '');
                const cleanTen = lead.tenDigits || String(lead.phone || '').slice(-10);
                const followUpMsg = encodeURIComponent(
                  `Hi ${lead.name || 'Partner'}, thank you for exploring BusySync Live Demo. Would you like to schedule a 10-minute remote installation on your Busy/Tally setup?`
                );

                return (
                  <tr
                    key={idx}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                      transition: 'background 0.15s ease'
                    }}
                  >
                    <td style={{ padding: '0.85rem 1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <div style={{
                          width: 32,
                          height: 32,
                          borderRadius: '50%',
                          background: lead.verified ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                          color: lead.verified ? '#10b981' : '#f59e0b',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '0.78rem'
                        }}>
                          {(lead.name || 'L').charAt(0).toUpperCase()}
                        </div>
                        <span>{lead.name || 'Guest Lead'}</span>
                      </div>
                    </td>

                    <td style={{ padding: '0.85rem 1.1rem', fontFamily: 'monospace', fontWeight: 650, color: 'var(--text-secondary)' }}>
                      +91 {cleanTen}
                    </td>

                    <td style={{ padding: '0.85rem 1.1rem' }}>
                      {lead.verified ? (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          background: 'rgba(16, 185, 129, 0.12)',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                          color: '#10b981',
                          padding: '0.15rem 0.55rem',
                          borderRadius: '999px',
                          fontSize: '0.72rem',
                          fontWeight: 750
                        }}>
                          <CheckCircle2 size={12} /> Verified OTP
                        </span>
                      ) : (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          background: 'rgba(245, 158, 11, 0.12)',
                          border: '1px solid rgba(245, 158, 11, 0.35)',
                          color: '#f59e0b',
                          padding: '0.15rem 0.55rem',
                          borderRadius: '999px',
                          fontSize: '0.72rem',
                          fontWeight: 750
                        }}>
                          <Clock size={12} /> Pending OTP
                        </span>
                      )}
                    </td>

                    <td style={{ padding: '0.85rem 1.1rem', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                      {formatDate(lead.createdAt || lead.lastOtpSentAt)}
                    </td>

                    <td style={{ padding: '0.85rem 1.1rem', textAlign: 'right' }}>
                      <a
                        href={`https://wa.me/${phone}?text=${followUpMsg}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                          color: '#ffffff',
                          padding: '0.35rem 0.85rem',
                          borderRadius: '6px',
                          fontSize: '0.76rem',
                          fontWeight: 750,
                          textDecoration: 'none',
                          boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)'
                        }}
                      >
                        <MessageSquare size={13} />
                        <span>Chat on WhatsApp</span>
                      </a>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DemoLeadsRegisterModule;


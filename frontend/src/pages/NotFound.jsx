import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, ArrowLeft, Search, AlertCircle } from 'lucide-react';

const NotFound = () => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg-primary, #020617)',
      padding: '2rem',
      fontFamily: 'system-ui, -apple-system, sans-serif',
    }}>
      <div style={{
        maxWidth: '520px',
        width: '100%',
        textAlign: 'center',
      }}>
        {/* Icon */}
        <div style={{
          width: 88,
          height: 88,
          borderRadius: '50%',
          background: 'rgba(99, 102, 241, 0.12)',
          border: '1.5px solid rgba(99, 102, 241, 0.25)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 1.75rem',
          boxShadow: '0 0 40px rgba(99, 102, 241, 0.15)',
        }}>
          <AlertCircle size={40} color="#818cf8" strokeWidth={1.5} />
        </div>

        {/* 404 */}
        <div style={{
          fontSize: '6rem',
          fontWeight: 900,
          lineHeight: 1,
          background: 'linear-gradient(135deg, #818cf8 0%, #6366f1 50%, #4f46e5 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          marginBottom: '0.75rem',
          letterSpacing: '-4px',
        }}>
          404
        </div>

        <h1 style={{
          fontSize: '1.35rem',
          fontWeight: 700,
          color: 'var(--text-primary, #f1f5f9)',
          margin: '0 0 0.6rem',
        }}>
          Page Not Found
        </h1>

        <p style={{
          fontSize: '0.9rem',
          color: 'var(--text-tertiary, #94a3b8)',
          margin: '0 0 0.5rem',
          lineHeight: 1.6,
        }}>
          The route <code style={{
            background: 'rgba(255,255,255,0.07)',
            padding: '0.15rem 0.45rem',
            borderRadius: '0.3rem',
            fontSize: '0.82rem',
            color: '#f87171',
            fontFamily: 'monospace',
          }}>{location.pathname}</code> doesn't exist in BusySync.
        </p>

        <p style={{
          fontSize: '0.85rem',
          color: 'var(--text-tertiary, #64748b)',
          margin: '0 0 2rem',
        }}>
          It may have been moved, renamed, or never existed.
        </p>

        {/* Actions */}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => navigate(-1)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.6rem 1.25rem',
              fontSize: '0.85rem',
              fontWeight: 600,
              borderRadius: '0.6rem',
              border: '1px solid var(--glass-border, rgba(255,255,255,0.1))',
              background: 'var(--bg-secondary, #1e293b)',
              color: 'var(--text-primary, #f1f5f9)',
              cursor: 'pointer',
              transition: 'all 0.18s ease',
            }}
            onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(99,102,241,0.5)'}
            onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--glass-border, rgba(255,255,255,0.1))'}
          >
            <ArrowLeft size={15} /> Go Back
          </button>

          <button
            onClick={() => navigate('/')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.6rem 1.25rem',
              fontSize: '0.85rem',
              fontWeight: 700,
              borderRadius: '0.6rem',
              border: 'none',
              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
              color: '#fff',
              cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(99, 102, 241, 0.35)',
              transition: 'all 0.18s ease',
            }}
            onMouseEnter={e => e.currentTarget.style.boxShadow = '0 6px 24px rgba(99,102,241,0.5)'}
            onMouseLeave={e => e.currentTarget.style.boxShadow = '0 4px 16px rgba(99,102,241,0.35)'}
          >
            <Home size={15} /> Back to Dashboard
          </button>
        </div>

        {/* Helpful links */}
        <div style={{
          marginTop: '2.5rem',
          paddingTop: '1.5rem',
          borderTop: '1px solid var(--glass-border, rgba(255,255,255,0.07))',
        }}>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary, #64748b)', marginBottom: '0.75rem' }}>
            <Search size={12} style={{ verticalAlign: 'middle', marginRight: '0.3rem' }} />
            Quick navigation
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            {[
              { label: 'Executive Dashboard', path: '/' },
              { label: 'Sales Analytics', path: '/sales' },
              { label: 'Outstanding', path: '/outstanding' },
              { label: 'CRM / WhatsApp', path: '/crm' },
              { label: 'Settings', path: '/settings' },
            ].map(link => (
              <button
                key={link.path}
                onClick={() => navigate(link.path)}
                style={{
                  padding: '0.3rem 0.7rem',
                  fontSize: '0.75rem',
                  fontWeight: 500,
                  borderRadius: '99px',
                  border: '1px solid var(--glass-border, rgba(255,255,255,0.1))',
                  background: 'transparent',
                  color: 'var(--accent-primary, #818cf8)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(99,102,241,0.1)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              >
                {link.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotFound;

import React from 'react';
import { RefreshCw, Home, MessageSquare, PhoneCall, ShieldAlert, Copy, Check, Zap, CheckCircle2 } from 'lucide-react';
import { getSupportPhone, getSupportWhatsAppUrl } from '../config/appDefaults';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      copied: false,
      sendingFeedback: false,
      feedbackSent: false,
      feedbackError: null
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an exception:', error, errorInfo);
    
    // Auto-recover from Vite / PWA dynamic import chunk errors after rebuilds
    const errorMsg = error?.message || error?.toString() || '';
    const isChunkError =
      error?.name === 'ChunkLoadError' ||
      errorMsg.includes('Failed to fetch dynamically imported module') ||
      errorMsg.includes('Loading chunk') ||
      errorMsg.includes('Importing a module script failed');

    if (isChunkError) {
      const hasReloaded = sessionStorage.getItem('vite_chunk_reload');
      if (!hasReloaded) {
        sessionStorage.setItem('vite_chunk_reload', 'true');
        if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
          caches.keys()
            .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
            .finally(() => window.location.reload());
        } else {
          window.location.reload();
        }
        return; // Don't show error UI if we are reloading
      }
    } else {
      sessionStorage.removeItem('vite_chunk_reload');
    }

    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, feedbackSent: false, feedbackError: null });
    window.location.href = '/';
  };

  handleSendViaFeedbackModule = async () => {
    if (this.state.sendingFeedback) return;
    this.setState({ sendingFeedback: true, feedbackError: null });

    try {
      const errorMsg = this.state.error ? (this.state.error.stack || this.state.error.toString()) : 'Unknown UI Error';
      const compStack = this.state.errorInfo?.componentStack || '';
      const location = window.location.pathname || 'Client UI Route';
      
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';

      const res = await fetch('/api/dashboards/settings/feedback/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          developerPhone: getSupportPhone() || undefined,
          category: 'CRITICAL_ERROR',
          location: `Anti-Crash Guard: ${location}`,
          message: `🚨 Anti-Crash Guard Captured Exception:\n\nError: ${this.state.error?.toString() || 'Unknown'}\n\nRoute: ${location}\n\nStack Trace:\n${errorMsg}\n\nComponent Stack:\n${compStack}`,
          senderName: 'Anti-Crash Guard Auto-Reporter',
          includeLogs: true
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        this.setState({ sendingFeedback: false, feedbackSent: true, feedbackError: null });
      } else {
        throw new Error(data.errorMessage || data.message || data.error || 'Failed to dispatch report to WhatsApp');
      }
    } catch (err) {
      console.error('Failed to send crash report via feedback module:', err);
      this.setState({ sendingFeedback: false, feedbackError: err.message });
    }
  };

  handleReportWhatsApp = () => {
    const errorMsg = this.state.error ? this.state.error.toString() : 'Unknown Error';
    const location = window.location.pathname || 'Dashboard';
    const text = `🚨 *BUSYSYNC UNHANDLED SYSTEM EXCEPTION REPORT*\n\n` +
      `📍 *Page / Route:* ${location}\n` +
      `❌ *Error details:* ${errorMsg}\n` +
      `🕒 *Time:* ${new Date().toLocaleString('en-IN')}\n\n` +
      `Please inspect and resolve this issue.`;

    window.open(getSupportWhatsAppUrl(text), '_blank');
  };

  handleCopyError = () => {
    const errorText = `${this.state.error?.toString()}\n${this.state.errorInfo?.componentStack || ''}`;
    navigator.clipboard.writeText(errorText);
    this.setState({ copied: true });
    setTimeout(() => this.setState({ copied: false }), 2000);
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '2.5rem',
          margin: '2rem auto',
          maxWidth: '850px',
          background: 'var(--bg-secondary, #1e293b)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          borderRadius: '1.25rem',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.4)',
          color: 'var(--text-primary)',
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', borderBottom: '1px solid rgba(239, 68, 68, 0.2)', paddingBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#f87171' }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShieldAlert size={26} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  BusySync Anti-Crash Guard Activated
                </h2>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', margin: 0 }}>An unexpected runtime error was safely intercepted without crashing the system.</p>
              </div>
            </div>
            <span style={{ fontSize: '0.73rem', fontWeight: 700, padding: '0.25rem 0.65rem', borderRadius: '99px', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
              SAFE CATCH
            </span>
          </div>

          {/* Technical Support Banner */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.12) 0%, rgba(59, 130, 246, 0.08) 100%)',
            border: '1px solid rgba(6, 182, 212, 0.25)',
            borderRadius: '0.75rem',
            padding: '1.1rem',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#06b6d4', display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.25rem' }}>
                <PhoneCall size={16} /> <span>Developer & Technical Support</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Support: <strong style={{ color: 'var(--text-primary)' }}>BusySync Technical Desk</strong>
                {getSupportPhone() ? <> &bull; WhatsApp: <strong style={{ color: '#22c55e' }}>{getSupportPhone()}</strong></> : null}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                onClick={this.handleSendViaFeedbackModule}
                disabled={this.state.sendingFeedback || this.state.feedbackSent}
                style={{
                  padding: '0.5rem 0.95rem',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  borderRadius: '0.5rem',
                  border: 'none',
                  background: this.state.feedbackSent
                    ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                    : 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                  color: '#ffffff',
                  cursor: (this.state.sendingFeedback || this.state.feedbackSent) ? 'default' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)',
                  transition: 'all 0.2s ease',
                  opacity: this.state.sendingFeedback ? 0.75 : 1
                }}
              >
                {this.state.sendingFeedback ? (
                  <>
                    <RefreshCw size={14} style={{ animation: 'spin 1s linear infinite' }} />
                    <span>Sending .txt Log to Developer...</span>
                  </>
                ) : this.state.feedbackSent ? (
                  <>
                    <CheckCircle2 size={15} color="#86efac" />
                    <span>Error Log Dispatched to Developer!</span>
                  </>
                ) : (
                  <>
                    <Zap size={14} />
                    <span>Send Error via Feedback Module</span>
                  </>
                )}
              </button>

              <button
                onClick={this.handleReportWhatsApp}
                style={{
                  padding: '0.5rem 0.9rem',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  borderRadius: '0.5rem',
                  border: '1px solid rgba(34, 197, 94, 0.4)',
                  background: 'rgba(34, 197, 94, 0.12)',
                  color: '#22c55e',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  transition: 'all 0.2s ease'
                }}
                title="Open WhatsApp Web chat directly with developer"
              >
                <MessageSquare size={14} /> WhatsApp Web
              </button>
            </div>
          </div>

          {/* Feedback Dispatch Result Banners */}
          {this.state.feedbackSent && (
            <div style={{
              background: 'rgba(34, 197, 94, 0.12)',
              border: '1px solid rgba(34, 197, 94, 0.35)',
              color: '#86efac',
              borderRadius: '0.5rem',
              padding: '0.65rem 1rem',
              fontSize: '0.8rem',
              marginBottom: '1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}>
              <CheckCircle2 size={16} color="#22c55e" />
              <span>Diagnostic report and crash logs have been compiled and dispatched to BusySync Technical Support{getSupportPhone() ? <> (<b>{getSupportPhone()}</b>)</> : ''}.</span>
            </div>
          )}

          {this.state.feedbackError && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#fca5a5',
              borderRadius: '0.5rem',
              padding: '0.65rem 1rem',
              fontSize: '0.8rem',
              marginBottom: '1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}>
              <ShieldAlert size={16} color="#ef4444" />
              <span>Feedback dispatch note: {this.state.feedbackError}. You can also use the "WhatsApp Web" button.</span>
            </div>
          )}

          {/* Error Details Stack Trace */}
          <div style={{
            background: 'rgba(0, 0, 0, 0.3)',
            padding: '1rem',
            borderRadius: '0.75rem',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            fontFamily: 'monospace',
            fontSize: '0.8rem',
            color: '#f87171',
            overflowX: 'auto',
            maxHeight: '180px',
            marginBottom: '1.25rem',
            position: 'relative'
          }}>
            <button
              onClick={this.handleCopyError}
              style={{ position: 'absolute', top: '0.5rem', right: '0.5rem', background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '0.3rem', color: 'var(--text-secondary)', padding: '0.25rem 0.5rem', fontSize: '0.7rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
            >
              {this.state.copied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
              <span>{this.state.copied ? 'Copied' : 'Copy'}</span>
            </button>
            <strong>{this.state.error && this.state.error.toString()}</strong>
            {this.state.errorInfo && (
              <pre style={{ marginTop: '0.5rem', whiteSpace: 'pre-wrap', color: 'var(--text-tertiary)', fontSize: '0.73rem' }}>
                {this.state.errorInfo.componentStack}
              </pre>
            )}
          </div>

          {/* Recovery Actions */}
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              onClick={this.handleReload}
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 700, borderRadius: '0.5rem' }}
            >
              <RefreshCw size={15} /> Refresh & Reload App
            </button>
            <button
              onClick={this.handleReset}
              className="btn btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 600, borderRadius: '0.5rem' }}
            >
              <Home size={15} /> Return to Dashboard
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  CheckCircle2, 
  Circle, 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  Zap, 
  Smartphone, 
  Calendar, 
  TrendingUp, 
  X, 
  ArrowRight,
  Gift
} from 'lucide-react';

const DemoChecklistWidget = ({ 
  onOpenWaSimulator, 
  onOpenPassbookModal,
  onOpenPackagesModal
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [isExpanded, setIsExpanded] = useState(() => {
    try {
      return localStorage.getItem('busysync_quest_expanded') !== 'false';
    } catch {
      return true;
    }
  });

  const [completedMap, setCompletedMap] = useState(() => {
    try {
      const stored = localStorage.getItem('busysync_quest_completed');
      return stored ? JSON.parse(stored) : { lead: true };
    } catch {
      return { lead: true };
    }
  });

  // Track page visits
  useEffect(() => {
    if (location.pathname.includes('/pnl') || location.pathname.includes('/sales')) {
      markComplete('pnl');
    }
    if (location.pathname.includes('/daybook')) {
      markComplete('daybook');
    }
  }, [location.pathname]);

  const markComplete = (key) => {
    setCompletedMap(prev => {
      const next = { ...prev, [key]: true };
      try {
        localStorage.setItem('busysync_quest_completed', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const tasks = [
    {
      id: 'lead',
      title: 'WhatsApp Lead Verified',
      desc: 'Authorized access to isolated sandbox',
      done: true,
      action: null
    },
    {
      id: 'pnl',
      title: 'Inspect 1-Year Sales & P&L',
      desc: 'Review ₹37.28 Cr annual accounting ledger',
      done: Boolean(completedMap.pnl),
      action: () => {
        markComplete('pnl');
        navigate('/pnl');
      }
    },
    {
      id: 'daybook',
      title: 'Browse 365-Day Daybook',
      desc: 'Explore daily vouchers for all 12 months',
      done: Boolean(completedMap.daybook),
      action: () => {
        markComplete('daybook');
        navigate('/daybook');
      }
    },
    {
      id: 'wa',
      title: 'Test WhatsApp Bill Simulator',
      desc: 'Simulate invoice dispatch with UPI QR',
      done: Boolean(completedMap.wa),
      action: () => {
        markComplete('wa');
        if (onOpenWaSimulator) onOpenWaSimulator();
      }
    },
    {
      id: 'passbook',
      title: 'Try Passbook on Smartphone',
      desc: 'Scan QR to test 24/7 client portal',
      done: Boolean(completedMap.passbook),
      action: () => {
        markComplete('passbook');
        if (onOpenPassbookModal) onOpenPassbookModal();
      }
    }
  ];

  const completedCount = tasks.filter(t => t.done).length;
  const progressPercent = Math.round((completedCount / tasks.length) * 100);

  const toggleExpand = () => {
    setIsExpanded(prev => {
      const next = !prev;
      try { localStorage.setItem('busysync_quest_expanded', String(next)); } catch {}
      return next;
    });
  };

  return (
    <div style={{
      position: 'fixed',
      bottom: '1.25rem',
      right: '1.25rem',
      zIndex: 9990,
      fontFamily: 'var(--font-body)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-end'
    }}>
      {!isExpanded ? (
        <button
          type="button"
          onClick={toggleExpand}
          style={{
            background: 'linear-gradient(135deg, #090d16 0%, #1e1b4b 100%)',
            border: '1px solid rgba(16, 185, 129, 0.45)',
            borderRadius: '999px',
            padding: '0.45rem 0.95rem',
            color: '#ffffff',
            fontSize: '0.78rem',
            fontWeight: 750,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            boxShadow: '0 8px 25px rgba(0, 0, 0, 0.45)',
            transition: 'all 0.15s ease'
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' }} />
          <span>Demo Quest ({completedCount}/{tasks.length})</span>
          <ChevronUp size={14} style={{ color: '#94a3b8' }} />
        </button>
      ) : (
        <div style={{
          width: '320px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-strong)',
          borderRadius: '16px',
          boxShadow: '0 20px 45px -10px rgba(0, 0, 0, 0.5), var(--shadow-lg)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          animation: 'entModalIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}>
          {/* Header */}
          <div style={{
            padding: '0.75rem 0.95rem',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'linear-gradient(90deg, #090d16 0%, #111827 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Sparkles size={14} style={{ color: '#10b981' }} />
              <strong style={{ fontSize: '0.8rem', letterSpacing: '-0.01em' }}>Demo Checklist</strong>
              <span style={{
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                color: '#6ee7b7',
                fontSize: '0.65rem',
                fontWeight: 800,
                padding: '0.1rem 0.4rem',
                borderRadius: '999px'
              }}>
                {progressPercent}%
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
              <button
                type="button"
                onClick={toggleExpand}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0.2rem' }}
                title="Minimize checklist"
              >
                <ChevronDown size={16} />
              </button>
            </div>
          </div>

          {/* Progress Line */}
          <div style={{ width: '100%', height: '3px', background: 'var(--border-subtle)' }}>
            <div style={{ width: `${progressPercent}%`, height: '100%', background: 'linear-gradient(90deg, #10b981, #3b82f6)', transition: 'width 0.3s ease' }} />
          </div>

          {/* Task Items */}
          <div style={{ padding: '0.65rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {tasks.map((task) => (
              <div
                key={task.id}
                onClick={task.action ? task.action : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.55rem',
                  padding: '0.45rem 0.55rem',
                  borderRadius: '8px',
                  background: task.done ? 'var(--glass-bg-subtle)' : 'var(--bg-primary)',
                  border: task.done ? '1px solid transparent' : '1px solid var(--border-subtle)',
                  cursor: task.action ? 'pointer' : 'default',
                  transition: 'all 0.12s ease'
                }}
              >
                {task.done ? (
                  <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0, marginTop: 1 }} />
                ) : (
                  <Circle size={16} style={{ color: 'var(--text-tertiary)', flexShrink: 0, marginTop: 1 }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: task.done ? 'var(--text-secondary)' : 'var(--text-primary)',
                    textDecoration: task.done ? 'line-through' : 'none'
                  }}>
                    {task.title}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', lineHeight: 1.25 }}>
                    {task.desc}
                  </div>
                </div>
                {task.action && !task.done && (
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--accent-primary)', alignSelf: 'center' }}>
                    Go ➔
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* 100% Quest Complete Celebration Banner */}
          {completedCount === tasks.length && (
            <div 
              onClick={() => {
                if (typeof onOpenPackagesModal === 'function') {
                  onOpenPackagesModal();
                } else {
                  window.dispatchEvent(new CustomEvent('busysync:open-packages'));
                }
              }}
              style={{
                margin: '0 0.75rem 0.5rem 0.75rem',
                padding: '0.5rem 0.75rem',
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(59, 130, 246, 0.15) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#10b981';
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'rgba(16, 185, 129, 0.4)';
                e.currentTarget.style.transform = 'none';
              }}
              title="All tasks completed! Click to view 3 Months Free Trial Packages"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Gift size={14} style={{ color: '#10b981', flexShrink: 0 }} />
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Claim 3-Mo Free Trial
                </span>
              </div>
              <span style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 700 }}>
                View Packages ➔
              </span>
            </div>
          )}

          {/* CTA Footer */}
          <div style={{
            padding: '0.55rem 0.75rem',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-tertiary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
              100% Local BDS Data
            </span>
            <button
              type="button"
              onClick={() => {
                if (typeof onOpenPackagesModal === 'function') {
                  onOpenPackagesModal();
                } else {
                  window.dispatchEvent(new CustomEvent('busysync:open-packages'));
                }
              }}
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                color: '#10b981',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                borderRadius: '6px',
                padding: '0.22rem 0.55rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#10b981';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(16, 185, 129, 0.1)';
                e.currentTarget.style.color = '#10b981';
              }}
              title="Open 3 Months Free Trial Packages & Get License"
            >
              <Gift size={12} />
              <span>Get License</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DemoChecklistWidget;


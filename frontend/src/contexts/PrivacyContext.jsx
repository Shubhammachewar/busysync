/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Lock, Unlock, Shield, ShieldAlert, KeyRound, Check, X, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';

const PrivacyContext = createContext({
  hideSaleNumbers: false,
  hideAllNumbers: false,
  isSaleHidden: false,
  isAllHidden: false,
  isDemoMode: false,
  isOwnerMode: true,
  ownerPin: '1234',
  unlockOwnerMode: (pin) => false,
  lockOwnerMode: () => {},
  setOwnerPin: (pin) => {},
  openOwnerPinModal: () => {},
  closeOwnerPinModal: () => {},
  toggleHideSaleNumbers: () => {},
  toggleHideAllNumbers: () => {},
  toggleDemoMode: () => {},
  setHideSaleNumbers: () => {},
  setHideAllNumbers: () => {},
  setDemoMode: () => {},
  maskSale: (val, mask) => val,
  maskNumber: (val, mask) => val,
  maskAll: (val, mask) => val,
  maskValue: (val, isSale, mask) => val,
  maskOwnerOnly: (val, fallback) => val,
  maskName: (name, fallback) => name,
  maskPhone: (phone) => phone,
});

export const PrivacyProvider = ({ children }) => {
  // Demo mode permanently disabled
  const isDemoMode = false;

  // Hide Sale Numbers state
  const [hideSaleNumbers, setHideSaleNumbersState] = useState(() => {
    try {
      return localStorage.getItem('busysync_hide_sale_numbers') === 'true';
    } catch {
      return false;
    }
  });

  // Hide All Numbers state (Total Privacy Mode)
  const [hideAllNumbers, setHideAllNumbersState] = useState(() => {
    try {
      return localStorage.getItem('busysync_hide_all_numbers') === 'true' ||
             localStorage.getItem('busysync_hide_numbers') === 'true';
    } catch {
      return false;
    }
  });

  // Owner Mode vs Cashier/Staff Mode
  const [ownerPin, setOwnerPinState] = useState('1234');
  const [isOwnerMode, setIsOwnerModeState] = useState(true);

  const [isPinModalOpen, setIsPinModalOpen] = useState(false);

  const isSaleHidden = Boolean(hideSaleNumbers || hideAllNumbers);
  const isAllHidden = Boolean(hideAllNumbers);

  // Apply attributes to HTML document for CSS styling
  useEffect(() => {
    try {
      localStorage.setItem('busysync_hide_sale_numbers', hideSaleNumbers ? 'true' : 'false');
      localStorage.setItem('busysync_hide_all_numbers', hideAllNumbers ? 'true' : 'false');
      localStorage.setItem('busysync_hide_numbers', hideAllNumbers ? 'true' : 'false');
      localStorage.removeItem('busysync_demo_mode');
      sessionStorage.setItem('busysync_is_owner_mode', isOwnerMode ? 'true' : 'false');

      document.documentElement.setAttribute('data-hide-sales', isSaleHidden ? 'true' : 'false');
      document.documentElement.setAttribute('data-hide-numbers', isAllHidden ? 'true' : 'false');
      document.documentElement.setAttribute('data-hide-all', isAllHidden ? 'true' : 'false');
      document.documentElement.setAttribute('data-demo-mode', isDemoMode ? 'true' : 'false');
      document.documentElement.setAttribute('data-owner-mode', isOwnerMode ? 'true' : 'false');

      window.dispatchEvent(new CustomEvent('busysync_privacy_changed', {
        detail: {
          hideSaleNumbers,
          hideAllNumbers,
          isSaleHidden,
          isAllHidden,
          isDemoMode,
          isOwnerMode
        }
      }));
    } catch (e) {
      console.warn('Failed to persist privacy setting:', e);
    }
  }, [hideSaleNumbers, hideAllNumbers, isSaleHidden, isAllHidden, isDemoMode, isOwnerMode]);

  const unlockOwnerMode = useCallback((enteredPin) => {
    const cleanEntered = String(enteredPin || '').trim();
    const cleanActual = String(ownerPin || '1234').trim();
    if (cleanEntered === cleanActual) {
      setIsOwnerModeState(true);
      sessionStorage.setItem('busysync_is_owner_mode', 'true');
      toast.success('👑 Owner Mode Unlocked! Sensitive trade numbers visible.');
      return true;
    } else {
      toast.error('❌ Incorrect Owner PIN. Terminal remains in Staff Mode.');
      return false;
    }
  }, [ownerPin]);

  const lockOwnerMode = useCallback(() => {
    setIsOwnerModeState(false);
    sessionStorage.setItem('busysync_is_owner_mode', 'false');
    toast('🔒 Staff Mode Active: Purchase costs, bank balances, and margins masked.', {
      icon: '🛡️',
      style: { background: '#1e293b', color: '#f8fafc', border: '1px solid #334155' }
    });
  }, []);

  const setOwnerPin = useCallback((newPin) => {
    const clean = String(newPin || '').trim();
    if (clean.length < 4) {
      toast.error('Owner PIN must be at least 4 digits');
      return false;
    }
    setOwnerPinState(clean);
    localStorage.setItem('busysync_owner_pin', clean);
    toast.success('Owner PIN updated successfully!');
    return true;
  }, []);

  const openOwnerPinModal = useCallback(() => setIsPinModalOpen(true), []);
  const closeOwnerPinModal = useCallback(() => setIsPinModalOpen(false), []);

  const setHideSaleNumbers = useCallback((val) => {
    const boolVal = Boolean(val);
    setHideSaleNumbersState(boolVal);
    setHideAllNumbersState(boolVal);
  }, []);

  const setHideAllNumbers = useCallback((val) => {
    const boolVal = Boolean(val);
    setHideAllNumbersState(boolVal);
    setHideSaleNumbersState(boolVal);
  }, []);

  const setDemoMode = useCallback(() => {}, []);

  const toggleDemoMode = useCallback(() => {}, []);

  const toggleHideSaleNumbers = useCallback(() => {
    setHideSaleNumbersState(prev => !prev);
  }, []);

  const toggleHideAllNumbers = useCallback(() => {
    setHideAllNumbersState(prev => !prev);
  }, []);

  const maskSale = useCallback((val, mask) => {
    if (!isSaleHidden) return val;
    return mask !== undefined ? mask : '₹ ••••••';
  }, [isSaleHidden]);

  const maskAll = useCallback((val, mask) => {
    if (!isAllHidden) return val;
    return mask !== undefined ? mask : '₹ ••••••';
  }, [isAllHidden]);

  const maskNumber = useCallback((val, mask) => {
    if (!isAllHidden) return val;
    return mask !== undefined ? mask : '••••';
  }, [isAllHidden]);

  const maskValue = useCallback((val, isSale = false, mask) => {
    if (isAllHidden || (isSale && isSaleHidden)) {
      return mask !== undefined ? mask : (isSale ? '₹ ••••••' : '••••');
    }
    return val;
  }, [isAllHidden, isSaleHidden]);

  // Mask wholesale purchase costs, margins, and passwords from cashiers unless Owner Mode is unlocked
  const maskOwnerOnly = useCallback((val, fallback = '••••••') => {
    if (isOwnerMode) return val;
    return fallback;
  }, [isOwnerMode]);

  const maskName = useCallback((name, fallback = 'Party ****') => {
    if (!name) return name;
    if (isAllHidden) return fallback;
    return name;
  }, [isAllHidden]);

  const maskPhone = useCallback((phone, fallback = '****') => {
    if (!phone) return phone;
    if (isAllHidden) return fallback;
    return phone;
  }, [isAllHidden]);

  return (
    <PrivacyContext.Provider value={{
      hideSaleNumbers,
      hideAllNumbers,
      isSaleHidden,
      isAllHidden,
      isDemoMode,
      isOwnerMode,
      ownerPin,
      unlockOwnerMode,
      lockOwnerMode,
      setOwnerPin,
      openOwnerPinModal,
      closeOwnerPinModal,
      toggleHideSaleNumbers,
      toggleHideAllNumbers,
      toggleDemoMode,
      setHideSaleNumbers,
      setHideAllNumbers,
      setDemoMode,
      maskSale,
      maskAll,
      maskNumber,
      maskValue,
      maskOwnerOnly,
      maskName,
      maskPhone,
    }}>
      {children}
      {isPinModalOpen && (
        <OwnerPinModal
          isOpen={isPinModalOpen}
          onClose={closeOwnerPinModal}
          onUnlock={(pin) => {
            const ok = unlockOwnerMode(pin);
            if (ok) closeOwnerPinModal();
          }}
        />
      )}
    </PrivacyContext.Provider>
  );
};

export const usePrivacy = () => useContext(PrivacyContext);

/**
 * Reusable PIN Unlock Dialog for Owner Mode
 */
export function OwnerPinModal({ isOpen, onClose, onUnlock }) {
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleKeyClick = (val) => {
    if (pin.length < 4) {
      const next = pin + val;
      setPin(next);
      if (next.length === 4) {
        submitPin(next);
      }
    }
  };

  const handleBackspace = () => {
    setPin(prev => prev.slice(0, -1));
  };

  const handleClear = () => {
    setPin('');
  };

  const submitPin = (valToSubmit) => {
    const val = valToSubmit || pin;
    if (val.length < 4) return;
    const ok = onUnlock(val);
    if (!ok) {
      setShake(true);
      setTimeout(() => {
        setShake(false);
        setPin('');
      }, 500);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '360px',
          background: 'var(--bg-secondary, #1e293b)',
          border: '1px solid var(--border-subtle, #334155)',
          borderRadius: '1.25rem',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
          padding: '1.75rem',
          color: 'var(--text-primary, #f8fafc)',
          transform: shake ? 'translateX(-8px)' : 'none',
          transition: shake ? 'transform 0.1s ease' : 'all 0.2s ease',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{
          width: '52px',
          height: '52px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(234, 88, 12, 0.2) 100%)',
          border: '1px solid rgba(245, 158, 11, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '1rem',
          boxShadow: '0 0 20px rgba(245, 158, 11, 0.3)'
        }}>
          <KeyRound size={26} color="#f59e0b" />
        </div>

        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 0.35rem 0' }}>
          Owner Mode Unlock
        </h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary, #94a3b8)', margin: '0 0 1.5rem 0' }}>
          Enter 4-digit Owner PIN to unmask wholesale purchase costs, margins & bank balances.
        </p>

        {/* 4-PIN Indicators */}
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                border: '2px solid rgba(245, 158, 11, 0.6)',
                background: pin.length > idx ? '#f59e0b' : 'transparent',
                boxShadow: pin.length > idx ? '0 0 10px #f59e0b' : 'none',
                transition: 'all 0.15s ease'
              }}
            />
          ))}
        </div>

        {/* Hidden Input for Keyboard Typing */}
        <input
          ref={inputRef}
          type="password"
          maxLength={4}
          value={pin}
          onChange={(e) => {
            const val = e.target.value.replace(/[^0-9]/g, '');
            setPin(val);
            if (val.length === 4) submitPin(val);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Enter') submitPin();
          }}
          style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }}
        />

        {/* Keypad */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '0.65rem',
          width: '100%',
          maxWidth: '260px',
          marginBottom: '1.25rem'
        }}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => handleKeyClick(String(num))}
              style={{
                height: '48px',
                fontSize: '1.25rem',
                fontWeight: 700,
                borderRadius: '0.75rem',
                border: '1px solid var(--border-subtle, #334155)',
                background: 'var(--bg-tertiary, #0f172a)',
                color: 'var(--text-primary, #f8fafc)',
                cursor: 'pointer',
                transition: 'all 0.1s ease'
              }}
              onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.95)'}
              onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClear}
            style={{
              height: '48px',
              fontSize: '0.8rem',
              fontWeight: 700,
              borderRadius: '0.75rem',
              border: '1px solid var(--border-subtle, #334155)',
              background: 'var(--bg-tertiary, #0f172a)',
              color: 'var(--text-secondary, #94a3b8)',
              cursor: 'pointer'
            }}
          >
            CLEAR
          </button>
          <button
            type="button"
            onClick={() => handleKeyClick('0')}
            style={{
              height: '48px',
              fontSize: '1.25rem',
              fontWeight: 700,
              borderRadius: '0.75rem',
              border: '1px solid var(--border-subtle, #334155)',
              background: 'var(--bg-tertiary, #0f172a)',
              color: 'var(--text-primary, #f8fafc)',
              cursor: 'pointer'
            }}
            onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.95)'}
            onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            style={{
              height: '48px',
              fontSize: '1rem',
              fontWeight: 700,
              borderRadius: '0.75rem',
              border: '1px solid var(--border-subtle, #334155)',
              background: 'var(--bg-tertiary, #0f172a)',
              color: 'var(--text-secondary, #94a3b8)',
              cursor: 'pointer'
            }}
          >
            ⌫
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              flex: 1,
              padding: '0.65rem',
              borderRadius: '0.65rem',
              border: '1px solid var(--border-subtle, #334155)',
              background: 'transparent',
              color: 'var(--text-secondary, #94a3b8)',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => submitPin()}
            disabled={pin.length < 4}
            style={{
              flex: 1.5,
              padding: '0.65rem',
              borderRadius: '0.65rem',
              border: 'none',
              background: pin.length === 4 ? 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)' : '#334155',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: pin.length === 4 ? 'pointer' : 'not-allowed',
              boxShadow: pin.length === 4 ? '0 0 15px rgba(245, 158, 11, 0.4)' : 'none'
            }}
          >
            Unlock
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Top Navigation Mode Badge Pill:
 * Shows whether the session is currently in Owner Mode (crown) or Staff Mode (lock)
 */
export function OwnerModePill() {
  return null;
}

/**
 * Reusable PrivacyNumberValue component:
 * When isAllHidden (or isSaleHidden for sales) is true, renders a masked placeholder.
 */
export const PrivacyNumberValue = ({
  value,
  mask,
  className = '',
  style = {},
  isSale = false,
  ownerOnly = false
}) => {
  const { isSaleHidden, isAllHidden, isOwnerMode } = usePrivacy();
  const [revealed, setRevealed] = useState(false);
  const shouldHide = isAllHidden || (isSale && isSaleHidden) || (ownerOnly && !isOwnerMode);

  const displayMask = mask !== undefined ? mask : (isSale ? '₹ ••••••' : (ownerOnly ? '••••••' : '••••'));

  if (!shouldHide || revealed) {
    return (
      <span
        className={className}
        style={style}
        onClick={() => shouldHide && setRevealed(false)}
        title={shouldHide ? 'Privacy Mode Active (Click to re-hide)' : undefined}
      >
        {value}
      </span>
    );
  }

  return (
    <span
      className={`privacy-masked ${className}`}
      style={{
        ...style,
        cursor: 'pointer',
        letterSpacing: '1px',
        opacity: 0.85,
        userSelect: 'none'
      }}
      onClick={(e) => {
        e.stopPropagation();
        setRevealed(true);
      }}
      title="Number hidden for privacy. Click to peek temporarily."
    >
      {displayMask}
    </span>
  );
};

export const PrivacySaleValue = (props) => <PrivacyNumberValue isSale={true} {...props} />;
export const PrivacyOwnerValue = (props) => <PrivacyNumberValue ownerOnly={true} {...props} />;
export const PrivacyValue = PrivacyNumberValue;

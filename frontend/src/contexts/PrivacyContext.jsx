/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const PrivacyContext = createContext({
  hideSaleNumbers: false,
  hideAllNumbers: false,
  isSaleHidden: false,
  isAllHidden: false,
  isDemoMode: false,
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
  maskName: (name, fallback) => name,
  maskPhone: (phone) => phone,
});

export const PrivacyProvider = ({ children }) => {
  // Demo Mode State (Demo presentation with all numbers & names masked with ****)
  const [isDemoMode, setIsDemoModeState] = useState(() => {
    try {
      const userStr = localStorage.getItem('busysync_user');
      if (userStr) {
        const u = JSON.parse(userStr);
        if (u.role === 'DEMO' || u.isDemo || u.username === 'demo') return true;
      }
      return localStorage.getItem('busysync_demo_mode') === 'true';
    } catch {
      return false;
    }
  });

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

  const isSaleHidden = Boolean(hideSaleNumbers || hideAllNumbers || isDemoMode);
  const isAllHidden = Boolean(hideAllNumbers || isDemoMode);

  // Apply data-hide and data-demo-mode attributes to HTML document for CSS styling
  useEffect(() => {
    try {
      localStorage.setItem('busysync_hide_sale_numbers', hideSaleNumbers ? 'true' : 'false');
      localStorage.setItem('busysync_hide_all_numbers', hideAllNumbers ? 'true' : 'false');
      localStorage.setItem('busysync_hide_numbers', hideAllNumbers ? 'true' : 'false');
      localStorage.setItem('busysync_demo_mode', isDemoMode ? 'true' : 'false');

      document.documentElement.setAttribute('data-hide-sales', isSaleHidden ? 'true' : 'false');
      document.documentElement.setAttribute('data-hide-numbers', isAllHidden ? 'true' : 'false');
      document.documentElement.setAttribute('data-hide-all', isAllHidden ? 'true' : 'false');
      document.documentElement.setAttribute('data-demo-mode', isDemoMode ? 'true' : 'false');

      window.dispatchEvent(new CustomEvent('busysync_privacy_changed', {
        detail: {
          hideSaleNumbers,
          hideAllNumbers,
          isSaleHidden,
          isAllHidden,
          isDemoMode
        }
      }));
    } catch (e) {
      console.warn('Failed to persist privacy setting:', e);
    }
  }, [hideSaleNumbers, hideAllNumbers, isSaleHidden, isAllHidden, isDemoMode]);

  // Initial fetch from backend sync settings
  useEffect(() => {
    const fetchBackendSetting = async () => {
      try {
        const host = window.location.hostname || 'localhost';
        const res = await fetch(`http://${host}:3001/api/dashboards/settings/preferences`);
        if (res.ok) {
          const data = await res.json();
          if (data) {
            if (data.hideSaleNumbers !== undefined && localStorage.getItem('busysync_hide_sale_numbers') === null) {
              setHideSaleNumbersState(Boolean(data.hideSaleNumbers));
            }
            if (data.hideNumbers !== undefined &&
                localStorage.getItem('busysync_hide_all_numbers') === null &&
                localStorage.getItem('busysync_hide_numbers') === null) {
              setHideAllNumbersState(Boolean(data.hideNumbers));
            }
          }
        }
      } catch {
        // Fallback to local storage
      }
    };
    fetchBackendSetting();

    const handleStorage = (e) => {
      if (e.key === 'busysync_hide_sale_numbers') {
        setHideSaleNumbersState(e.newValue === 'true');
      }
      if (e.key === 'busysync_hide_all_numbers' || e.key === 'busysync_hide_numbers') {
        setHideAllNumbersState(e.newValue === 'true');
      }
      if (e.key === 'busysync_demo_mode') {
        setIsDemoModeState(e.newValue === 'true');
      }
    };
    const handleDemoChanged = (e) => {
      if (e.detail && typeof e.detail.isDemoMode === 'boolean') {
        setIsDemoModeState(e.detail.isDemoMode);
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener('busysync_demo_mode_changed', handleDemoChanged);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('busysync_demo_mode_changed', handleDemoChanged);
    };
  }, []);

  const setHideSaleNumbers = useCallback(async (val) => {
    const boolVal = Boolean(val);
    setHideSaleNumbersState(boolVal);
    setHideAllNumbersState(boolVal);
    try {
      const host = window.location.hostname || 'localhost';
      await fetch(`http://${host}:3001/api/dashboards/settings/preferences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideSaleNumbers: boolVal, hideNumbers: boolVal })
      });
    } catch {
      // offline or backend unreachable
    }
  }, []);

  const setHideAllNumbers = useCallback(async (val) => {
    const boolVal = Boolean(val);
    setHideAllNumbersState(boolVal);
    setHideSaleNumbersState(boolVal);
    try {
      const host = window.location.hostname || 'localhost';
      await fetch(`http://${host}:3001/api/dashboards/settings/preferences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideNumbers: boolVal, hideSaleNumbers: boolVal })
      });
    } catch {
      // offline or backend unreachable
    }
  }, []);

  const setDemoMode = useCallback((val) => {
    const boolVal = Boolean(val);
    setIsDemoModeState(boolVal);
    localStorage.setItem('busysync_demo_mode', boolVal ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('busysync_demo_mode_changed', { detail: { isDemoMode: boolVal } }));
  }, []);

  const toggleDemoMode = useCallback((forcedVal) => {
    setIsDemoModeState(prev => {
      const next = typeof forcedVal === 'boolean' ? forcedVal : !prev;
      localStorage.setItem('busysync_demo_mode', next ? 'true' : 'false');
      window.dispatchEvent(new CustomEvent('busysync_demo_mode_changed', { detail: { isDemoMode: next } }));
      return next;
    });
  }, []);

  const toggleHideSaleNumbers = useCallback((forcedVal) => {
    setHideSaleNumbersState(prev => {
      const next = typeof forcedVal === 'boolean' ? forcedVal : !prev;
      setHideAllNumbersState(next);
      try {
        const host = window.location.hostname || 'localhost';
        fetch(`http://${host}:3001/api/dashboards/settings/preferences`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hideSaleNumbers: next, hideNumbers: next })
        }).catch(() => {});
      } catch {}
      return next;
    });
  }, []);

  const toggleHideAllNumbers = useCallback((forcedVal) => {
    setHideAllNumbersState(prev => {
      const next = typeof forcedVal === 'boolean' ? forcedVal : !prev;
      setHideSaleNumbersState(next);
      try {
        const host = window.location.hostname || 'localhost';
        fetch(`http://${host}:3001/api/dashboards/settings/preferences`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hideNumbers: next, hideSaleNumbers: next })
        }).catch(() => {});
      } catch {}
      return next;
    });
  }, []);

  const maskSale = useCallback((val, mask) => {
    if (!isSaleHidden) return val;
    return mask !== undefined ? mask : (isDemoMode ? '₹ ****' : '₹ ••••••');
  }, [isSaleHidden, isDemoMode]);

  const maskAll = useCallback((val, mask) => {
    if (!isAllHidden) return val;
    return mask !== undefined ? mask : (isDemoMode ? '****' : '₹ ••••••');
  }, [isAllHidden, isDemoMode]);

  const maskNumber = useCallback((val, mask) => {
    if (!isAllHidden) return val;
    return mask !== undefined ? mask : (isDemoMode ? '****' : '••••');
  }, [isAllHidden, isDemoMode]);

  const maskValue = useCallback((val, isSale = false, mask) => {
    if (isAllHidden || (isSale && isSaleHidden)) {
      return mask !== undefined ? mask : (isDemoMode ? (isSale ? '₹ ****' : '****') : '₹ ••••••');
    }
    return val;
  }, [isAllHidden, isSaleHidden, isDemoMode]);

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
      maskName,
      maskPhone,
    }}>
      {children}
    </PrivacyContext.Provider>
  );
};

export const usePrivacy = () => useContext(PrivacyContext);

/**
 * Reusable PrivacyNumberValue component:
 * When isAllHidden (or isSaleHidden for sales) is true, renders a masked placeholder.
 */
export const PrivacyNumberValue = ({
  value,
  mask,
  className = '',
  style = {},
  isSale = false
}) => {
  const { isSaleHidden, isAllHidden, isDemoMode } = usePrivacy();
  const [revealed, setRevealed] = useState(false);
  const shouldHide = isAllHidden || (isSale && isSaleHidden);

  const displayMask = mask !== undefined ? mask : (isDemoMode ? (isSale ? '₹ ****' : '****') : (isSale ? '₹ ••••••' : '••••'));

  if (isDemoMode) {
    return (
      <span
        className={`privacy-masked ${className}`}
        style={{
          ...style,
          letterSpacing: '2px',
          opacity: 0.9,
          userSelect: 'none'
        }}
        title="Demo Mode: Sensitive value masked for presentation"
      >
        {displayMask}
      </span>
    );
  }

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
export const PrivacyValue = PrivacyNumberValue;

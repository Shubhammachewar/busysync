/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { createContext, useContext, useState, useEffect } from 'react';

const defaultAuthState = {
  user: null,
  token: null,
  companies: [],
  selectedCompany: null,
  loading: false,
  login: async () => {},
  authenticate: async () => {},
  completeLogin: async () => {},
  logout: () => {},
  changeCompany: () => {},
  refetchCompanies: async () => {},
  updateUser: () => {}
};

const AuthContext = createContext(defaultAuthState);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('busysync_token') || null);
  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [loading, setLoading] = useState(true);

  // Resilient fetch helper with timeout to prevent cold-boot hanging
  const fetchWithTimeout = async (url, options = {}, timeoutMs = 6000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  };

  // Fetch companies list with cold-start auto-retry
  const fetchCompanies = async (retryCount = 0) => {
    // Fast-path bypass for customer self-service passbook views
    if (typeof window !== 'undefined' && (window.location.hostname.startsWith('passbook.') || window.location.pathname.startsWith('/p/') || window.location.pathname.startsWith('/passbook/'))) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetchWithTimeout(`/api/auth/companies`, {}, 5000);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.companies)) {
          setCompanies(data.companies);
          
          // Determine active company (tab-specific sessionStorage prioritized)
          const savedCompanyId = sessionStorage.getItem('selectedCompanyId') || localStorage.getItem('selectedCompanyId');
          let matched = data.companies.find(c => c.id === savedCompanyId || c.companyCode === savedCompanyId);
          // If the cached matched company has few vouchers (< 50) while the primary synced company has > 1,000 vouchers,
          // prefer the primary company unless this tab explicitly chose it in sessionStorage
          if (matched && !matched.companyCode?.startsWith('PFA_') && (matched.totalVouchers || 0) < 50 && (data.companies[0]?.totalVouchers || 0) > 1000 && !sessionStorage.getItem('selectedCompanyId') && !localStorage.getItem('selectedCompanyId')) {
            matched = data.companies[0];
          }
          if (!matched && data.companies.length > 0) {
            matched = data.companies[0];
          }
          if (matched) {
            setSelectedCompany(matched);
            sessionStorage.setItem('selectedCompanyId', matched.id);
            localStorage.setItem('selectedCompanyId', matched.id);
          }
        }
      }
    } catch (err) {
      console.warn('Initial companies fetch attempt noticed (cold start):', err.message);
      if (retryCount < 2) {
        await new Promise(r => setTimeout(r, 1200));
        return fetchCompanies(retryCount + 1);
      }
    }
  };

  // Verify auth session on mount with resilient cold-boot retry
  useEffect(() => {
    const handleAuthExpired = () => {
      localStorage.removeItem('busysync_token');
      setToken(null);
      setUser(null);
    };
    const handleRefreshCompanies = () => {
      fetchCompanies();
    };
    window.addEventListener('busysync:auth-expired', handleAuthExpired);
    window.addEventListener('busysync:refresh-companies', handleRefreshCompanies);

    const initAuth = async () => {
      // Fast-path bypass for customer self-service passbook views
      if (typeof window !== 'undefined' && (window.location.hostname.startsWith('passbook.') || window.location.pathname.startsWith('/p/') || window.location.pathname.startsWith('/passbook/'))) {
        setLoading(false);
        return;
      }
      setLoading(true);
      await fetchCompanies();
      
      const savedToken = localStorage.getItem('busysync_token');
      if (savedToken) {
        try {
          let res = await fetchWithTimeout(`/api/auth/me`, {
            headers: { Authorization: `Bearer ${savedToken}` }
          }, 5000).catch(() => null);

          // If cold-start network error or timeout, retry once after a short delay
          if (!res) {
            await new Promise(r => setTimeout(r, 1500));
            res = await fetchWithTimeout(`/api/auth/me`, {
              headers: { Authorization: `Bearer ${savedToken}` }
            }, 6000).catch(() => null);
          }

          if (res && res.ok) {
            const data = await res.json();
            if (data.authenticated) {
              setUser(data.user);
              setToken(savedToken);
              if (data.company) {
                setSelectedCompany(data.company);
                localStorage.setItem('selectedCompanyId', data.company.id);
              }
            } else {
              // Token invalid
              localStorage.removeItem('busysync_token');
              setToken(null);
              setUser(null);
            }
          } else if (res && (res.status === 401 || res.status === 403)) {
            localStorage.removeItem('busysync_token');
            setToken(null);
            setUser(null);
          }
        } catch (err) {
          console.error('Auth verification error:', err);
        }
      }
      setLoading(false);
    };

    initAuth();
    return () => {
      window.removeEventListener('busysync:auth-expired', handleAuthExpired);
      window.removeEventListener('busysync:refresh-companies', handleRefreshCompanies);
    };
  }, []);

  // Ensure title bar strictly displays BusySync across the application
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = 'BusySync';
    }
  }, [selectedCompany]);

  const login = async (username, password, companyId) => {
    try {
      const res = await fetch(`/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, companyId })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Login failed');
      }

      setToken(data.token);
      setUser(data.user);
      localStorage.setItem('busysync_token', data.token);

      if (data.companies && data.companies.length > 0) {
        setCompanies(data.companies);
      }

      if (data.company) {
        setSelectedCompany(data.company);
        sessionStorage.setItem('selectedCompanyId', data.company.id);
        localStorage.setItem('selectedCompanyId', data.company.id);
      }

      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const authenticate = async (username, password) => {
    try {
      const res = await fetch(`/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Invalid username or password.');
      }

      return { success: true, ...data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const completeLogin = async (authData, chosenCompany) => {
    if (!authData) return;
    const targetComp = chosenCompany || authData.company || (authData.companies && authData.companies[0]);
    if (authData.companies && authData.companies.length > 0) {
      setCompanies(authData.companies);
    }
    if (targetComp) {
      setSelectedCompany(targetComp);
      sessionStorage.setItem('selectedCompanyId', targetComp.id);
      localStorage.setItem('selectedCompanyId', targetComp.id);
      const ind = targetComp.industryType || (
        /LIQUOR|LIQUAR|WINE|BEER|BAR|SPIRITS/i.test(`${targetComp.name || ''} ${targetComp.companyCode || ''}`) ||
        targetComp.companyCode === 'COMP0002' || targetComp.companyCode === 'COMP0003'
          ? 'LIQUOR'
          : (/KRUSHI|AGRI|KENDRA|SEED/i.test(`${targetComp.name || ''} ${targetComp.companyCode || ''}`) ? 'AGRI' : null)
      );
      if (ind) {
        localStorage.setItem('busysync_active_industry', ind);
      }
    }
    setUser(authData.user);
    setToken(authData.token);
    localStorage.setItem('busysync_token', authData.token);

    if (targetComp && authData.token) {
      fetch(`/api/auth/select-company`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authData.token}`
        },
        body: JSON.stringify({ companyId: targetComp.id })
      }).catch(() => {});
    }
  };

  const logout = async () => {
    try {
      const prefRes = await fetch(`/api/dashboards/settings/preferences`).catch(() => null);
      if (prefRes && prefRes.ok) {
        const pref = await prefRes.json();
        if (pref.autoBackupOnLogout !== false) {
          console.log('[Auth] Auto Backup on Logout enabled. Creating backup before logout...');
          await fetch(`/api/dashboards/settings/backup/create`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ companyId: selectedCompany?.id, companyCode: selectedCompany?.companyCode })
          }).catch(e => console.error('[Auth] Logout backup error:', e));
        }
      }
    } catch (err) {
      console.error('[Auth] Logout backup failed:', err);
    } finally {
      setToken(null);
      setUser(null);
      localStorage.removeItem('busysync_token');
    }
  };

  const changeCompany = async (company) => {
    if (!company) return;
    setSelectedCompany(company);
    sessionStorage.setItem('selectedCompanyId', company.id);
    localStorage.setItem('selectedCompanyId', company.id);
    sessionStorage.removeItem('selectedFyId');
    localStorage.removeItem('selectedFyId');

    const ind = company.industryType || (
      /LIQUOR|LIQUAR|WINE|BEER|BAR|SPIRITS/i.test(`${company.name || ''} ${company.companyCode || ''}`) ||
      company.companyCode === 'COMP0002' || company.companyCode === 'COMP0003'
        ? 'LIQUOR'
        : (/KRUSHI|AGRI|KENDRA|SEED/i.test(`${company.name || ''} ${company.companyCode || ''}`) ? 'AGRI' : null)
    );
    if (ind) {
      localStorage.setItem('busysync_active_industry', ind);
    }

    // Maintain consistent document title
    if (typeof document !== 'undefined') {
      document.title = 'BusySync';
    }

    // Broadcast instant company change event for reactive views and cache invalidation
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('busysync:company-changed', { detail: company }));
    }

    // Notify backend session of company change if logged in
    if (token) {
      try {
        await fetch(`/api/auth/select-company`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ companyId: company.id })
        });
      } catch (e) {
        console.error('Error notifying backend of company switch:', e);
      }
    }
  };

  const updateUser = (updatedUser, newToken) => {
    if (updatedUser) setUser(updatedUser);
    if (newToken) {
      setToken(newToken);
      localStorage.setItem('busysync_token', newToken);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        companies,
        selectedCompany,
        loading,
        login,
        authenticate,
        completeLogin,
        logout,
        changeCompany,
        refetchCompanies: fetchCompanies,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext) || defaultAuthState;

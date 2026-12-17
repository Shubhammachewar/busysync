/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { createContext, useContext, useState, useEffect } from 'react';
import { queryClient } from '../queryClient';
import { resolveCompanyIndustry } from '../industries';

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
  updateCompanyIndustryState: () => {},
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

  // Fetch companies list with resilient fast-path
  const fetchCompanies = async (retryCount = 0) => {
    // Fast-path bypass for customer self-service passbook views
    const searchStr = typeof window !== 'undefined' ? (window.location.search || '') : '';
    const isPbQuery = searchStr.includes('c=') || searchStr.includes('token=') || searchStr.includes('acc=');
    const isExplicitPassbook = typeof window !== 'undefined' && (
      window.location.pathname.startsWith('/p/') || 
      window.location.pathname === '/p' || 
      window.location.pathname.startsWith('/passbook') ||
      isPbQuery
    );
    if (isExplicitPassbook) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetchWithTimeout(`/api/auth/companies`, {}, 3500);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.companies)) {
          setCompanies(data.companies);
          
          // Determine active company (tab-specific sessionStorage prioritized)
          const savedCompanyId = sessionStorage.getItem('selectedCompanyId') || localStorage.getItem('selectedCompanyId');
          let matched = data.companies.find(c => c.id === savedCompanyId || c.companyCode === savedCompanyId);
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
            const compInd = resolveCompanyIndustry(matched);
            if (compInd) {
              localStorage.setItem('busysync_active_industry', compInd);
              localStorage.setItem(`busysync_ind_${matched.id}`, compInd);
              if (matched.companyCode) {
                localStorage.setItem(`busysync_ind_${matched.companyCode}`, compInd);
              }
            }
          }
        }
      }
    } catch (err) {
      console.warn('Initial companies fetch attempt noticed (cold start):', err.message);
      if (retryCount < 1) {
        await new Promise(r => setTimeout(r, 800));
        return fetchCompanies(retryCount + 1);
      }
    }
  };

  // Verify auth session on mount with concurrent initialization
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
      const searchStr = typeof window !== 'undefined' ? (window.location.search || '') : '';
      const isPbQuery = searchStr.includes('c=') || searchStr.includes('token=') || searchStr.includes('acc=');
      const isExplicitPassbook = typeof window !== 'undefined' && (
        window.location.pathname.startsWith('/p/') || 
        window.location.pathname === '/p' || 
        window.location.pathname.startsWith('/passbook') ||
        isPbQuery
      );
      if (isExplicitPassbook) {
        setLoading(false);
        return;
      }
      setLoading(true);

      const savedToken = localStorage.getItem('busysync_token');
      const tasks = [fetchCompanies()];

      if (savedToken) {
        const verifyMeTask = (async () => {
          try {
            let res = await fetchWithTimeout(`/api/auth/me`, {
              headers: { Authorization: `Bearer ${savedToken}` }
            }, 3500).catch(() => null);

            if (res && res.ok) {
              const data = await res.json();
              if (data.authenticated) {
                setUser(data.user);
                setToken(savedToken);
                if (data.company) {
                  const savedCompId = sessionStorage.getItem('selectedCompanyId') || localStorage.getItem('selectedCompanyId');
                  if (!savedCompId || savedCompId === data.company.id || savedCompId === data.company.companyCode) {
                    setSelectedCompany(data.company);
                    sessionStorage.setItem('selectedCompanyId', data.company.id);
                    localStorage.setItem('selectedCompanyId', data.company.id);
                  }
                }
              } else {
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
        })();
        tasks.push(verifyMeTask);
      }

      const safetyTimer = setTimeout(() => {
        setLoading(false);
      }, 2000);

      await Promise.allSettled(tasks);
      clearTimeout(safetyTimer);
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
      const compInd = resolveCompanyIndustry(targetComp);
      if (compInd) {
        localStorage.setItem('busysync_active_industry', compInd);
        localStorage.setItem(`busysync_ind_${targetComp.id}`, compInd);
        if (targetComp.companyCode) {
          localStorage.setItem(`busysync_ind_${targetComp.companyCode}`, compInd);
        }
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

    // Immediately clear in-memory TanStack query cache to eliminate cross-company data leakage
    try {
      queryClient.clear();
      queryClient.resetQueries();
    } catch (_) {}

    setSelectedCompany(company);
    sessionStorage.setItem('selectedCompanyId', company.id);
    localStorage.setItem('selectedCompanyId', company.id);
    sessionStorage.removeItem('selectedFyId');
    localStorage.removeItem('selectedFyId');

    const compInd = resolveCompanyIndustry(company);
    if (compInd) {
      localStorage.setItem('busysync_active_industry', compInd);
      localStorage.setItem(`busysync_ind_${company.id}`, compInd);
      if (company.companyCode) {
        localStorage.setItem(`busysync_ind_${company.companyCode}`, compInd);
      }
    }

    // Maintain consistent document title
    if (typeof document !== 'undefined') {
      document.title = 'BusySync';
    }

    // Broadcast instant company change event for reactive views and cache invalidation
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('busysync:company-changed', { detail: company }));
    }

    // Notify backend session of company change and re-anchor BDS Watcher immediately
    try {
      const currentToken = token || localStorage.getItem('busysync_token');
      const headers = {
        'Content-Type': 'application/json',
        'X-Company-Id': company.id,
        ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {})
      };
      const body = JSON.stringify({ companyId: company.id, companyCode: company.companyCode });

      // 1. Update active company on backend session and acquire updated JWT token
      const res = await fetch(`/api/auth/select-company`, {
        method: 'POST',
        headers,
        body
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.token) {
          setToken(data.token);
          localStorage.setItem('busysync_token', data.token);
        }
        if (data.company) {
          setSelectedCompany(data.company);
        }
      }

      // 2. Instruct BDS Watcher to switch target company & file stream immediately
      fetch(`/api/sync/switch-company`, {
        method: 'POST',
        headers,
        body
      }).catch(() => {});
    } catch (e) {
      console.error('Error notifying backend of company switch:', e);
    }
  };

  const updateCompanyIndustryState = (companyId, newIndustry) => {
    if (!companyId || !newIndustry) return;
    const norm = String(newIndustry).toUpperCase().trim();
    setCompanies(prev => (prev || []).map(c => (c.id === companyId || c.companyCode === companyId) ? { ...c, industryType: norm } : c));
    setSelectedCompany(prev => {
      if (prev && (prev.id === companyId || prev.companyCode === companyId)) {
        return { ...prev, industryType: norm };
      }
      return prev;
    });
    try {
      localStorage.setItem('busysync_active_industry', norm);
      localStorage.setItem(`busysync_ind_${companyId}`, norm);
    } catch (_) {}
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
        updateCompanyIndustryState,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext) || defaultAuthState;

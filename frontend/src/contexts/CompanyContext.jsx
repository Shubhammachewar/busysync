/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const CompanyContext = createContext(null);

export const CompanyProvider = ({ children }) => {
  const [activeOrganization, setActiveOrganization] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [activeBranch, setActiveBranch] = useState(null);
  const [branches, setBranches] = useState([]);
  const [godowns, setGodowns] = useState([]);
  const [companyUsers, setCompanyUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  // Load org from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('exciseerp_active_org');
    if (saved) {
      try { setActiveOrganization(JSON.parse(saved)); } catch {}
    }
  }, []);

  const fetchOrganizations = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/organizations', {
        headers: { Authorization: `Bearer ${localStorage.getItem('busysync_token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) setOrganizations(data.organizations || []);
      }
    } catch (err) {
      console.warn('[CompanyContext] org fetch failed:', err.message);
    }
  }, []);

  const fetchBranches = useCallback(async (companyId) => {
    if (!companyId) return;
    try {
      const res = await fetch(`/api/v1/company-master/${companyId}/branches`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('busysync_token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setBranches(data.branches || []);
      }
    } catch {}
  }, []);

  const fetchGodowns = useCallback(async (companyId) => {
    if (!companyId) return;
    try {
      const res = await fetch(`/api/v1/company-master/${companyId}/godowns`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('busysync_token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setGodowns(data.godowns || []);
      }
    } catch {}
  }, []);

  const fetchCompanyUsers = useCallback(async (companyId) => {
    if (!companyId) return;
    try {
      const res = await fetch(`/api/v1/company-master/${companyId}/users`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('busysync_token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCompanyUsers(data.users || []);
      }
    } catch {}
  }, []);

  const selectOrganization = useCallback((org) => {
    setActiveOrganization(org);
    if (org) localStorage.setItem('exciseerp_active_org', JSON.stringify(org));
    else localStorage.removeItem('exciseerp_active_org');
  }, []);

  const selectBranch = useCallback((branch) => {
    setActiveBranch(branch);
  }, []);

  return (
    <CompanyContext.Provider value={{
      activeOrganization, organizations,
      activeBranch, branches, godowns, companyUsers,
      loading,
      fetchOrganizations, fetchBranches, fetchGodowns, fetchCompanyUsers,
      selectOrganization, selectBranch,
      setBranches, setGodowns
    }}>
      {children}
    </CompanyContext.Provider>
  );
};

export const useCompany = () => {
  const ctx = useContext(CompanyContext);
  if (!ctx) throw new Error('useCompany must be used within CompanyProvider');
  return ctx;
};

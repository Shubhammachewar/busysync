import React, { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';
import { 
  INDUSTRY_PROFILES, 
  INDUSTRY_MODULES, 
  normalizeIndustryLicenses, 
  getIndustryProfile, 
  getIndustryModules,
  resolveCompanyIndustry 
} from '../industries';

export {
  INDUSTRY_PROFILES,
  INDUSTRY_MODULES,
  normalizeIndustryLicenses,
  getIndustryProfile,
  getIndustryModules,
  resolveCompanyIndustry
};

/**
 * Smart detection helper to determine industry profile from company attributes
 */
export function detectIndustryFromCompany(company) {
  return resolveCompanyIndustry(company);
}

/**
 * Returns clean template licenses for a given industry
 */
export const getDefaultLicenses = (industryCode) => {
  const profile = INDUSTRY_PROFILES[industryCode] || INDUSTRY_PROFILES.AGRI;
  return (profile.defaultLicenses || []).map(l => ({ ...l, value: l.defaultValue || '' }));
};

const IndustryContext = createContext(null);

export const IndustryProvider = ({ children }) => {
  const { selectedCompany, fetchCompanies, updateCompanyIndustryState } = useAuth();

  const currentIndustryCode = 'AGRI';
  const profile = INDUSTRY_PROFILES.AGRI;

  // Keep localStorage in sync with the active company
  useEffect(() => {
    if (selectedCompany) {
      const effective = resolveCompanyIndustry(selectedCompany);
      try {
        localStorage.setItem('busysync_active_industry', effective);
        if (selectedCompany.id) {
          localStorage.setItem(`busysync_ind_${selectedCompany.id}`, effective);
        }
        if (selectedCompany.companyCode) {
          localStorage.setItem(`busysync_ind_${selectedCompany.companyCode}`, effective);
        }
      } catch (_) {}
    }
  }, [selectedCompany?.id, selectedCompany?.companyCode, selectedCompany?.industryType, selectedCompany?.name]);

  // Method to update company's industry profile in database
  const setCompanyIndustry = async (companyId, newIndustryCode) => {
    if (!INDUSTRY_PROFILES[newIndustryCode]) {
      toast.error('Invalid industry profile selected.');
      return false;
    }

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const res = await fetch('/api/auth/company/industry', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify({ companyId, industryType: newIndustryCode })
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const text = await res.text();
        console.warn('[IndustryContext] Non-JSON response received:', text.slice(0, 120));
        toast.error(`Backend service returned HTTP ${res.status}. Please check backend connection.`);
        return false;
      }

      const data = await res.json();
      if (data.success) {
        toast.success(`Industry updated to "${INDUSTRY_PROFILES[newIndustryCode].label}"`);
        if (updateCompanyIndustryState) {
          updateCompanyIndustryState(companyId, newIndustryCode);
        }
        if (fetchCompanies) await fetchCompanies();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('busysync:industry-changed', {
            detail: { companyId, industryType: newIndustryCode, profile: INDUSTRY_PROFILES[newIndustryCode] }
          }));
        }
        return true;
      } else {
        toast.error(data.error || 'Failed to update industry.');
        return false;
      }
    } catch (err) {
      toast.error(`Connection error: ${err.message}`);
      return false;
    }
  };

  const changeActiveIndustry = async (newIndustryCode, targetCompanyId = null) => {
    const code = 'AGRI';
    const compId = targetCompanyId || selectedCompany?.id || selectedCompany?.companyCode;
    if (compId) {
      await setCompanyIndustry(compId, code);
    }
    return true;
  };

  return (
    <IndustryContext.Provider
      value={{
        industryCode: 'AGRI',
        profile: INDUSTRY_PROFILES.AGRI,
        allProfiles: INDUSTRY_PROFILES,
        allModules: INDUSTRY_MODULES,
        modules: getIndustryModules('AGRI'),
        setCompanyIndustry,
        changeActiveIndustry,
        getDefaultLicenses,
        normalizeIndustryLicenses,
        resolveCompanyIndustry,
        isAgri: true,
        isLiquor: false,
        isJewellery: false,
        isHardware: false,
        isPharma: false,
        isGeneral: false
      }}
    >
      {children}
    </IndustryContext.Provider>
  );
};

export const useIndustry = () => {
  const context = useContext(IndustryContext);
  if (!context) {
    return {
      industryCode: 'AGRI',
      profile: INDUSTRY_PROFILES.AGRI,
      allProfiles: INDUSTRY_PROFILES,
      allModules: INDUSTRY_MODULES,
      modules: getIndustryModules('AGRI'),
      setCompanyIndustry: async () => {},
      changeActiveIndustry: async () => {},
      getDefaultLicenses,
      normalizeIndustryLicenses,
      isAgri: true,
      isLiquor: false,
      isJewellery: false,
      isHardware: false,
      isPharma: false,
      isGeneral: false
    };
  }
  return context;
};

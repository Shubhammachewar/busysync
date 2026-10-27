import React, { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';
import { 
  INDUSTRY_PROFILES, 
  INDUSTRY_MODULES, 
  normalizeIndustryLicenses, 
  getIndustryProfile, 
  getIndustryModules 
} from '../industries';

export {
  INDUSTRY_PROFILES,
  INDUSTRY_MODULES,
  normalizeIndustryLicenses,
  getIndustryProfile,
  getIndustryModules
};

/**
 * Returns clean template licenses for a given industry
 */
export const getDefaultLicenses = (industryCode) => {
  const profile = INDUSTRY_PROFILES[industryCode] || INDUSTRY_PROFILES.AGRI;
  return (profile.defaultLicenses || []).map(l => ({ ...l, value: l.defaultValue || '' }));
};

const IndustryContext = createContext(null);

export const IndustryProvider = ({ children }) => {
  const { selectedCompany, fetchCompanies } = useAuth();

  // Active company industry code (defaults to AGRI)
  const currentIndustryCode = useMemo(() => {
    if (!selectedCompany) return 'AGRI';
    const code = selectedCompany.industryType || 'AGRI';
    return INDUSTRY_PROFILES[code] ? code : 'AGRI';
  }, [selectedCompany]);

  const [activeProfile, setActiveProfile] = useState(INDUSTRY_PROFILES[currentIndustryCode] || INDUSTRY_PROFILES.AGRI);

  useEffect(() => {
    setActiveProfile(INDUSTRY_PROFILES[currentIndustryCode] || INDUSTRY_PROFILES.AGRI);
  }, [currentIndustryCode]);

  // Method to update company's industry profile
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
        if (fetchCompanies) await fetchCompanies();
        setActiveProfile(INDUSTRY_PROFILES[newIndustryCode]);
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

  return (
    <IndustryContext.Provider
      value={{
        industryCode: currentIndustryCode,
        profile: activeProfile || INDUSTRY_PROFILES.AGRI,
        allProfiles: INDUSTRY_PROFILES,
        allModules: INDUSTRY_MODULES,
        modules: getIndustryModules(currentIndustryCode),
        setCompanyIndustry,
        getDefaultLicenses,
        normalizeIndustryLicenses,
        isAgri: currentIndustryCode === 'AGRI',
        isLiquor: currentIndustryCode === 'LIQUOR',
        isJewellery: currentIndustryCode === 'JEWELLERY',
        isHardware: currentIndustryCode === 'HARDWARE',
        isPharma: currentIndustryCode === 'PHARMA',
        isGeneral: currentIndustryCode === 'GENERAL'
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

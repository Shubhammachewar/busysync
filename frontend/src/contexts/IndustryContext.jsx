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
 * Smart detection helper to determine industry profile from company attributes
 */
export function detectIndustryFromCompany(company) {
  if (!company) return null;
  const name = String(company.name || '').toUpperCase();
  const code = String(company.code || company.companyCode || '').toUpperCase();

  // Explicit industryType if already present and valid
  if (company.industryType && INDUSTRY_PROFILES[company.industryType]) {
    return company.industryType;
  }
  if (company.industry && INDUSTRY_PROFILES[company.industry]) {
    return company.industry;
  }

  // Liquor / Bar heuristics
  if (
    /LIQUOR|LIQUAR|WINE|BEER|WHISKY|VODKA|RUM|BAR|SPIRITS|COUNTRY\s*LIQ|FL-2|CL-3|DESI\s*DARU/i.test(name) ||
    code === 'COMP0002' || code === 'COMP0003' || /LIQ/i.test(code)
  ) {
    return 'LIQUOR';
  }

  // Jewellery heuristics
  if (/JEWEL|GOLD|SILVER|ORNAMENT|BULLION|GIRVI|ZAVERI|DIAMOND/i.test(name)) {
    return 'JEWELLERY';
  }

  // Hardware / Sanitary / Building materials heuristics
  if (/HARDW|STEEL|PAINT|PLYWOOD|CEMENT|SANITARY|PIPES|TILES|TIMBER|MARBLE/i.test(name)) {
    return 'HARDWARE';
  }

  // Pharma heuristics
  if (/PHARMA|CHEMIST|DRUG|MEDIC|HOSPITAL|CLINIC|HEALTHCARE/i.test(name)) {
    return 'PHARMA';
  }

  // Agri heuristics
  if (/KRUSHI|AGRI|KENDRA|SEED|FERTILIZER|PESTICIDE|KISAN|FARM/i.test(name)) {
    return 'AGRI';
  }

  return null;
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
  const { selectedCompany, fetchCompanies } = useAuth();

  // Local manual selection override (persisted in localStorage)
  const [manualIndustry, setManualIndustry] = useState(() => {
    try {
      return localStorage.getItem('busysync_active_industry') || null;
    } catch {
      return null;
    }
  });

  // Calculate active industry code with smart company-authoritative detection
  const currentIndustryCode = useMemo(() => {
    // 1. Authoritative: Company's explicitly configured industryType (from SQLite / API)
    const registeredType = String(selectedCompany?.industryType || selectedCompany?.industry || '').toUpperCase().trim();
    if (registeredType && INDUSTRY_PROFILES[registeredType]) {
      return registeredType;
    }

    // 2. Authoritative: Smart keyword detection on company name and code (e.g. Liquor, Wine, Bar, Jewellery, Pharma, Agri)
    const detected = detectIndustryFromCompany(selectedCompany);
    if (detected && INDUSTRY_PROFILES[detected]) {
      return detected;
    }

    // 3. Check company-specific stored preference in localStorage
    if (selectedCompany?.id) {
      try {
        const storedCompInd = localStorage.getItem(`busysync_ind_${selectedCompany.id}`);
        if (storedCompInd && INDUSTRY_PROFILES[storedCompInd]) {
          return storedCompInd;
        }
      } catch (e) {}
    }
    if (selectedCompany?.companyCode) {
      try {
        const storedCompInd = localStorage.getItem(`busysync_ind_${selectedCompany.companyCode}`);
        if (storedCompInd && INDUSTRY_PROFILES[storedCompInd]) {
          return storedCompInd;
        }
      } catch (e) {}
    }

    // 4. In Demo Mode or unconfigured company: Allow manual switcher override
    if (manualIndustry && INDUSTRY_PROFILES[manualIndustry]) {
      return manualIndustry;
    }

    // 5. Generic localStorage active industry
    try {
      const stored = localStorage.getItem('busysync_active_industry');
      if (stored && INDUSTRY_PROFILES[stored]) {
        return stored;
      }
    } catch (e) {}

    return 'GENERAL';
  }, [selectedCompany, manualIndustry]);

  const [activeProfile, setActiveProfile] = useState(INDUSTRY_PROFILES[currentIndustryCode] || INDUSTRY_PROFILES.LIQUOR);

  // Keep manualIndustry in sync with active company so stale cross-company settings don't persist
  useEffect(() => {
    if (selectedCompany) {
      const reg = String(selectedCompany.industryType || selectedCompany.industry || '').toUpperCase().trim();
      const detected = detectIndustryFromCompany(selectedCompany);
      const effective = (reg && INDUSTRY_PROFILES[reg]) ? reg : ((detected && INDUSTRY_PROFILES[detected]) ? detected : null);
      if (effective && effective !== manualIndustry) {
        setManualIndustry(effective);
        try {
          localStorage.setItem('busysync_active_industry', effective);
        } catch (_) {}
      }
    }
  }, [selectedCompany?.id, selectedCompany?.companyCode, selectedCompany?.industryType]);

  useEffect(() => {
    setActiveProfile(INDUSTRY_PROFILES[currentIndustryCode] || INDUSTRY_PROFILES.LIQUOR);
  }, [currentIndustryCode]);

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

  // Immediate switcher method that updates state, local cache, and backend
  const changeActiveIndustry = async (newIndustryCode, targetCompanyId = null) => {
    if (!INDUSTRY_PROFILES[newIndustryCode]) {
      toast.error('Invalid industry profile selected.');
      return false;
    }

    setManualIndustry(newIndustryCode);
    try {
      localStorage.setItem('busysync_active_industry', newIndustryCode);
      const compId = targetCompanyId || selectedCompany?.id || selectedCompany?.companyCode;
      if (compId) {
        localStorage.setItem(`busysync_ind_${compId}`, newIndustryCode);
      }
      if (selectedCompany?.companyCode) {
        localStorage.setItem(`busysync_ind_${selectedCompany.companyCode}`, newIndustryCode);
      }
    } catch (e) {
      console.warn('Could not write to localStorage:', e);
    }

    setActiveProfile(INDUSTRY_PROFILES[newIndustryCode]);

    const compId = targetCompanyId || selectedCompany?.id || selectedCompany?.companyCode;
    if (compId) {
      await setCompanyIndustry(compId, newIndustryCode);
    } else {
      toast.success(`Industry switched to "${INDUSTRY_PROFILES[newIndustryCode].label}"`);
    }

    return true;
  };

  return (
    <IndustryContext.Provider
      value={{
        industryCode: currentIndustryCode,
        profile: activeProfile || INDUSTRY_PROFILES[currentIndustryCode] || INDUSTRY_PROFILES.LIQUOR,
        allProfiles: INDUSTRY_PROFILES,
        allModules: INDUSTRY_MODULES,
        modules: getIndustryModules(currentIndustryCode),
        setCompanyIndustry,
        changeActiveIndustry,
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
      industryCode: 'LIQUOR',
      profile: INDUSTRY_PROFILES.LIQUOR,
      allProfiles: INDUSTRY_PROFILES,
      allModules: INDUSTRY_MODULES,
      modules: getIndustryModules('LIQUOR'),
      setCompanyIndustry: async () => {},
      changeActiveIndustry: async () => {},
      getDefaultLicenses,
      normalizeIndustryLicenses,
      isAgri: false,
      isLiquor: true,
      isJewellery: false,
      isHardware: false,
      isPharma: false,
      isGeneral: false
    };
  }
  return context;
};

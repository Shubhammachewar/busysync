/**
 * Central Exporter for Agriculture Industry Architecture (AgriHub)
 */

import { agriProfile, agriModules } from './agri';

export const INDUSTRY_PROFILES = {
  AGRI: agriProfile
};

export const INDUSTRY_MODULES = {
  AGRI: agriModules
};

export const getIndustryProfile = () => INDUSTRY_PROFILES.AGRI;

export const getIndustryModules = () => INDUSTRY_MODULES.AGRI;

export const getAllIndustries = () => [agriProfile];

/**
 * Resolves company industry strictly to AGRI.
 */
export function resolveCompanyIndustry() {
  return 'AGRI';
}

/**
 * Normalizes stored industryLicenses data structure, populating AGRI and legacy agri fields.
 */
export const normalizeIndustryLicenses = (storedLicenses, legacyProfile = {}) => {
  const norm = {};
  const input = typeof storedLicenses === 'string'
    ? (() => { try { return JSON.parse(storedLicenses); } catch { return {}; } })()
    : (storedLicenses || {});

  const prof = agriProfile;
  const existing = input.AGRI || {};
  const existingList = Array.isArray(existing.licenses) ? existing.licenses : [];

  const mergedLicenses = (prof.defaultLicenses || []).map(def => {
    const found = existingList.find(l => l.id === def.id);
    let val = found ? found.value : '';

    if (!val || !val.trim()) {
      if (def.id === 'insecticideLicence') val = legacyProfile.insecticideLicence || '';
      if (def.id === 'seedLicence') val = legacyProfile.seedLicence || '';
      if (def.id === 'fertilizerLicence') val = legacyProfile.fertilizerLicence || '';
      if (def.id === 'wholesaleFertilizerLicence') val = legacyProfile.wholesaleFertilizerLicence || '';
      if (def.id === 'mfmsIdRetail') val = legacyProfile.mfmsIdRetail || '';
      if (def.id === 'mfmsIdWholesale') val = legacyProfile.mfmsIdWholesale || '';
    }

    if ((!val || !String(val).trim()) && def.defaultValue && (!found || found.value === undefined)) {
      val = def.defaultValue;
    }

    return {
      ...def,
      label: found?.label || def.label,
      shortLabel: found?.shortLabel || def.shortLabel,
      value: val || '',
      expiryDate: found?.expiryDate || '',
      show: found ? (found.show !== false) : (def.show !== false)
    };
  });

  norm.AGRI = {
    label: prof.label,
    shortLabel: prof.shortLabel,
    licenses: mergedLicenses
  };

  norm.customLicenses = Array.isArray(input.customLicenses) ? input.customLicenses : [];
  norm.activeIndustry = 'AGRI';

  return norm;
};

export default {
  INDUSTRY_PROFILES,
  INDUSTRY_MODULES,
  getIndustryProfile,
  getIndustryModules,
  getAllIndustries,
  normalizeIndustryLicenses,
  resolveCompanyIndustry
};

/**
 * Central Exporter for Modular Industry Architecture
 * Aggregates all vertical profiles, statutory licenses, and domain modules.
 */

import { agriProfile, agriModules } from './agri';
import { liquorProfile, liquorModules } from './liquor';
import { jewelleryProfile, jewelleryModules, calculateJewelleryPrice } from './jewellery';
import { hardwareProfile, hardwareModules, calculateSheetWeight } from './hardware';
import { pharmaProfile, pharmaModules } from './pharma';
import { generalProfile, generalModules } from './general';

export const INDUSTRY_PROFILES = {
  AGRI: agriProfile,
  LIQUOR: liquorProfile,
  JEWELLERY: jewelleryProfile,
  HARDWARE: hardwareProfile,
  PHARMA: pharmaProfile,
  GENERAL: generalProfile
};

export const INDUSTRY_MODULES = {
  AGRI: agriModules,
  LIQUOR: liquorModules,
  JEWELLERY: jewelleryModules,
  HARDWARE: hardwareModules,
  PHARMA: pharmaModules,
  GENERAL: generalModules
};

export const getIndustryProfile = (code) => {
  return INDUSTRY_PROFILES[code] || INDUSTRY_PROFILES.AGRI;
};

export const getIndustryModules = (code) => {
  return INDUSTRY_MODULES[code] || INDUSTRY_MODULES.AGRI;
};

export const getAllIndustries = () => Object.values(INDUSTRY_PROFILES);

/**
 * Normalizes stored industryLicenses data structure, populating missing industries and legacy agri fields
 */
export const normalizeIndustryLicenses = (storedLicenses, legacyProfile = {}) => {
  const norm = {};
  const input = typeof storedLicenses === 'string' ? (() => { try { return JSON.parse(storedLicenses); } catch { return {}; } })() : (storedLicenses || {});

  Object.keys(INDUSTRY_PROFILES).forEach(code => {
    const prof = INDUSTRY_PROFILES[code];
    const existing = input[code] || {};
    const existingList = Array.isArray(existing.licenses) ? existing.licenses : [];

    const mergedLicenses = (prof.defaultLicenses || []).map(def => {
      const found = existingList.find(l => l.id === def.id);
      let val = found ? found.value : '';

      // Legacy Agri fallback support
      if (code === 'AGRI' && (!val || !val.trim())) {
        if (def.id === 'insecticideLicence') val = legacyProfile.insecticideLicence || '';
        if (def.id === 'seedLicence') val = legacyProfile.seedLicence || '';
        if (def.id === 'fertilizerLicence') val = legacyProfile.fertilizerLicence || '';
        if (def.id === 'wholesaleFertilizerLicence') val = legacyProfile.wholesaleFertilizerLicence || '';
        if (def.id === 'mfmsIdRetail') val = legacyProfile.mfmsIdRetail || '';
        if (def.id === 'mfmsIdWholesale') val = legacyProfile.mfmsIdWholesale || '';
      }

      // Default statutory value fallback for any industry when value is unconfigured
      if ((!val || !String(val).trim()) && def.defaultValue && (!found || found.value === undefined)) {
        val = def.defaultValue;
      }

      return {
        ...def,
        label: found?.label || def.label,
        shortLabel: found?.shortLabel || def.shortLabel,
        value: val || '',
        show: found ? (found.show !== false) : (def.show !== false)
      };
    });

    norm[code] = {
      label: prof.label,
      shortLabel: prof.shortLabel,
      licenses: mergedLicenses
    };
  });

  norm.customLicenses = Array.isArray(input.customLicenses) ? input.customLicenses : [];
  norm.activeIndustry = input.activeIndustry || legacyProfile.activeIndustryCode || 'AGRI';

  return norm;
};

export {
  calculateJewelleryPrice,
  calculateSheetWeight
};

export default {
  INDUSTRY_PROFILES,
  INDUSTRY_MODULES,
  getIndustryProfile,
  getIndustryModules,
  getAllIndustries,
  normalizeIndustryLicenses
};

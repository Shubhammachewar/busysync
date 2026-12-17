'use strict';
const fs = require('fs');
const path = require('path');

const COMPANY_PROFILES_FILE = path.join(__dirname, '../../data/company_shop_profiles.json');
const COMPANY_SETTINGS_DEFAULTS_FILE = path.join(__dirname, '../../data/company_settings_defaults.json');
const REPORT_HEADER_CONFIG_FILE = path.join(__dirname, '../../data/report_header_config.json');

const GST_STATE_CODES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
  '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '25': 'Daman & Diu', '26': 'Dadra & Nagar Haveli', '27': 'Maharashtra', '28': 'Andhra Pradesh (Old)',
  '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh',
  '38': 'Ladakh'
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

function validateGstinFormat(rawGstin) {
  const gstin = String(rawGstin || '').trim().toUpperCase();
  if (!gstin) return { empty: true, valid: false, gstin: '', stateCode: '', stateName: '' };
  const valid = GSTIN_REGEX.test(gstin);
  const stateCode = gstin.slice(0, 2);
  const stateName = GST_STATE_CODES[stateCode] || '';
  return { empty: false, valid, gstin, stateCode, stateName };
}

function readJsonFileSafe(filePath, fallback = {}) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8')) || fallback;
    }
  } catch (_) {}
  return fallback;
}

function writeJsonFileSafe(filePath, data) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error(`[shopProfileStore] Failed writing ${path.basename(filePath)}:`, err.message);
  }
}

function safeParseJson(val, fallback) {
  if (val && typeof val === 'object') return val;
  if (typeof val === 'string' && val.trim()) {
    try { return JSON.parse(val); } catch (_) {}
  }
  return fallback;
}

async function resolveCompanyRecord(prisma, companyIdParam) {
  const target = companyIdParam ? String(companyIdParam).trim() : '';
  if (target) {
    return prisma.company.findFirst({
      where: { OR: [{ id: target }, { companyCode: target }] }
    }).catch(() => null);
  }
  const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
  if (syncSettings?.targetCompanyCode) {
    const byTarget = await prisma.company.findFirst({
      where: { companyCode: syncSettings.targetCompanyCode }
    }).catch(() => null);
    if (byTarget) return byTarget;
  }
  return prisma.company.findFirst({
    where: { companyCode: { not: 'DEMO_CORP' } }
  }).catch(() => null);
}

function getCompanyProfileKey(company, fallbackParam) {
  if (company?.companyCode) return String(company.companyCode).trim();
  if (company?.id) return String(company.id).trim();
  if (fallbackParam) return String(fallbackParam).trim();
  return 'default';
}

function extractActiveLicences(profile) {
  if (!profile) return [];
  const results = [];
  const indLics = safeParseJson(profile.industryLicenses, null);
  const activeCode = profile.activeIndustryCode || 'AGRI';

  if (indLics && typeof indLics === 'object') {
    const activeGroup = indLics[activeCode];
    const list = Array.isArray(activeGroup?.licenses)
      ? activeGroup.licenses
      : (Array.isArray(activeGroup) ? activeGroup : []);
    for (const lic of list) {
      if (lic && lic.show !== false && lic.value && String(lic.value).trim()) {
        results.push({
          id: lic.id,
          label: lic.label || 'Licence',
          shortLabel: lic.shortLabel || lic.label || 'Lic',
          value: String(lic.value).trim(),
          expiryDate: lic.expiryDate || ''
        });
      }
    }
    const customList = Array.isArray(indLics.customLicenses) ? indLics.customLicenses : [];
    for (const cl of customList) {
      if (cl && (!cl.industryCode || cl.industryCode === activeCode) && cl.show !== false && cl.value && String(cl.value).trim()) {
        results.push({
          id: cl.id,
          label: cl.label || 'Permit',
          shortLabel: cl.shortLabel || cl.label || 'Permit',
          value: String(cl.value).trim(),
          expiryDate: cl.expiryDate || ''
        });
      }
    }
  }

  if (results.length === 0) {
    const legacy = [
      ['insecticideLicence', 'reportHeaderShowInsecticide', 'Insecticide Licence', 'INS LIC'],
      ['seedLicence', 'reportHeaderShowSeed', 'Seed Licence', 'SEED LIC'],
      ['fertilizerLicence', 'reportHeaderShowFertilizer', 'Fertilizer (Retail)', 'FERT LIC'],
      ['wholesaleFertilizerLicence', 'reportHeaderShowWholesaleFert', 'Fertilizer (Wholesale)', 'WS FERT'],
      ['mfmsIdRetail', 'reportHeaderShowMfmsRetail', 'mFMS Retail ID', 'mFMS(R)'],
      ['mfmsIdWholesale', 'reportHeaderShowMfmsWholesale', 'mFMS Wholesale ID', 'mFMS(W)']
    ];
    for (const [field, showFlag, label, shortLabel] of legacy) {
      if (profile[showFlag] !== false && profile[field] && String(profile[field]).trim()) {
        results.push({ id: field, label, shortLabel, value: String(profile[field]).trim(), expiryDate: '' });
      }
    }
  }
  return results;
}

const PROFILE_SCALAR_KEYS = [
  'shopName', 'shopLogoUrl', 'shopStampUrl', 'shopGstin', 'shopAddress',
  'shopCity', 'shopState', 'shopPincode', 'shopPhone', 'shopAltPhone', 'shopEmail',
  'shopWebsite', 'shopProprietorName', 'shopHours', 'shopWeeklyOff', 'shopMapUrl',
  'customPaymentMsg', 'customSalesMsg', 'customCropAdviceMsg',
  'insecticideLicence', 'seedLicence', 'fertilizerLicence', 'wholesaleFertilizerLicence',
  'mfmsIdRetail', 'mfmsIdWholesale', 'universalPdfFooterText', 'activeIndustryCode',
  'reportHeaderTitle', 'reportHeaderTagline', 'reportHeaderLayout',
  'reportHeaderShowLogo', 'reportHeaderShowAddress', 'reportHeaderShowPhone',
  'reportHeaderShowGstin', 'reportHeaderShowEmail', 'reportHeaderShowLicences',
  'reportHeaderShowInsecticide', 'reportHeaderShowSeed', 'reportHeaderShowFertilizer',
  'reportHeaderShowWholesaleFert', 'reportHeaderShowMfmsRetail', 'reportHeaderShowMfmsWholesale',
  'reportHeaderAccentColor', 'reportHeaderCustomNote'
];

async function getResolvedShopProfile(prisma, opts = {}) {
  const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => ({})) || {};
  const company = opts.company || await resolveCompanyRecord(prisma, opts.companyId);
  const companyKey = getCompanyProfileKey(company, opts.companyId);

  const allProfiles = readJsonFileSafe(COMPANY_PROFILES_FILE, {});
  const stored = (allProfiles && typeof allProfiles === 'object' && allProfiles[companyKey]) || {};
  const hasPerCompanyEntry = Object.keys(stored).length > 0;

  let companyRawIndLicenses = null;
  if (company?.id) {
    try {
      const rows = await prisma.$queryRawUnsafe('SELECT industryType, industryLicenses FROM Company WHERE id = ?', company.id);
      if (rows?.[0]?.industryLicenses) {
        companyRawIndLicenses = safeParseJson(rows[0].industryLicenses, null);
      }
    } catch (_) {}
  }

  // Only inherit identity strings from global SyncSettings when viewing 'default' or the active global target company
  const sameAsGlobalTarget = companyKey === 'default' || Boolean(company && (!settings.targetCompanyCode || settings.targetCompanyCode === company.companyCode));

  const fallbackConfigFile = readJsonFileSafe(REPORT_HEADER_CONFIG_FILE, {});
  const globalHeaderConfig = safeParseJson(settings.reportHeaderConfig, fallbackConfigFile) || {};
  const companyHeaderConfig = stored.reportHeaderConfig ? safeParseJson(stored.reportHeaderConfig, {}) : null;

  const globalCustomFields = safeParseJson(settings.reportHeaderCustomFields, []);
  const companyCustomFields = Array.isArray(stored.reportHeaderCustomFields) ? stored.reportHeaderCustomFields : null;

  const globalMeta = readJsonFileSafe(COMPANY_SETTINGS_DEFAULTS_FILE, {}).__meta || {};

  const pickVal = (key, companyErpFallback = '', globalDefault = '') => {
    if (stored[key] !== undefined && stored[key] !== null) return stored[key];
    if (companyErpFallback !== undefined && companyErpFallback !== null && String(companyErpFallback).trim() !== '') {
      return companyErpFallback;
    }
    if (sameAsGlobalTarget && settings[key] !== undefined && settings[key] !== null) {
      return settings[key];
    }
    return globalDefault;
  };

  const resolvedGstin = pickVal('shopGstin', company?.gstin || '', '');
  const gstinValidation = validateGstinFormat(resolvedGstin);

  // Merge stored industryLicenses cleanly while avoiding non-licence keys like legalName/pan
  let resolvedIndustryLicenses = stored.industryLicenses || null;
  if (!resolvedIndustryLicenses && companyRawIndLicenses && (companyRawIndLicenses.AGRI || companyRawIndLicenses.customLicenses)) {
    resolvedIndustryLicenses = {
      ...(companyRawIndLicenses.AGRI ? { AGRI: companyRawIndLicenses.AGRI } : {}),
      ...(companyRawIndLicenses.customLicenses ? { customLicenses: companyRawIndLicenses.customLicenses } : {})
    };
  }

  const profile = {
    companyKey,
    companyId: company?.id || null,
    companyCode: company?.companyCode || '',
    companyName: company?.name || pickVal('shopName', '', ''),
    shopName: pickVal('shopName', company?.name || '', ''),
    shopLogoUrl: stored.shopLogoUrl !== undefined ? stored.shopLogoUrl : (sameAsGlobalTarget ? (settings.shopLogoUrl ?? '') : ''),
    shopStampUrl: stored.shopStampUrl ?? '',
    shopGstin: resolvedGstin,
    shopAddress: pickVal('shopAddress', company?.address || '', ''),
    shopCity: stored.shopCity ?? '',
    shopState: stored.shopState || gstinValidation.stateName || '',
    shopPincode: stored.shopPincode ?? '',
    shopPhone: pickVal('shopPhone', '', ''),
    shopAltPhone: stored.shopAltPhone ?? '',
    shopEmail: stored.shopEmail !== undefined ? stored.shopEmail : (sameAsGlobalTarget ? (settings.shopEmail ?? '') : ''),
    shopWebsite: stored.shopWebsite ?? '',
    shopProprietorName: stored.shopProprietorName ?? '',
    shopHours: stored.shopHours ?? '',
    shopWeeklyOff: stored.shopWeeklyOff ?? '',
    shopMapUrl: stored.shopMapUrl ?? '',
    customPaymentMsg: stored.customPaymentMsg ?? (sameAsGlobalTarget ? (settings.customPaymentMsg ?? '') : ''),
    customSalesMsg: stored.customSalesMsg ?? (sameAsGlobalTarget ? (settings.customSalesMsg ?? '') : ''),
    customCropAdviceMsg: stored.customCropAdviceMsg ?? (sameAsGlobalTarget ? (settings.customCropAdviceMsg ?? '') : ''),
    activeIndustryCode: 'AGRI',
    industryLicenses: resolvedIndustryLicenses || {},
    insecticideLicence: stored.insecticideLicence !== undefined ? stored.insecticideLicence : (sameAsGlobalTarget ? (settings.insecticideLicence ?? '') : ''),
    seedLicence: stored.seedLicence !== undefined ? stored.seedLicence : (sameAsGlobalTarget ? (settings.seedLicence ?? '') : ''),
    fertilizerLicence: stored.fertilizerLicence !== undefined ? stored.fertilizerLicence : (sameAsGlobalTarget ? (settings.fertilizerLicence ?? '') : ''),
    wholesaleFertilizerLicence: stored.wholesaleFertilizerLicence !== undefined ? stored.wholesaleFertilizerLicence : (sameAsGlobalTarget ? (settings.wholesaleFertilizerLicence ?? '') : ''),
    mfmsIdRetail: stored.mfmsIdRetail !== undefined ? stored.mfmsIdRetail : (sameAsGlobalTarget ? (settings.mfmsIdRetail ?? '') : ''),
    mfmsIdWholesale: stored.mfmsIdWholesale !== undefined ? stored.mfmsIdWholesale : (sameAsGlobalTarget ? (settings.mfmsIdWholesale ?? '') : ''),
    universalPdfFooterText: stored.universalPdfFooterText ?? settings.universalPdfFooterText ?? 'Generated by BusySync',
    reportHeaderTitle: stored.reportHeaderTitle ?? (sameAsGlobalTarget ? (settings.reportHeaderTitle ?? '') : ''),
    reportHeaderTagline: stored.reportHeaderTagline ?? (sameAsGlobalTarget ? (settings.reportHeaderTagline ?? '') : ''),
    reportHeaderLayout: stored.reportHeaderLayout ?? settings.reportHeaderLayout ?? 'centered',
    reportHeaderShowLogo: stored.reportHeaderShowLogo ?? settings.reportHeaderShowLogo ?? true,
    reportHeaderShowAddress: stored.reportHeaderShowAddress ?? settings.reportHeaderShowAddress ?? true,
    reportHeaderShowPhone: stored.reportHeaderShowPhone ?? settings.reportHeaderShowPhone ?? true,
    reportHeaderShowGstin: stored.reportHeaderShowGstin ?? settings.reportHeaderShowGstin ?? true,
    reportHeaderShowEmail: stored.reportHeaderShowEmail ?? settings.reportHeaderShowEmail ?? false,
    reportHeaderShowLicences: stored.reportHeaderShowLicences ?? settings.reportHeaderShowLicences ?? true,
    reportHeaderShowInsecticide: stored.reportHeaderShowInsecticide ?? settings.reportHeaderShowInsecticide ?? true,
    reportHeaderShowSeed: stored.reportHeaderShowSeed ?? settings.reportHeaderShowSeed ?? true,
    reportHeaderShowFertilizer: stored.reportHeaderShowFertilizer ?? settings.reportHeaderShowFertilizer ?? true,
    reportHeaderShowWholesaleFert: stored.reportHeaderShowWholesaleFert ?? settings.reportHeaderShowWholesaleFert ?? true,
    reportHeaderShowMfmsRetail: stored.reportHeaderShowMfmsRetail ?? settings.reportHeaderShowMfmsRetail ?? true,
    reportHeaderShowMfmsWholesale: stored.reportHeaderShowMfmsWholesale ?? settings.reportHeaderShowMfmsWholesale ?? true,
    reportHeaderAccentColor: stored.reportHeaderAccentColor ?? settings.reportHeaderAccentColor ?? '#3b82f6',
    reportHeaderCustomNote: stored.reportHeaderCustomNote ?? (sameAsGlobalTarget ? (settings.reportHeaderCustomNote ?? '') : ''),
    reportHeaderCustomFields: companyCustomFields || (sameAsGlobalTarget ? globalCustomFields : []),
    reportHeaderConfig: companyHeaderConfig || globalHeaderConfig || {},
    gstinValidation,
    erpCompanyDefaults: {
      companyId: company?.id || null,
      companyCode: company?.companyCode || '',
      name: company?.name || '',
      gstin: company?.gstin || '',
      address: company?.address || '',
      hasSavedProfile: hasPerCompanyEntry
    },
    lastSavedAt: stored.lastSavedAt || globalMeta.profileSavedAt || null,
    lastSavedBy: stored.lastSavedBy || globalMeta.profileSavedBy || null
  };

  return profile;
}

async function saveShopProfile(prisma, body = {}, opts = {}) {
  const company = await resolveCompanyRecord(prisma, body.companyId || opts.companyId);
  const companyKey = getCompanyProfileKey(company, body.companyId || opts.companyId);

  const allProfiles = readJsonFileSafe(COMPANY_PROFILES_FILE, {});
  const prev = (allProfiles && typeof allProfiles === 'object' && allProfiles[companyKey]) || {};
  const nextEntry = { ...prev };

  for (const key of PROFILE_SCALAR_KEYS) {
    if (body[key] !== undefined) nextEntry[key] = body[key];
  }
  if (body.industryLicenses !== undefined) {
    nextEntry.industryLicenses = safeParseJson(body.industryLicenses, {});
  }
  if (body.reportHeaderCustomFields !== undefined) {
    nextEntry.reportHeaderCustomFields = Array.isArray(body.reportHeaderCustomFields)
      ? body.reportHeaderCustomFields
      : safeParseJson(body.reportHeaderCustomFields, []);
  }
  if (body.reportHeaderConfig !== undefined) {
    nextEntry.reportHeaderConfig = safeParseJson(body.reportHeaderConfig, {});
  }

  // Sync legacy Agri licence strings from normalized AGRI block if present
  const agriList = nextEntry.industryLicenses?.AGRI?.licenses;
  if (Array.isArray(agriList)) {
    for (const l of agriList) {
      if (l.id === 'insecticideLicence') nextEntry.insecticideLicence = l.value || '';
      if (l.id === 'seedLicence') nextEntry.seedLicence = l.value || '';
      if (l.id === 'fertilizerLicence') nextEntry.fertilizerLicence = l.value || '';
      if (l.id === 'wholesaleFertilizerLicence') nextEntry.wholesaleFertilizerLicence = l.value || '';
      if (l.id === 'mfmsIdRetail') nextEntry.mfmsIdRetail = l.value || '';
      if (l.id === 'mfmsIdWholesale') nextEntry.mfmsIdWholesale = l.value || '';
    }
  }

  const nowIso = new Date().toISOString();
  const savedBy = opts.savedBy || 'admin';
  nextEntry.lastSavedAt = nowIso;
  nextEntry.lastSavedBy = savedBy;
  nextEntry.companyId = company?.id || prev.companyId || null;
  nextEntry.companyCode = company?.companyCode || prev.companyCode || companyKey;

  allProfiles[companyKey] = nextEntry;
  writeJsonFileSafe(COMPANY_PROFILES_FILE, allProfiles);

  // Persist industryLicenses on Company row without clobbering extra metadata fields
  if (company?.id && nextEntry.industryLicenses) {
    try {
      const existingRows = await prisma.$queryRawUnsafe('SELECT industryLicenses FROM Company WHERE id = ?', company.id);
      const existingMeta = safeParseJson(existingRows?.[0]?.industryLicenses, {});
      const mergedCompanyMeta = { ...existingMeta, ...nextEntry.industryLicenses, activeIndustry: 'AGRI' };
      await prisma.$executeRawUnsafe(
        'UPDATE Company SET industryLicenses = ?, industryType = ? WHERE id = ?',
        JSON.stringify(mergedCompanyMeta),
        'AGRI',
        company.id
      );
    } catch (compErr) {
      console.warn('[shopProfileStore] Company industryLicenses update notice:', compErr.message);
    }
  }

  // Keep global SyncSettings synchronized only when editing 'default' or the primary target company
  const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
  const shouldSyncGlobal = companyKey === 'default' || Boolean(company && (!syncSettings?.targetCompanyCode || syncSettings.targetCompanyCode === company.companyCode));
  if (shouldSyncGlobal) {
    const updateData = {};
    const dbFields = [
      'shopName', 'shopLogoUrl', 'shopGstin', 'shopAddress', 'shopPhone', 'shopEmail',
      'customPaymentMsg', 'customSalesMsg', 'customCropAdviceMsg',
      'insecticideLicence', 'seedLicence', 'fertilizerLicence', 'wholesaleFertilizerLicence',
      'mfmsIdRetail', 'mfmsIdWholesale', 'universalPdfFooterText',
      'reportHeaderTitle', 'reportHeaderTagline', 'reportHeaderLayout',
      'reportHeaderShowLogo', 'reportHeaderShowAddress', 'reportHeaderShowPhone',
      'reportHeaderShowGstin', 'reportHeaderShowEmail', 'reportHeaderShowLicences',
      'reportHeaderShowInsecticide', 'reportHeaderShowSeed', 'reportHeaderShowFertilizer',
      'reportHeaderShowWholesaleFert', 'reportHeaderShowMfmsRetail', 'reportHeaderShowMfmsWholesale',
      'reportHeaderAccentColor', 'reportHeaderCustomNote'
    ];
    for (const f of dbFields) {
      if (nextEntry[f] !== undefined) updateData[f] = nextEntry[f];
    }
    if (nextEntry.reportHeaderCustomFields !== undefined) {
      updateData.reportHeaderCustomFields = JSON.stringify(nextEntry.reportHeaderCustomFields);
    }
    const configStr = nextEntry.reportHeaderConfig ? JSON.stringify(nextEntry.reportHeaderConfig) : '{}';
    if (body.reportHeaderConfig !== undefined) {
      updateData.reportHeaderConfig = configStr;
      writeJsonFileSafe(REPORT_HEADER_CONFIG_FILE, nextEntry.reportHeaderConfig);
    }
    try {
      await prisma.syncSettings.upsert({
        where: { id: 'default' },
        update: updateData,
        create: { id: 'default', shopName: nextEntry.shopName || '', ...updateData }
      });
    } catch (dbErr) {
      const safeUpdate = { ...updateData };
      delete safeUpdate.reportHeaderConfig;
      await prisma.syncSettings.update({ where: { id: 'default' }, data: safeUpdate }).catch(() => null);
    }
    if (body.reportHeaderConfig !== undefined) {
      await prisma.$executeRawUnsafe(`UPDATE "SyncSettings" SET "reportHeaderConfig" = ? WHERE "id" = 'default'`, configStr).catch(() => {});
    }
  }

  const companyMeta = readJsonFileSafe(COMPANY_SETTINGS_DEFAULTS_FILE, {});
  companyMeta.__meta = { ...(companyMeta.__meta || {}), profileSavedAt: nowIso, profileSavedBy: savedBy };
  writeJsonFileSafe(COMPANY_SETTINGS_DEFAULTS_FILE, companyMeta);

  return getResolvedShopProfile(prisma, { company, companyId: companyKey });
}

module.exports = {
  GST_STATE_CODES,
  validateGstinFormat,
  resolveCompanyRecord,
  getCompanyProfileKey,
  extractActiveLicences,
  getResolvedShopProfile,
  saveShopProfile
};

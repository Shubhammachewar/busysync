/**
 * Agriculture & Agro-Inputs Industry Vertical Module
 * Domain: Seeds, Pesticides, Fertilizers, mFMS, Sathi Traceability, Crop Stage Advisory
 */

import CropSchedulerComponent from './components/CropScheduler';
import SathiTraceabilityComponent from './components/SathiTraceability';

export { CropSchedulerComponent, SathiTraceabilityComponent };

export const agriProfile = {
  code: 'AGRI',
  label: 'Agriculture & Agro-Inputs',
  shortLabel: 'Agri Inputs',
  icon: '🌾',
  themeColor: '#10b981',
  bgTint: 'rgba(16, 185, 129, 0.12)',
  borderColor: 'rgba(16, 185, 129, 0.45)',
  tagline: 'Crop Scheduler, Sathi Seed Integration, Agriculture Statutory Registers',
  signatureFeatures: [
    { name: 'Crop Scheduler', desc: 'Crop cycle stage advisory & weather-triggered spray scheduler', icon: '🌱' },
    { name: 'Sathi Integration', desc: 'Government seed traceability & portal integration', icon: '🏛️' },
    { name: 'mFMS PoS Sync', desc: 'Direct retail & wholesale fertilizer subsidy ID integration', icon: '🚜' },
    { name: 'Form O & A2 Audit', desc: 'Fertilizer & Insecticide official quality inspection registers', icon: '📑' }
  ],
  terminology: {
    customer: 'Farmer / Grower',
    customerPlural: 'Farmers',
    item: 'Agro Product / Chemical',
    cycle: 'Season (Kharif / Rabi)'
  },
  defaultLicenses: [
    { id: 'insecticideLicence', label: 'Insecticide Licence No.', shortLabel: 'INS LIC', placeholder: 'Enter Insecticide Licence No.', show: true },
    { id: 'seedLicence', label: 'Seed Licence No.', shortLabel: 'SEED LIC', placeholder: 'Enter Seed Licence No.', show: true },
    { id: 'fertilizerLicence', label: 'Fertilizer Licence No.', shortLabel: 'FERT LIC', placeholder: 'Enter Fertilizer Licence No.', show: true },
    { id: 'wholesaleFertilizerLicence', label: 'Wholesale Fertilizer Licence No.', shortLabel: 'WS FERT LIC', placeholder: 'Enter Wholesale Licence No.', show: true },
    { id: 'mfmsIdRetail', label: 'mFMS ID Retail', shortLabel: 'mFMS RETAIL', placeholder: 'Enter mFMS Retail ID', show: true },
    { id: 'mfmsIdWholesale', label: 'mFMS ID Wholesale', shortLabel: 'mFMS WS', placeholder: 'Enter mFMS Wholesale ID', show: true }
  ]
};

export const agriModules = [
  { id: 'crop-scheduler', name: 'Crop Scheduler & Spray Advisory', icon: '🌱', badge: 'Weather & Stage', desc: 'Crop stage-wise spray schedule, insect pest warnings, and farmer advisory WhatsApp dispatch.' },
  { id: 'sathi-traceability', name: 'Sathi Seed Portal Sync', icon: '🏛️', badge: 'Govt Traceability', desc: 'QR code verification, central seed traceability lot matching, and breeder tagging.' },
  { id: 'mfms-pos-sync', name: 'mFMS Fertilizer PoS Ledger', icon: '🚜', badge: 'DBT Subsidy', desc: 'Subsidy sales reconciliation, PoS machine batch tracking, and retail quota management.' },
  { id: 'statutory-registers', name: 'Government Statutory Audit', icon: '📋', badge: 'Form O & A2', desc: 'Official Maharashtra Agriculture Dept stock registers, purchase/sale audit tables, and A4 printouts.' }
];

export default {
  profile: agriProfile,
  modules: agriModules,
  CropScheduler: CropSchedulerComponent,
  SathiTraceability: SathiTraceabilityComponent
};

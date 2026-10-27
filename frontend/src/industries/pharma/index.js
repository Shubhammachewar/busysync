/**
 * Pharmacy & Healthcare Industry Vertical Module
 * Domain: Drug Form 20/21 & 20B/21B, Schedule H1 Narcotics Registry, Batch Expiry Alerts
 */

import BatchExpiryTrackerComponent from './components/BatchExpiryTracker';
import ScheduleH1RegisterComponent from './components/ScheduleH1Register';

export { BatchExpiryTrackerComponent, ScheduleH1RegisterComponent };

export const pharmaProfile = {
  code: 'PHARMA',
  label: 'Pharmacy & Healthcare',
  shortLabel: 'Pharmacy / Chemist',
  icon: '💊',
  themeColor: '#06b6d4',
  bgTint: 'rgba(6, 182, 212, 0.12)',
  borderColor: 'rgba(6, 182, 212, 0.45)',
  tagline: 'Drug Form 20/21, Batch Expiry, Doctor Prescription, Schedule H1 Audit',
  signatureFeatures: [
    { name: 'Drug Licence Form 20/21', desc: 'Statutory retail & wholesale drug dispensing records', icon: '🩺' },
    { name: 'Batch Expiry & Schedule H1', desc: 'Habit-forming narcotics registry and mandatory batch expiry alert', icon: '⏰' },
    { name: 'Doctor Prescription Link', desc: 'Prescribing doctor registration number & patient dosage logs', icon: '📋' },
    { name: 'Near-Expiry Stock Return', desc: 'Breakage / expiry credit note generator for pharmaceutical distributors', icon: '🔄' }
  ],
  terminology: {
    customer: 'Patient / Customer',
    customerPlural: 'Patients',
    item: 'Medicine / Formulation',
    cycle: 'Batch Expiry'
  },
  defaultLicenses: [
    { id: 'drugLicenceRetail', label: 'Retail Drug Licence (Form 20/21)', shortLabel: 'DRUG LIC (RET)', placeholder: 'e.g. 20-MH-1422 / 21-MH-1423', defaultValue: '20-MH-1422 / 21-MH-1423', show: true },
    { id: 'drugLicenceWholesale', label: 'Wholesale Drug Licence (Form 20B/21B)', shortLabel: 'DRUG LIC (WS)', placeholder: 'e.g. 20B-MH-WS-9912', defaultValue: '20B-MH-WS-9912', show: true },
    { id: 'fssaiLicence', label: 'FSSAI Food & Supplement Licence No.', shortLabel: 'FSSAI LIC', placeholder: 'e.g. 11522020000456', defaultValue: '11522020000456', show: true },
    { id: 'pharmacistRegNo', label: 'Registered Pharmacist Council No.', shortLabel: 'PHARMACIST REG', placeholder: 'e.g. MSPC-94022', defaultValue: 'MSPC-94022', show: true },
    { id: 'ndpsLicence', label: 'NDPS / Narcotics Quota Permit No.', shortLabel: 'NDPS PERMIT', placeholder: 'e.g. NDPS-MH-2024-09', defaultValue: 'NDPS-MH-2024-09', show: true }
  ]
};

export const pharmaModules = [
  { id: 'drug-licence-form', name: 'Form 20/21 Drug Register', icon: '🩺', badge: 'Mandatory F20/21', desc: 'Chemist retail & wholesale statutory dispensation records, batch and manufacturer registers.' },
  { id: 'schedule-h1', name: 'Schedule H1 Narcotics Register', icon: '⏰', badge: 'Habit-Forming', desc: 'Audit compliance ledger for Schedule H and H1 controlled substances, doctor registration tracking.' },
  { id: 'batch-expiry-tracker', name: 'Near-Expiry Liquidation Alerts', icon: '💊', badge: 'Zero Dump', desc: 'Proactive 30/60/90-day medicine batch expiry alerts and distributor return voucher generator.' },
  { id: 'doctor-prescriptions', name: 'Prescription Registry', icon: '📋', badge: 'Rx Audit', desc: 'Patient-linked doctor prescription archival, dosage instructions, and refill reminder scheduler.' }
];

export default {
  profile: pharmaProfile,
  modules: pharmaModules,
  BatchExpiryTracker: BatchExpiryTrackerComponent,
  ScheduleH1Register: ScheduleH1RegisterComponent
};

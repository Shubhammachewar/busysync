/**
 * Hardware & Sanitaryware Industry Vertical Module
 * Domain: Multi-Unit (MT/Kg/SqFt/Length), Contractor/Influencer Cuts, Construction Site Ledgers, Challan-to-Bill
 */

import UnitConverterComponent from './components/UnitConverter';
import ContractorCutComponent from './components/ContractorCut';

export { UnitConverterComponent, ContractorCutComponent };

export const hardwareProfile = {
  code: 'HARDWARE',
  label: 'Hardware & Sanitaryware',
  shortLabel: 'Hardware & Sanitary',
  icon: '🔩',
  themeColor: '#ec4899',
  bgTint: 'rgba(236, 72, 153, 0.12)',
  borderColor: 'rgba(236, 72, 153, 0.45)',
  tagline: 'Multi-Unit (MT/Kg/SqFt/Length), Contractor Cut, Site Ledger, Challan to Bill',
  signatureFeatures: [
    { name: 'Multi-Unit Conversions', desc: 'Interchangeable MT, Kg, Length (Feet/Mtr), and Sq.Ft', icon: '📏' },
    { name: 'Contractor Commission Cut', desc: 'Plumber, electrician, and carpenter influencer payout ledger', icon: '👷' },
    { name: 'Site Consumption Ledger', desc: 'Project & plot-wise material delivery consumption report', icon: '🏗️' },
    { name: 'Challan to Monthly Bill', desc: 'Aggregate multiple truck delivery challans into 1 Tax Invoice', icon: '📑' }
  ],
  terminology: {
    customer: 'Contractor / Builder',
    customerPlural: 'Contractors',
    item: 'Hardware / Fitting',
    cycle: 'Site Project'
  },
  defaultLicenses: [
    { id: 'tradeLicence', label: 'Municipal Trade Licence No.', shortLabel: 'TRADE LIC', placeholder: 'e.g. TRD/NGP/2023/5512', defaultValue: 'TRD/NGP/2023/5512', show: true },
    { id: 'msmeUdyamNo', label: 'MSME / Udyam Registration No.', shortLabel: 'UDYAM REG', placeholder: 'e.g. UDYAM-MH-12-0045812', defaultValue: 'UDYAM-MH-12-0045812', show: true },
    { id: 'shopEstLicence', label: 'Shop & Establishment (Gumasta) No.', shortLabel: 'GUMASTA', placeholder: 'e.g. GUM-2022-99014', defaultValue: 'GUM-2022-99014', show: true },
    { id: 'weighbridgeLicence', label: 'Weights & Measures Stamping Verification', shortLabel: 'W&M STAMP', placeholder: 'e.g. W&M/MH/2024/319', defaultValue: 'W&M/MH/2024/319', show: true },
    { id: 'labourLicence', label: 'Contract Labour Registration No.', shortLabel: 'LABOUR REG', placeholder: 'e.g. CLR/MH/1109', defaultValue: 'CLR/MH/1109', show: true },
    { id: 'pollutionNoc', label: 'Pollution Control Board (SPCB) NOC', shortLabel: 'POLLUTION NOC', placeholder: 'e.g. MPCB-NOC-4489', defaultValue: 'MPCB-NOC-4489', show: true }
  ]
};

export const hardwareModules = [
  { id: 'multi-unit', name: 'Multi-Unit Conversions', icon: '📏', badge: 'MT / Kg / SqFt', desc: 'Seamless unit conversions between Metric Tonnes, Kilograms, Running Feet, and Sq.Ft.' },
  { id: 'contractor-cut', name: 'Contractor Commission Cut', icon: '👷', badge: 'Influencer Payout', desc: 'Plumber, carpenter, mason commission ledger, project tagging, and payout releases.' },
  { id: 'site-ledger', name: 'Site / Project Consumption', icon: '🏗️', badge: 'Plot & Site', desc: 'Construction site-wise material delivery tracking, running bill consumption analysis.' },
  { id: 'challan-to-bill', name: 'Challan to Monthly Bill', icon: '📑', badge: 'Challan Aggregator', desc: 'Merge multiple gate delivery challans into a consolidated monthly GST Tax Invoice.' }
];

export const calculateSheetWeight = ({ lengthFt = 0, widthFt = 0, thicknessMm = 0, density = 7.85 }) => {
  const lengthMtr = lengthFt * 0.3048;
  const widthMtr = widthFt * 0.3048;
  const thicknessMtr = thicknessMm / 1000;
  const volumeM3 = lengthMtr * widthMtr * thicknessMtr;
  const weightKg = volumeM3 * (density * 1000);
  const sqFt = lengthFt * widthFt;
  return {
    sqFt: Number(sqFt.toFixed(2)),
    weightKg: Number(weightKg.toFixed(2)),
    weightMT: Number((weightKg / 1000).toFixed(4))
  };
};

export default {
  profile: hardwareProfile,
  modules: hardwareModules,
  calculateSheetWeight,
  UnitConverter: UnitConverterComponent,
  ContractorCut: ContractorCutComponent
};

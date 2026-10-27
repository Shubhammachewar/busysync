/**
 * Jewellery & Bullion Industry Vertical Module
 * Domain: BIS 6-Digit HUID Hallmark, Daily Gold/Silver Bhav, Gross/Net Weight, Girvi / Gold Loans
 */

import GoldBhavTickerComponent from './components/GoldBhavTicker';
import GirviLedgerComponent from './components/GirviLedger';

export { GoldBhavTickerComponent, GirviLedgerComponent };

export const jewelleryProfile = {
  code: 'JEWELLERY',
  label: 'Jewellery & Bullion',
  shortLabel: 'Jewellery & Gold',
  icon: '✨',
  themeColor: '#f59e0b',
  bgTint: 'rgba(245, 158, 11, 0.12)',
  borderColor: 'rgba(245, 158, 11, 0.45)',
  tagline: 'Gross/Net Wt, HUID Hallmark, Daily Gold Rate, Old Gold Exchange, Girvi',
  signatureFeatures: [
    { name: 'Dual Weight (Gross/Net Wt)', desc: 'Gross Wt, Stone deduction, and Fine 24K equivalent weight', icon: '⚖️' },
    { name: 'BIS 6-Digit HUID Hallmark', desc: 'Mandatory Hallmark Unique ID tracking on invoice lines', icon: '🛡️' },
    { name: 'Daily Gold & Silver Bhav', desc: 'Live metal rate header ticker & 1-click re-calculation', icon: '🥇' },
    { name: 'Old Gold Scrap Exchange', desc: 'Purana Sona melting deduction & customer trade-in credit', icon: '🔄' },
    { name: 'Girvi / Gold Mortgage Loan', desc: 'Pawn broker interest calculator & pledge release receipts', icon: '🪙' }
  ],
  terminology: {
    customer: 'Client / Patron',
    customerPlural: 'Clients',
    item: 'Ornament / Bullion',
    cycle: 'Daily Rate (Bhav)'
  },
  defaultLicenses: [
    { id: 'bisHallmarkLicence', label: 'BIS Hallmark Registration No.', shortLabel: 'BIS HALLMARK', placeholder: 'e.g. HM/C-9201844', defaultValue: 'HM/C-9201844', show: true },
    { id: 'huidCenterCode', label: 'HUID Assaying Centre Code', shortLabel: 'HUID AHC', placeholder: 'e.g. AHC-MH-0291', defaultValue: 'AHC-MH-0291', show: true },
    { id: 'moneyLendingLicence', label: 'Money Lending / Girvi Licence No.', shortLabel: 'GIRVI LIC', placeholder: 'e.g. MLL/GON/2022/410', defaultValue: 'MLL/GON/2022/410', show: true },
    { id: 'gJEPCReg', label: 'GJEPC Gold Import / Trade Reg.', shortLabel: 'GJEPC REG', placeholder: 'e.g. GJEPC-REG-10492', defaultValue: 'GJEPC-REG-10492', show: true },
    { id: 'goldPawnNoc', label: 'Police Verification / Bullion Dealer NOC', shortLabel: 'BULLION NOC', placeholder: 'e.g. BD-NOC-2023-88', defaultValue: 'BD-NOC-2023-88', show: true },
    { id: 'gumastaNo', label: 'Shop & Establishment (Gumasta) No.', shortLabel: 'GUMASTA', placeholder: 'e.g. GUM-MH-44021', defaultValue: 'GUM-MH-44021', show: true }
  ]
};

export const jewelleryModules = [
  { id: 'gold-rate', name: 'Daily Gold & Silver Bhav', icon: '🥇', badge: 'Live Bhav', desc: 'Real-time 24K, 22K, 18K metal rate ticker and automated billing re-calculation.' },
  { id: 'gross-net-weight', name: 'Dual Weight (Gross/Net Wt)', icon: '⚖️', badge: 'Stone Dec.', desc: 'High-precision milligram tare weighing, stone/bead deductions, and Fine 24K conversion.' },
  { id: 'huid-hallmark', name: 'BIS 6-Digit HUID Hallmark', icon: '🛡️', badge: 'BIS HUID', desc: 'Mandatory Hallmark Unique ID inventory registry, invoice line print compliance.' },
  { id: 'old-gold-exchange', name: 'Old Gold Scrap Exchange', icon: '🔄', badge: 'Purana Sona', desc: 'Customer trade-in exchange, purity melt test deductions, and exchange credit vouchers.' },
  { id: 'girvi-loan', name: 'Girvi / Gold Mortgage Loan', icon: '🪙', badge: 'Girvi Ledger', desc: 'Pawn broker pledge registry, monthly interest accrued calculator, release vouchers.' }
];

export const calculateJewelleryPrice = ({ grossWt = 0, stoneWt = 0, ratePerGram = 0, makingPct = 0, gstPct = 3 }) => {
  const netWt = Math.max(0, grossWt - stoneWt);
  const metalValue = netWt * ratePerGram;
  const makingCharges = metalValue * (makingPct / 100);
  const taxableAmount = metalValue + makingCharges;
  const gstAmount = taxableAmount * (gstPct / 100);
  return {
    netWt: Number(netWt.toFixed(3)),
    metalValue: Math.round(metalValue),
    makingCharges: Math.round(makingCharges),
    taxableAmount: Math.round(taxableAmount),
    gstAmount: Math.round(gstAmount),
    grandTotal: Math.round(taxableAmount + gstAmount)
  };
};

export default {
  profile: jewelleryProfile,
  modules: jewelleryModules,
  calculateJewelleryPrice,
  GoldBhavTicker: GoldBhavTickerComponent,
  GirviLedger: GirviLedgerComponent
};

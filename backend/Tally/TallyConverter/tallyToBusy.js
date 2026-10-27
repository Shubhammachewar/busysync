'use strict';

const fs = require('fs');
const path = require('path');
const TallyParser = require('../tallyParser');

/**
 * Standard group mapper: Maps Tally groups back to Busy standard groups
 */
function mapTallyGroupToBusy(tallyGroup = '') {
  const g = String(tallyGroup).toLowerCase().trim();
  if (g.includes('cash-in-hand') || g.includes('cash')) return 'Cash-in-hand';
  if (g.includes('bank account') || g.includes('bank occ') || g.includes('bank od')) return 'Bank Accounts';
  if (g.includes('sundry debtor')) return 'Sundry Debtors';
  if (g.includes('sundry creditor')) return 'Sundry Creditors';
  if (g.includes('direct exp')) return 'Direct Expenses';
  if (g.includes('indirect exp')) return 'Expenses (Indirect/Admn.)';
  if (g.includes('direct inc')) return 'Direct Incomes';
  if (g.includes('indirect inc')) return 'Indirect Incomes';
  if (g.includes('purchase')) return 'Purchase Accounts';
  if (g.includes('sale')) return 'Sales Accounts';
  if (g.includes('duties') || g.includes('tax')) return 'Duties & Taxes';
  if (g.includes('capital')) return 'Capital Account';
  if (g.includes('fixed asset')) return 'Fixed Assets';
  if (g.includes('current asset')) return 'Current Assets';
  if (g.includes('current liab')) return 'Current Liabilities';
  return tallyGroup || 'General Ledger';
}

/**
 * Core Tally to Busy Converter Engine
 */
class TallyToBusyConverter {
  constructor(options = {}) {
    this.options = options;
  }

  /**
   * Convert raw Tally XML string into normalized Busy format
   * @param {string} xmlString - Tally XML payload (Masters or Vouchers or Combined)
   * @returns {object} { busyData, stats }
   */
  convert(xmlString) {
    if (!xmlString || typeof xmlString !== 'string') {
      throw new Error('Valid Tally XML string is required for conversion');
    }

    const ledgers = TallyParser.parseLedgers(xmlString) || [];
    const stockItems = TallyParser.parseStockItems(xmlString) || [];
    const vouchers = TallyParser.parseVouchers(xmlString) || [];
    const companies = TallyParser.parseCompanies(xmlString) || [];

    const companyName = companies.length > 0 ? companies[0].name : 'Tally Imported Company';
    const companyCode = `TALLY_${Date.now().toString().slice(-6)}`;

    // Convert Ledgers to Busy Accounts
    const busyAccounts = ledgers.map((l, idx) => ({
      masterCode: l.masterCode || `ACC_${idx + 1}`,
      name: l.name,
      parentGrp: mapTallyGroupToBusy(l.parentGrp),
      address: l.address || '',
      state: l.state || 'Maharashtra',
      pincode: l.pincode || '',
      phone: l.phone || '',
      mobileNo: l.mobileNo || null,
      email: l.email || '',
      gstNo: l.gstNo || '',
      panNo: l.panNo || '',
      openingBal: l.openingBal || 0,
      closingBal: l.closingBal || 0,
      creditLimit: l.creditLimit || 0,
      creditDays: l.creditDays || 30,
      isCustomer: (l.parentGrp || '').toLowerCase().includes('debtor'),
      isVendor: (l.parentGrp || '').toLowerCase().includes('creditor'),
      isBankCash: (l.parentGrp || '').toLowerCase().includes('cash') || (l.parentGrp || '').toLowerCase().includes('bank')
    }));

    // Convert Stock Items to Busy Items
    const busyItems = stockItems.map((itm, idx) => ({
      itemCode: itm.itemCode || `ITM_${idx + 1}`,
      name: itm.name,
      parentGrp: itm.parentGrp || 'General',
      unit: itm.unit || 'PCS',
      hsnCode: itm.hsnCode || '',
      openingStock: itm.openingStock || 0,
      closingStock: itm.closingStock || 0,
      standardCost: itm.standardCost || 0,
      standardPrice: itm.standardPrice || 0,
      batches: itm.batches || []
    }));

    // Convert Tally Vouchers to Busy Vouchers
    const busyVouchers = vouchers.map((vch, idx) => {
      // Map Tally voucher type to Busy type
      let busyType = 'JOURNAL';
      const t = (vch.type || '').toUpperCase();
      if (t.includes('SALES')) busyType = 'SALES';
      else if (t.includes('PURCHASE')) busyType = 'PURCHASE';
      else if (t.includes('RECEIPT')) busyType = 'RECEIPT';
      else if (t.includes('PAYMENT')) busyType = 'PAYMENT';
      else if (t.includes('CONTRA')) busyType = 'CONTRA';
      else if (t.includes('CREDIT NOTE')) busyType = 'CREDIT_NOTE';
      else if (t.includes('DEBIT NOTE')) busyType = 'DEBIT_NOTE';

      // Accounting entries
      const accountingEntries = (vch.lines || []).map(line => ({
        type: line.amount < 0 ? 'Dr' : 'Cr',
        accountName: line.ledgerName,
        amount: Math.abs(line.amount || 0),
        debitAmount: line.amount < 0 ? Math.abs(line.amount) : 0,
        creditAmount: line.amount >= 0 ? Math.abs(line.amount) : 0
      }));

      return {
        id: idx + 1,
        vchCode: vch.vchCode || `VCH_${idx + 1}`,
        type: busyType,
        vchNo: vch.vchNo || `VCH_${idx + 1}`,
        date: vch.date ? new Date(vch.date).toISOString() : new Date().toISOString(),
        partyName: vch.partyName || (vch.lines && vch.lines.length > 0 ? vch.lines[0].ledgerName : 'Cash'),
        totalAmt: vch.totalAmt || 0,
        shortNarration: vch.reference || '',
        longNarration: vch.narration || '',
        accountingEntries: JSON.stringify(accountingEntries),
        items: vch.items || []
      };
    });

    const busyData = {
      companyCode,
      companyName,
      source: 'TALLY_PRIME_CONVERSION',
      convertedAt: new Date().toISOString(),
      accountsCount: busyAccounts.length,
      itemsCount: busyItems.length,
      vouchersCount: busyVouchers.length,
      accounts: busyAccounts,
      items: busyItems,
      vouchers: busyVouchers
    };

    const stats = {
      companyName,
      companyCode,
      accountsConverted: busyAccounts.length,
      itemsConverted: busyItems.length,
      vouchersConverted: busyVouchers.length,
      voucherTypes: busyVouchers.reduce((acc, v) => {
        acc[v.type] = (acc[v.type] || 0) + 1;
        return acc;
      }, {})
    };

    return {
      busyData,
      stats
    };
  }
}

module.exports = {
  TallyToBusyConverter,
  mapTallyGroupToBusy
};

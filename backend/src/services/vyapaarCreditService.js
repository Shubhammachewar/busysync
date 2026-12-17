'use strict';

const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const XLSX = require('xlsx');

const DATA_DIR = path.join(__dirname, '../../data');
const SHIELDS_FILE = path.join(DATA_DIR, 'credit_shields.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch {}
  }
}

function readShields() {
  try {
    ensureDataDir();
    if (!fs.existsSync(SHIELDS_FILE)) return {};
    return JSON.parse(fs.readFileSync(SHIELDS_FILE, 'utf8'));
  } catch (err) {
    console.warn('[VyapaarCredit] Warning reading shields file:', err.message);
    return {};
  }
}

function writeShields(data) {
  try {
    ensureDataDir();
    fs.writeFileSync(SHIELDS_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('[VyapaarCredit] Error saving shields file:', err.message);
  }
}

// In-memory cache per company for fast responsive responses
const creditCache = new Map();
const CACHE_TTL_MS = 15000; // 15s cache

function clearVyapaarCreditCache() {
  creditCache.clear();
}

class VyapaarCreditService {
  constructor() {
    this.clearCache = clearVyapaarCreditCache;
  }

  /**
   * Helper: Extract town name from customer address or name
   */
  _extractTown(name, address) {
    if (name && name.includes(',')) {
      const parts = name.split(',');
      const candidate = parts[parts.length - 1].replace(/\[.*?\]|\(.*?\)/g, '').trim();
      if (candidate && candidate.length > 2 && !candidate.toLowerCase().includes('ltd') && !candidate.toLowerCase().includes('pvt')) {
        return candidate.toUpperCase();
      }
    }
    if (address) {
      const parts = address.split(',').map(s => s.trim()).filter(Boolean);
      if (parts.length > 0) {
        const last = parts[parts.length - 1].replace(/\[.*?\]|\(.*?\)/g, '').trim();
        if (last && last.length > 2 && isNaN(last)) {
          return last.toUpperCase();
        }
      }
    }
    return 'LOCAL';
  }

  /**
   * Compute the 4-component Vyapaar Credit Score (0 - 900)
   * 
   * 1. Punctuality & Aging Factor (0-350 pts)
   * 2. Payment Clearing & Recovery Ratio (0-250 pts)
   * 3. Relationship Longevity & Order Frequency (0-150 pts)
   * 4. Debt-to-Sales Financial Safety Cushion (0-150 pts)
   */
  _calculateScore({ balance, overdueDays, creditDays = 30, totalSales, totalReceipts, vintageMonths, billsCount, grossProfit }) {
    // 1. Punctuality & Aging Factor (Max 350 pts)
    let punctualityScore = 350;
    if (balance <= 0) {
      punctualityScore = 350; // Zero dues / Advance customer
    } else {
      const effectiveOverdue = Math.max(0, overdueDays);
      if (effectiveOverdue <= 30) {
        punctualityScore = 350;
      } else if (effectiveOverdue <= 60) {
        punctualityScore = Math.max(290, 350 - (effectiveOverdue - 30) * 2);
      } else if (effectiveOverdue <= 90) {
        punctualityScore = Math.max(235, 290 - (effectiveOverdue - 60) * 1.8);
      } else if (effectiveOverdue <= 180) {
        punctualityScore = Math.max(160, 235 - (effectiveOverdue - 90) * 0.83);
      } else if (effectiveOverdue <= 365) {
        punctualityScore = Math.max(90, 160 - (effectiveOverdue - 180) * 0.38);
      } else {
        punctualityScore = 50; // >1 year chronic pending
      }
    }

    // 2. Payment Clearing / Recovery Ratio (Max 250 pts)
    let consistencyScore = 250;
    const safeSales = Math.max(1, totalSales);
    const clearingRatio = balance <= 0 ? 1.0 : Math.min(1.0, Math.max(0, totalReceipts / safeSales));

    if (balance <= 0) {
      consistencyScore = 250; // 100% paid or advance customer
    } else if (clearingRatio >= 0.90) {
      consistencyScore = 240;
    } else if (clearingRatio >= 0.75) {
      consistencyScore = 205;
    } else if (clearingRatio >= 0.50) {
      consistencyScore = 160;
    } else if (clearingRatio >= 0.30) {
      consistencyScore = 115;
    } else if (clearingRatio >= 0.10) {
      consistencyScore = 70;
    } else {
      consistencyScore = 35;
    }

    // 3. Vintage & Order Frequency (Max 150 pts)
    let vintageScore = 50;
    if (vintageMonths >= 24) {
      vintageScore = 115;
    } else if (vintageMonths >= 12) {
      vintageScore = 90;
    } else if (vintageMonths >= 6) {
      vintageScore = 70;
    } else {
      vintageScore = 45;
    }

    // Frequency bonus
    if (billsCount >= 20) vintageScore += 35;
    else if (billsCount >= 10) vintageScore += 20;
    else if (billsCount >= 5) vintageScore += 10;
    vintageScore = Math.min(150, vintageScore);

    // 4. Debt-to-Sales Financial Safety Cushion (Max 150 pts)
    let debtSafetyScore = 150;
    if (balance <= 0) {
      debtSafetyScore = 150;
    } else {
      const debtToSales = balance / Math.max(1, totalSales);
      if (debtToSales <= 0.20) {
        debtSafetyScore = 145;
      } else if (debtToSales <= 0.40) {
        debtSafetyScore = 115;
      } else if (debtToSales <= 0.70) {
        debtSafetyScore = 80;
      } else if (debtToSales <= 1.00) {
        debtSafetyScore = 50;
      } else {
        debtSafetyScore = 20; // Debt exceeds total annual turnover
      }
    }

    const totalScore = Math.min(900, Math.max(100, Math.round(
      punctualityScore + consistencyScore + vintageScore + debtSafetyScore
    )));

    // Categorize into standard tiers
    let tier = 'STANDARD';
    if (totalScore >= 750) tier = 'PRIME';
    else if (totalScore >= 600) tier = 'STANDARD';
    else if (totalScore >= 450) tier = 'CAUTION';
    else tier = 'LOCKOUT';

    return {
      totalScore,
      tier,
      components: {
        punctualityScore: Math.round(punctualityScore),
        consistencyScore: Math.round(consistencyScore),
        vintageScore: Math.round(vintageScore),
        profitMarginScore: Math.round(debtSafetyScore)
      }
    };
  }

  /**
   * Internal builder: evaluates all debtor accounts and builds comprehensive metrics
   */
  async _buildCreditDataset(companyId) {
    const resolved = await resolveCompanyAndFy(prisma, { companyId });
    const targetCompanyId = resolved.companyId;
    const cacheKey = targetCompanyId || 'all';

    if (creditCache.has(cacheKey)) {
      const cached = creditCache.get(cacheKey);
      if (Date.now() - cached.time < CACHE_TTL_MS) {
        return cached.data;
      }
    }

    // 1. Fetch Outstanding Balances & Aging Brackets
    const outstandingBalances = await calculateOutstandingBalances(prisma, targetCompanyId);

    // 2. Fetch Accounts Master for assigned credit limits and custom credit days
    const accountFilter = targetCompanyId ? { companyId: targetCompanyId } : {};
    const accounts = await prisma.account.findMany({
      where: accountFilter,
      select: {
        masterCode: true,
        name: true,
        mobileNo: true,
        address: true,
        creditLimit: true,
        creditDays: true,
        parentGrp: true
      }
    });

    const accountMap = new Map();
    accounts.forEach(a => {
      if (a.masterCode) accountMap.set(String(a.masterCode).trim(), a);
      if (a.name) accountMap.set(a.name.trim().toUpperCase(), a);
    });

    // 3. Fetch all relevant sales and receipts vouchers for this company
    let vchFilter = {};
    if (resolved.companyFyIds && resolved.companyFyIds.length > 0) {
      vchFilter.financialYearId = { in: resolved.companyFyIds };
    } else if (targetCompanyId) {
      vchFilter.financialYear = { companyId: targetCompanyId };
    }

    const relevantVouchers = await prisma.voucher.findMany({
      where: {
        ...vchFilter,
        type: { in: ['SALES', 'POS_SETTLEMENT', 'RECEIPT', 'SALES_RETURN', 'CREDIT_NOTE'] }
      },
      select: {
        type: true,
        accountCode: true,
        accountCode2: true,
        partyName: true,
        totalAmt: true,
        date: true
      }
    });

    const partyVchStats = new Map();
    function recordStat(key, isSale, isReceipt, isReturn, amt, date) {
      if (!key) return;
      const k = String(key).trim().toUpperCase();
      if (!partyVchStats.has(k)) {
        partyVchStats.set(k, { totalSales: 0, totalReceipts: 0, billsCount: 0, firstDate: null, lastDate: null });
      }
      const st = partyVchStats.get(k);
      if (isSale) {
        st.totalSales += amt;
        st.billsCount++;
        if (!st.firstDate || date < st.firstDate) st.firstDate = date;
        if (!st.lastDate || date > st.lastDate) st.lastDate = date;
      } else if (isReceipt) {
        st.totalReceipts += amt;
      } else if (isReturn) {
        st.totalSales = Math.max(0, st.totalSales - amt);
      }
    }

    for (const v of relevantVouchers) {
      const isSale = v.type === 'SALES' || v.type === 'POS_SETTLEMENT';
      const isReceipt = v.type === 'RECEIPT';
      const isReturn = v.type === 'SALES_RETURN' || v.type === 'CREDIT_NOTE';
      const amt = v.totalAmt || 0;
      const d = v.date ? new Date(v.date) : new Date();

      if (isSale || isReturn) {
        if (v.accountCode) recordStat(v.accountCode, isSale, false, isReturn, amt, d);
        if (v.accountCode2) recordStat(v.accountCode2, isSale, false, isReturn, amt, d);
        if (v.partyName) recordStat(v.partyName, isSale, false, isReturn, amt, d);
      } else if (isReceipt) {
        if (v.accountCode2) recordStat(v.accountCode2, false, true, false, amt, d);
        if (v.partyName) recordStat(v.partyName, false, true, false, amt, d);
      }
    }

    // 4. Read persistent overrides
    const shieldsData = readShields();

    // 5. Merge & Calculate Party Profiles (Customers/Debtors only)
    const partyList = [];
    const now = new Date();

    for (const [key, p] of Object.entries(outstandingBalances)) {
      if (!p || typeof p !== 'object') continue;

      const codeKey = String(p.accountCode || '').trim();
      const partyKeyUpper = String(p.name || '').trim().toUpperCase();

      const accMeta = accountMap.get(codeKey) || accountMap.get(partyKeyUpper) || {};
      const grp = (accMeta.parentGrp || p.parentGrp || '').toLowerCase();

      // STRICT CUSTOMER / DEBTOR FILTER:
      // Exclude Banks, Cash, Taxes, Expenses, and pure Creditors/Suppliers who don't buy products
      const isSupplier = grp.includes('creditor') || grp.includes('supplier') || grp.includes('company') || grp.includes('vendor');
      const isCustomer = grp.includes('farmer') || grp.includes('retailer') || grp.includes('debtor') || grp.includes('customer') || grp.includes('trade receivables') || grp.includes('party');

      const vchStat = partyVchStats.get(codeKey) || partyVchStats.get(partyKeyUpper) || {
        totalSales: 0,
        totalReceipts: 0,
        billsCount: 0,
        firstDate: null,
        lastDate: null
      };

      // If classified as pure supplier and has zero sales history, skip from customer credit score
      if (isSupplier && !isCustomer && vchStat.totalSales <= 0) {
        continue;
      }

      const balance = Math.round((p.balance || 0) * 100) / 100;
      // Skip inactive zero-balance entries that have no sales history
      if (balance <= 0 && vchStat.totalSales <= 0 && (!p.vchs || p.vchs.length === 0)) {
        continue;
      }

      const totalSales = vchStat.totalSales > 0 ? vchStat.totalSales : (balance > 0 ? balance : 0);
      const totalReceipts = vchStat.totalReceipts;
      const billsCount = vchStat.billsCount || (p.vchs ? p.vchs.length : 1);

      // Compute Vintage
      let vintageMonths = 6;
      if (vchStat.firstDate) {
        vintageMonths = Math.max(1, Math.round((now - vchStat.firstDate) / (1000 * 60 * 60 * 24 * 30.4)));
      } else if (p.vchs && p.vchs.length > 0) {
        vintageMonths = Math.max(1, Math.round((now - new Date(p.vchs[0].date)) / (1000 * 60 * 60 * 24 * 30.4)));
      }

      // Check persistent override
      const override = shieldsData[codeKey] || shieldsData[partyKeyUpper] || {};
      const creditDays = override.creditDays !== undefined ? Number(override.creditDays) : (accMeta.creditDays || 30);
      const assignedLimit = override.creditLimit !== undefined ? Number(override.creditLimit) : (accMeta.creditLimit || 0);
      const isManuallyLocked = Boolean(override.isLocked);
      const manualNote = override.note || '';

      const estimatedGrossProfit = Math.round(totalSales * 0.10);

      // Score Calculation
      const scoreResult = this._calculateScore({
        balance,
        overdueDays: p.overdueDays || 0,
        creditDays,
        totalSales,
        totalReceipts,
        vintageMonths,
        billsCount,
        grossProfit: estimatedGrossProfit
      });

      // Calculate Dynamic Safe Credit Cap
      const monthlyTurnover = totalSales / Math.max(1, Math.min(12, vintageMonths));
      let riskMultiplier = 1.2;
      let minCap = 25000;

      if (scoreResult.tier === 'PRIME') {
        riskMultiplier = 2.0;
        minCap = 50000;
      } else if (scoreResult.tier === 'STANDARD') {
        riskMultiplier = 1.2;
        minCap = 25000;
      } else if (scoreResult.tier === 'CAUTION') {
        riskMultiplier = 0.5;
        minCap = 10000;
      } else {
        riskMultiplier = 0.0;
        minCap = 0;
      }

      const calculatedCap = Math.max(minCap, Math.round(monthlyTurnover * riskMultiplier));
      const effectiveLimit = assignedLimit > 0 ? assignedLimit : calculatedCap;
      const excessAmount = Math.max(0, balance - effectiveLimit);
      const utilizationPct = effectiveLimit > 0 ? Math.round((balance / effectiveLimit) * 100) : (balance > 0 ? 999 : 0);

      // Determine Status
      let status = 'NORMAL';
      if (isManuallyLocked || (scoreResult.tier === 'LOCKOUT' && balance > 0)) {
        status = 'LOCKED';
      } else if (excessAmount > 0) {
        status = 'BREACHED';
      } else if (utilizationPct >= 80) {
        status = 'WARNING';
      }

      const town = this._extractTown(p.name, p.address || accMeta.address);

      partyList.push({
        accountCode: codeKey || partyKeyUpper,
        name: p.name,
        mobileNo: p.mobileNo || accMeta.mobileNo || '',
        address: p.address || accMeta.address || '',
        town,
        parentGrp: accMeta.parentGrp || p.parentGrp || 'Customer',
        balance,
        assignedLimit,
        recommendedCap: calculatedCap,
        effectiveLimit,
        creditDays,
        utilizationPct,
        excessAmount,
        overdueDays: p.overdueDays || 0,
        aging: {
          b0_30: Math.round((p.b0_30 || 0) * 100) / 100,
          b31_60: Math.round((p.b31_60 || 0) * 100) / 100,
          b61_90: Math.round((p.b61_90 || 0) * 100) / 100,
          b90_plus: Math.round((p.b90_plus || 0) * 100) / 100
        },
        totalSales: Math.round(totalSales),
        totalReceipts: Math.round(totalReceipts),
        clearingRatio: totalSales > 0 ? Math.min(100, Math.round((totalReceipts / totalSales) * 100)) : (balance <= 0 ? 100 : 0),
        billsCount,
        vintageMonths,
        firstBillDate: vchStat.firstDate ? vchStat.firstDate.toISOString().slice(0, 10) : null,
        lastBillDate: vchStat.lastDate ? vchStat.lastDate.toISOString().slice(0, 10) : null,
        grossProfit: estimatedGrossProfit,
        debtToSalesRatio: totalSales > 0 ? Math.round((balance / totalSales) * 100) : 0,
        creditScore: scoreResult.totalScore,
        tier: scoreResult.tier,
        scoreComponents: scoreResult.components,
        isManuallyLocked,
        manualNote,
        status
      });
    }

    creditCache.set(cacheKey, { time: Date.now(), data: partyList });
    return partyList;
  }

  /**
   * 1. Get Overall Credit Portfolio Summary
   */
  async getPortfolioSummary(query = {}) {
    const parties = await this._buildCreditDataset(query.companyId);
    
    // Only analyze debtors with positive balance (money owed to business)
    const activeDebtors = parties.filter(p => p.balance > 0);
    const totalMarketOutstanding = activeDebtors.reduce((sum, p) => sum + p.balance, 0);

    const primeDebtors = activeDebtors.filter(p => p.tier === 'PRIME');
    const standardDebtors = activeDebtors.filter(p => p.tier === 'STANDARD');
    const cautionDebtors = activeDebtors.filter(p => p.tier === 'CAUTION');
    const lockoutDebtors = activeDebtors.filter(p => p.tier === 'LOCKOUT');

    const safeCreditTotal = primeDebtors.reduce((s, p) => s + p.balance, 0) + standardDebtors.reduce((s, p) => s + p.balance, 0);
    const atRiskCapital = cautionDebtors.reduce((s, p) => s + p.balance, 0) + lockoutDebtors.reduce((s, p) => s + p.balance, 0);

    const weightedScoreSum = activeDebtors.reduce((sum, p) => sum + (p.creditScore * p.balance), 0);
    const averageScore = totalMarketOutstanding > 0 ? Math.round(weightedScoreSum / totalMarketOutstanding) : 720;

    const breachedParties = activeDebtors.filter(p => p.status === 'BREACHED' || p.status === 'LOCKED');
    const totalBreachAmount = breachedParties.reduce((sum, p) => sum + p.excessAmount, 0);

    return {
      totalDebtorsCount: activeDebtors.length,
      totalMarketOutstanding: Math.round(totalMarketOutstanding),
      averageScore,
      safeCreditTotal: Math.round(safeCreditTotal),
      atRiskCapital: Math.round(atRiskCapital),
      atRiskCapitalPct: totalMarketOutstanding > 0 ? Math.round((atRiskCapital / totalMarketOutstanding) * 1000) / 10 : 0,
      breachedCount: breachedParties.length,
      totalBreachAmount: Math.round(totalBreachAmount),
      tierStats: {
        PRIME: { count: primeDebtors.length, balance: Math.round(primeDebtors.reduce((s, p) => s + p.balance, 0)) },
        STANDARD: { count: standardDebtors.length, balance: Math.round(standardDebtors.reduce((s, p) => s + p.balance, 0)) },
        CAUTION: { count: cautionDebtors.length, balance: Math.round(cautionDebtors.reduce((s, p) => s + p.balance, 0)) },
        LOCKOUT: { count: lockoutDebtors.length, balance: Math.round(lockoutDebtors.reduce((s, p) => s + p.balance, 0)) }
      }
    };
  }

  /**
   * 2. Get Paginated & Filtered Customer Credit Score List
   */
  async getCustomersList(query = {}) {
    const parties = await this._buildCreditDataset(query.companyId);
    let filtered = parties.filter(p => p.balance > 0 || (p.totalSales > 0));

    // Filter by Tier
    if (query.tier && query.tier !== 'ALL') {
      filtered = filtered.filter(p => p.tier === query.tier);
    }

    // Filter by Status (BREACHED, WARNING, LOCKED, NORMAL)
    if (query.status && query.status !== 'ALL') {
      filtered = filtered.filter(p => p.status === query.status);
    }

    // Filter by Town
    if (query.town && query.town !== 'ALL') {
      filtered = filtered.filter(p => p.town.toLowerCase() === query.town.toLowerCase());
    }

    // Text Search
    if (query.search && query.search.trim()) {
      const q = query.search.trim().toLowerCase();
      filtered = filtered.filter(p => 
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.mobileNo && p.mobileNo.includes(q)) ||
        (p.town && p.town.toLowerCase().includes(q)) ||
        (p.accountCode && p.accountCode.toLowerCase().includes(q))
      );
    }

    // Sorting
    const sortBy = query.sortBy || 'balance';
    const sortOrder = (query.sortOrder || 'desc').toLowerCase();

    filtered.sort((a, b) => {
      let valA = a[sortBy] !== undefined ? a[sortBy] : 0;
      let valB = b[sortBy] !== undefined ? b[sortBy] : 0;
      if (typeof valA === 'string') return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      return sortOrder === 'asc' ? (valA - valB) : (valB - valA);
    });

    const page = parseInt(query.page, 10) || 1;
    const limit = parseInt(query.limit, 10) || 50;
    const startIndex = (page - 1) * limit;
    const paginated = filtered.slice(startIndex, startIndex + limit);

    // Available towns list for filter dropdown
    const towns = Array.from(new Set(parties.map(p => p.town).filter(Boolean))).sort();

    return {
      totalCount: filtered.length,
      page,
      totalPages: Math.ceil(filtered.length / limit),
      towns,
      customers: paginated
    };
  }

  /**
   * 3. Get Deep-Dive Credit Profile for a Single Customer
   */
  async getCustomerCreditProfile(accountCodeOrName, companyId) {
    const parties = await this._buildCreditDataset(companyId);
    const lookup = String(accountCodeOrName || '').trim().toLowerCase();

    const customer = parties.find(p => 
      p.accountCode.toLowerCase() === lookup || 
      p.name.toLowerCase() === lookup
    );

    if (!customer) {
      throw new Error(`Customer "${accountCodeOrName}" not found in credit ledger.`);
    }

    // Fetch recent 10 transactions
    const recentVouchers = await prisma.voucher.findMany({
      where: {
        OR: [
          { partyName: customer.name },
          { accountCode: customer.accountCode },
          { accountCode2: customer.accountCode }
        ]
      },
      orderBy: { date: 'desc' },
      take: 10,
      select: {
        id: true,
        vchNo: true,
        type: true,
        date: true,
        totalAmt: true
      }
    });

    // Formulate actionable advice
    const riskBulletPoints = [];
    if (customer.overdueDays > 60) {
      riskBulletPoints.push(`⚠️ Account is severely overdue (${customer.overdueDays} days past grace terms).`);
    }
    if (customer.excessAmount > 0) {
      riskBulletPoints.push(`🚨 Current outstanding of ₹${customer.balance.toLocaleString('en-IN')} exceeds credit limit by ₹${customer.excessAmount.toLocaleString('en-IN')}.`);
    }
    if (customer.clearingRatio < 40) {
      riskBulletPoints.push(`📉 Low payment recovery rate: Only ${customer.clearingRatio}% of billed turnover has been cleared.`);
    }
    if (customer.debtToProfitRatio > 4) {
      riskBulletPoints.push(`🛑 High capital drag: Unpaid balance is ${customer.debtToProfitRatio}x annual gross profit contribution.`);
    }
    if (customer.tier === 'PRIME') {
      riskBulletPoints.push(`⭐ Stellar track record: High repayment discipline and consistent business.`);
    }

    return {
      ...customer,
      recentVouchers,
      riskBulletPoints,
      recommendedAction: customer.tier === 'LOCKOUT' || customer.isManuallyLocked
        ? 'STRICTLY CASH/UPI ONLY: Do not release goods on credit.'
        : customer.tier === 'CAUTION'
        ? 'RESTRICTED CREDIT: Collect minimum 50% advance before new bill generation.'
        : 'CREDIT APPROVED: Normal credit operations permitted within limit.'
    };
  }

  /**
   * 4. Real-time POS / Billing Bad Debt Shield Interceptor
   * Fast-path check called during bill entry (e.g. SalesBillEntry or POS)
   */
  async checkPartyCreditStatus(accountCodeOrName, newBillAmount = 0, companyId) {
    const parties = await this._buildCreditDataset(companyId);
    const lookup = String(accountCodeOrName || '').trim().toLowerCase();

    const customer = parties.find(p => 
      p.accountCode.toLowerCase() === lookup || 
      p.name.toLowerCase() === lookup
    );

    if (!customer) {
      // New or unknown cash customer
      return {
        isAllowed: true,
        isLocked: false,
        isBreached: false,
        creditScore: 650,
        tier: 'STANDARD',
        balance: 0,
        effectiveLimit: 25000,
        excessAmount: 0,
        warningMessage: null
      };
    }

    const projectedBalance = customer.balance + Number(newBillAmount || 0);
    const isLocked = customer.isManuallyLocked || customer.tier === 'LOCKOUT';
    const isBreached = projectedBalance > customer.effectiveLimit;
    const excess = Math.max(0, projectedBalance - customer.effectiveLimit);

    let isAllowed = true;
    let warningMessage = null;

    if (isLocked) {
      isAllowed = false;
      warningMessage = `🛑 BAD DEBT LOCKOUT: ${customer.name} has a Vyapaar Score of ${customer.creditScore} (${customer.tier}). Credit sales are blocked!`;
    } else if (isBreached) {
      isAllowed = false;
      warningMessage = `⚠️ CREDIT LIMIT BREACH: Bill of ₹${Number(newBillAmount).toLocaleString('en-IN')} pushes dues to ₹${Math.round(projectedBalance).toLocaleString('en-IN')}, exceeding limit of ₹${customer.effectiveLimit.toLocaleString('en-IN')} by ₹${Math.round(excess).toLocaleString('en-IN')}.`;
    } else if (customer.overdueDays > 45) {
      warningMessage = `⚠️ OVERDUE NOTICE: Customer has pending dues overdue for ${customer.overdueDays} days.`;
    }

    return {
      isAllowed,
      isLocked,
      isBreached,
      creditScore: customer.creditScore,
      tier: customer.tier,
      balance: customer.balance,
      effectiveLimit: customer.effectiveLimit,
      projectedBalance: Math.round(projectedBalance),
      excessAmount: Math.round(excess),
      warningMessage
    };
  }

  /**
   * 5. Save Credit Overrides (Custom Limit, Credit Days, Lock/Unlock)
   */
  async updateCreditOverride(payload) {
    const { accountCode, creditLimit, creditDays, isLocked, note } = payload;
    if (!accountCode) throw new Error('Account code is required.');

    const shieldsData = readShields();
    const key = String(accountCode).trim();

    shieldsData[key] = {
      ...(shieldsData[key] || {}),
      creditLimit: creditLimit !== undefined ? Number(creditLimit) : shieldsData[key]?.creditLimit,
      creditDays: creditDays !== undefined ? Number(creditDays) : shieldsData[key]?.creditDays,
      isLocked: isLocked !== undefined ? Boolean(isLocked) : shieldsData[key]?.isLocked,
      note: note !== undefined ? String(note).trim() : shieldsData[key]?.note,
      updatedAt: new Date().toISOString()
    };

    writeShields(shieldsData);
    clearVyapaarCreditCache();

    return { success: true, message: `Credit shield updated for ${accountCode}`, data: shieldsData[key] };
  }

  /**
   * 6. Format WhatsApp Credit Advisory Message
   */
  async formatWhatsAppAdvisory(customer, shopName, upiId = '') {
    const tierEmoji = customer.tier === 'PRIME' ? '🟢' : customer.tier === 'STANDARD' ? '🟡' : customer.tier === 'CAUTION' ? '🟠' : '🔴';
    
    let text = `🏛️ *व्यापार पत अहवाल (Vyapaar Credit Score & Statement)*\n`;
    text += `🏬 *${shopName}*\n\n`;
    text += `प्रिय *${customer.name}* जी, 🙏\n\n`;
    text += `आपल्या खात्यावरील पत स्थिती व थकित बाकीचा तपशील खालीलप्रमाणे आहे:\n\n`;
    text += `📊 *आपला व्यापार क्रेडिट स्कोअर:* *${customer.creditScore} / 900* ${tierEmoji} (*${customer.tier}*)\n`;
    text += `💰 *चालू एकूण बाकी (Outstanding):* *₹${customer.balance.toLocaleString('en-IN')}*\n`;
    text += `🛑 *मंजूर पत मर्यादा (Credit Limit):* *₹${customer.effectiveLimit.toLocaleString('en-IN')}*\n`;
    
    if (customer.excessAmount > 0) {
      text += `⚠️ *मर्यादेपेक्षा जास्त रक्कम:* *₹${customer.excessAmount.toLocaleString('en-IN')}*\n`;
    }
    if (customer.overdueDays > 0) {
      text += `⏳ *थकित कालावधी (Overdue):* *${customer.overdueDays} दिवस*\n`;
    }

    text += `\n*वयवारी तपशील (Aging Breakdown):*\n`;
    text += `• ०-३० दिवस: ₹${customer.aging.b0_30.toLocaleString('en-IN')}\n`;
    text += `• ३१-६० दिवस: ₹${customer.aging.b31_60.toLocaleString('en-IN')}\n`;
    text += `• ६१-९० दिवस: ₹${customer.aging.b61_90.toLocaleString('en-IN')}\n`;
    text += `• ९०+ दिवस: ₹${customer.aging.b90_plus.toLocaleString('en-IN')}\n\n`;

    if (customer.tier === 'LOCKOUT' || customer.excessAmount > 0) {
      text += `⚠️ *सूचना:* आपली पत मर्यादा ओलांडली गेली असल्याने पुढील बिलिंग सुरळीत राहण्यासाठी कृपया थकित रक्कम त्वरित जमा करावी.\n\n`;
    } else {
      text += `✅ *सूचना:* आपल्या वेळेवर पेमेंट सहकार्याबद्दल धन्यवाद! आपली पत मर्यादा सुरळीत आहे.\n\n`;
    }

    if (upiId) {
      text += `📲 *त्वरित पेमेंटसाठी UPI ID:* \`${upiId}\`\n\n`;
    }

    text += `धन्यवाद! 🌾\n*${shopName}*`;
    return text;
  }

  /**
   * 7. Generate Multi-Tab Excel Credit Report
   */
  async generateCreditExcelReport(query = {}) {
    const summary = await this.getPortfolioSummary(query);
    const parties = await this._buildCreditDataset(query.companyId);
    const activeDebtors = parties.filter(p => p.balance > 0);

    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive Portfolio Summary
    const summaryData = [
      ['BUSY-SYNC VYAPAAR CREDIT SCORE & BAD DEBT AUDIT'],
      ['Generated On', new Date().toLocaleString('en-IN')],
      ['Target Company', query.companyId || 'Active Company'],
      [],
      ['PORTFOLIO METRIC', 'VALUE'],
      ['Total Active Borrowers / Debtors', summary.totalDebtorsCount],
      ['Total Market Outstanding (₹)', summary.totalMarketOutstanding],
      ['Average Vyapaar Credit Score (0-900)', summary.averageScore],
      ['Safe Credit Capital (Prime + Standard) (₹)', summary.safeCreditTotal],
      ['High-Risk Capital at Risk (Caution + Lockout) (₹)', summary.atRiskCapital],
      ['Capital at Risk %', `${summary.atRiskCapitalPct}%`],
      ['Total Breached Accounts', summary.breachedCount],
      ['Total Excess Over-Limit Dues (₹)', summary.totalBreachAmount],
      [],
      ['TIER DISTRIBUTION', 'ACCOUNTS COUNT', 'TOTAL OUTSTANDING (₹)'],
      ['PRIME (750-900) - Low Risk', summary.tierStats.PRIME.count, summary.tierStats.PRIME.balance],
      ['STANDARD (600-749) - Moderate Risk', summary.tierStats.STANDARD.count, summary.tierStats.STANDARD.balance],
      ['CAUTION (450-599) - High Risk', summary.tierStats.CAUTION.count, summary.tierStats.CAUTION.balance],
      ['LOCKOUT (<450) - Defaulter / Capital Trap', summary.tierStats.LOCKOUT.count, summary.tierStats.LOCKOUT.balance]
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Portfolio Summary');

    // Sheet 2: All Debtors Credit Ratings
    const debtorRows = activeDebtors.map(p => ({
      'Party Name': p.name,
      'Town': p.town,
      'Mobile': p.mobileNo,
      'Vyapaar Score (0-900)': p.creditScore,
      'Credit Tier': p.tier,
      'Status': p.status,
      'Current Outstanding (₹)': p.balance,
      'Approved Limit (₹)': p.effectiveLimit,
      'Over-Limit Breach (₹)': p.excessAmount,
      'Utilization %': `${p.utilizationPct}%`,
      'Overdue Days': p.overdueDays,
      '0-30 Days': p.aging.b0_30,
      '31-60 Days': p.aging.b31_60,
      '61-90 Days': p.aging.b61_90,
      '90+ Days': p.aging.b90_plus,
      'Total Sales Turnover': p.totalSales,
      'Clearing Ratio %': `${p.clearingRatio}%`,
      'Bills Count': p.billsCount,
      'Debt-to-Profit Ratio': p.debtToProfitRatio
    }));
    const wsDebtors = XLSX.utils.json_to_sheet(debtorRows);
    XLSX.utils.book_append_sheet(wb, wsDebtors, 'All Debtors Score');

    // Sheet 3: High Risk Lockout Accounts
    const lockoutRows = activeDebtors
      .filter(p => p.tier === 'LOCKOUT' || p.isManuallyLocked)
      .map(p => ({
        'Party Name': p.name,
        'Town': p.town,
        'Mobile': p.mobileNo,
        'Score': p.creditScore,
        'Status': p.status,
        'Outstanding (₹)': p.balance,
        'Overdue Days': p.overdueDays,
        '90+ Days Chronic Dues': p.aging.b90_plus,
        'Clearing %': `${p.clearingRatio}%`,
        'Action Required': 'STOP CREDIT - CASH ONLY'
      }));
    const wsLockout = XLSX.utils.json_to_sheet(lockoutRows);
    XLSX.utils.book_append_sheet(wb, wsLockout, 'High Risk Defaulters');

    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  }
}

const vyapaarCreditService = new VyapaarCreditService();
module.exports = vyapaarCreditService;


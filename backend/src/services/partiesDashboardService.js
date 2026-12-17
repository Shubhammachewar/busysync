const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { resolveParty, isNonCustomerLedger, parseDateRangeFilter } = require('../utils/dashboardHelper');
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const { generatePassbookToken } = require('./passbookService');
const { getOrCompute } = require('../utils/dashboardCache');
const yieldEventLoop = () => new Promise(resolve => setImmediate(resolve));

const customersCache = new Map();
const CUSTOMERS_CACHE_TTL = 120000;

function clearPartiesCache() {
  customersCache.clear();
}

function extractTown(name, address) {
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
  return 'Local / Other';
}

class PartiesDashboardService {
  async getCustomers(query, resolved) {
    const resolvedComp = resolved || await resolveCompanyAndFy(prisma, query);
    const targetCompanyId = resolvedComp.companyId;
    const targetFyId = query.financialYearId || null;
    const cacheKey = `${targetCompanyId || 'all'}:::${targetFyId || 'all'}`;

    const cached = customersCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CUSTOMERS_CACHE_TTL) {
      return cached.data;
    }

    let filter = { type: { in: ['SALES', 'SALES_RETURN'] } };
    if (targetFyId) {
      filter.financialYearId = targetFyId;
    } else if (targetCompanyId) {
      filter.financialYear = { companyId: targetCompanyId };
    }

    const [salesVouchers, outstandingMap] = await Promise.all([
      prisma.voucher.findMany({
        where: filter,
        orderBy: { date: 'asc' },
        select: {
          id: true,
          type: true,
          accountCode: true,
          accountCode2: true,
          partyName: true,
          mobileNo: true,
          address: true,
          date: true,
          totalAmt: true
        }
      }),
      calculateOutstandingBalances(prisma, targetCompanyId, targetFyId ? [targetFyId] : null).catch(() => ({}))
    ]);

    let accountFilter = {};
    if (targetCompanyId) accountFilter = { companyId: targetCompanyId };
    const allAccounts = await prisma.account.findMany({
      where: accountFilter,
      select: {
        id: true,
        masterCode: true,
        name: true,
        mobileNo: true,
        address: true,
        parentGrp: true
      }
    });
    const accountMap = new Map(allAccounts.map(a => [a.masterCode, a]));

    const customerMap = {};

    const debtorAccounts = allAccounts.filter(a => {
      if (isNonCustomerLedger(a.name, a.parentGrp, a.parentGrp)) return false;
      const g = (a.parentGrp || '').toLowerCase();
      const p = (a.parentGrp || '').toString();
      return p === '2308' || p === '116' || p === '2268' || p === '2428' || g.includes('debtor') || g.includes('customer') || g.includes('farmer') || g.includes('employee');
    });

    debtorAccounts.forEach(a => {
      const key = `acc_${a.masterCode}`;
      customerMap[key] = {
        accountCode: a.masterCode,
        name: a.name,
        mobileNo: a.mobileNo || '',
        address: a.address || '',
        grossSales: 0,
        returns: 0,
        totalSales: 0,
        invoiceCount: 0,
        lastPurchaseDate: null,
        isRegisteredMaster: true,
        accountType: 'Registered Account'
      };
    });

    let _svCount = 0;
    for (const vch of salesVouchers) {
      if (++_svCount % 1000 === 0) await yieldEventLoop();
      const party = resolveParty(vch, accountMap);
      const vPartyName = (vch.partyName && vch.partyName.trim()) ? vch.partyName.trim() : '';
      const pName = vPartyName || party.name || '';

      if (isNonCustomerLedger(pName, party.group, party.parentGrp)) continue;
      if (vPartyName && isNonCustomerLedger(vPartyName, '', '')) continue;

      const isCashCode = (c) => !c || String(c) === '1' || String(c).toLowerCase().includes('cash');
      const isNonCustomerCode = (c) => isCashCode(c) || (accountMap.has(c) && isNonCustomerLedger(accountMap.get(c).name, accountMap.get(c).group, accountMap.get(c).parentGrp));

      const realAccCode = (party.accountCode && !isNonCustomerCode(party.accountCode)) ? party.accountCode : (vch.accountCode2 && !isNonCustomerCode(vch.accountCode2) ? vch.accountCode2 : null);

      let key;
      let displayName = pName;

      if (vPartyName && vPartyName.toLowerCase() !== 'cash' && vPartyName.toLowerCase() !== 'cash sales') {
        key = `party_${vPartyName.toLowerCase()}`;
        displayName = vPartyName;
      } else if (realAccCode) {
        key = `acc_${realAccCode}`;
        displayName = party.name || `Customer ${realAccCode}`;
      } else {
        key = 'cash_sales';
        displayName = 'Cash Sales';
      }

      if (!customerMap[key]) {
        customerMap[key] = {
          accountCode: realAccCode || (!isNonCustomerCode(vch.accountCode) ? vch.accountCode : null),
          name: displayName,
          mobileNo: vch.mobileNo || party.mobileNo || '',
          address: vch.address || party.address || '',
          grossSales: 0,
          returns: 0,
          totalSales: 0,
          invoiceCount: 0,
          lastPurchaseDate: vch.date,
          isRegisteredMaster: !!realAccCode,
          accountType: realAccCode ? 'Registered Account' : 'Billing/Shipping Customer'
        };
      }

      const cust = customerMap[key];
      const amt = vch.totalAmt || 0;

      if (vch.type === 'SALES') {
        cust.grossSales += amt;
        cust.totalSales += amt;
        cust.invoiceCount += 1;
      } else if (vch.type === 'SALES_RETURN') {
        cust.returns += amt;
        cust.totalSales -= amt;
      }

      if (vch.date && (!cust.lastPurchaseDate || new Date(vch.date) >= new Date(cust.lastPurchaseDate))) {
        cust.lastPurchaseDate = vch.date;
        if (vch.mobileNo || party.mobileNo) cust.mobileNo = vch.mobileNo || party.mobileNo;
        if (vch.address || party.address) cust.address = vch.address || party.address;
      }
    }

    const allCustomers = Object.values(customerMap).filter(c => !isNonCustomerLedger(c.name, '', ''));

    const totalActiveCustomers = allCustomers.filter(c => c.totalSales > 0 || c.invoiceCount > 0).length;
    const totalRevenue = allCustomers.reduce((acc, curr) => acc + (curr.totalSales || 0), 0);
    const avgRevenue = totalActiveCustomers > 0 ? (totalRevenue / totalActiveCustomers) : 0;

    const now = new Date();
    let totalOutstandingReceivables = 0;
    let atRiskRevenue = 0;
    let atRiskCount = 0;
    let vipCount = 0;
    let goldCount = 0;
    let dormantCount = 0;

    const townStatsMap = {};
    const rfmStatsMap = {
      'VIP Platinum': { tier: 'VIP Platinum', count: 0, revenue: 0, color: '#10b981' },
      'Gold Regular': { tier: 'Gold Regular', count: 0, revenue: 0, color: '#f59e0b' },
      'Silver Regular': { tier: 'Silver Regular', count: 0, revenue: 0, color: '#6366f1' },
      'New / Growing': { tier: 'New / Growing', count: 0, revenue: 0, color: '#06b6d4' },
      'At-Risk (Slipping)': { tier: 'At-Risk (Slipping)', count: 0, revenue: 0, color: '#ef4444' },
      'Dormant': { tier: 'Dormant', count: 0, revenue: 0, color: '#94a3b8' }
    };

    allCustomers.forEach(c => {
      // Find in outstandingMap
      const outEntry = (outstandingMap && outstandingMap[c.name]) || (c.accountCode ? Object.values(outstandingMap || {}).find(x => x.accountCode === c.accountCode) : null);
      const balance = outEntry ? outEntry.balance : (accountMap.get(c.accountCode)?.openingBal || 0);
      c.outstanding = balance > 0 ? Math.round(balance * 100) / 100 : 0;
      c.advance = balance < 0 ? Math.round(Math.abs(balance) * 100) / 100 : 0;
      c.overdueDays = outEntry?.overdueDays || 0;
      if (c.outstanding > 0) totalOutstandingReceivables += c.outstanding;

      // Recency
      c.daysSinceLastPurchase = c.lastPurchaseDate ? Math.max(0, Math.floor((now - new Date(c.lastPurchaseDate)) / (1000 * 60 * 60 * 24))) : 999;

      // Extract Town
      c.town = extractTown(c.name, c.address);

      // RFM Tier Classification
      const isCash = c.name.toLowerCase() === 'cash' || c.name.toLowerCase() === 'cash sales';
      if (isCash) {
        c.rfmTier = 'Cash Counter';
      } else if (c.totalSales >= 100000 && c.daysSinceLastPurchase <= 60) {
        c.rfmTier = 'VIP Platinum';
        vipCount++;
      } else if (c.totalSales >= 30000 && c.daysSinceLastPurchase <= 90) {
        c.rfmTier = 'Gold Regular';
        goldCount++;
      } else if (c.daysSinceLastPurchase <= 45 && c.invoiceCount <= 3) {
        c.rfmTier = 'New / Growing';
      } else if (c.totalSales >= 20000 && c.daysSinceLastPurchase > 60 && c.daysSinceLastPurchase <= 180) {
        c.rfmTier = 'At-Risk (Slipping)';
        atRiskCount++;
        atRiskRevenue += c.totalSales;
      } else if (c.daysSinceLastPurchase > 180) {
        c.rfmTier = 'Dormant';
        dormantCount++;
      } else {
        c.rfmTier = 'Silver Regular';
      }

      if (rfmStatsMap[c.rfmTier]) {
        rfmStatsMap[c.rfmTier].count++;
        rfmStatsMap[c.rfmTier].revenue += c.totalSales;
      }

      if (!isCash) {
        if (!townStatsMap[c.town]) townStatsMap[c.town] = { town: c.town, count: 0, revenue: 0, outstanding: 0 };
        townStatsMap[c.town].count++;
        townStatsMap[c.town].revenue += c.totalSales;
        townStatsMap[c.town].outstanding += c.outstanding;
      }
    });

    const topTowns = Object.values(townStatsMap)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 20);

    const atRiskCustomers = allCustomers
      .filter(c => c.rfmTier === 'At-Risk (Slipping)')
      .sort((a, b) => b.totalSales - a.totalSales);

    const customerDirectory = [...allCustomers].sort((a, b) => b.totalSales - a.totalSales);

    // Compute share percentages for directory items
    customerDirectory.forEach(c => {
      c.percentage = totalRevenue > 0 ? +(c.totalSales / totalRevenue * 100).toFixed(2) : 0;
    });

    const topCustomers = customerDirectory
      .filter(c => c.totalSales > 0 && c.name.toLowerCase() !== 'cash' && c.name.toLowerCase() !== 'cash sales')
      .slice(0, 10);

    const result = {
      kpis: {
        totalActiveCustomers,
        totalRevenue: Math.round(totalRevenue),
        avgRevenue: Math.round(avgRevenue),
        topCustomerSales: topCustomers[0]?.totalSales || 0,
        directorySize: customerDirectory.length,
        totalOutstandingReceivables: Math.round(totalOutstandingReceivables),
        atRiskCount,
        atRiskRevenue: Math.round(atRiskRevenue),
        vipCount,
        goldCount,
        dormantCount
      },
      topCustomers,
      rfmDistribution: Object.values(rfmStatsMap),
      topTowns,
      atRiskCustomers,
      customerDirectory
    };

    customersCache.set(cacheKey, { timestamp: Date.now(), data: result });
    return result;
  }

  async getSuppliers(query, resolved) {
    const resolvedComp = resolved || await resolveCompanyAndFy(prisma, query);
    const targetCompanyId = resolvedComp.companyId;
    const targetFyId = query?.financialYearId || resolvedComp?.fyId || resolvedComp?.financialYearId || null;
    const filter = parseDateRangeFilter(query, resolvedComp);
    filter.type = { in: ['PURCHASE', 'PURCHASE_RETURN', 'PAYMENT'] };

    const [vouchers, outMap] = await Promise.all([
      prisma.voucher.findMany({
        where: filter,
        orderBy: { date: 'asc' },
        select: {
          id: true,
          type: true,
          accountCode: true,
          accountCode2: true,
          partyName: true,
          mobileNo: true,
          address: true,
          date: true,
          totalAmt: true
        }
      }),
      calculateOutstandingBalances(prisma, targetCompanyId, targetFyId ? [targetFyId] : null).catch(() => ({}))
    ]);

    let accountFilter = {};
    if (targetCompanyId) accountFilter = { companyId: targetCompanyId };
    const allAccounts = await prisma.account.findMany({
      where: accountFilter,
      select: {
        id: true,
        masterCode: true,
        name: true,
        mobileNo: true,
        address: true,
        parentGrp: true
      }
    });
    const accountMap = new Map(allAccounts.map(a => [a.masterCode, a]));

    const isTaxOrExpenseAccount = (acc) => {
      if (!acc) return true;
      const n = (acc.name || '').toLowerCase();
      return (
        n.includes('sgst') ||
        n.includes('cgst') ||
        n.includes('igst') ||
        n.includes('gst input') ||
        n.includes('gst output') ||
        n.includes('purchase of') ||
        n.includes('freight') ||
        n.includes('discount') ||
        n.includes('rounded off') ||
        n.includes('tax')
      );
    };

    const supplierMap = {};

    const suppAccounts = allAccounts.filter(a => a.parentGrp === '2307' || a.parentGrp === '2306' || a.parentGrp === 'Company');
    suppAccounts.forEach(a => {
      supplierMap[a.masterCode] = {
        accountCode: a.masterCode,
        name: a.name,
        mobileNo: a.mobileNo || '',
        address: a.address || '',
        openingBal: a.openingBal || 0,
        grossPurchases: 0,
        returns: 0,
        netPurchases: 0,
        totalPurchases: 0,
        totalPayments: 0,
        invoiceCount: 0,
        lastPurchaseDate: null
      };
    });

    let _vCount = 0;
    for (const vch of vouchers) {
      if (++_vCount % 1000 === 0) await yieldEventLoop();
      let partyAcc = null;
      if (vch.accountCode2 && vch.accountCode2 !== '1' && accountMap.has(vch.accountCode2)) {
        partyAcc = accountMap.get(vch.accountCode2);
      } else if (vch.accountCode && vch.accountCode !== '1' && accountMap.has(vch.accountCode)) {
        const acc = accountMap.get(vch.accountCode);
        if (!isTaxOrExpenseAccount(acc)) partyAcc = acc;
      }

      if (!partyAcc || isTaxOrExpenseAccount(partyAcc)) continue;

      const key = partyAcc.masterCode || partyAcc.name.toUpperCase().trim();
      if (!supplierMap[key]) {
        supplierMap[key] = {
          accountCode: partyAcc.masterCode,
          name: partyAcc.name,
          mobileNo: partyAcc.mobileNo || '',
          address: partyAcc.address || '',
          openingBal: partyAcc.openingBal || 0,
          grossPurchases: 0,
          returns: 0,
          netPurchases: 0,
          totalPurchases: 0,
          totalPayments: 0,
          invoiceCount: 0,
          lastPurchaseDate: null
        };
      }

      const supp = supplierMap[key];
      const amt = Number(vch.totalAmt) || 0;

      if (vch.type === 'PURCHASE') {
        supp.grossPurchases += amt;
        supp.invoiceCount += 1;
        if (!supp.lastPurchaseDate || vch.date > supp.lastPurchaseDate) {
          supp.lastPurchaseDate = vch.date;
        }
      } else if (vch.type === 'PURCHASE_RETURN') {
        supp.returns += amt;
      } else if (vch.type === 'PAYMENT') {
        supp.totalPayments += amt;
      }

      supp.netPurchases = Math.max(0, supp.grossPurchases - supp.returns);
      supp.totalPurchases = supp.netPurchases;
    }

    const allSuppliers = Object.values(supplierMap)
      .map(s => {
        const out = (outMap && outMap[s.name]) || (s.accountCode ? Object.values(outMap || {}).find(x => x.accountCode === s.accountCode) : null);
        const payable = out ? (out.balance < 0 ? Math.abs(out.balance) : 0) : Math.max(0, s.netPurchases - s.totalPayments + (s.openingBal || 0));
        const b0_30 = out && out.balance < 0 ? (out.b0_30 || 0) : 0;
        const b31_60 = out && out.balance < 0 ? (out.b31_60 || 0) : 0;
        const b61_90 = out && out.balance < 0 ? (out.b61_90 || 0) : 0;
        const b90_plus = out && out.balance < 0 ? ((out.b91_180 || 0) + (out.b180_plus || 0)) : 0;
        const overdueDays = out && out.balance < 0 ? (out.overdueDays || 0) : 0;

        return {
          ...s,
          town: extractTown(s.name, s.address),
          outstandingPayable: Math.round(payable * 100) / 100,
          b0_30: Math.round(b0_30 * 100) / 100,
          b31_60: Math.round(b31_60 * 100) / 100,
          b61_90: Math.round(b61_90 * 100) / 100,
          b90_plus: Math.round(b90_plus * 100) / 100,
          overdueDays
        };
      })
      .filter(s => s.name.toLowerCase() !== 'cash' && (s.grossPurchases > 0 || s.outstandingPayable > 0));

    const totalActiveSuppliers = allSuppliers.length;
    let totalNetSpend = 0;
    let totalGrossPurchases = 0;
    let totalReturns = 0;
    let totalPayments = 0;
    let totalOutstandingPayable = 0;

    let p0_30 = 0;
    let p31_60 = 0;
    let p61_90 = 0;
    let p90_plus = 0;

    allSuppliers.forEach(s => {
      totalNetSpend += s.netPurchases;
      totalGrossPurchases += s.grossPurchases;
      totalReturns += s.returns;
      totalPayments += s.totalPayments;
      totalOutstandingPayable += s.outstandingPayable;

      p0_30 += s.b0_30;
      p31_60 += s.b31_60;
      p61_90 += s.b61_90;
      p90_plus += s.b90_plus;
    });

    const avgSpend = totalActiveSuppliers > 0 ? totalNetSpend / totalActiveSuppliers : 0;

    // Sourcing Share %
    allSuppliers.forEach(s => {
      s.percentage = totalNetSpend > 0 ? +(s.netPurchases / totalNetSpend * 100).toFixed(2) : 0;
      s.isHighDependency = s.percentage >= 15;
    });

    const topSuppliers = [...allSuppliers]
      .sort((a, b) => b.netPurchases - a.netPurchases)
      .slice(0, 10);

    const top3Spend = topSuppliers.slice(0, 3).reduce((acc, s) => acc + s.netPurchases, 0);
    const top3ConcentrationPct = totalNetSpend > 0 ? +(top3Spend / totalNetSpend * 100).toFixed(1) : 0;

    const top5Spend = topSuppliers.slice(0, 5).reduce((acc, s) => acc + s.netPurchases, 0);
    const top5ConcentrationPct = totalNetSpend > 0 ? +(top5Spend / totalNetSpend * 100).toFixed(1) : 0;

    const highDependencySuppliers = allSuppliers.filter(s => s.isHighDependency);

    const monthsMap = {};
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthKey = d.toLocaleString('en-IN', { month: 'short' });
      monthsMap[monthKey] = { name: monthKey, netPurchases: 0 };
    }

    vouchers.forEach(vch => {
      const vDate = new Date(vch.date);
      const mKey = vDate.toLocaleString('en-IN', { month: 'short' });
      if (monthsMap[mKey]) {
        const amt = Number(vch.totalAmt) || 0;
        if (vch.type === 'PURCHASE') {
          monthsMap[mKey].netPurchases += amt;
        } else if (vch.type === 'PURCHASE_RETURN') {
          monthsMap[mKey].netPurchases = Math.max(0, monthsMap[mKey].netPurchases - amt);
        }
      }
    });

    const monthlyTrend = Object.values(monthsMap);
    const supplierDirectory = [...allSuppliers].sort((a, b) => b.netPurchases - a.netPurchases);

    return {
      kpis: {
        totalActiveSuppliers,
        totalNetSpend: Math.round(totalNetSpend),
        totalGrossPurchases: Math.round(totalGrossPurchases),
        totalReturns: Math.round(totalReturns),
        totalPayments: Math.round(totalPayments),
        totalOutstandingPayable: Math.round(totalOutstandingPayable),
        totalAmountPayableToParty: Math.round(totalOutstandingPayable),
        avgSpend: Math.round(avgSpend),
        topSupplierSpend: topSuppliers[0]?.netPurchases || 0,
        top3ConcentrationPct,
        top5ConcentrationPct
      },
      topSuppliers,
      monthlyTrend,
      agingSummary: [
        { bucket: '0–30 Days', amount: Math.round(p0_30), color: '#10b981' },
        { bucket: '31–60 Days', amount: Math.round(p31_60), color: '#f59e0b' },
        { bucket: '61–90 Days', amount: Math.round(p61_90), color: '#f97316' },
        { bucket: '90+ Days (Overdue)', amount: Math.round(p90_plus), color: '#ef4444' }
      ],
      concentrationRisk: {
        top3Pct: top3ConcentrationPct,
        top5Pct: top5ConcentrationPct,
        highDependencyCount: highDependencySuppliers.length,
        highDependencySuppliers
      },
      supplierDirectory
    };
  }

  async getAccounts(resolved) {
    const compKey = resolved?.companyId || 'all';
    return getOrCompute('accountsList', compKey, async () => {
      const where = {};
      if (resolved?.companyId) {
        where.companyId = resolved.companyId;
      }
      return prisma.account.findMany({
        where,
        select: {
          id: true,
          masterCode: true,
          name: true,
          mobileNo: true,
          address: true,
          parentGrp: true
        },
        orderBy: { name: 'asc' }
      });
    }, 120000);
  }

  async getPartyAnalytics(query, resolved) {
    const { accountCode, duration, startDate, endDate, financialYearId } = query || {};
    if (!accountCode) {
      throw new Error('accountCode is required');
    }

    // 1. Fetch target account
    const account = await prisma.account.findFirst({
      where: {
        OR: [
          { masterCode: String(accountCode) },
          { id: isNaN(accountCode) ? -1 : Number(accountCode) },
          { name: { equals: String(query.partyName || accountCode).trim() } }
        ]
      }
    });

    if (!account) {
      throw new Error('Account not found');
    }

    const targetCode = account.masterCode;
    const targetName = account.name;

    // 2. Build date/duration filter
    const now = new Date();
    let dateFilter = {};
    const dUpper = String(duration || '').toUpperCase();

    if (dUpper === 'TODAY') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      dateFilter = { gte: start, lte: end };
    } else if (dUpper === 'YESTERDAY') {
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      const start = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 0, 0, 0, 0);
      const end = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 23, 59, 59, 999);
      dateFilter = { gte: start, lte: end };
    } else if (dUpper === 'LAST_7_DAYS' || dUpper === 'LAST_7') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      dateFilter = { gte: start, lte: end };
    } else if (dUpper === 'THIS_MONTH') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      dateFilter = { gte: start, lte: end };
    } else if (dUpper === 'LAST_MONTH') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      dateFilter = { gte: start, lte: end };
    } else if (dUpper === 'LAST_30_DAYS' || dUpper === 'LAST_30') {
      const start = new Date(now);
      start.setDate(now.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      dateFilter = { gte: start, lte: end };
    } else if (dUpper === 'THIS_FY' || dUpper === 'THIS_YEAR') {
      const curYr = now.getFullYear();
      const startYr = now.getMonth() >= 3 ? curYr : curYr - 1;
      const start = new Date(startYr, 3, 1, 0, 0, 0, 0);
      const end = new Date(startYr + 1, 2, 31, 23, 59, 59, 999);
      dateFilter = { gte: start, lte: end };
    } else if ((dUpper === 'CUSTOM' || !duration || dUpper === '') && (startDate || endDate)) {
      const range = {};
      if (startDate) {
        const sStr = String(startDate).trim().slice(0, 10);
        const sDate = new Date(`${sStr}T00:00:00+05:30`);
        if (!isNaN(sDate.getTime())) range.gte = sDate;
      }
      if (endDate) {
        const eStr = String(endDate).trim().slice(0, 10);
        const eDate = new Date(`${eStr}T23:59:59.999+05:30`);
        if (!isNaN(eDate.getTime())) range.lte = eDate;
      }
      if (Object.keys(range).length > 0) {
        dateFilter = range;
      }
    }

    const voucherWhere = {
      OR: [
        { accountCode: targetCode },
        { accountCode2: targetCode }
      ]
    };
    if (targetName && targetName.trim()) {
      voucherWhere.OR.push({ partyName: targetName.trim() });
    }

    if (Object.keys(dateFilter).length > 0) {
      voucherWhere.date = dateFilter;
    }
    if (financialYearId && financialYearId !== 'all' && financialYearId !== 'ALL') {
      voucherWhere.financialYearId = financialYearId;
    } else if (resolved?.financialYearId) {
      voucherWhere.financialYearId = resolved.financialYearId;
    } else if (resolved?.companyId) {
      voucherWhere.financialYear = { companyId: resolved.companyId };
    }

    // 3. Query vouchers for this party
    const vouchers = await prisma.voucher.findMany({
      where: voucherWhere,
      include: {
        items: true
      },
      orderBy: { date: 'asc' }
    });

    // Map item codes to item names
    const allItemCodes = new Set();
    vouchers.forEach(v => {
      (v.items || []).forEach(it => {
        if (it.itemCode) allItemCodes.add(it.itemCode);
      });
    });

    const itemMasters = await prisma.item.findMany({
      where: {
        itemCode: { in: Array.from(allItemCodes) },
        ...(resolved?.companyId ? { companyId: resolved.companyId } : {})
      },
      select: { itemCode: true, name: true }
    });
    const itemMap = new Map(itemMasters.map(i => [i.itemCode, i.name]));

    // 4. Calculate metrics, ledger timeline, and items
    let totalSales = 0;
    let totalPurchases = 0;
    let totalReceipts = 0;
    let totalPayments = 0;
    let totalSalesReturns = 0;
    let totalPurchaseReturns = 0;

    const itemsSoldMap = new Map();
    const itemsBoughtMap = new Map();

    const openingBalance = account.openingBal || 0;
    let runningBalance = openingBalance;

    const timeline = [];
    if (openingBalance !== 0) {
      timeline.push({
        id: 'opening-bal',
        date: vouchers[0]?.date || new Date(),
        vchNo: '—',
        type: 'OPENING_BALANCE',
        debit: openingBalance > 0 ? openingBalance : 0,
        credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        balance: openingBalance,
        items: []
      });
    }

    for (const v of vouchers) {
      const amt = Number(v.totalAmt) || 0;
      let debit = 0;
      let credit = 0;

      const isAccount1 = (v.accountCode === targetCode);

      const settled = Number(v.settledAmt) || 0;
      const unpaidSalesAmt = Math.max(0, amt - settled);

      if (v.type === 'SALES') {
        debit = unpaidSalesAmt;
        totalSales += amt;
        runningBalance += unpaidSalesAmt;
      } else if (v.type === 'SALES_RETURN') {
        credit = amt;
        totalSalesReturns += amt;
        runningBalance -= amt;
      } else if (v.type === 'PURCHASE') {
        const unpaidPurchAmt = Math.max(0, amt - settled);
        credit = unpaidPurchAmt;
        totalPurchases += amt;
        runningBalance -= unpaidPurchAmt;
      } else if (v.type === 'PURCHASE_RETURN') {
        debit = amt;
        totalPurchaseReturns += amt;
        runningBalance += amt;
      } else if (v.type === 'RECEIPT') {
        credit = amt;
        totalReceipts += amt;
        runningBalance -= amt;
      } else if (v.type === 'PAYMENT') {
        debit = amt;
        totalPayments += amt;
        runningBalance += amt;
      } else {
        if (isAccount1) {
          debit = amt;
          runningBalance += amt;
        } else {
          credit = amt;
          runningBalance -= amt;
        }
      }

      // Process items
      const vchItems = [];
      const sumItemAmt = (v.items || []).reduce((s, it) => s + (Number(it.amount) || 0), 0);

      (v.items || []).forEach(it => {
        const iCode = it.itemCode || 'ITEM';
        const iName = itemMap.get(iCode) || it.itemName || 'Item';
        const qty = Number(it.qty) || 0;
        const rawAmt = Number(it.amount) || 0;
        const inclAmt = sumItemAmt > 0 ? (rawAmt / sumItemAmt) * amt : rawAmt;
        const unitRate = qty > 0 ? inclAmt / qty : 0;

        vchItems.push({
          itemName: iName,
          qty,
          rate: Math.round(unitRate * 100) / 100,
          amount: Math.round(inclAmt * 100) / 100
        });

        // Track items sold / bought
        if (v.type === 'SALES' || v.type === 'SALES_RETURN') {
          if (!itemsSoldMap.has(iCode)) {
            itemsSoldMap.set(iCode, { name: iName, itemCode: iCode, soldQty: 0, returnQty: 0, netQty: 0, amount: 0 });
          }
          const rec = itemsSoldMap.get(iCode);
          if (v.type === 'SALES') {
            rec.soldQty += qty;
            rec.amount += inclAmt;
          } else {
            rec.returnQty += qty;
            rec.amount -= inclAmt;
          }
          rec.netQty = rec.soldQty - rec.returnQty;
        } else if (v.type === 'PURCHASE' || v.type === 'PURCHASE_RETURN') {
          if (!itemsBoughtMap.has(iCode)) {
            itemsBoughtMap.set(iCode, { name: iName, itemCode: iCode, purchasedQty: 0, returnQty: 0, netQty: 0, amount: 0 });
          }
          const rec = itemsBoughtMap.get(iCode);
          if (v.type === 'PURCHASE') {
            rec.purchasedQty += qty;
            rec.amount += inclAmt;
          } else {
            rec.returnQty += qty;
            rec.amount -= inclAmt;
          }
          rec.netQty = rec.purchasedQty - rec.returnQty;
        }
      });

      timeline.push({
        id: v.id,
        date: v.date,
        vchNo: v.vchNo || '—',
        type: v.type,
        debit,
        credit,
        balance: runningBalance,
        items: vchItems
      });
    }

    const sortedTimeline = [...timeline].reverse();

    const itemsSold = Array.from(itemsSoldMap.values())
      .filter(i => i.netQty > 0 || i.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const itemsBought = Array.from(itemsBoughtMap.values())
      .filter(i => i.netQty > 0 || i.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const amountReceivable = runningBalance > 0 ? Math.round(runningBalance) : 0;
    const amountPayable = runningBalance < 0 ? Math.round(Math.abs(runningBalance)) : 0;

    const saleToReturnRatio = totalSales > 0 ? (totalSalesReturns / totalSales) : 0;
    let healthScore = 80;
    if (saleToReturnRatio > 0.2) healthScore -= 30;
    else if (saleToReturnRatio > 0.1) healthScore -= 15;
    else if (saleToReturnRatio < 0.03 && totalSales > 0) healthScore += 10;

    const creditLimit = account.creditLimit || 0;
    if (creditLimit > 0 && amountReceivable > creditLimit) {
      healthScore -= 25;
    } else if (amountReceivable <= 0 && totalSales > 0) {
      healthScore += 10;
    }

    healthScore = Math.max(10, Math.min(100, Math.round(healthScore)));
    const riskLevel = healthScore >= 75 ? 'Low' : healthScore >= 45 ? 'Medium' : 'High';
    const suggestedCreditLimit = Math.max(creditLimit, Math.round((totalSales || totalPurchases || 50000) * 0.3));

    // 5. FIFO Unpaid Bills and Aging Breakdown
    const aging = { current: 0, days31_60: 0, days61_90: 0, days90_plus: 0 };
    const unpaidBills = [];

    // Total credit available to offset sales (Receipts + Sales Returns + negative opening balance)
    let availableCredits = Math.round(totalReceipts + totalSalesReturns + (openingBalance < 0 ? Math.abs(openingBalance) : 0));

    // If positive opening balance exists, offset against availableCredits first
    if (openingBalance > 0) {
      if (availableCredits >= openingBalance) {
        availableCredits -= openingBalance;
      } else {
        const remainingOpen = openingBalance - availableCredits;
        availableCredits = 0;
        const openDiffDays = 95; // Opening balance is older than standard invoices
        aging.days90_plus += remainingOpen;
        unpaidBills.push({
          id: 'opening-bal',
          vchNo: 'Opening Balance',
          date: vouchers[0]?.date || new Date(),
          totalAmount: openingBalance,
          pendingAmount: Math.round(remainingOpen),
          daysOld: openDiffDays,
          daysOverdue: openDiffDays,
          status: 'CRITICAL_OVERDUE'
        });
      }
    }

    // Offset sales vouchers chronologically (FIFO)
    const salesVouchers = vouchers.filter(v => v.type === 'SALES');
    for (const sv of salesVouchers) {
      const settled = Number(sv.settledAmt || 0);
      const billAmt = Math.max(0, (Number(sv.totalAmt) || 0) - settled);
      if (billAmt <= 0) continue;

      if (availableCredits >= billAmt) {
        availableCredits -= billAmt;
      } else {
        const pendingAmt = billAmt - availableCredits;
        availableCredits = 0;

        const billDate = new Date(sv.date);
        const diffDays = Math.max(0, Math.floor((now.getTime() - billDate.getTime()) / (1000 * 60 * 60 * 24)));
        const creditDays = account.creditDays || 0;
        const daysOverdue = Math.max(0, diffDays - creditDays);

        if (diffDays <= 30) {
          aging.current += pendingAmt;
        } else if (diffDays <= 60) {
          aging.days31_60 += pendingAmt;
        } else if (diffDays <= 90) {
          aging.days61_90 += pendingAmt;
        } else {
          aging.days90_plus += pendingAmt;
        }

        unpaidBills.push({
          id: sv.id,
          vchNo: sv.vchNo || `VCH-${sv.id}`,
          date: sv.date,
          totalAmount: Math.round(billAmt),
          pendingAmount: Math.round(pendingAmt),
          daysOld: diffDays,
          daysOverdue,
          status: diffDays > 90 ? 'CRITICAL_OVERDUE' : daysOverdue > 0 ? 'OVERDUE' : 'CURRENT'
        });
      }
    }

    // Sort unpaid bills so the oldest/most overdue appear first
    unpaidBills.sort((a, b) => b.daysOld - a.daysOld);

    const rawDigits = (account.mobileNo || '').replace(/\D/g, '');
    const cleanPhone = rawDigits.length >= 10 ? rawDigits.slice(-10) : '';
    const partyCallLink = cleanPhone ? `tel:+91${cleanPhone}` : null;
    const partyWaLink = cleanPhone ? `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(`Hi ${account.name || 'Customer'}, sharing your account statement.`)}` : null;
    const passbookToken = generatePassbookToken(cleanPhone || account.masterCode);

    // Resolve live public passbook URL (never localhost so shared WhatsApp links open on customer phones)
    let passbookBase = 'https://passbook.busysync.in';
    try {
      const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      if (waSetting?.busyPassbookBaseUrl && !waSetting.busyPassbookBaseUrl.includes('localhost') && !waSetting.busyPassbookBaseUrl.includes('127.0.0.1')) {
        passbookBase = waSetting.busyPassbookBaseUrl.trim().replace(/\/+$/, '');
      }
    } catch (_) { }

    const passbookUrl = passbookToken ? `${passbookBase}/p/${passbookToken}` : `${passbookBase}/p?acc=${encodeURIComponent(account.masterCode)}`;

    return {
      account: {
        masterCode: account.masterCode,
        name: account.name,
        mobileNo: account.mobileNo || '',
        cleanPhone,
        partyCallLink,
        partyWaLink,
        passbookToken,
        passbookUrl,
        passbookBaseUrl: passbookBase,
        address: account.address || '',
        creditLimit: account.creditLimit || 0,
        creditDays: account.creditDays || null
      },
      kpis: {
        partyHealth: healthScore,
        saleToReturnRatio: +(saleToReturnRatio.toFixed(3)),
        riskLevel,
        suggestedCreditLimit,
        totalSales: Math.round(totalSales - totalSalesReturns),
        totalPurchases: Math.round(totalPurchases - totalPurchaseReturns),
        totalReceipts: Math.round(totalReceipts),
        totalPayments: Math.round(totalPayments),
        amountReceivable,
        amountPayable,
        aging: {
          current: Math.round(aging.current),
          days31_60: Math.round(aging.days31_60),
          days61_90: Math.round(aging.days61_90),
          days90_plus: Math.round(aging.days90_plus)
        }
      },
      aging: {
        current: Math.round(aging.current),
        days31_60: Math.round(aging.days31_60),
        days61_90: Math.round(aging.days61_90),
        days90_plus: Math.round(aging.days90_plus)
      },
      unpaidBills,
      itemsSold,
      itemsBought,
      timeline: sortedTimeline
    };
  }
}

const partiesInstance = new PartiesDashboardService();
partiesInstance.clearPartiesCache = clearPartiesCache;
module.exports = partiesInstance;

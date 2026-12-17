const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { calculateCashAndBankBalances } = require('../utils/cashHelper');
const cfoRoutes = require('../routes/cfoDashboardRoutes');

const executiveDashboardCache = new Map();
const executiveDashboardInFlight = new Map();
const EXEC_CACHE_TTL = 120000;

function clearExecutiveCache() {
  executiveDashboardCache.clear();
}

class ExecutiveDashboardService {
  async getExecutiveDashboard(fyId, compId, rawFyWhere, cumulativeFyIds) {
    const safeRawFyWhere = (rawFyWhere && rawFyWhere !== 'undefined') ? rawFyWhere : '1=1';
    const cacheKey = `${compId || 'all'}_${fyId || 'all'}`;

    const cached = executiveDashboardCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < EXEC_CACHE_TTL) {
      return cached.data;
    }

    if (executiveDashboardInFlight.has(cacheKey)) {
      return await executiveDashboardInFlight.get(cacheKey);
    }

    const calcPromise = (async () => {
      // All voucher aggregations in ONE raw query grouped by type — fast!
      const aggs = await prisma.$queryRawUnsafe(`
        SELECT type, CAST(SUM(totalAmt) AS REAL) as total
        FROM Voucher v
        WHERE ${safeRawFyWhere}
          AND type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN','RECEIPT','PAYMENT')
        GROUP BY type
      `);

      const byType = {};
      aggs.forEach(row => { byType[row.type] = Number(row.total) || 0; });

      const totalSales     = (byType['SALES'] || 0)    - (byType['SALES_RETURN'] || 0);
      const totalPurchases = (byType['PURCHASE'] || 0) - (byType['PURCHASE_RETURN'] || 0);
      const totalReceipts  = byType['RECEIPT'] || 0;
      const totalPayments  = byType['PAYMENT'] || 0;

      // Inventory value via raw SQL groupBy itemCode
      const invRows = await prisma.$queryRawUnsafe(`
        SELECT
          vi.itemCode,
          CAST(SUM(CASE WHEN v.type IN ('PURCHASE','SALES_RETURN') THEN vi.qty ELSE 0.0 END) AS REAL) as qtyIn,
          CAST(SUM(CASE WHEN v.type IN ('SALES','PURCHASE_RETURN') THEN vi.qty ELSE 0.0 END) AS REAL) as qtyOut,
          CAST(SUM(CASE WHEN v.type IN ('PURCHASE','SALES_RETURN') THEN vi.amount ELSE 0.0 END) AS REAL) as amountIn
        FROM VoucherItem vi
        JOIN Voucher v ON v.id = vi.voucherId
        WHERE ${safeRawFyWhere}
          AND vi.itemCode IS NOT NULL
          AND v.type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN')
        GROUP BY vi.itemCode
      `);

      let inventoryValue = 0;
      for (const row of invRows) {
        const qtyIn  = Number(row.qtyIn) || 0;
        const qtyOut = Number(row.qtyOut) || 0;
        const amtIn  = Number(row.amountIn) || 0;
        const netQty = qtyIn - qtyOut;
        const avgCost = qtyIn > 0 ? amtIn / qtyIn : 0;
        if (netQty > 0) inventoryValue += netQty * avgCost;
      }

      // Outstanding: use SAME logic as Outstanding Analysis page (single FY, party-level balance)
      let outstandingFyIds = [];
      if (fyId && fyId !== 'all') {
        outstandingFyIds = [fyId];
      } else {
        const whereClause = (compId && compId !== 'all') ? { companyId: compId } : {};
        const fys = await prisma.financialYear.findMany({
          where: whereClause,
          orderBy: { folderName: 'asc' },
          select: { id: true }
        });
        if (fys.length > 0) outstandingFyIds = [fys[fys.length - 1].id];
      }
      const allPartiesMap = await calculateOutstandingBalances(prisma, compId === 'all' ? null : compId, outstandingFyIds);

      let totalOutstanding = 0;
      let totalPayable = 0;
      for (const p of Object.values(allPartiesMap)) {
        if (p.balance > 0.01) totalOutstanding += p.balance;
        else if (p.balance < -0.01) totalPayable += Math.abs(p.balance);
      }

      const grossProfit      = totalSales - totalPurchases + inventoryValue;
      
      const cashBankStats    = await calculateCashAndBankBalances(prisma, compId, cumulativeFyIds);
      const cashInHand       = cashBankStats.closingCash;
      const totalBankBalance = cashBankStats.closingBank;
      const totalLiquidity   = cashBankStats.totalLiquidity;

      // Monthly trend using raw SQL
      const trendRows = await prisma.$queryRawUnsafe(`
        SELECT type, date, CAST(totalAmt AS REAL) as totalAmt
        FROM Voucher v
        WHERE ${safeRawFyWhere}
          AND type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN')
        ORDER BY date ASC
      `);

      const monthlyMap = new Map();
      for (const v of trendRows) {
        if (!v.date) continue;
        const d = new Date(v.date);
        const m = d.toLocaleString('default', { month: 'short', year: '2-digit' });
        const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (!monthlyMap.has(m)) monthlyMap.set(m, { name: m, sortKey, sales: 0, purchases: 0 });
        const entry = monthlyMap.get(m);
        const amt = Number(v.totalAmt) || 0;
        if (v.type === 'SALES') entry.sales += amt;
        else if (v.type === 'SALES_RETURN') entry.sales -= amt;
        else if (v.type === 'PURCHASE') entry.purchases += amt;
        else if (v.type === 'PURCHASE_RETURN') entry.purchases -= amt;
      }

      const monthlyTrend = Array.from(monthlyMap.values())
        .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
        .map(m => ({ name: m.name, sales: m.sales, purchases: m.purchases }));

      const payload = {
        kpis: { totalSales, totalPurchases, grossProfit, totalOutstanding, totalPayable, cashInHand, inventoryValue, totalReceipts, totalPayments, totalBankBalance, totalLiquidity },
        monthlyTrend
      };

      executiveDashboardCache.set(cacheKey, { timestamp: Date.now(), data: payload });
      return payload;
    })();

    executiveDashboardInFlight.set(cacheKey, calcPromise);
    try {
      return await calcPromise;
    } finally {
      executiveDashboardInFlight.delete(cacheKey);
    }
  }

  async getExecutiveHealth(fyId, compId, rawFyWhere, cumulativeFyIds) {
    const safeRawFyWhere = (rawFyWhere && rawFyWhere !== 'undefined') ? rawFyWhere : '1=1';
    // 1. Raw Aggregates
    const aggs = await prisma.$queryRawUnsafe(`
      SELECT type, CAST(SUM(totalAmt) AS REAL) as total, CAST(COUNT(*) AS INTEGER) as cnt
      FROM Voucher v
      WHERE ${safeRawFyWhere}
        AND type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN','RECEIPT','PAYMENT')
      GROUP BY type
    `);

    const byType = {};
    aggs.forEach(r => { byType[r.type] = { total: Number(r.total) || 0, cnt: Number(r.cnt) || 0 }; });

    const totalSales     = (byType['SALES']?.total || 0)    - (byType['SALES_RETURN']?.total || 0);
    const totalPurchases = (byType['PURCHASE']?.total || 0) - (byType['PURCHASE_RETURN']?.total || 0);

    // 2. Inventory Value
    const invRows = await prisma.$queryRawUnsafe(`
      SELECT
        vi.itemCode,
        CAST(SUM(CASE WHEN v.type IN ('PURCHASE','SALES_RETURN') THEN vi.qty ELSE 0.0 END) AS REAL) as qtyIn,
        CAST(SUM(CASE WHEN v.type IN ('SALES','PURCHASE_RETURN') THEN vi.qty ELSE 0.0 END) AS REAL) as qtyOut,
        CAST(SUM(CASE WHEN v.type IN ('PURCHASE','SALES_RETURN') THEN vi.amount ELSE 0.0 END) AS REAL) as amountIn
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      WHERE ${safeRawFyWhere}
        AND vi.itemCode IS NOT NULL
        AND v.type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN')
      GROUP BY vi.itemCode
    `);

    let inventoryValue = 0;
    let deadStockCount = 0;
    for (const row of invRows) {
      const qtyIn  = Number(row.qtyIn) || 0;
      const qtyOut = Number(row.qtyOut) || 0;
      const amtIn  = Number(row.amountIn) || 0;
      const netQty = qtyIn - qtyOut;
      const avgCost = qtyIn > 0 ? amtIn / qtyIn : 0;
      if (netQty > 0) { inventoryValue += netQty * avgCost; if (qtyOut === 0) deadStockCount++; }
    }
    const totalItems = invRows.length;

    // 3. Outstanding Analytics — same logic as Outstanding Analysis page (party-level balance)
    let outstandingFyIds = [];
    if (fyId && fyId !== 'all') {
      outstandingFyIds = [fyId];
    } else {
      const allFys = await prisma.financialYear.findMany({ orderBy: { folderName: 'asc' } });
      if (compId && compId !== 'all') {
        const companyFys = allFys.filter(f => f.companyId === compId);
        if (companyFys.length > 0) outstandingFyIds = [companyFys[companyFys.length - 1].id];
      } else {
        if (allFys.length > 0) outstandingFyIds = [allFys[allFys.length - 1].id];
      }
    }
    const allPartiesMap = await calculateOutstandingBalances(prisma, compId === 'all' ? null : compId, outstandingFyIds);

    let totalOutstanding = 0;
    let totalPayable = 0;
    let currentReceivables = 0; 
    let overdueGt180 = 0;        

    for (const key in allPartiesMap) {
      const p = allPartiesMap[key];
      if (p.balance > 0.01) {
        totalOutstanding += p.balance;
        currentReceivables += (p.b0_30 || 0);
        overdueGt180 += (p.b180_plus || 0);
      } else if (p.balance < -0.01) {
        totalPayable += Math.abs(p.balance);
      }
    }

    // 4. Monthly trend for consistency (handle epoch ms integer & text dates in SQLite)
    const sixMonthsAgoEpoch = Date.now() - (180 * 24 * 60 * 60 * 1000);
    const trendRows = await prisma.$queryRawUnsafe(`
      SELECT 
        strftime('%Y-%m', CASE WHEN typeof(v.date) = 'integer' THEN datetime(v.date / 1000, 'unixepoch', '+5.5 hours') ELSE v.date END) as month, 
        CAST(SUM(v.totalAmt) AS REAL) as total
      FROM Voucher v
      WHERE ${safeRawFyWhere} AND UPPER(v.type) = 'SALES'
        AND (
          (typeof(v.date) = 'integer' AND v.date >= ${sixMonthsAgoEpoch})
          OR (typeof(v.date) = 'text' AND (v.date >= date('now', '-6 months') OR DATE(v.date) >= date('now', '-6 months')))
          OR (DATE(v.date / 1000, 'unixepoch', '+5.5 hours') >= date('now', '-6 months'))
        )
      GROUP BY month ORDER BY month ASC
    `);
    const monthlySales = trendRows.map(r => Number(r.total) || 0);
    const avgMonthlySales = monthlySales.length > 0 ? monthlySales.reduce((a, b) => a + b, 0) / monthlySales.length : 0;
    const monthlyVariance = monthlySales.length > 1
      ? Math.sqrt(monthlySales.reduce((acc, v) => acc + Math.pow(v - avgMonthlySales, 2), 0) / monthlySales.length) / (avgMonthlySales || 1)
      : 0;

    // 5. Customer Base
    const uniqueCustomers = await prisma.$queryRawUnsafe(`
      SELECT COUNT(DISTINCT CASE WHEN accountCode != '1' THEN accountCode ELSE LOWER(TRIM(partyName)) END) as cnt 
      FROM Voucher v
      WHERE ${rawFyWhere} AND type = 'SALES' 
        AND (accountCode != '1' OR (partyName IS NOT NULL AND TRIM(partyName) != '' AND LOWER(TRIM(partyName)) NOT IN ('cash', 'cash sales')))
    `);
    const customerCount = Number(uniqueCustomers[0]?.cnt) || 0;

    const repeatRows = await prisma.$queryRawUnsafe(`
      SELECT COUNT(*) as cnt FROM (
        SELECT CASE WHEN accountCode != '1' THEN accountCode ELSE LOWER(TRIM(partyName)) END as custKey
        FROM Voucher v
        WHERE ${rawFyWhere} AND type = 'SALES' 
          AND (accountCode != '1' OR (partyName IS NOT NULL AND TRIM(partyName) != '' AND LOWER(TRIM(partyName)) NOT IN ('cash', 'cash sales')))
        GROUP BY custKey HAVING COUNT(*) > 1
      )
    `);
    const repeatCustomers = Number(repeatRows[0]?.cnt) || 0;

    // SCORING ENGINE
    let currentPct = 0;
    let above180Pct = 0;
    let netReceivableHealthPct = 0;
    let receivablesScore = 25;

    if (totalOutstanding > 0) {
      currentPct = (currentReceivables / totalOutstanding) * 100;
      above180Pct = (overdueGt180 / totalOutstanding) * 100;
      netReceivableHealthPct = currentPct - above180Pct;
      receivablesScore = Math.min(25, Math.max(0, (netReceivableHealthPct / 100) * 25));
    } else {
      currentPct = 100;
      above180Pct = 0;
      netReceivableHealthPct = 100;
      receivablesScore = 25;
    }

    const cashBankStats = await calculateCashAndBankBalances(prisma, compId, cumulativeFyIds);
    const cashInHand = cashBankStats.closingCash;
    const totalLiquidity = cashBankStats.totalLiquidity;
    const liquidityRatio = totalPayable > 0 ? (totalLiquidity + (totalOutstanding * 0.5)) / totalPayable : totalLiquidity > 0 ? 3 : 1;
    const liquidityScore = Math.min(20, Math.round(
      liquidityRatio >= 1.5 ? 20 :
      liquidityRatio >= 1.0 ? 16 :
      liquidityRatio >= 0.7 ? 12 :
      liquidityRatio >= 0.4 ? 8  : 4
    ));

    const inventoryTurnover = inventoryValue > 0 ? totalSales / inventoryValue : 0;
    const deadStockPct      = totalItems > 0 ? (deadStockCount / totalItems) * 100 : 0;
    const inventoryScore = Math.min(25, Math.round(
      inventoryTurnover >= 6 ? 25 :
      inventoryTurnover >= 4 ? 20 :
      inventoryTurnover >= 2 ? 14 :
      inventoryTurnover >= 1 ? 8  : 4
    ) - Math.round(deadStockPct * 0.1));

    const consistencyScore = Math.min(15, Math.round(
      monthlyVariance < 0.15 ? 15 :
      monthlyVariance < 0.30 ? 12 :
      monthlyVariance < 0.50 ? 8  :
      monthlyVariance < 0.80 ? 5  : 2
    ));

    const repeatPct = customerCount > 0 ? (repeatCustomers / customerCount) * 100 : 0;
    const retentionScore = Math.min(15, Math.round(
      repeatPct >= 60 ? 15 :
      repeatPct >= 40 ? 12 :
      repeatPct >= 20 ? 8  :
      repeatPct >= 10 ? 4  : 2
    ));

    const safeScore = (s) => Math.max(0, Math.round(s));

    const breakdown = {
      receivables: {
        label: 'Receivables Health',
        score: safeScore(receivablesScore),
        max: 25,
        detail: `Outstanding: ₹${Math.round(totalOutstanding).toLocaleString('en-IN')} | Current (≤30d): ${currentPct.toFixed(1)}% | Overdue (>180d): ${above180Pct.toFixed(1)}% | Net Score: ${netReceivableHealthPct.toFixed(1)}%`
      },
      liquidity: {
        label: 'Cash Liquidity',
        score: safeScore(liquidityScore),
        max: 20,
        detail: `Receipt/Payment ratio: ${liquidityRatio.toFixed(2)}x`
      },
      inventory: {
        label: 'Inventory Efficiency',
        score: safeScore(inventoryScore),
        max: 25,
        detail: `Turnover: ${inventoryTurnover.toFixed(1)}x, Dead stock: ${deadStockPct.toFixed(0)}% of items`
      },
      consistency: {
        label: 'Sales Consistency',
        score: safeScore(consistencyScore),
        max: 15,
        detail: `Monthly variance: ${(monthlyVariance * 100).toFixed(0)}%`
      },
      retention: {
        label: 'Customer Retention',
        score: safeScore(retentionScore),
        max: 15,
        detail: `${repeatCustomers} of ${customerCount} customers are repeat buyers (${repeatPct.toFixed(0)}%)`
      }
    };

    const totalScore = Object.values(breakdown).reduce((sum, v) => sum + v.score, 0);

    const interpretation =
      totalScore >= 85 ? '🟢 Excellent — Business is performing at peak health' :
      totalScore >= 70 ? '🟡 Good — Strong fundamentals, minor improvements needed' :
      totalScore >= 55 ? '🟠 Fair — Attention required in weak areas' :
      totalScore >= 40 ? '🔴 Concerning — Significant risks identified' :
                         '⛔ Critical — Immediate intervention required';

    const financialSuggestions = [];

    if (overdueGt180 > 0 || currentPct < 75) {
      const ptsToGain = Math.round(25 - receivablesScore);
      financialSuggestions.push({
        id: 'collect_overdue',
        category: 'FINANCE_RECEIVABLES',
        title: `Accelerate Collection of Overdue Customer Receivables`,
        description: `Overdue >180 days: ₹${Math.round(overdueGt180).toLocaleString('en-IN')}. Sending automated WhatsApp payment reminders will recover tied-up working capital.`,
        potentialPoints: Math.max(2, ptsToGain),
        targetRoute: '/outstanding',
        actionLabel: 'Collect Receivables'
      });
    }

    if (liquidityRatio < 1.5) {
      const ptsToGain = Math.round(20 - liquidityScore);
      financialSuggestions.push({
        id: 'improve_liquidity',
        category: 'FINANCE_LIQUIDITY',
        title: `Improve Cash Receipt vs Payment Buffer (Target 1.5x)`,
        description: `Current Receipt/Payment liquidity ratio is ${liquidityRatio.toFixed(2)}x. Aligning sales collections before major vendor payouts creates a safe treasury buffer.`,
        potentialPoints: Math.max(3, ptsToGain),
        targetRoute: '/cash-flow',
        actionLabel: 'Review Cash Flow'
      });
    }

    if (totalPayable > 0 && totalPayable > (totalSales * 0.25)) {
      financialSuggestions.push({
        id: 'vendor_payables',
        category: 'FINANCE_PAYABLES',
        title: `Optimize Vendor Payment Terms & Credit Cycles`,
        description: `Outstanding vendor payables stand at ₹${Math.round(totalPayable).toLocaleString('en-IN')}. Requesting 30-day extended payment terms protects working capital.`,
        potentialPoints: 4,
        targetRoute: '/outstanding',
        actionLabel: 'Manage Payables'
      });
    }

    return { totalScore, breakdown, interpretation, financialSuggestions };
  }
}

const instance = new ExecutiveDashboardService();
instance.clearExecutiveCache = clearExecutiveCache;
module.exports = instance;

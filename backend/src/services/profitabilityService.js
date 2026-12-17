'use strict';

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const XLSX = require('xlsx');

class ProfitabilityService {

  /**
   * Resolve FY IDs based on query
   */
  async _resolveFyIds(query) {
    const { financialYearId, companyCode } = query || {};
    let whereClause = {};

    if (companyCode) {
      const company = await prisma.company.findFirst({
        where: { companyCode: String(companyCode).trim().toUpperCase() }
      });
      if (company) whereClause.companyId = company.id;
    }

    const allFys = await prisma.financialYear.findMany({
      where: whereClause,
      orderBy: { startDate: 'desc' }
    });

    if (financialYearId && financialYearId !== 'ALL' && financialYearId !== 'all') {
      const match = allFys.find(f => f.id === financialYearId || f.folderName === financialYearId);
      if (match) return [match.id];
      return [financialYearId];
    }

    if (allFys.length > 0) {
      return [allFys[0].id]; // Default to active/latest FY
    }
    return [];
  }

  /**
   * Build Date Filter clause (handles integer epoch ms & text formats with IST timezone)
   */
  _buildDateFilter(query, prefix = 'v.') {
    const { startDate, endDate } = query || {};
    let clause = '';
    if (startDate) {
      const s = String(startDate).trim().slice(0, 10);
      const startEpoch = new Date(`${s}T00:00:00+05:30`).getTime();
      if (!isNaN(startEpoch)) {
        clause += ` AND (
          (typeof(${prefix}date) = 'integer' AND ${prefix}date >= ${startEpoch})
          OR (typeof(${prefix}date) = 'text' AND (${prefix}date >= '${s}' OR ${prefix}date >= '${s}T00:00:00.000Z'))
          OR (DATE(${prefix}date / 1000, 'unixepoch', '+5.5 hours') >= '${s}')
        )`;
      }
    }
    if (endDate) {
      const e = String(endDate).trim().slice(0, 10);
      const endEpoch = new Date(`${e}T23:59:59.999+05:30`).getTime();
      if (!isNaN(endEpoch)) {
        clause += ` AND (
          (typeof(${prefix}date) = 'integer' AND ${prefix}date <= ${endEpoch})
          OR (typeof(${prefix}date) = 'text' AND (${prefix}date <= '${e}T23:59:59.999Z' OR ${prefix}date <= '${e}'))
          OR (DATE(${prefix}date / 1000, 'unixepoch', '+5.5 hours') <= '${e}')
        )`;
      }
    }
    return clause;
  }

  /**
   * 1. Get Weighted-Average Unit Cost (COGS Rate) per item
   */
  async getItemCostMap(fyIds) {
    const fyEscaped = (fyIds && fyIds.length > 0) ? fyIds.map(id => `'${id}'`).join(',') : null;
    const fyClause = fyEscaped ? `AND v.financialYearId IN (${fyEscaped})` : '';

    const purRows = await prisma.$queryRawUnsafe(`
      SELECT vi.itemCode,
             CAST(SUM(vi.amount) AS REAL) as totalPurAmt,
             CAST(SUM(vi.qty) AS REAL) as totalPurQty
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      WHERE v.type = 'PURCHASE'
        AND vi.qty > 0
        ${fyClause}
      GROUP BY vi.itemCode
    `);

    const costMap = new Map();
    for (const r of purRows) {
      if (r.totalPurQty > 0 && r.itemCode) {
        costMap.set(String(r.itemCode).trim(), Math.max(0, r.totalPurAmt / r.totalPurQty));
      }
    }

    // Secondary fallback: All purchases across all years for items missing current FY purchase
    const missingPurRows = await prisma.$queryRawUnsafe(`
      SELECT vi.itemCode,
             CAST(SUM(vi.amount) AS REAL) as totalPurAmt,
             CAST(SUM(vi.qty) AS REAL) as totalPurQty
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      WHERE v.type = 'PURCHASE'
        AND vi.qty > 0
      GROUP BY vi.itemCode
    `);

    for (const r of missingPurRows) {
      const code = String(r.itemCode || '').trim();
      if (code && !costMap.has(code) && r.totalPurQty > 0) {
        costMap.set(code, Math.max(0, r.totalPurAmt / r.totalPurQty));
      }
    }

    return costMap;
  }

  /**
   * 2. High-Level Profitability & Gross Margin Summary
   */
  async getProfitabilitySummary(query) {
    const fyIds = await this._resolveFyIds(query);
    if (fyIds.length === 0) {
      return {
        revenue: 0,
        cogs: 0,
        grossProfit: 0,
        grossMarginPct: 0,
        markupPct: 0,
        totalItemsSold: 0,
        activeCustomersCount: 0,
        deadCapitalValue: 0,
        highRiskDebtorsCount: 0
      };
    }

    const fyEscaped = fyIds.map(id => `'${id}'`).join(',');
    const dateFilter = this._buildDateFilter(query);
    const costMap = await this.getItemCostMap(fyIds);

    // Sales and Returns Aggregations
    const salesItemRows = await prisma.$queryRawUnsafe(`
      SELECT vi.itemCode, v.type,
             CAST(SUM(vi.amount) AS REAL) as totalAmt,
             CAST(SUM(vi.qty) AS REAL) as totalQty
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      WHERE v.financialYearId IN (${fyEscaped})
        ${dateFilter}
        AND v.type IN ('SALES', 'SALES_RETURN')
        AND vi.itemCode IS NOT NULL
      GROUP BY vi.itemCode, v.type
    `);

    let totalRevenue = 0;
    let totalCogs = 0;
    let totalItemsSold = 0;

    for (const row of salesItemRows) {
      const code = String(row.itemCode || '').trim();
      const amt = Number(row.totalAmt) || 0;
      const qty = Number(row.totalQty) || 0;
      const unitCost = costMap.get(code) || 0;

      if (row.type === 'SALES') {
        totalRevenue += amt;
        totalCogs += (qty * unitCost);
        totalItemsSold += qty;
      } else if (row.type === 'SALES_RETURN') {
        totalRevenue -= amt;
        totalCogs -= (qty * unitCost);
        totalItemsSold -= qty;
      }
    }

    const grossProfit = totalRevenue - totalCogs;
    const grossMarginPct = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
    const markupPct = totalCogs > 0 ? (grossProfit / totalCogs) * 100 : 0;

    // Active unique billing customers
    const customerCountRaw = await prisma.$queryRawUnsafe(`
      SELECT COUNT(DISTINCT CASE WHEN v.partyName IS NOT NULL AND v.partyName != '' THEN v.partyName ELSE v.accountCode END) as cnt
      FROM Voucher v
      WHERE v.financialYearId IN (${fyEscaped})
        ${dateFilter}
        AND v.type = 'SALES'
    `);
    const activeCustomersCount = Number(customerCountRaw[0]?.cnt) || 0;

    // Dead Stock estimate
    const deadStockSummary = await this.getDeadStockCapitalBleed({ ...query, thresholdDays: 90, limit: 1 });

    return {
      revenue: Math.round(totalRevenue),
      cogs: Math.round(totalCogs),
      grossProfit: Math.round(grossProfit),
      grossMarginPct: +(grossMarginPct.toFixed(1)),
      markupPct: +(markupPct.toFixed(1)),
      totalItemsSold: Math.round(totalItemsSold),
      activeCustomersCount,
      deadCapitalValue: deadStockSummary?.totalBlockedCapital || 0,
      highRiskDebtorsCount: 0 // Will be populated by customer intelligence
    };
  }

  /**
   * 3. Product-Wise Profit & Margin Matrix (Item-Level)
   */
  async getProductProfitability(query) {
    const fyIds = await this._resolveFyIds(query);
    if (fyIds.length === 0) return { items: [], totalCount: 0 };

    const fyEscaped = fyIds.map(id => `'${id}'`).join(',');
    const dateFilter = this._buildDateFilter(query);
    const costMap = await this.getItemCostMap(fyIds);

    const {
      search = '',
      category = 'ALL',
      marginTier = 'ALL',
      sortBy = 'profit',
      sortOrder = 'desc',
      page = 1,
      limit = 50
    } = query || {};

    let catFilter = '';
    if (category && category !== 'ALL') {
      catFilter = ` AND i.parentGrp = '${category.replace(/'/g, "''")}'`;
    }

    let searchFilter = '';
    if (search && search.trim()) {
      const s = search.trim().replace(/'/g, "''");
      searchFilter = ` AND (i.name LIKE '%${s}%' OR vi.itemCode LIKE '%${s}%' OR i.mfgData LIKE '%${s}%')`;
    }

    const itemRaw = await prisma.$queryRawUnsafe(`
      SELECT vi.itemCode,
             COALESCE(i.name, vi.itemCode) as itemName,
             COALESCE(i.parentGrp, 'General / Uncategorized') as categoryName,
             COALESCE(i.mfgData, 'General Brand') as mfgBrand,
             CAST(SUM(CASE WHEN v.type = 'SALES' THEN vi.amount ELSE 0 END) - SUM(CASE WHEN v.type = 'SALES_RETURN' THEN vi.amount ELSE 0 END) AS REAL) as revenue,
             CAST(SUM(CASE WHEN v.type = 'SALES' THEN vi.qty ELSE 0 END) - SUM(CASE WHEN v.type = 'SALES_RETURN' THEN vi.qty ELSE 0 END) AS REAL) as qtySold,
             COUNT(DISTINCT v.id) as ordersCount
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      LEFT JOIN Item i ON i.itemCode = vi.itemCode
      WHERE v.financialYearId IN (${fyEscaped})
        ${dateFilter}
        ${catFilter}
        ${searchFilter}
        AND v.type IN ('SALES', 'SALES_RETURN')
        AND vi.itemCode IS NOT NULL
      GROUP BY vi.itemCode, i.name, i.parentGrp, i.mfgData
      HAVING revenue != 0 OR qtySold != 0
    `);

    let items = itemRaw.map(row => {
      const code = String(row.itemCode || '').trim();
      const revenue = Number(row.revenue) || 0;
      const qtySold = Number(row.qtySold) || 0;
      const avgSellingPrice = qtySold > 0 ? (revenue / qtySold) : 0;
      const cogsRate = costMap.get(code) || 0;
      const totalCogs = qtySold * cogsRate;
      const grossProfit = revenue - totalCogs;
      const grossMarginPct = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
      const markupPct = totalCogs > 0 ? (grossProfit / totalCogs) * 100 : 0;

      let marginTier = 'HEALTHY';
      if (grossMarginPct >= 25) marginTier = 'HIGH';
      else if (grossMarginPct >= 12) marginTier = 'HEALTHY';
      else if (grossMarginPct >= 0) marginTier = 'THIN';
      else marginTier = 'NEGATIVE';

      return {
        itemCode: code,
        name: row.itemName,
        category: row.categoryName,
        brand: row.mfgBrand,
        qtySold: Math.round(qtySold * 100) / 100,
        revenue: Math.round(revenue),
        avgSellingPrice: +(avgSellingPrice.toFixed(2)),
        cogsRate: +(cogsRate.toFixed(2)),
        totalCogs: Math.round(totalCogs),
        grossProfit: Math.round(grossProfit),
        grossMarginPct: +(grossMarginPct.toFixed(1)),
        markupPct: +(markupPct.toFixed(1)),
        marginTier,
        ordersCount: Number(row.ordersCount) || 0
      };
    });

    // Apply Margin Tier Filter
    if (marginTier && marginTier !== 'ALL') {
      items = items.filter(it => it.marginTier === marginTier);
    }

    // Sort items
    items.sort((a, b) => {
      let valA = a[sortBy] ?? 0;
      let valB = b[sortBy] ?? 0;
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (sortOrder === 'asc') return valA > valB ? 1 : -1;
      return valA < valB ? 1 : -1;
    });

    const totalCount = items.length;
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 50;
    const paginatedItems = items.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return {
      items: paginatedItems,
      totalCount,
      page: pageNum,
      totalPages: Math.ceil(totalCount / limitNum)
    };
  }

  /**
   * 4. Category-Wise Profitability & 4-Quadrant Contribution Matrix
   */
  async getCategoryProfitability(query) {
    const fyIds = await this._resolveFyIds(query);
    if (fyIds.length === 0) return { categories: [], totalRevenue: 0, totalProfit: 0 };

    const fyEscaped = fyIds.map(id => `'${id}'`).join(',');
    const dateFilter = this._buildDateFilter(query);
    const costMap = await this.getItemCostMap(fyIds);

    const itemRaw = await prisma.$queryRawUnsafe(`
      SELECT vi.itemCode,
             COALESCE(i.parentGrp, 'General / Uncategorized') as categoryName,
             CAST(SUM(CASE WHEN v.type = 'SALES' THEN vi.amount ELSE 0 END) - SUM(CASE WHEN v.type = 'SALES_RETURN' THEN vi.amount ELSE 0 END) AS REAL) as revenue,
             CAST(SUM(CASE WHEN v.type = 'SALES' THEN vi.qty ELSE 0 END) - SUM(CASE WHEN v.type = 'SALES_RETURN' THEN vi.qty ELSE 0 END) AS REAL) as qtySold
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      LEFT JOIN Item i ON i.itemCode = vi.itemCode
      WHERE v.financialYearId IN (${fyEscaped})
        ${dateFilter}
        AND v.type IN ('SALES', 'SALES_RETURN')
        AND vi.itemCode IS NOT NULL
      GROUP BY vi.itemCode, i.parentGrp
    `);

    const catMap = {};
    let grandRevenue = 0;
    let grandProfit = 0;

    for (const r of itemRaw) {
      const cat = r.categoryName || 'General / Uncategorized';
      if (!catMap[cat]) {
        catMap[cat] = {
          categoryName: cat,
          revenue: 0,
          totalCogs: 0,
          grossProfit: 0,
          qtySold: 0,
          itemCodes: new Set()
        };
      }

      const rev = Number(r.revenue) || 0;
      const qty = Number(r.qtySold) || 0;
      const cost = costMap.get(String(r.itemCode).trim()) || 0;
      const cogs = qty * cost;
      const gp = rev - cogs;

      catMap[cat].revenue += rev;
      catMap[cat].totalCogs += cogs;
      catMap[cat].grossProfit += gp;
      catMap[cat].qtySold += qty;
      catMap[cat].itemCodes.add(String(r.itemCode));

      grandRevenue += rev;
      grandProfit += gp;
    }

    const categories = Object.values(catMap).map(c => {
      const revenue = Math.round(c.revenue);
      const grossProfit = Math.round(c.grossProfit);
      const blendedMarginPct = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
      const revenueSharePct = grandRevenue > 0 ? (revenue / grandRevenue) * 100 : 0;
      const profitSharePct = grandProfit > 0 ? (grossProfit / grandProfit) * 100 : 0;

      // 4-Quadrant Strategic Classification
      let quadrant = 'CASH_COWS';
      if (revenueSharePct >= 10 && blendedMarginPct >= 12) quadrant = 'STARS';
      else if (revenueSharePct >= 10 && blendedMarginPct < 12) quadrant = 'CASH_COWS';
      else if (revenueSharePct < 10 && blendedMarginPct >= 12) quadrant = 'NICHE_GEMS';
      else quadrant = 'DRAGS';

      return {
        categoryName: c.categoryName,
        itemCount: c.itemCodes.size,
        qtySold: Math.round(c.qtySold),
        revenue,
        totalCogs: Math.round(c.totalCogs),
        grossProfit,
        blendedMarginPct: +(blendedMarginPct.toFixed(1)),
        revenueSharePct: +(revenueSharePct.toFixed(1)),
        profitSharePct: +(profitSharePct.toFixed(1)),
        quadrant
      };
    });

    categories.sort((a, b) => b.grossProfit - a.grossProfit);

    return {
      categories,
      totalRevenue: Math.round(grandRevenue),
      totalProfit: Math.round(grandProfit)
    };
  }

  /**
   * 5. Customer-Wise Profitability & Lifetime Value (LTV)
   */
  async getCustomerProfitability(query) {
    const fyIds = await this._resolveFyIds(query);
    if (fyIds.length === 0) return { customers: [], totalCount: 0 };

    const fyEscaped = fyIds.map(id => `'${id}'`).join(',');
    const dateFilter = this._buildDateFilter(query);
    const costMap = await this.getItemCostMap(fyIds);

    const {
      search = '',
      tier = 'ALL',
      sortBy = 'grossProfit',
      sortOrder = 'desc',
      page = 1,
      limit = 50
    } = query || {};

    let searchFilter = '';
    if (search && search.trim()) {
      const s = search.trim().replace(/'/g, "''");
      searchFilter = ` AND (v.partyName LIKE '%${s}%' OR v.mobileNo LIKE '%${s}%' OR v.accountCode LIKE '%${s}%')`;
    }

    // Step A: Calculate revenue and line item COGS per customer
    const custRaw = await prisma.$queryRawUnsafe(`
      SELECT v.accountCode,
             COALESCE(v.partyName, 'Counter Customer') as partyName,
             v.mobileNo,
             vi.itemCode,
             CAST(SUM(CASE WHEN v.type = 'SALES' THEN vi.amount ELSE 0 END) - SUM(CASE WHEN v.type = 'SALES_RETURN' THEN vi.amount ELSE 0 END) AS REAL) as revenue,
             CAST(SUM(CASE WHEN v.type = 'SALES' THEN vi.qty ELSE 0 END) - SUM(CASE WHEN v.type = 'SALES_RETURN' THEN vi.qty ELSE 0 END) AS REAL) as qtySold,
             COUNT(DISTINCT v.id) as billsCount,
             MAX(v.date) as lastPurchaseDate
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      WHERE v.financialYearId IN (${fyEscaped})
        ${dateFilter}
        ${searchFilter}
        AND v.type IN ('SALES', 'SALES_RETURN')
        AND v.partyName IS NOT NULL
        AND v.partyName != ''
      GROUP BY v.accountCode, v.partyName, v.mobileNo, vi.itemCode
    `);

    // Step B: Aggregate by Customer
    const custAggMap = new Map();
    for (const r of custRaw) {
      const key = String(r.accountCode || r.partyName).trim();
      if (!custAggMap.has(key)) {
        custAggMap.set(key, {
          accountCode: r.accountCode,
          partyName: r.partyName,
          mobileNo: r.mobileNo || '',
          revenue: 0,
          totalCogs: 0,
          billsCount: Number(r.billsCount) || 1,
          lastPurchaseDate: r.lastPurchaseDate ? new Date(Number(r.lastPurchaseDate)).toISOString().slice(0, 10) : ''
        });
      }

      const rec = custAggMap.get(key);
      const rev = Number(r.revenue) || 0;
      const qty = Number(r.qtySold) || 0;
      const cost = costMap.get(String(r.itemCode).trim()) || 0;
      const cogs = qty * cost;

      rec.revenue += rev;
      rec.totalCogs += cogs;
    }

    // Step C: Fetch Outstanding Balances for these Accounts
    const accountCodes = Array.from(custAggMap.values()).map(c => c.accountCode).filter(Boolean);
    const balanceMap = new Map();
    if (accountCodes.length > 0) {
      const codeList = accountCodes.map(c => `'${c}'`).join(',');
      const balRows = await prisma.$queryRawUnsafe(`
        SELECT v.accountCode,
               CAST(SUM(CASE WHEN v.type IN ('SALES', 'DEBIT_NOTE') THEN v.totalAmt ELSE 0 END) -
                    SUM(CASE WHEN v.type IN ('RECEIPT', 'CREDIT_NOTE', 'SALES_RETURN') THEN v.totalAmt ELSE 0 END) AS REAL) as outstanding
        FROM Voucher v
        WHERE v.accountCode IN (${codeList})
        GROUP BY v.accountCode
      `);
      balRows.forEach(b => balanceMap.set(b.accountCode, Number(b.outstanding) || 0));
    }

    // Step D: Calculate Profit, Margin, and Debt-to-Profit Ratio
    let customers = Array.from(custAggMap.values()).map(c => {
      const revenue = Math.round(c.revenue);
      const totalCogs = Math.round(c.totalCogs);
      const grossProfit = revenue - totalCogs;
      const effectiveMarginPct = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
      const avgOrderValue = c.billsCount > 0 ? Math.round(revenue / c.billsCount) : revenue;
      const outstanding = Math.max(0, Math.round(balanceMap.get(c.accountCode) || 0));

      const debtToProfitRatio = grossProfit > 0 ? +(outstanding / grossProfit).toFixed(2) : (outstanding > 0 ? 99.9 : 0);

      let customerTier = 'GROWTH';
      if (grossProfit >= 25000 && debtToProfitRatio < 1.5) customerTier = 'ELITE_VIP';
      else if (debtToProfitRatio >= 4.0 || grossProfit < 0) customerTier = 'CAPITAL_TRAP';
      else customerTier = 'GROWTH';

      return {
        accountCode: c.accountCode,
        partyName: c.partyName,
        mobileNo: c.mobileNo,
        billsCount: c.billsCount,
        revenue,
        totalCogs,
        grossProfit,
        effectiveMarginPct: +(effectiveMarginPct.toFixed(1)),
        avgOrderValue,
        outstanding,
        debtToProfitRatio,
        customerTier,
        lastPurchaseDate: c.lastPurchaseDate
      };
    });

    if (tier && tier !== 'ALL') {
      customers = customers.filter(c => c.customerTier === tier);
    }

    customers.sort((a, b) => {
      let valA = a[sortBy] ?? 0;
      let valB = b[sortBy] ?? 0;
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (sortOrder === 'asc') return valA > valB ? 1 : -1;
      return valA < valB ? 1 : -1;
    });

    const totalCount = customers.length;
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 50;
    const paginatedCustomers = customers.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return {
      customers: paginatedCustomers,
      totalCount,
      page: pageNum,
      totalPages: Math.ceil(totalCount / limitNum)
    };
  }

  /**
   * 6. Slow-Moving & Dead Capital Bleed Engine
   */
  async getDeadStockCapitalBleed(query) {
    const fyIds = await this._resolveFyIds(query);
    const { thresholdDays = 90, limit = 50 } = query || {};
    const daysLimit = parseInt(thresholdDays, 10) || 90;
    const cutoffDate = new Date(Date.now() - daysLimit * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const costMap = await this.getItemCostMap(fyIds);

    // Compute Net Inward vs Outward Quantity per item to determine current physical stock
    const stockRaw = await prisma.$queryRawUnsafe(`
      SELECT vi.itemCode,
             COALESCE(i.name, vi.itemCode) as itemName,
             COALESCE(i.parentGrp, 'General') as categoryName,
             CAST(SUM(CASE WHEN v.type IN ('PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN') THEN vi.qty ELSE 0 END) -
                  SUM(CASE WHEN v.type IN ('SALES', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE') THEN vi.qty ELSE 0 END) AS REAL) as stockQty,
             MAX(CASE 
               WHEN v.type = 'SALES' THEN 
                 CASE 
                   WHEN typeof(v.date) = 'integer' THEN DATE(v.date / 1000, 'unixepoch', '+5.5 hours')
                   ELSE SUBSTR(v.date, 1, 10)
                 END
               ELSE NULL 
             END) as lastSaleDate
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      LEFT JOIN Item i ON i.itemCode = vi.itemCode
      WHERE vi.itemCode IS NOT NULL
      GROUP BY vi.itemCode, i.name, i.parentGrp
      HAVING stockQty > 0
    `);

    let deadItems = [];
    let totalBlockedCapital = 0;
    let totalMonthlyInterestBleed = 0;

    for (const r of stockRaw) {
      const lastSale = r.lastSaleDate || '2020-01-01';
      if (lastSale <= cutoffDate) {
        const qty = Math.round(Number(r.stockQty) * 100) / 100;
        const code = String(r.itemCode).trim();
        const unitCost = costMap.get(code) || 0;
        const blockedCapital = Math.round(qty * unitCost);

        if (blockedCapital > 100) {
          // Annual CC rate = 12% p.a. (1% monthly interest cost)
          const monthlyBleed = Math.round(blockedCapital * 0.01);
          totalBlockedCapital += blockedCapital;
          totalMonthlyInterestBleed += monthlyBleed;

          const daysIdle = Math.round((Date.now() - new Date(lastSale).getTime()) / (24 * 60 * 60 * 1000));

          let recommendedAction = 'Markdown 15% Clearance';
          if (daysIdle > 180) recommendedAction = 'Bundle with Star Items / Supplier Return';
          else if (daysIdle > 120) recommendedAction = 'Markdown 25% Flash Sale';

          deadItems.push({
            itemCode: code,
            name: r.itemName,
            category: r.categoryName,
            stockQty: qty,
            unitCost: +(unitCost.toFixed(2)),
            blockedCapital,
            monthlyInterestBleed: monthlyBleed,
            lastSaleDate: lastSale,
            daysIdle,
            recommendedAction
          });
        }
      }
    }

    deadItems.sort((a, b) => b.blockedCapital - a.blockedCapital);

    return {
      thresholdDays: daysLimit,
      totalDeadItemsCount: deadItems.length,
      totalBlockedCapital,
      totalMonthlyInterestBleed,
      deadItems: deadItems.slice(0, parseInt(limit, 10) || 50)
    };
  }

  /**
   * 7. Generate Multi-Tab Excel Financial Intelligence Package
   */
  async generateProfitabilityExcel(query) {
    const summary = await this.getProfitabilitySummary(query);
    const { items } = await this.getProductProfitability({ ...query, limit: 1000 });
    const { categories } = await this.getCategoryProfitability(query);
    const { customers } = await this.getCustomerProfitability({ ...query, limit: 1000 });
    const deadStock = await this.getDeadStockCapitalBleed({ ...query, thresholdDays: 90, limit: 500 });

    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive KPI Summary
    const summaryData = [
      ['BUSYSYNC ENTERPRISE BUSINESS INTELLIGENCE REPORT'],
      ['Generated On', new Date().toLocaleString('en-IN')],
      [],
      ['Metric', 'Value'],
      ['Total Sales Revenue', `₹ ${summary.revenue.toLocaleString('en-IN')}`],
      ['Total Cost of Goods Sold (COGS)', `₹ ${summary.cogs.toLocaleString('en-IN')}`],
      ['Total Gross Profit', `₹ ${summary.grossProfit.toLocaleString('en-IN')}`],
      ['Blended Gross Margin %', `${summary.grossMarginPct}%`],
      ['Total Items Sold (Units)', summary.totalItemsSold],
      ['Active Unique Customers', summary.activeCustomersCount],
      ['Blocked Dead Capital (>90d)', `₹ ${deadStock.totalBlockedCapital.toLocaleString('en-IN')}`],
      ['Monthly Holding Interest Cost (12% CC)', `₹ ${deadStock.totalMonthlyInterestBleed.toLocaleString('en-IN')}`]
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

    // Sheet 2: Product Margins
    const productRows = items.map(p => ({
      'Item Code': p.itemCode,
      'Product Name': p.name,
      'Category': p.category,
      'Brand': p.brand,
      'Units Sold': p.qtySold,
      'Revenue (₹)': p.revenue,
      'Avg Sell Rate (₹)': p.avgSellingPrice,
      'Cost Rate (₹)': p.cogsRate,
      'COGS (₹)': p.totalCogs,
      'Gross Profit (₹)': p.grossProfit,
      'Gross Margin %': p.grossMarginPct,
      'Margin Tier': p.marginTier
    }));
    const wsProducts = XLSX.utils.json_to_sheet(productRows);
    XLSX.utils.book_append_sheet(wb, wsProducts, 'Product Profitability');

    // Sheet 3: Category Matrix
    const catRows = categories.map(c => ({
      'Category': c.categoryName,
      'SKU Count': c.itemCount,
      'Units Sold': c.qtySold,
      'Revenue (₹)': c.revenue,
      'Revenue Share %': c.revenueSharePct,
      'COGS (₹)': c.totalCogs,
      'Gross Profit (₹)': c.grossProfit,
      'Profit Share %': c.profitSharePct,
      'Blended Margin %': c.blendedMarginPct,
      'Strategic Quadrant': c.quadrant
    }));
    const wsCategories = XLSX.utils.json_to_sheet(catRows);
    XLSX.utils.book_append_sheet(wb, wsCategories, 'Category Matrix');

    // Sheet 4: Customer LTV & Debt Ratio
    const custRows = customers.map(c => ({
      'Account Code': c.accountCode,
      'Customer Name': c.partyName,
      'Mobile': c.mobileNo,
      'Bills Count': c.billsCount,
      'Total Revenue (₹)': c.revenue,
      'Gross Profit (₹)': c.grossProfit,
      'Margin %': c.effectiveMarginPct,
      'Avg Order Value (₹)': c.avgOrderValue,
      'Outstanding Debt (₹)': c.outstanding,
      'Debt-to-Profit Ratio': c.debtToProfitRatio,
      'Customer Tier': c.customerTier,
      'Last Purchase Date': c.lastPurchaseDate
    }));
    const wsCustomers = XLSX.utils.json_to_sheet(custRows);
    XLSX.utils.book_append_sheet(wb, wsCustomers, 'Customer LTV');

    // Sheet 5: Dead Stock Capital Bleed
    const deadRows = (deadStock.deadItems || []).map(d => ({
      'Item Code': d.itemCode,
      'Product Name': d.name,
      'Category': d.category,
      'Stock Qty': d.stockQty,
      'Unit Cost (₹)': d.unitCost,
      'Blocked Capital (₹)': d.blockedCapital,
      'Monthly Interest Bleed (₹)': d.monthlyInterestBleed,
      'Last Sale Date': d.lastSaleDate,
      'Days Idle': d.daysIdle,
      'Recommended Action': d.recommendedAction
    }));
    const wsDead = XLSX.utils.json_to_sheet(deadRows);
    XLSX.utils.book_append_sheet(wb, wsDead, 'Dead Stock Bleed');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return buffer;
  }

  /**
   * 8. Format Automated WhatsApp Profitability Digest
   */
  async formatWhatsAppDigest(shopName, query) {
    const summary = await this.getProfitabilitySummary(query);
    const { categories } = await this.getCategoryProfitability(query);
    const { customers } = await this.getCustomerProfitability({ ...query, limit: 5 });
    const deadStock = await this.getDeadStockCapitalBleed({ ...query, thresholdDays: 90, limit: 5 });

    const top3Cats = categories.slice(0, 3);
    const top3Cust = customers.slice(0, 3);

    let msg = `📊 *Weekly Business Profitability Digest*\n`;
    msg += `🌾 *${shopName || 'BusySync Merchant'}*\n\n`;
    msg += `💰 *Total Sales Turnover:* *₹${summary.revenue.toLocaleString('en-IN')}*\n`;
    msg += `📈 *Gross Profit Earned:* *₹${summary.grossProfit.toLocaleString('en-IN')}* (Blended Margin: *${summary.grossMarginPct}%*)\n\n`;

    if (top3Cats.length > 0) {
      msg += `🏆 *Top Profit Categories:*\n`;
      top3Cats.forEach((c, idx) => {
        msg += `  ${idx + 1}. *${c.categoryName}*: ₹${c.grossProfit.toLocaleString('en-IN')} (${c.blendedMarginPct}% margin)\n`;
      });
      msg += `\n`;
    }

    if (top3Cust.length > 0) {
      msg += `⭐ *Top Profitable Customers:*\n`;
      top3Cust.forEach((cust, idx) => {
        msg += `  ${idx + 1}. *${cust.partyName}*: ₹${cust.grossProfit.toLocaleString('en-IN')} (${cust.effectiveMarginPct}%)\n`;
      });
      msg += `\n`;
    }

    if (deadStock.totalBlockedCapital > 0) {
      msg += `⚠️ *Working Capital Warning:*\n`;
      msg += `  • *${deadStock.totalDeadItemsCount} Dead Stock items* (>90 days idle) locking *₹${deadStock.totalBlockedCapital.toLocaleString('en-IN')}*.\n`;
      msg += `  • Monthly holding bank CC interest: *₹${deadStock.totalMonthlyInterestBleed.toLocaleString('en-IN')}/month*.\n\n`;
    }

    msg += `📱 _Generated by BusySync Business Intelligence Engine_`;
    return msg;
  }
}

const profitabilityService = new ProfitabilityService();
module.exports = profitabilityService;

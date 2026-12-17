const { resolveCompanyAndFy } = require('./companyHelper');
const { roundCurrency } = require('./precisionMath');
const { getOrCompute } = require('./dashboardCache');

function escapeSqlList(values) {
  const arr = [...values].filter(v => v !== null && v !== undefined && v !== '');
  if (arr.length === 0) return null;
  return arr.map(v => `'${String(v).replace(/'/g, "''")}'`).join(',');
}

function buildSqlDateRangeClause(startDate, endDate) {
  let clause = '';
  if (startDate) {
    const s = new Date(startDate).toISOString().slice(0, 10);
    const startEpoch = new Date(`${s}T00:00:00+05:30`).getTime();
    clause += ` AND (
      (typeof(v.date) = 'integer' AND v.date >= ${startEpoch})
      OR (typeof(v.date) = 'text' AND (v.date >= '${s}' OR v.date >= '${s}T00:00:00.000Z'))
      OR (DATE(v.date / 1000, 'unixepoch', '+5.5 hours') >= '${s}')
    )`;
  }
  if (endDate) {
    const e = new Date(endDate).toISOString().slice(0, 10);
    const endEpoch = new Date(`${e}T23:59:59.999+05:30`).getTime();
    clause += ` AND (
      (typeof(v.date) = 'integer' AND v.date <= ${endEpoch})
      OR (typeof(v.date) = 'text' AND (v.date <= '${e}T23:59:59.999Z' OR v.date <= '${e}'))
      OR (DATE(v.date / 1000, 'unixepoch', '+5.5 hours') <= '${e}')
    )`;
  }
  return clause;
}

async function aggregateCashAndBankSql(prisma, fyIds, cashCodes, bankCodes, dateClause = '') {
  const fySql = escapeSqlList(fyIds);
  if (!fySql) {
    return { cashDeb: 0, cashCred: 0, bankDeb: 0, bankCred: 0 };
  }
  const cashSql = escapeSqlList(cashCodes) || "'__NONE__'";
  const bankSql = escapeSqlList(bankCodes) || "'__NONE__'";

  const [vchRow] = await prisma.$queryRawUnsafe(`
    SELECT
      COALESCE(SUM(CASE WHEN TRIM(COALESCE(v.accountCode, '')) IN (${cashSql}) THEN v.totalAmt ELSE 0 END), 0) AS cashDeb,
      COALESCE(SUM(CASE WHEN TRIM(COALESCE(v.accountCode2, '')) IN (${cashSql}) THEN v.totalAmt ELSE 0 END), 0) AS cashCred,
      COALESCE(SUM(CASE WHEN TRIM(COALESCE(v.accountCode, '')) IN (${bankSql}) THEN v.totalAmt ELSE 0 END), 0) AS bankDeb,
      COALESCE(SUM(CASE WHEN TRIM(COALESCE(v.accountCode2, '')) IN (${bankSql}) THEN v.totalAmt ELSE 0 END), 0) AS bankCred
    FROM Voucher v
    WHERE v.financialYearId IN (${fySql}) ${dateClause}
  `);

  const [posRow] = await prisma.$queryRawUnsafe(`
    SELECT COALESCE(SUM(p.cashAmt), 0) AS posCash
    FROM PosSettlement p
    JOIN Voucher v ON v.id = p.voucherId
    WHERE v.financialYearId IN (${fySql})
      AND p.cashAmt > 0
      AND TRIM(COALESCE(v.accountCode, '')) NOT IN (${cashSql})
      ${dateClause}
  `);

  return {
    cashDeb: (Number(vchRow?.cashDeb) || 0) + (Number(posRow?.posCash) || 0),
    cashCred: Number(vchRow?.cashCred) || 0,
    bankDeb: Number(vchRow?.bankDeb) || 0,
    bankCred: Number(vchRow?.bankCred) || 0
  };
}

/**
 * Calculates authoritative, double-entry Cash and Bank balances and transaction movements.
 * Matches Busy ERP Master1 + Tran2 rules using indexed SQL aggregations + shared cache.
 *
 * @param {PrismaClient} prisma
 * @param {string|null} companyId
 * @param {string[]|null} allowedFyIds
 * @param {object} options { startDate, endDate }
 * @returns {Promise<object>}
 */
async function calculateCashAndBankBalances(prisma, companyId, allowedFyIds = null, options = {}) {
  const fyKey = Array.isArray(allowedFyIds) ? [...allowedFyIds].sort().join(',') : '';
  const cacheKey = `${companyId || 'all'}::${fyKey}::${options.startDate || ''}::${options.endDate || ''}`;

  return getOrCompute('cashBank', cacheKey, async () => {
    const resolved = await resolveCompanyAndFy(prisma, { companyId });
    const targetCompanyId = resolved.companyId;

    const allFys = await prisma.financialYear.findMany({
      where: targetCompanyId ? { companyId: targetCompanyId } : {},
      orderBy: { startDate: 'asc' },
      select: { id: true, startDate: true }
    });

    if (allFys.length === 0) {
      return {
        openingCash: 0, cashInflow: 0, cashOutflow: 0, closingCash: 0,
        openingBank: 0, bankInflow: 0, bankOutflow: 0, closingBank: 0,
        totalLiquidity: 0, openingLiquidity: 0, netCashFlow: 0, netBankFlow: 0
      };
    }

    let targetFyIds = [];
    if (allowedFyIds && allowedFyIds.length > 0) {
      targetFyIds = allowedFyIds;
    } else if (resolved.companyFyIds.length > 0) {
      targetFyIds = resolved.companyFyIds;
    } else {
      targetFyIds = allFys.map(f => f.id);
    }

    const targetFys = allFys.filter(f => targetFyIds.includes(f.id));
    const earliestTargetFy = targetFys[0];
    const latestDbFy = allFys[allFys.length - 1];

    // Fetch only cash & bank account metadata + opening balances
    const accounts = await prisma.account.findMany({
      where: targetCompanyId ? { companyId: targetCompanyId } : {},
      select: { masterCode: true, parentGrp: true, openingBal: true }
    });

    const cashAccounts = accounts.filter(a =>
      a.masterCode === '1' ||
      a.parentGrp === 'Cash-in-hand' ||
      a.parentGrp === '111'
    );
    const cashCodes = new Set(cashAccounts.map(a => a.masterCode));
    if (!cashCodes.has('1')) cashCodes.add('1');

    const bankAccounts = accounts.filter(a =>
      a.parentGrp === 'Bank Accounts' ||
      a.parentGrp === '112' ||
      a.parentGrp === '113' ||
      String(a.parentGrp || '').toLowerCase().includes('bank')
    );
    const bankCodes = new Set(bankAccounts.map(a => a.masterCode));

    let openingCash = cashAccounts.reduce((sum, a) => sum + (a.openingBal || 0), 0);
    let openingBank = bankAccounts.reduce((sum, a) => sum + (a.openingBal || 0), 0);

    // If target financial years include years before the latest DB FY, roll back opening balance
    if (earliestTargetFy && latestDbFy && earliestTargetFy.id !== latestDbFy.id) {
      const priorFyIds = allFys
        .filter(f =>
          new Date(f.startDate) >= new Date(earliestTargetFy.startDate) &&
          new Date(f.startDate) < new Date(latestDbFy.startDate)
        )
        .map(f => f.id);

      if (priorFyIds.length > 0) {
        const priorAgg = await aggregateCashAndBankSql(prisma, priorFyIds, cashCodes, bankCodes);
        openingCash -= (priorAgg.cashDeb - priorAgg.cashCred);
        openingBank -= (priorAgg.bankDeb - priorAgg.bankCred);
      }
    }

    const dateClause = buildSqlDateRangeClause(options.startDate, options.endDate);
    const targetAgg = await aggregateCashAndBankSql(prisma, targetFyIds, cashCodes, bankCodes, dateClause);

    const cashInflow = targetAgg.cashDeb;
    const cashOutflow = targetAgg.cashCred;
    const bankInflow = targetAgg.bankDeb;
    const bankOutflow = targetAgg.bankCred;

    const closingCash = openingCash + cashInflow - cashOutflow;
    const closingBank = openingBank + bankInflow - bankOutflow;
    const totalLiquidity = closingCash + closingBank;

    return {
      openingCash: roundCurrency(openingCash),
      cashInflow: roundCurrency(cashInflow),
      cashOutflow: roundCurrency(cashOutflow),
      closingCash: roundCurrency(closingCash),

      openingBank: roundCurrency(openingBank),
      bankInflow: roundCurrency(bankInflow),
      bankOutflow: roundCurrency(bankOutflow),
      closingBank: roundCurrency(closingBank),

      totalLiquidity: roundCurrency(totalLiquidity),
      openingLiquidity: roundCurrency(openingCash + openingBank),
      netCashFlow: roundCurrency(cashInflow - cashOutflow),
      netBankFlow: roundCurrency(bankInflow - bankOutflow),
    };
  }, 60000);
}

module.exports = {
  calculateCashAndBankBalances
};

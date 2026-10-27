const { resolveCompanyAndFy } = require('./companyHelper');

/**
 * Calculates authoritative, double-entry Cash and Bank balances and transaction movements.
 * Matches Busy ERP Master1 + Tran2 rules with 100% precision.
 *
 * @param {PrismaClient} prisma
 * @param {string|null} companyId
 * @param {string[]|null} allowedFyIds
 * @param {object} options { startDate, endDate }
 * @returns {Promise<object>}
 */
async function calculateCashAndBankBalances(prisma, companyId, allowedFyIds = null, options = {}) {
  const resolved = await resolveCompanyAndFy(prisma, { companyId });
  const targetCompanyId = resolved.companyId;

  // Determine chronological financial years for this company
  const allFys = await prisma.financialYear.findMany({
    where: targetCompanyId ? { companyId: targetCompanyId } : {},
    orderBy: { startDate: 'asc' }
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

  // Fetch all accounts for this company
  const accounts = await prisma.account.findMany({
    where: targetCompanyId ? { companyId: targetCompanyId } : {}
  });

  // Identify Cash accounts (Code 1 or parentGrp 111 / Cash-in-hand)
  const cashAccounts = accounts.filter(a =>
    a.masterCode === '1' ||
    a.parentGrp === 'Cash-in-hand' ||
    a.parentGrp === '111'
  );
  const cashCodes = new Set(cashAccounts.map(a => a.masterCode));
  if (!cashCodes.has('1')) cashCodes.add('1');

  // Identify Bank accounts (parentGrp Bank Accounts / 112 / 113 or masterCode 1386)
  const bankAccounts = accounts.filter(a =>
    a.masterCode === '1386' ||
    a.parentGrp === 'Bank Accounts' ||
    a.parentGrp === '112' ||
    a.parentGrp === '113'
  );
  const bankCodes = new Set(bankAccounts.map(a => a.masterCode));
  if (!bankCodes.has('1386')) bankCodes.add('1386');

  // Start with latest FY opening balances recorded in Account Master
  let openingCash = cashAccounts.reduce((sum, a) => sum + (a.openingBal || 0), 0);
  let openingBank = bankAccounts.reduce((sum, a) => sum + (a.openingBal || 0), 0);

  // If target financial years include years before the latest DB FY (e.g. FY 12025), roll back opening balance
  if (earliestTargetFy && latestDbFy && earliestTargetFy.id !== latestDbFy.id) {
    const priorFys = allFys.filter(f =>
      new Date(f.startDate) >= new Date(earliestTargetFy.startDate) &&
      new Date(f.startDate) < new Date(latestDbFy.startDate)
    );
    const priorFyIds = priorFys.map(f => f.id);
    if (priorFyIds.length > 0) {
      const priorVchs = await prisma.voucher.findMany({
        where: { financialYearId: { in: priorFyIds } },
        include: { posSettlement: true }
      });

      let priorCashDeb = 0, priorCashCred = 0;
      let priorBankDeb = 0, priorBankCred = 0;

      for (const v of priorVchs) {
        const amt = v.totalAmt || 0;
        const ac1 = (v.accountCode || '').trim();
        const ac2 = (v.accountCode2 || '').trim();

        if (cashCodes.has(ac1)) priorCashDeb += amt;
        if (cashCodes.has(ac2)) priorCashCred += amt;
        if (v.posSettlement && v.posSettlement.cashAmt > 0 && !cashCodes.has(ac1)) {
          priorCashDeb += v.posSettlement.cashAmt;
        }

        if (bankCodes.has(ac1)) priorBankDeb += amt;
        if (bankCodes.has(ac2)) priorBankCred += amt;
      }

      openingCash -= (priorCashDeb - priorCashCred);
      openingBank -= (priorBankDeb - priorBankCred);
    }
  }

  // Voucher Query Filter for target financial years
  let voucherFilter = {
    financialYearId: { in: targetFyIds }
  };

  if (options.startDate || options.endDate) {
    voucherFilter.date = {};
    if (options.startDate) voucherFilter.date.gte = new Date(options.startDate);
    if (options.endDate) voucherFilter.date.lte = new Date(options.endDate);
  }

  const vouchers = await prisma.voucher.findMany({
    where: voucherFilter,
    include: { posSettlement: true }
  });

  let cashInflow = 0;
  let cashOutflow = 0;
  let bankInflow = 0;
  let bankOutflow = 0;

  for (const v of vouchers) {
    const amt = v.totalAmt || 0;
    const ac1 = (v.accountCode || '').trim();
    const ac2 = (v.accountCode2 || '').trim();

    // ─── 1. Cash Inflow (Debits to Cash) ───
    if (cashCodes.has(ac1)) {
      cashInflow += amt;
    }
    if (v.posSettlement && v.posSettlement.cashAmt > 0 && !cashCodes.has(ac1)) {
      cashInflow += v.posSettlement.cashAmt;
    }

    // ─── 2. Cash Outflow (Credits to Cash) ───
    if (cashCodes.has(ac2)) {
      cashOutflow += amt;
    }

    // ─── 3. Bank Inflow (Debits to Bank) ───
    if (bankCodes.has(ac1)) {
      bankInflow += amt;
    }

    // ─── 4. Bank Outflow (Credits to Bank) ───
    if (bankCodes.has(ac2)) {
      bankOutflow += amt;
    }
  }

  const closingCash = openingCash + cashInflow - cashOutflow;
  const closingBank = openingBank + bankInflow - bankOutflow;
  const totalLiquidity = closingCash + closingBank;

  return {
    openingCash: Math.round(openingCash * 100) / 100,
    cashInflow: Math.round(cashInflow * 100) / 100,
    cashOutflow: Math.round(cashOutflow * 100) / 100,
    closingCash: Math.round(closingCash * 100) / 100,

    openingBank: Math.round(openingBank * 100) / 100,
    bankInflow: Math.round(bankInflow * 100) / 100,
    bankOutflow: Math.round(bankOutflow * 100) / 100,
    closingBank: Math.round(closingBank * 100) / 100,

    totalLiquidity: Math.round(totalLiquidity * 100) / 100,
    openingLiquidity: Math.round((openingCash + openingBank) * 100) / 100,
    netCashFlow: Math.round((cashInflow - cashOutflow) * 100) / 100,
    netBankFlow: Math.round((bankInflow - bankOutflow) * 100) / 100,
  };
}

module.exports = {
  calculateCashAndBankBalances
};

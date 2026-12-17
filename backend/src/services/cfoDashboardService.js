const { getSharedPrisma } = require('../utils/prismaClient');
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const prisma = getSharedPrisma();
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../../../Data');
const RULES_FILE   = path.join(DATA_DIR, 'cfo_rules.json');

function loadJson(fp, fallback) {
  try { if (fs.existsSync(fp)) return JSON.parse(fs.readFileSync(fp, 'utf8')); } catch  {}
  return fallback;
}

const getLiveCashBalance = async (companyId, allowedFyIds) => {
  try {
    const accWhere = companyId ? { companyId } : {};
    const accounts = await prisma.account.findMany({
      where: accWhere,
      select: { masterCode: true, name: true, parentGrp: true, openingBal: true }
    });
    
    const cashBankCodes = new Set(
      accounts.filter(a => {
        const grp = (a.parentGrp || '').toLowerCase();
        const nm = (a.name || '').toLowerCase();
        return grp.includes('bank') || grp.includes('cash') || nm.includes('bank') || nm.includes('cash');
      }).map(a => a.masterCode)
    );

    const openBal = accounts.filter(a => cashBankCodes.has(a.masterCode)).reduce((s, a) => s + (a.openingBal || 0), 0);

    const vWhere = { accountCode: { in: Array.from(cashBankCodes) } };
    if (allowedFyIds && allowedFyIds.length > 0) vWhere.financialYearId = { in: allowedFyIds };

    const [receipts, payments] = await Promise.all([
      prisma.voucher.findMany({ where: { ...vWhere, type: 'Receipt' }, select: { totalAmt: true } }),
      prisma.voucher.findMany({ where: { ...vWhere, type: 'Payment' }, select: { totalAmt: true } })
    ]);

    const rSum = receipts.reduce((s, r) => s + (r.totalAmt || 0), 0);
    const pSum = payments.reduce((s, p) => s + (p.totalAmt || 0), 0);
    
    return openBal + rSum - pSum;
  } catch (err) {
    console.error('[CFO Service] getLiveCashBalance error:', err.message);
    return 0;
  }
};

const getCfoMetrics = async (companyId, allowedFyIds) => {
  const allPartiesMap = await calculateOutstandingBalances(prisma, companyId, allowedFyIds);

  let receivables = 0, payables = 0;
  for (const key in allPartiesMap) {
    const bal = allPartiesMap[key].balance;
    if (bal > 0) receivables += bal;
    else payables += Math.abs(bal);
  }

  const liveCash = await getLiveCashBalance(companyId, allowedFyIds);
  const rules = loadJson(RULES_FILE, []);

  return {
    metrics: { receivables, payables, liveCash },
    rulesCount: rules.length
  };
};

module.exports = {
  getLiveCashBalance,
  getCfoMetrics
};

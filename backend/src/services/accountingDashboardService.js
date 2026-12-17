const fs = require('fs');
const path = require('path');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { calculateCashAndBankBalances } = require('../utils/cashHelper');
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const { resolveParty, getRawFyWhere } = require('../utils/dashboardHelper');
const { getOrCompute } = require('../utils/dashboardCache');
const whatsappService = require('./whatsappService');
const pdfService = require('./pdfService');
const cfoRoutes = require('../routes/cfoDashboardRoutes');
const yieldEventLoop = () => new Promise(resolve => setImmediate(resolve));

class AccountingDashboardService {

  async getNetSalesSummary(query) {
    const { companyId, financialYearId, startDate, endDate } = query;

    const voucherWhere = {};
    if (financialYearId && financialYearId !== 'ALL' && financialYearId !== 'all') {
      voucherWhere.financialYearId = financialYearId;
    }
    if (companyId) {
      voucherWhere.financialYear = { companyId: companyId };
    }
    if (startDate || endDate) {
      voucherWhere.date = {};
      if (startDate) voucherWhere.date.gte = new Date(startDate);
      if (endDate) voucherWhere.date.lte = new Date(endDate.includes('T') ? endDate : endDate + 'T23:59:59.999Z');
    }

    voucherWhere.type = { in: ['SALES', 'SALES_RETURN', 'POS_SETTLEMENT'] };

    const vouchers = await prisma.voucher.findMany({
      where: voucherWhere,
      select: {
        id: true,
        vchNo: true,
        type: true,
        date: true,
        totalAmt: true,
        partyName: true,
        accountCode: true,
        accountCode2: true,
        mobileNo: true,
        address: true
      }
    });

    const accounts = await prisma.account.findMany();
    const accountMap = new Map();
    let _aCount = 0;
    for (const a of accounts) {
      if (++_aCount % 2000 === 0) await yieldEventLoop();
      if (a.masterCode) accountMap.set(String(a.masterCode).trim(), a);
      if (a.id) accountMap.set(String(a.id).trim(), a);
    }

    const partyMap = {};

    let _vCount = 0;
    for (const v of vouchers) {
      if (++_vCount % 1000 === 0) await yieldEventLoop();
      const party = resolveParty(v, accountMap);
      const name = party.name || 'Cash Customer';
      const key = party.accountCode || name;

      if (!partyMap[key]) {
        partyMap[key] = {
          accountCode: party.accountCode || '',
          partyName: name,
          mobileNo: party.mobileNo || '—',
          address: party.address || '—',
          parentGrp: party.parentGrp || 'General Account',
          totalSale: 0,
          salesReturn: 0,
          netSale: 0,
          txnCount: 0
        };
      }

      const amt = Number(v.totalAmt || 0);
      partyMap[key].txnCount += 1;

      if (v.type === 'SALES' || v.type === 'POS_SETTLEMENT') {
        partyMap[key].totalSale += amt;
      } else if (v.type === 'SALES_RETURN') {
        partyMap[key].salesReturn += amt;
      }
    }

    const summary = Object.values(partyMap).map(p => {
      p.totalSale = Math.round(p.totalSale * 100) / 100;
      p.salesReturn = Math.round(p.salesReturn * 100) / 100;
      p.netSale = Math.round((p.totalSale - p.salesReturn) * 100) / 100;
      return p;
    });

    summary.sort((a, b) => b.netSale - a.netSale);

    const totals = summary.reduce((acc, p) => {
      acc.totalSale += p.totalSale;
      acc.salesReturn += p.salesReturn;
      acc.netSale += p.netSale;
      return acc;
    }, { totalSale: 0, salesReturn: 0, netSale: 0 });

    return {
      summary,
      totals: {
        totalSale: Math.round(totals.totalSale * 100) / 100,
        salesReturn: Math.round(totals.salesReturn * 100) / 100,
        netSale: Math.round(totals.netSale * 100) / 100,
        totalParties: summary.length
      }
    };
  }

  async getOutstanding(query, resolved) {
    const rawCompanyId = (resolved && resolved.companyId) || (query && (query.companyId || query.companyCode)) || null;
    const { financialYearId } = query || {};

    const resolvedComp = resolved || await resolveCompanyAndFy(prisma, { companyId: rawCompanyId, financialYearId });
    const targetCompanyId = resolvedComp.companyId;

    const allFys = await prisma.financialYear.findMany({ orderBy: { folderName: 'asc' } });
    let allowedFyIds = [];
    if (financialYearId && financialYearId !== 'all' && financialYearId !== 'ALL') {
      allowedFyIds = [financialYearId];
    } else if (resolvedComp.companyFyIds && resolvedComp.companyFyIds.length > 0) {
      allowedFyIds = resolvedComp.companyFyIds;
    } else if (targetCompanyId) {
      const companyFys = allFys.filter(f => f.companyId === targetCompanyId);
      if (companyFys.length > 0) {
        allowedFyIds = [companyFys[companyFys.length - 1].id];
      }
    } else if (allFys.length > 0) {
      allowedFyIds = [allFys[allFys.length - 1].id];
    }

    const allPartiesMap = await calculateOutstandingBalances(prisma, targetCompanyId, allowedFyIds);

    const receivables = [];
    const payables = [];
    let _pCount = 0;
    for (const p of Object.values(allPartiesMap)) {
      if (++_pCount % 1000 === 0) await yieldEventLoop();
      if (p.balance > 0.01) receivables.push(p);
      else if (p.balance < -0.01) payables.push(p);
    }
    receivables.sort((a, b) => b.balance - a.balance);
    payables.sort((a, b) => a.balance - b.balance);

    const recAgeing = {
      b0_30: receivables.reduce((sum, p) => sum + (p.b0_30 || 0), 0),
      b31_60: receivables.reduce((sum, p) => sum + (p.b31_60 || 0), 0),
      b61_90: receivables.reduce((sum, p) => sum + (p.b61_90 || 0), 0),
      b90_plus: receivables.reduce((sum, p) => sum + (p.b90_plus || 0), 0),
    };

    const payAgeing = {
      b0_30: payables.reduce((sum, p) => sum + (p.b0_30 || 0), 0),
      b31_60: payables.reduce((sum, p) => sum + (p.b31_60 || 0), 0),
      b61_90: payables.reduce((sum, p) => sum + (p.b61_90 || 0), 0),
      b90_plus: payables.reduce((sum, p) => sum + (p.b90_plus || 0), 0),
    };

    return {
      receivables: { 
        total: receivables.reduce((sum, c) => sum + c.balance, 0), 
        ageing: recAgeing,
        topCustomers: receivables 
      },
      payables: { 
        total: payables.reduce((sum, s) => sum + Math.abs(s.balance), 0), 
        ageing: payAgeing,
        topSuppliers: payables 
      }
    };
  }

  async getBillPayables(query) {
    const { companyId, financialYearId, search, filter, defaultDueDays } = query;
    const allFys = await prisma.financialYear.findMany({ orderBy: { folderName: 'asc' } });
    let allowedFyIds = [];
    if (financialYearId) allowedFyIds = [financialYearId];
    else if (companyId) {
      const companyFys = allFys.filter(f => f.companyId === companyId);
      if (companyFys.length > 0) allowedFyIds = [companyFys[companyFys.length - 1].id];
    } else if (allFys.length > 0) allowedFyIds = [allFys[allFys.length - 1].id];

    let rules = [];
    const fsMod = require('fs');
    const DATA_DIR = path.join(process.cwd(), 'Data');
    const RULES_FILE = path.join(DATA_DIR, 'cfo_rules.json');
    try { if (fsMod.existsSync(RULES_FILE)) rules = JSON.parse(fsMod.readFileSync(RULES_FILE, 'utf8')); } catch  {}

    return await cfoRoutes.calculateBillPayables(prisma, {
      companyId,
      allowedFyIds,
      rules,
      search,
      filter,
      defaultDueDays: defaultDueDays || 30
    });
  }

  async getBillReceivables(query) {
    const { companyId, financialYearId, search, filter, defaultDueDays } = query;
    const allFys = await prisma.financialYear.findMany({ orderBy: { folderName: 'asc' } });
    let allowedFyIds = [];
    if (financialYearId) allowedFyIds = [financialYearId];
    else if (companyId) {
      const companyFys = allFys.filter(f => f.companyId === companyId);
      if (companyFys.length > 0) allowedFyIds = [companyFys[companyFys.length - 1].id];
    } else if (allFys.length > 0) allowedFyIds = [allFys[allFys.length - 1].id];

    return await cfoRoutes.calculateBillReceivables(prisma, {
      companyId,
      allowedFyIds,
      search,
      filter,
      defaultDueDays: defaultDueDays || 30
    });
  }

  async getBalanceSheet(req) {
    const companyId = req.resolved ? req.resolved.companyId : null;
    const activeFyId = (req.query && (req.query.financialYearId || req.query.fyId)) || (req.resolved ? req.resolved.financialYearId : null);
    const cacheKey = `${companyId || 'all'}::${activeFyId || 'all'}`;
    return getOrCompute('balanceSheet', cacheKey, () => this._computeBalanceSheet(req), 120000);
  }

  async _computeBalanceSheet(req) {
    const companyId = req.resolved ? req.resolved.companyId : null;
    const activeFyId = (req.query && (req.query.financialYearId || req.query.fyId)) || (req.resolved ? req.resolved.financialYearId : null);

    let cumulativeFyIds = [];
    if (activeFyId && activeFyId !== 'all' && activeFyId !== 'ALL') {
      const allFys = await prisma.financialYear.findMany({ orderBy: { startDate: 'asc' } });
      const targetFy = allFys.find(f => f.id === activeFyId);
      if (targetFy) {
        cumulativeFyIds = allFys.filter(f => (!companyId || f.companyId === companyId) && new Date(f.startDate) <= new Date(targetFy.startDate)).map(f => f.id);
      } else {
        cumulativeFyIds = [activeFyId];
      }
    }

    const allPartiesMap = await calculateOutstandingBalances(prisma, companyId, cumulativeFyIds);

    let tradeReceivables = 0;
    let tradePayables = 0;
    for (const key in allPartiesMap) {
      const p = allPartiesMap[key];
      if (p.balance > 0.01) tradeReceivables += p.balance;
      else if (p.balance < -0.01) tradePayables += Math.abs(p.balance);
    }

    const aggs = await prisma.$queryRawUnsafe(`
      SELECT type, CAST(SUM(totalAmt) AS REAL) as total
      FROM Voucher v
      WHERE ${getRawFyWhere(req)}
        AND type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN','RECEIPT','PAYMENT')
      GROUP BY type
    `);

    const byType = {};
    aggs.forEach(r => { byType[r.type] = Number(r.total) || 0; });

    const grossSales     = byType['SALES'] || 0;
    const salesReturns   = byType['SALES_RETURN'] || 0;
    const netSales       = grossSales - salesReturns;

    const grossPurchases = byType['PURCHASE'] || 0;
    const purchaseReturns= byType['PURCHASE_RETURN'] || 0;
    const netPurchases   = grossPurchases - purchaseReturns;

    const totalReceipts  = byType['RECEIPT'] || 0;
    const totalPayments  = byType['PAYMENT'] || 0;

    const invRows = await prisma.$queryRawUnsafe(`
      SELECT
        vi.itemCode,
        CAST(SUM(CASE WHEN v.type IN ('PURCHASE','SALES_RETURN') THEN vi.qty ELSE 0.0 END) AS REAL) as qtyIn,
        CAST(SUM(CASE WHEN v.type IN ('SALES','PURCHASE_RETURN') THEN vi.qty ELSE 0.0 END) AS REAL) as qtyOut,
        CAST(SUM(CASE WHEN v.type IN ('PURCHASE','SALES_RETURN') THEN vi.amount ELSE 0.0 END) AS REAL) as amountIn
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      WHERE ${getRawFyWhere(req)}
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

    const cashBankStats = await calculateCashAndBankBalances(prisma, companyId, cumulativeFyIds);
    let cashInHand = cashBankStats.closingCash;
    let bankBalance = cashBankStats.closingBank;
    let cashAndBank = cashBankStats.totalLiquidity;

    const accounts = await prisma.account.findMany({
      where: companyId ? { companyId } : {},
      select: { masterCode: true, name: true, parentGrp: true, openingBal: true }
    });

    let fixedAssets = 0;
    let otherCurrentAssets = 0;
    let capitalAccount = 0;
    let longTermLoans = 0;
    let otherLiabilities = 0;

    accounts.forEach(acc => {
      const grp = (acc.parentGrp || '').toLowerCase();
      const bal = acc.openingBal || 0;

      if (grp.includes('fixed asset') || grp.includes('building') || grp.includes('machinery') || grp.includes('furniture')) {
        fixedAssets += Math.max(0, bal);
      } else if (grp.includes('capital') || grp.includes('equity') || grp.includes('reserves')) {
        capitalAccount += Math.abs(bal);
      } else if (grp.includes('loan') || grp.includes('borrowing') || grp.includes('secured')) {
        longTermLoans += Math.abs(bal);
      }
    });

    const netProfit = Math.max(0, netSales - netPurchases);

    const currentAssetsList = [
      { name: 'Cash in Hand', amount: Math.round(cashInHand), type: 'CASH_IN_HAND' },
      { name: 'Bank Accounts', amount: Math.round(bankBalance), type: 'BANK_ACCOUNTS' },
      { name: 'Cash & Bank Balances (Total)', amount: Math.round(cashAndBank), type: 'CASH_BANK' },
      { name: 'Trade Receivables (Debtors)', amount: Math.round(tradeReceivables), type: 'RECEIVABLES' },
      { name: 'Stock in Hand (Inventory Valuation)', amount: Math.round(inventoryValue), type: 'INVENTORY' },
      { name: 'Other Current Assets & Advances', amount: Math.round(otherCurrentAssets), type: 'ADVANCES' },
    ];
    const totalCurrentAssets = currentAssetsList.reduce((sum, a) => sum + a.amount, 0);

    const nonCurrentAssetsList = [
      { name: 'Fixed Assets (Property, Plant & Equipment)', amount: Math.round(fixedAssets), type: 'FIXED_ASSETS' },
    ];
    const totalNonCurrentAssets = nonCurrentAssetsList.reduce((sum, a) => sum + a.amount, 0);

    const totalAssets = totalCurrentAssets + totalNonCurrentAssets;

    const currentLiabilitiesList = [
      { name: 'Trade Payables (Creditors)', amount: Math.round(tradePayables), type: 'PAYABLES' },
      { name: 'Other Current Liabilities & Duties', amount: Math.round(otherLiabilities), type: 'DUTIES' },
    ];
    const totalCurrentLiabilities = currentLiabilitiesList.reduce((sum, l) => sum + l.amount, 0);

    const nonCurrentLiabilitiesList = [
      { name: 'Long Term Loans & Borrowings', amount: Math.round(longTermLoans), type: 'LOANS' },
    ];
    const totalNonCurrentLiabilities = nonCurrentLiabilitiesList.reduce((sum, l) => sum + l.amount, 0);

    const baseEquity = capitalAccount > 0 ? capitalAccount : Math.max(0, totalAssets - totalCurrentLiabilities - totalNonCurrentLiabilities - netProfit);
    const equityList = [
      { name: 'Capital Account / Proprietor Equity', amount: Math.round(baseEquity), type: 'CAPITAL' },
      { name: 'Retained Earnings & Annual Net Surplus', amount: Math.round(netProfit), type: 'NET_PROFIT' },
    ];
    const totalEquity = equityList.reduce((sum, e) => sum + e.amount, 0);

    const totalLiabilitiesAndEquity = totalCurrentLiabilities + totalNonCurrentLiabilities + totalEquity;

    const currentRatio = totalCurrentLiabilities > 0 ? totalCurrentAssets / totalCurrentLiabilities : (totalCurrentAssets > 0 ? 5 : 1);
    const quickAssets = totalCurrentAssets - inventoryValue;
    const quickRatio = totalCurrentLiabilities > 0 ? quickAssets / totalCurrentLiabilities : (quickAssets > 0 ? 3 : 1);
    const workingCapital = totalCurrentAssets - totalCurrentLiabilities;
    const debtToEquity = totalEquity > 0 ? (totalCurrentLiabilities + totalNonCurrentLiabilities) / totalEquity : 0;

    return {
      asOnDate: new Date().toISOString(),
      assets: {
        currentAssets: currentAssetsList,
        totalCurrentAssets,
        nonCurrentAssets: nonCurrentAssetsList,
        totalNonCurrentAssets,
        totalAssets
      },
      liabilities: {
        currentLiabilities: currentLiabilitiesList,
        totalCurrentLiabilities,
        nonCurrentLiabilities: nonCurrentLiabilitiesList,
        totalNonCurrentLiabilities,
        equity: equityList,
        totalEquity,
        totalLiabilitiesAndEquity
      },
      financialRatios: {
        currentRatio: Math.round(currentRatio * 100) / 100,
        quickRatio: Math.round(quickRatio * 100) / 100,
        workingCapital: Math.round(workingCapital),
        debtToEquity: Math.round(debtToEquity * 100) / 100,
        netProfit: Math.round(netProfit)
      }
    };
  }


  async sendReminder(body, resolved, query) {
    const { partyName, accountCode, balance, targetWhatsApp, overdueDays, financialYearId, fyId } = body;
    if (!targetWhatsApp) {
      throw new Error('Target WhatsApp number is required');
    }

    let phone = targetWhatsApp.replace(/\D/g, '');
    if (phone.length === 10) phone = `91${phone}`;

    let selectedFyId = financialYearId || fyId || resolved?.financialYearId || (query && (query.financialYearId || query.fyId));
    if (!selectedFyId || selectedFyId === 'all' || selectedFyId === 'ALL') {
      const activeFy = await prisma.financialYear.findFirst({ orderBy: { folderName: 'desc' } });
      if (activeFy) selectedFyId = activeFy.id;
    }

    const acc = await prisma.account.findFirst({
      where: { OR: [{ masterCode: accountCode || '' }, { name: partyName || '' }] }
    });

    // We will just invoke ledgerDashboardService.getPartyLedger
    const ledgerDashboardService = require('./ledgerDashboardService');
    const ledgerResult = await ledgerDashboardService.getPartyLedger({
      accountCode: acc?.masterCode || accountCode,
      partyName,
      financialYearId: selectedFyId,
      mobileNo: acc?.mobileNo || phone,
      address: acc?.address || ''
    });

    let setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
    let isLedgerPdfEnabled = true; // Always force PDF for manual payment reminders


    let company = await prisma.company.findFirst();
    const companyName = company?.name || 'our firm';

    const fmtBal = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.abs(balance || 0));
    const defaultTemplate = `*PAYMENT REMINDER*\n\nDear *${partyName}*,\n\nThis is a friendly reminder regarding your outstanding balance of *${fmtBal}*.\n\nKindly review your account details and arrange for payment at your earliest convenience.\n\nThank you for your business!`;

    let template = setting?.paymentReminderTemplate || defaultTemplate;
    let message = template
      .replace(/\{\{partyName\}\}/g, partyName || 'Valued Customer')
      .replace(/\{\{balance\}\}/g, fmtBal)
      .replace(/\{\{overdueDays\}\}/g, overdueDays ? `${overdueDays} Days` : 'Overdue')
      .replace(/\{\{companyName\}\}/g, companyName);

    if (setting?.messageFooter && setting.messageFooter.trim()) {
      message += `\n\n_${setting.messageFooter.trim()}_`;
    }

    const cleanPhoneDigits = (phone || '').replace(/\D/g, '');

    if (isLedgerPdfEnabled) {
      const { pdfBuffer } = await pdfService.generatePartyLedgerPdf(
        ledgerResult.partyName || partyName || 'Valued Customer',
        ledgerResult.mobileNo || acc?.mobileNo || phone,
        ledgerResult.address || acc?.address || '',
        ledgerResult.ledger || [],
        {
          openingBalance: ledgerResult.openingBalance,
          totalDebit: ledgerResult.totalDebit,
          totalCredit: ledgerResult.totalCredit,
          closingBalance: ledgerResult.closingBalance
        },
        ledgerResult.aadharNo || acc?.aadharNo || ''
      );

      const tempDir = require('os').tmpdir();
      const pdfPath = path.join(tempDir, `Ledger_${Date.now()}.pdf`);
      fs.writeFileSync(pdfPath, pdfBuffer);

      try {
        await whatsappService.sendMediaMessage(phone, pdfPath, message, 'PARTY_LEDGER_PDF');
        if (cleanPhoneDigits.length >= 10) {
          await prisma.$executeRawUnsafe(
            'UPDATE Account SET lastReminderSentAt = ?, lastLedgerPdfSentAt = ? WHERE mobileNo LIKE ? OR mobileNo LIKE ?',
            new Date().toISOString(),
            new Date().toISOString(),
            `%${cleanPhoneDigits.slice(-10)}%`,
            `%91${cleanPhoneDigits.slice(-10)}%`
          ).catch(() => null);
        }
      } catch (sendErr) {
        if (String(sendErr?.message || '').toLowerCase().includes('not connected')) {
          throw new Error('WhatsApp is disconnected. Please scan QR in WhatsApp Gateway.');
        }
        throw sendErr;
      } finally {
        if (fs.existsSync(pdfPath)) {
          try { fs.unlinkSync(pdfPath); } catch  {}
        }
      }
    } else {
      await whatsappService.sendMessage(phone, message, 'PAYMENT_REMINDER');
      if (cleanPhoneDigits.length >= 10) {
        await prisma.$executeRawUnsafe(
          'UPDATE Account SET lastReminderSentAt = ? WHERE mobileNo LIKE ? OR mobileNo LIKE ?',
          new Date().toISOString(),
          `%${cleanPhoneDigits.slice(-10)}%`,
          `%91${cleanPhoneDigits.slice(-10)}%`
        ).catch(() => null);
      }
    }

    return { success: true, phone, pdfAttached: isLedgerPdfEnabled };
  }

  async getPnl(query) {
    const { financialYearId, startDate, endDate, companyId } = query || {};
    const cacheKey = `${companyId || 'all'}::${financialYearId || 'all'}::${startDate || ''}::${endDate || ''}`;
    return getOrCompute('pnl', cacheKey, () => this._computePnl(query), 120000);
  }

  async _computePnl(query) {
    const { financialYearId, startDate, endDate } = query || {};

    // Determine FY IDs to query
    let allowedFyIds = [];
    const allFys = await prisma.financialYear.findMany({ orderBy: { startDate: 'asc' } });
    if (financialYearId && financialYearId !== 'ALL' && financialYearId !== 'all') {
      allowedFyIds = [financialYearId];
    } else {
      allowedFyIds = allFys.map(f => f.id);
    }

    if (allowedFyIds.length === 0) {
      return { revenue: 0, cogs: 0, grossProfit: 0, operatingExpenses: 0, netProfit: 0, grossMarginPct: 0, netMarginPct: 0, monthlyTrend: [], topRevenueItems: [], topExpenseItems: [], itemWiseProfit: [], categoryWiseProfit: [], mfgWiseProfit: [] };
    }

    const fyEscaped = allowedFyIds.map(id => `'${id}'`).join(',');

    let dateFilter = '';
    if (startDate) {
      const s = String(startDate).trim().slice(0, 10);
      const startEpoch = new Date(`${s}T00:00:00+05:30`).getTime();
      if (!isNaN(startEpoch)) {
        dateFilter += ` AND (
          (typeof(v.date) = 'integer' AND v.date >= ${startEpoch})
          OR (typeof(v.date) = 'text' AND (v.date >= '${s}' OR v.date >= '${s}T00:00:00.000Z'))
          OR (DATE(v.date / 1000, 'unixepoch', '+5.5 hours') >= '${s}')
        )`;
      }
    }
    if (endDate) {
      const e = String(endDate).trim().slice(0, 10);
      const endEpoch = new Date(`${e}T23:59:59.999+05:30`).getTime();
      if (!isNaN(endEpoch)) {
        dateFilter += ` AND (
          (typeof(v.date) = 'integer' AND v.date <= ${endEpoch})
          OR (typeof(v.date) = 'text' AND (v.date <= '${e}T23:59:59.999Z' OR v.date <= '${e}'))
          OR (DATE(v.date / 1000, 'unixepoch', '+5.5 hours') <= '${e}')
        )`;
      }
    }

    // Aggregate by voucher type
    const aggs = await prisma.$queryRawUnsafe(`
      SELECT v.type, CAST(SUM(v.totalAmt) AS REAL) as total
      FROM Voucher v
      WHERE v.financialYearId IN (${fyEscaped}) ${dateFilter}
        AND v.type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN','PAYMENT','RECEIPT')
      GROUP BY v.type
    `);

    const byType = {};
    aggs.forEach(r => { byType[r.type] = Math.abs(Number(r.total) || 0); });

    const grossRevenue   = byType['SALES'] || 0;
    const salesReturns   = byType['SALES_RETURN'] || 0;
    const revenue        = grossRevenue - salesReturns;
    const grossPurchases = byType['PURCHASE'] || 0;
    const purchaseReturns= byType['PURCHASE_RETURN'] || 0;
    const cogs           = grossPurchases - purchaseReturns;
    const grossProfit    = revenue - cogs;
    const operatingExpenses = byType['PAYMENT'] || 0;
    const netProfit      = grossProfit - operatingExpenses;
    const grossMarginPct = revenue > 0 ? Math.round((grossProfit / revenue) * 10000) / 100 : 0;
    const netMarginPct   = revenue > 0 ? Math.round((netProfit / revenue) * 10000) / 100 : 0;

    // Monthly Trend
    const monthlyRaw = await prisma.$queryRawUnsafe(`
      SELECT 
        strftime('%Y-%m', CASE WHEN typeof(v.date) = 'integer' THEN datetime(v.date / 1000, 'unixepoch', '+5.5 hours') ELSE v.date END) as month,
        v.type,
        CAST(SUM(v.totalAmt) AS REAL) as total
      FROM Voucher v
      WHERE v.financialYearId IN (${fyEscaped}) ${dateFilter}
        AND v.type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN')
      GROUP BY strftime('%Y-%m', CASE WHEN typeof(v.date) = 'integer' THEN datetime(v.date / 1000, 'unixepoch', '+5.5 hours') ELSE v.date END), v.type
      ORDER BY month ASC
    `);

    const monthMap = {};
    monthlyRaw.forEach(r => {
      if (!monthMap[r.month]) monthMap[r.month] = { month: r.month, revenue: 0, cogs: 0, grossProfit: 0 };
      const amt = Math.abs(Number(r.total) || 0);
      if (r.type === 'SALES') monthMap[r.month].revenue += amt;
      if (r.type === 'SALES_RETURN') monthMap[r.month].revenue -= amt;
      if (r.type === 'PURCHASE') monthMap[r.month].cogs += amt;
      if (r.type === 'PURCHASE_RETURN') monthMap[r.month].cogs -= amt;
    });

    const monthlyTrend = Object.values(monthMap).map(m => {
      const gp = m.revenue - m.cogs;
      const label = new Date(m.month + '-01').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      return { name: label, revenue: Math.round(m.revenue), cogs: Math.round(m.cogs), grossProfit: Math.round(gp) };
    });

    // Top Revenue Items
    const topRevenueRaw = await prisma.$queryRawUnsafe(`
      SELECT vi.itemCode, CAST(SUM(vi.amount) AS REAL) as total
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      WHERE v.financialYearId IN (${fyEscaped}) ${dateFilter}
        AND v.type = 'SALES'
        AND vi.itemCode IS NOT NULL
      GROUP BY vi.itemCode
      ORDER BY total DESC
      LIMIT 10
    `);

    const allItems = await prisma.item.findMany({ select: { itemCode: true, name: true } });
    const itemNameMap = new Map(allItems.map(i => [i.itemCode, i.name]));

    const topRevenueItems = topRevenueRaw.map(r => ({
      itemCode: r.itemCode,
      name: itemNameMap.get(r.itemCode) || r.itemCode,
      amount: Math.round(Number(r.total) || 0)
    }));

    // Item, Category & Mfg wise Profit
    const itemWiseRaw = await prisma.$queryRawUnsafe(`
      SELECT 
        i.name, i.parentGrp, i.mfgData,
        CAST(SUM(CASE WHEN v.type = 'SALES' THEN vi.amount ELSE 0 END) - SUM(CASE WHEN v.type = 'SALES_RETURN' THEN vi.amount ELSE 0 END) AS REAL) as netSales,
        CAST(SUM(CASE WHEN v.type = 'PURCHASE' THEN vi.amount ELSE 0 END) - SUM(CASE WHEN v.type = 'PURCHASE_RETURN' THEN vi.amount ELSE 0 END) AS REAL) as netPurchases
      FROM VoucherItem vi
      JOIN Voucher v ON v.id = vi.voucherId
      JOIN Item i ON i.itemCode = vi.itemCode
      WHERE v.financialYearId IN (${fyEscaped}) ${dateFilter}
        AND v.type IN ('SALES','SALES_RETURN','PURCHASE','PURCHASE_RETURN')
      GROUP BY i.name, i.parentGrp, i.mfgData
    `);

    const categories = {};
    const mfgs = {};
    const itemProfits = [];

    itemWiseRaw.forEach(r => {
      const s = Math.round(Number(r.netSales) || 0);
      const p = Math.round(Number(r.netPurchases) || 0);
      const profit = s - p;
      if (s !== 0 || p !== 0) {
        itemProfits.push({ name: r.name, netSales: s, netPurchases: p, profit });
        
        const grp = r.parentGrp || 'Uncategorized';
        if(!categories[grp]) categories[grp] = { name: grp, netSales: 0, netPurchases: 0, profit: 0 };
        categories[grp].netSales += s;
        categories[grp].netPurchases += p;
        categories[grp].profit += profit;
        
        const mfg = r.mfgData || 'Unknown MFG';
        if(!mfgs[mfg]) mfgs[mfg] = { name: mfg, netSales: 0, netPurchases: 0, profit: 0 };
        mfgs[mfg].netSales += s;
        mfgs[mfg].netPurchases += p;
        mfgs[mfg].profit += profit;
      }
    });

    return {
      revenue: Math.round(revenue),
      grossRevenue: Math.round(grossRevenue),
      salesReturns: Math.round(salesReturns),
      cogs: Math.round(cogs),
      grossPurchases: Math.round(grossPurchases),
      purchaseReturns: Math.round(purchaseReturns),
      grossProfit: Math.round(grossProfit),
      operatingExpenses: Math.round(operatingExpenses),
      netProfit: Math.round(netProfit),
      grossMarginPct,
      netMarginPct,
      monthlyTrend,
      topRevenueItems,
      categoryWiseProfit: Object.values(categories).sort((a,b) => b.profit - a.profit).slice(0, 20),
      mfgWiseProfit: Object.values(mfgs).sort((a,b) => b.profit - a.profit).slice(0, 20),
      itemWiseProfit: itemProfits.sort((a,b) => b.profit - a.profit).slice(0, 50)
    };
  }

  async getCashFlow(query, resolved) {
    const rawCompanyId = (resolved && resolved.companyId) || (query && (query.companyId || query.companyCode)) || null;
    const { financialYearId, startDate, endDate } = query || {};
    const cacheKey = `${rawCompanyId || 'all'}::${financialYearId || 'all'}::${startDate || ''}::${endDate || ''}`;
    return getOrCompute('cashFlow', cacheKey, () => this._computeCashFlow(query, resolved), 120000);
  }

  async _computeCashFlow(query, resolved) {
    const rawCompanyId = (resolved && resolved.companyId) || (query && (query.companyId || query.companyCode)) || null;
    const { financialYearId, startDate, endDate } = query || {};

    const resolvedComp = resolved || await resolveCompanyAndFy(prisma, { companyId: rawCompanyId, financialYearId });
    const targetCompanyId = resolvedComp.companyId;

    let allowedFyIds = [];
    if (financialYearId && financialYearId !== 'ALL' && financialYearId !== 'all') {
      allowedFyIds = [financialYearId];
    } else if (resolvedComp.companyFyIds && resolvedComp.companyFyIds.length > 0) {
      allowedFyIds = resolvedComp.companyFyIds;
    } else if (targetCompanyId) {
      const fys = await prisma.financialYear.findMany({ where: { companyId: targetCompanyId }, select: { id: true } });
      allowedFyIds = fys.map(f => f.id);
    } else {
      const fys = await prisma.financialYear.findMany({ select: { id: true } });
      allowedFyIds = fys.map(f => f.id);
    }

    if (allowedFyIds.length === 0) {
      return {
        kpis: {
          totalCashInflow: 0,
          totalCashOutflow: 0,
          netCashFlow: 0,
          operatingCashFlow: 0,
          investingCashFlow: 0,
          financingCashFlow: 0,
          openingCashBalance: 0,
          closingCashBalance: 0
        },
        monthlyTrend: [],
        topInflowParties: [],
        topOutflowParties: [],
        recentTransactions: [],
        directMethod: {
          collectionsFromCustomers: 0,
          paymentsToVendors: 0,
          operatingNet: 0,
          investingNet: 0,
          financingNet: 0,
          netIncrease: 0,
          openingBalance: 0,
          closingBalance: 0
        }
      };
    }

    const fyEscaped = allowedFyIds.map(id => `'${id}'`).join(',');
    let sqlDateFilter = `v.financialYearId IN (${fyEscaped})`;

    if (startDate) {
      const sDateStr = new Date(startDate).toISOString().slice(0, 10);
      const startEpoch = new Date(`${sDateStr}T00:00:00+05:30`).getTime();
      sqlDateFilter += ` AND (
        (typeof(v.date) = 'integer' AND v.date >= ${startEpoch})
        OR (typeof(v.date) = 'text' AND (v.date >= '${sDateStr}' OR v.date >= '${sDateStr}T00:00:00.000Z'))
        OR (DATE(v.date / 1000, 'unixepoch', '+5.5 hours') >= '${sDateStr}')
      )`;
    }
    if (endDate) {
      const eDateStr = new Date(endDate).toISOString().slice(0, 10);
      const endEpoch = new Date(`${eDateStr}T23:59:59.999+05:30`).getTime();
      sqlDateFilter += ` AND (
        (typeof(v.date) = 'integer' AND v.date <= ${endEpoch})
        OR (typeof(v.date) = 'text' AND (v.date <= '${eDateStr}T23:59:59.999Z' OR v.date <= '${eDateStr}'))
        OR (DATE(v.date / 1000, 'unixepoch', '+5.5 hours') <= '${eDateStr}')
      )`;
    }

    const allAccounts = await prisma.account.findMany({
      where: targetCompanyId ? { companyId: targetCompanyId } : {},
      select: { masterCode: true, name: true }
    });
    const accountMap = new Map();
    allAccounts.forEach(a => {
      if (a.masterCode && a.name) {
        accountMap.set(a.masterCode.trim(), a.name.trim());
      }
    });

    const getPartyName = (v) => {
      if (v.partyName && typeof v.partyName === 'string') {
        const trimmed = v.partyName.trim();
        if (trimmed && !/^\\d+$/.test(trimmed)) {
          return trimmed;
        }
        if (accountMap.has(trimmed)) {
          return accountMap.get(trimmed);
        }
      }
      if (v.accountCode2 && accountMap.has(v.accountCode2.trim())) {
        return accountMap.get(v.accountCode2.trim());
      }
      if (v.accountCode && accountMap.has(v.accountCode.trim())) {
        return accountMap.get(v.accountCode.trim());
      }
      return 'Cash';
    };

    const cashVouchers = await prisma.$queryRawUnsafe(`
      SELECT 
        v.id, v.vchCode, v.type, v.vchNo, v.date, v.accountCode, v.accountCode2, 
        v.partyName, CAST(v.totalAmt AS REAL) as totalAmt, CAST(v.settledAmt AS REAL) as settledAmt,
        CAST(p.cashAmt AS REAL) as cashAmt, CAST(p.chequeAmt AS REAL) as chequeAmt, 
        CAST(p.ccAmt1 AS REAL) as ccAmt1, CAST(p.ccAmt2 AS REAL) as ccAmt2, CAST(p.ccAmt3 AS REAL) as ccAmt3
      FROM Voucher v
      LEFT JOIN PosSettlement p ON p.voucherId = v.id
      WHERE ${sqlDateFilter}
        AND v.type IN ('RECEIPT', 'PAYMENT', 'CONTRA', 'SALES', 'PURCHASE')
      ORDER BY v.date DESC, v.id DESC
    `);

    let totalReceipts = 0;
    let totalPayments = 0;
    let posCashSales = 0;
    let directPurchases = 0;

    const monthlyMap = new Map();
    const inflowPartyMap = new Map();
    const outflowPartyMap = new Map();
    const transactions = [];

    for (const v of cashVouchers) {
      const amt = Number(v.totalAmt) || 0;
      const type = v.type;
      const dateObj = v.date ? new Date(v.date) : new Date();
      const monthLabel = dateObj.toLocaleString('default', { month: 'short', year: '2-digit' });
      const sortKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`;

      if (!monthlyMap.has(monthLabel)) {
        monthlyMap.set(monthLabel, { name: monthLabel, sortKey, inflow: 0, outflow: 0, net: 0 });
      }
      const mEntry = monthlyMap.get(monthLabel);

      const party = getPartyName(v);

      if (type === 'RECEIPT') {
        totalReceipts += amt;
        mEntry.inflow += amt;
        mEntry.net += amt;

        if (party && party !== 'Cash' && party !== 'Cash Sales') {
          if (!inflowPartyMap.has(party)) inflowPartyMap.set(party, { name: party, amount: 0, count: 0 });
          const pData = inflowPartyMap.get(party);
          pData.amount += amt;
          pData.count += 1;
        }

        transactions.push({
          id: v.id,
          vchNo: v.vchNo || `REC-${v.id}`,
          type: 'RECEIPT',
          date: v.date,
          partyName: party,
          amount: amt,
          category: 'Operating Collection',
          mode: 'Bank/Cash'
        });
      } else if (type === 'PAYMENT') {
        totalPayments += amt;
        mEntry.outflow += amt;
        mEntry.net -= amt;

        if (party && party !== 'Cash' && party !== 'Cash Purchase') {
          if (!outflowPartyMap.has(party)) outflowPartyMap.set(party, { name: party, amount: 0, count: 0 });
          const pData = outflowPartyMap.get(party);
          pData.amount += amt;
          pData.count += 1;
        }

        transactions.push({
          id: v.id,
          vchNo: v.vchNo || `PAY-${v.id}`,
          type: 'PAYMENT',
          date: v.date,
          partyName: party,
          amount: amt,
          category: 'Operating Expense',
          mode: 'Bank/Cash'
        });
      } else if (type === 'CONTRA') {
        transactions.push({
          id: v.id,
          vchNo: v.vchNo || `CTR-${v.id}`,
          type: 'CONTRA',
          date: v.date,
          partyName: party || 'Bank Transfer',
          amount: amt,
          category: 'Cash/Bank Transfer',
          mode: 'Contra'
        });
      } else if (type === 'SALES') {
        const cashPos = (v.cashAmt || 0) + (v.chequeAmt || 0) + (v.ccAmt1 || 0) + (v.ccAmt2 || 0) + (v.ccAmt3 || 0);
        if (cashPos > 0) {
          posCashSales += cashPos;
          mEntry.inflow += cashPos;
          mEntry.net += cashPos;
        }
      }
    }

    const cashBankStats = await calculateCashAndBankBalances(prisma, targetCompanyId, allowedFyIds, { startDate, endDate });
    const totalCashInflow = cashBankStats.cashInflow;
    const totalCashOutflow = cashBankStats.cashOutflow;
    const netCashFlow = cashBankStats.netCashFlow;
    const openingCashBalance = cashBankStats.openingCash;
    const closingCashBalance = cashBankStats.closingCash;

    const operatingCashFlow = netCashFlow;
    const investingCashFlow = 0;
    const financingCashFlow = 0;

    const monthlyTrend = Array.from(monthlyMap.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map(m => ({
        name: m.name,
        inflow: Math.round(m.inflow),
        outflow: Math.round(m.outflow),
        net: Math.round(m.net)
      }));

    const topInflowParties = Array.from(inflowPartyMap.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    const topOutflowParties = Array.from(outflowPartyMap.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    return {
      kpis: {
        totalCashInflow,
        totalCashOutflow,
        netCashFlow,
        operatingCashFlow,
        investingCashFlow,
        financingCashFlow,
        openingCashBalance,
        closingCashBalance,
        openingBankBalance: cashBankStats.openingBank,
        closingBankBalance: cashBankStats.closingBank,
        totalLiquidity: cashBankStats.totalLiquidity
      },
      monthlyTrend,
      topInflowParties,
      topOutflowParties,
      recentTransactions: transactions.slice(0, 50),
      directMethod: {
        collectionsFromCustomers: totalCashInflow,
        paymentsToVendors: totalCashOutflow,
        operatingNet: operatingCashFlow,
        investingNet: investingCashFlow,
        financingNet: financingCashFlow,
        netIncrease: netCashFlow,
        openingBalance: openingCashBalance,
        closingBalance: closingCashBalance
      }
    };
  }
}

module.exports = new AccountingDashboardService();

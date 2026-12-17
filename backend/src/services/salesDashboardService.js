const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { resolveParty, sanitizeId, getRawFyWhere } = require('../utils/dashboardHelper');
const { getOrCompute } = require('../utils/dashboardCache');

class SalesDashboardService {
  async getSalesDashboard(companyId, filter, selectedMode) {
    const cacheKey = `${companyId || 'all'}::${selectedMode || 'ALL'}::${JSON.stringify(filter || {})}`;
    return getOrCompute('salesDash', cacheKey, () => this._computeSalesDashboard(companyId, filter, selectedMode), 120000);
  }

  async _computeSalesDashboard(companyId, filter, selectedMode) {
    // 1. Base Aggregates
    const grossSalesAgg = await prisma.voucher.aggregate({
      _sum: { totalAmt: true },
      where: { type: 'SALES', ...filter }
    });
    
    const salesReturnAgg = await prisma.voucher.aggregate({
      _sum: { totalAmt: true },
      where: { type: 'SALES_RETURN', ...filter }
    });

    const totalGrossSalesAll = grossSalesAgg._sum.totalAmt || 0;
    const totalSalesReturnsAll = salesReturnAgg._sum.totalAmt || 0;

    // 2. Fetch all sales vouchers to calculate bifurcation, trends, top customers, and products
    const salesVouchers = await prisma.voucher.findMany({
      where: { type: { in: ['SALES', 'SALES_RETURN'] }, ...filter },
      select: {
        id: true,
        vchCode: true,
        vchNo: true,
        type: true,
        date: true,
        accountCode: true,
        accountCode2: true,
        partyName: true,
        address: true,
        mobileNo: true,
        totalAmt: true,
        settledAmt: true,
        shortNarration: true,
        longNarration: true,
        instType: true,
        instNo: true,
        items: { select: { itemCode: true, qty: true, amount: true } },
        posSettlement: {
          select: {
            cashAmt: true, chequeAmt: true, ccAmt1: true, ccAmt2: true, ccAmt3: true,
            cashAccCode: true, chequeAccCode: true, ccAccCode1: true, ccAccCode2: true, ccAccCode3: true
          }
        }
      },
      orderBy: { date: 'asc' },
    });

    const allAccountCodes = [...new Set(salesVouchers.flatMap(v => [
      v.accountCode,
      v.accountCode2,
      v.posSettlement?.cashAccCode,
      v.posSettlement?.ccAccCode1,
      v.posSettlement?.ccAccCode2,
      v.posSettlement?.ccAccCode3,
      v.posSettlement?.chequeAccCode
    ].filter(Boolean)))];

    let accFilter = { masterCode: { in: allAccountCodes } };
    if (companyId) accFilter.companyId = companyId;
    const accounts = await prisma.account.findMany({ where: accFilter });
    const accountMap = new Map(accounts.map(a => [a.masterCode, a]));

    // Helper: Classify a sales voucher into Cash, UPI/Digital, Cheque, and Credit
    const classifyVoucher = (vch) => {
      const vchAmt = Math.abs(vch.totalAmt || 0);
      let cash = 0, upi = 0, chq = 0, cred = 0;

      if (vch.posSettlement) {
        const p = vch.posSettlement;
        const pCash = Math.abs(p.cashAmt || 0);
        const pUpi = Math.abs((p.ccAmt1 || 0) + (p.ccAmt2 || 0) + (p.ccAmt3 || 0));
        const pChq = Math.abs(p.chequeAmt || 0);
        const settled = pCash + pUpi + pChq;
        const pCred = Math.max(0, vchAmt - settled);

        const narr = `${vch.shortNarration || ''} ${vch.longNarration || ''}`.toUpperCase();
        if (pUpi === 0 && (vch.instType === 'UPI' || narr.includes('UPI') || narr.includes('GPAY') || narr.includes('PHONEPE') || narr.includes('PAYTM') || narr.includes('QR'))) {
          const upiMatch = narr.match(/(\d+(?:\.\d+)?)\s*(?:UPI|GPAY|PHONEPE|PAYTM|QR)/i);
          if (upiMatch && parseFloat(upiMatch[1]) > 0) {
            const matchedUpi = parseFloat(upiMatch[1]);
            upi = Math.min(matchedUpi, settled > 0 ? settled : vchAmt);
            cash = Math.max(0, pCash - upi);
            cred = Math.max(0, vchAmt - (cash + upi + pChq));
          } else if (pCash === 0 && settled === 0) {
            upi = vchAmt;
          } else {
            upi = pCash;
            cash = 0;
            cred = pCred;
          }
        } else {
          cash = pCash;
          upi = pUpi;
          chq = pChq;
          cred = pCred;
        }
      } else {
        const a1 = accountMap.get(vch.accountCode);
        const a1Name = (a1?.name || '').toLowerCase();
        const a1Grp = (a1?.parentGrp || '').toLowerCase();
        const party = (vch.partyName || '').toLowerCase().trim();
        const narr = `${vch.shortNarration || ''} ${vch.longNarration || ''}`.toUpperCase();

        const isUpi = vch.instType === 'UPI' || 
                      narr.includes('UPI') || narr.includes('GPAY') || narr.includes('PHONEPE') || narr.includes('PAYTM') || narr.includes('QR') ||
                      a1Name.includes('upi') || a1Name.includes('gpay') || a1Name.includes('phonepe') || a1Name.includes('paytm pool');

        const isCash = vch.accountCode === '1' || vch.accountCode2 === '1' ||
                       party === 'cash' || party.startsWith('cash ') ||
                       a1Name.includes('cash') || a1Grp.includes('cash');

        const isBank = a1Grp.includes('bank') || a1Name.includes('bank');

        if (isUpi) {
          upi = vchAmt;
        } else if (isCash) {
          cash = vchAmt;
        } else if (isBank) {
          upi = vchAmt;
        } else {
          if (vch.settledAmt && vch.settledAmt > 0) {
            const settled = Math.min(vch.settledAmt, vchAmt);
            if (narr.includes('UPI') || vch.instType === 'UPI') {
              upi = settled;
            } else {
              cash = settled;
            }
            cred = Math.max(0, vchAmt - settled);
          } else {
            cred = vchAmt;
          }
        }
      }

      let primaryMode = 'CREDIT';
      let modeDisplay = 'Credit';
      const modesPresent = [];
      if (cash > 0) modesPresent.push({ mode: 'CASH', label: 'Cash', amt: cash });
      if (upi > 0) modesPresent.push({ mode: 'UPI', label: 'UPI', amt: upi });
      if (cred > 0) modesPresent.push({ mode: 'CREDIT', label: 'Credit', amt: cred });
      if (chq > 0) modesPresent.push({ mode: 'CHEQUE', label: 'Cheque', amt: chq });

      if (modesPresent.length === 1) {
        primaryMode = modesPresent[0].mode;
        modeDisplay = modesPresent[0].label;
      } else if (modesPresent.length > 1) {
        modesPresent.sort((a, b) => b.amt - a.amt);
        primaryMode = modesPresent[0].mode;
        modeDisplay = `Split (${modesPresent.map(m => m.label).join('+')})`;
      }

      return {
        cash: Math.round(cash * 100) / 100,
        upi: Math.round(upi * 100) / 100,
        cheque: Math.round(chq * 100) / 100,
        credit: Math.round(cred * 100) / 100,
        primaryMode,
        modeDisplay
      };
    };

    // Calculate Overall Bifurcation Totals across ALL Sales vouchers
    let sumCash = 0, sumUpi = 0, sumCredit = 0, sumCheque = 0;
    let countCash = 0, countUpi = 0, countCredit = 0, countCheque = 0;

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthlyDataMap = new Map();
    const customerTotals = {};
    const customerAccountMap = {};
    const itemTotals = {};

    let totalFilteredInvoices = 0;
    let totalFilteredGross = 0;

    salesVouchers.forEach(vch => {
      const isSale = vch.type === 'SALES';
      const isReturn = vch.type === 'SALES_RETURN';
      const cls = isSale ? classifyVoucher(vch) : null;

      if (isSale && cls) {
        sumCash += cls.cash;
        sumUpi += cls.upi;
        sumCredit += cls.credit;
        sumCheque += cls.cheque;

        if (cls.cash > 0) countCash++;
        if (cls.upi > 0) countUpi++;
        if (cls.credit > 0) countCredit++;
        if (cls.cheque > 0) countCheque++;
      }

      // Monthly trend accumulation (always aggregates Cash, UPI, Credit for visual tracking)
      const d = new Date(vch.date);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!monthlyDataMap.has(monthKey)) {
        monthlyDataMap.set(monthKey, {
          name: `${monthNames[d.getMonth()]} '${String(d.getFullYear()).slice(2)}`,
          sortKey: monthKey,
          gross: 0,
          returns: 0,
          cash: 0,
          upi: 0,
          credit: 0
        });
      }
      const m = monthlyDataMap.get(monthKey);
      if (isSale) {
        m.gross += vch.totalAmt;
        if (cls) {
          m.cash += cls.cash;
          m.upi += cls.upi;
          m.credit += cls.credit;
        }
      }
      if (isReturn) {
        m.returns += vch.totalAmt;
      }

      // Check if this voucher matches the selectedMode filter
      if (isSale && cls) {
        let matchesFilter = true;
        let modeAmt = vch.totalAmt;

        if (selectedMode === 'CASH') {
          matchesFilter = cls.cash > 0 || cls.primaryMode === 'CASH';
          modeAmt = cls.cash > 0 ? cls.cash : vch.totalAmt;
        } else if (selectedMode === 'UPI') {
          matchesFilter = cls.upi > 0 || cls.primaryMode === 'UPI';
          modeAmt = cls.upi > 0 ? cls.upi : vch.totalAmt;
        } else if (selectedMode === 'CREDIT') {
          matchesFilter = cls.credit > 0 || cls.primaryMode === 'CREDIT';
          modeAmt = cls.credit > 0 ? cls.credit : vch.totalAmt;
        }

        if (matchesFilter) {
          totalFilteredInvoices++;
          totalFilteredGross += modeAmt;

          // Customer calculation
          const party = resolveParty(vch, accountMap);
          const custName = party.name || 'Cash';
          const accCode = party.accountCode || vch.accountCode;

          if (!customerTotals[custName]) {
            customerTotals[custName] = 0;
            customerAccountMap[custName] = { accCode, address: party.address || '', mobileNo: party.mobileNo || '' };
          }
          customerTotals[custName] += modeAmt;

          // Line-Item Product Calculation (Proportional to the modeAmt)
          const itemsList = vch.items || [];
          const itemsBaseSum = itemsList.reduce((sum, itm) => sum + (itm.amount || 0), 0);
          const ratio = itemsBaseSum > 0 ? (modeAmt / itemsBaseSum) : 1;

          itemsList.forEach(itm => {
            if (!itm.itemCode) return;
            if (!itemTotals[itm.itemCode]) {
              itemTotals[itm.itemCode] = { qty: 0, taxableAmount: 0, amountWithGst: 0 };
            }
            const lineTaxable = itm.amount || 0;
            const lineWithGst = lineTaxable * ratio;

            itemTotals[itm.itemCode].qty += (itm.qty || 0);
            itemTotals[itm.itemCode].taxableAmount += lineTaxable;
            itemTotals[itm.itemCode].amountWithGst += lineWithGst;
          });
        }
      }
    });

    const sumTotalBifurcated = sumCash + sumUpi + sumCredit + sumCheque;
    const bifurcation = {
      cash: {
        amount: Math.round(sumCash),
        percentage: sumTotalBifurcated > 0 ? Number(((sumCash / sumTotalBifurcated) * 100).toFixed(1)) : 0,
        txCount: countCash
      },
      upi: {
        amount: Math.round(sumUpi),
        percentage: sumTotalBifurcated > 0 ? Number(((sumUpi / sumTotalBifurcated) * 100).toFixed(1)) : 0,
        txCount: countUpi
      },
      credit: {
        amount: Math.round(sumCredit),
        percentage: sumTotalBifurcated > 0 ? Number(((sumCredit / sumTotalBifurcated) * 100).toFixed(1)) : 0,
        txCount: countCredit
      },
      cheque: {
        amount: Math.round(sumCheque),
        percentage: sumTotalBifurcated > 0 ? Number(((sumCheque / sumTotalBifurcated) * 100).toFixed(1)) : 0,
        txCount: countCheque
      },
      total: Math.round(sumTotalBifurcated)
    };

    const monthlyTrend = Array.from(monthlyDataMap.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map(m => ({
        name: m.name,
        gross: Math.round(m.gross),
        returns: Math.round(m.returns),
        net: Math.round(m.gross - m.returns),
        cash: Math.round(m.cash),
        upi: Math.round(m.upi),
        credit: Math.round(m.credit)
      }));

    // Find top customers by revenue (up to 20)
    const topCustomerEntries = Object.entries(customerTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20);

    const topCustomers = topCustomerEntries.map(([custName, amount]) => ({
      accountCode: customerAccountMap[custName]?.accCode || null,
      name: custName,
      address: customerAccountMap[custName]?.address || '',
      mobileNo: customerAccountMap[custName]?.mobileNo || '',
      sales: Math.round(amount)
    }));

    // Top Sold Products (Ranked by Revenue Volume INCLUDED GST)
    const topItemEntries = Object.entries(itemTotals)
      .sort((a, b) => b[1].amountWithGst - a[1].amountWithGst)
      .slice(0, 20);

    const allItemCodes = Object.keys(itemTotals);
    const allItems = allItemCodes.length > 0
      ? await prisma.item.findMany({
          where: { itemCode: { in: allItemCodes } },
          select: { itemCode: true, name: true, parentGrp: true, mfgData: true }
        })
      : [];
    const allItemMap = new Map(allItems.map(i => [i.itemCode, i]));

    const topItems = topItemEntries.map(([code, stats]) => {
      const itm = allItemMap.get(code);
      return {
        itemCode: code,
        name: itm ? itm.name : code,
        parentGrp: itm?.parentGrp || 'General',
        mfgData: itm?.mfgData || 'Unassigned',
        amount: Math.round(stats.amountWithGst * 100) / 100,
        taxableAmount: Math.round(stats.taxableAmount * 100) / 100,
        qty: stats.qty
      };
    });

    // 1. Manufacturer / Brand Aggregation
    const brandTotals = {};
    // 2. Product Category / Group Aggregation
    const categoryTotals = {};
    let totalItemSalesVolume = 0;

    allItemCodes.forEach(code => {
      const stats = itemTotals[code];
      const itm = allItemMap.get(code);
      const brand = (itm?.mfgData || '').trim() || 'Other / Unassigned';
      const category = (itm?.parentGrp || '').trim() || 'General / Uncategorized';
      const amt = stats.amountWithGst || 0;
      const qty = stats.qty || 0;

      totalItemSalesVolume += amt;

      if (!brandTotals[brand]) {
        brandTotals[brand] = { name: brand, amount: 0, qty: 0, itemCount: 0 };
      }
      brandTotals[brand].amount += amt;
      brandTotals[brand].qty += qty;
      brandTotals[brand].itemCount += 1;

      if (!categoryTotals[category]) {
        categoryTotals[category] = { name: category, amount: 0, qty: 0, itemCount: 0 };
      }
      categoryTotals[category].amount += amt;
      categoryTotals[category].qty += qty;
      categoryTotals[category].itemCount += 1;
    });

    const topBrands = Object.values(brandTotals)
      .sort((a, b) => b.amount - a.amount)
      .map(b => ({
        name: b.name,
        amount: Math.round(b.amount),
        qty: Math.round(b.qty),
        itemCount: b.itemCount,
        percentage: totalItemSalesVolume > 0 ? Number(((b.amount / totalItemSalesVolume) * 100).toFixed(1)) : 0
      }));

    const topCategories = Object.values(categoryTotals)
      .sort((a, b) => b.amount - a.amount)
      .map(c => ({
        name: c.name,
        amount: Math.round(c.amount),
        qty: Math.round(c.qty),
        itemCount: c.itemCount,
        percentage: totalItemSalesVolume > 0 ? Number(((c.amount / totalItemSalesVolume) * 100).toFixed(1)) : 0
      }));

    // Recent Transactions with mode classification and details (traversing latest sales vouchers)
    const recentTransactions = [];
    for (let i = salesVouchers.length - 1; i >= 0; i--) {
      const vch = salesVouchers[i];
      if (vch.type !== 'SALES') continue;

      const cls = classifyVoucher(vch);

      if (selectedMode !== 'ALL') {
        const matches = selectedMode === 'CASH' ? (cls.cash > 0 || cls.primaryMode === 'CASH')
                      : selectedMode === 'UPI' ? (cls.upi > 0 || cls.primaryMode === 'UPI')
                      : selectedMode === 'CREDIT' ? (cls.credit > 0 || cls.primaryMode === 'CREDIT')
                      : true;
        if (!matches) continue;
      }

      const party = resolveParty(vch, accountMap);

      recentTransactions.push({
        id: vch.id,
        date: vch.date,
        vchNo: vch.vchNo,
        accountCode: party.accountCode || vch.accountCode,
        customerName: party.name || 'Cash',
        partyName: party.name || 'Cash',
        mobileNo: party.mobileNo || vch.mobileNo || '',
        address: party.address || vch.address || '',
        amount: vch.totalAmt,
        primaryMode: cls.primaryMode,
        modeDisplay: cls.modeDisplay,
        cashAmt: cls.cash,
        upiAmt: cls.upi,
        creditAmt: cls.credit,
        chequeAmt: cls.cheque
      });

      if (recentTransactions.length >= 25) break;
    }

    // KPIs adjustment based on mode
    let grossSales = totalGrossSalesAll;
    let salesReturns = totalSalesReturnsAll;
    let netSales = grossSales - salesReturns;
    let totalInvoices = salesVouchers.filter(v => v.type === 'SALES').length;

    if (selectedMode !== 'ALL') {
      grossSales = Math.round(totalFilteredGross);
      salesReturns = 0; 
      netSales = grossSales;
      totalInvoices = totalFilteredInvoices;
    }

    const customersRegister = Object.entries(customerTotals)
      .sort((a, b) => b[1] - a[1])
      .map(([custName, amount]) => ({
        accountCode: customerAccountMap[custName]?.accCode || null,
        name: custName,
        address: customerAccountMap[custName]?.address || '',
        mobileNo: customerAccountMap[custName]?.mobileNo || '',
        sales: Math.round(amount),
        percentage: netSales > 0 ? Number(((amount / netSales) * 100).toFixed(1)) : 0
      }));

    const itemsRegister = Object.entries(itemTotals)
      .sort((a, b) => b[1].amountWithGst - a[1].amountWithGst)
      .map(([code, stats]) => {
        const itm = allItemMap.get(code);
        const amt = Math.round(stats.amountWithGst * 100) / 100;
        const qty = stats.qty || 0;
        return {
          itemCode: code,
          name: itm ? itm.name : code,
          parentGrp: itm?.parentGrp || 'General',
          mfgData: itm?.mfgData || 'Unassigned',
          category: itm?.parentGrp || 'General',
          brand: itm?.mfgData || 'Unassigned',
          amount: amt,
          taxableAmount: Math.round(stats.taxableAmount * 100) / 100,
          qty: qty,
          avgRate: qty > 0 ? Math.round((amt / qty) * 100) / 100 : 0,
          percentage: totalItemSalesVolume > 0 ? Number(((amt / totalItemSalesVolume) * 100).toFixed(1)) : 0
        };
      });

    return {
      kpis: { grossSales, salesReturns, netSales, totalInvoices },
      bifurcation,
      activeMode: selectedMode,
      monthlyTrend,
      topCustomers,
      topItems,
      topBrands,
      topCategories,
      itemsRegister,
      customersRegister,
      categoriesRegister: topCategories,
      brandsRegister: topBrands,
      recentTransactions,
      recentSales: recentTransactions
    };
  }

  async getManufacturerSales(req) {
    const { companyId } = req.resolved || {};
    const { manufacturer, accountGroup, startDate, endDate } = req.query;

    let fyWhere = getRawFyWhere(req);
    if (!fyWhere || fyWhere === '1=0') {
      fyWhere = '1=1';
    }

    let itemFilter = {};
    if (companyId) itemFilter = { companyId };
    let allMasterItems = await prisma.item.findMany({ where: itemFilter });
    if (allMasterItems.length === 0) {
      allMasterItems = await prisma.item.findMany();
    }

    const mfgSet = new Set();
    allMasterItems.forEach(i => {
      if (i.mfgData && i.mfgData.trim()) mfgSet.add(i.mfgData.trim());
      else if (i.parentGrp && i.parentGrp.trim()) mfgSet.add(i.parentGrp.trim());
    });
    const manufacturersList = Array.from(mfgSet).sort();

    let accountFilter = {};
    if (companyId) accountFilter = { companyId };
    let allMasterAccounts = await prisma.account.findMany({ where: accountFilter });
    if (allMasterAccounts.length === 0) {
      allMasterAccounts = await prisma.account.findMany();
    }

    const accGrpSet = new Set();
    allMasterAccounts.forEach(a => {
      if (a.parentGrp && a.parentGrp.trim()) accGrpSet.add(a.parentGrp.trim());
    });
    const accountGroupsList = Array.from(accGrpSet).sort();

    const itemGrpSet = new Set();
    allMasterItems.forEach(i => {
      if (i.parentGrp && i.parentGrp.trim()) itemGrpSet.add(i.parentGrp.trim());
    });
    const itemGroupsList = Array.from(itemGrpSet).sort();

    const selectedGrp = (accountGroup && accountGroup !== 'ALL' && accountGroup !== 'All Account Groups') ? accountGroup : 'ALL';
    const selectedItemGrp = (req.query.itemGroup && req.query.itemGroup !== 'ALL' && req.query.itemGroup !== 'All Item Groups') ? req.query.itemGroup : 'ALL';

    if (!manufacturer || manufacturer === '' || req.query.onlyMeta === 'true') {
      return {
        manufacturers: manufacturersList,
        accountGroups: accountGroupsList,
        itemGroups: itemGroupsList,
        selectedManufacturer: '',
        selectedAccountGroup: selectedGrp,
        selectedItemGroup: selectedItemGrp,
        items: [],
        rows: [],
        totals: { itemTotals: {}, grandTotalQty: 0 }
      };
    }

    const selectedMfg = manufacturer;

    let targetItems = allMasterItems;
    if (selectedMfg !== 'ALL') {
      targetItems = allMasterItems.filter(i => {
        const mfg = (i.mfgData || '').trim();
        const grp = (i.parentGrp || '').trim();
        return mfg.toLowerCase() === selectedMfg.toLowerCase() || grp.toLowerCase() === selectedMfg.toLowerCase();
      });
    }

    if (selectedItemGrp !== 'ALL') {
      targetItems = targetItems.filter(i => {
        const grp = (i.parentGrp || '').trim();
        return grp.toLowerCase() === selectedItemGrp.toLowerCase();
      });
    }

    const itemMap = new Map();
    targetItems.forEach(i => {
      const key = String(i.itemCode || i.id).trim();
      if (key) itemMap.set(key, i);
    });

    const targetItemCodes = Array.from(itemMap.keys());
    if (targetItemCodes.length === 0) {
      return {
        manufacturers: manufacturersList,
        accountGroups: accountGroupsList,
        itemGroups: itemGroupsList,
        selectedManufacturer: selectedMfg,
        selectedAccountGroup: selectedGrp,
        selectedItemGroup: selectedItemGrp,
        items: [],
        rows: [],
        totals: { itemTotals: {}, grandTotalQty: 0 }
      };
    }

    let dateCond = '';
    if (startDate) {
      const s = String(startDate).trim().slice(0, 10);
      const startEpoch = new Date(`${s}T00:00:00+05:30`).getTime();
      if (!isNaN(startEpoch)) {
        dateCond += ` AND (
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
        dateCond += ` AND (
          (typeof(v.date) = 'integer' AND v.date <= ${endEpoch})
          OR (typeof(v.date) = 'text' AND (v.date <= '${e}T23:59:59.999Z' OR v.date <= '${e}'))
          OR (DATE(v.date / 1000, 'unixepoch', '+5.5 hours') <= '${e}')
        )`;
      }
    }

    const itemCodePlaceholders = targetItemCodes.map(c => `'${sanitizeId(c)}'`).join(',');

    const rawSales = await prisma.$queryRawUnsafe(`
      SELECT 
        v.accountCode,
        v.accountCode2,
        v.partyName,
        vi.itemCode,
        v.type as voucherType,
        SUM(COALESCE(vi.qty, 0)) as totalQty
      FROM VoucherItem vi
      JOIN Voucher v ON vi.voucherId = v.id
      WHERE ${fyWhere}
        AND vi.itemCode IN (${itemCodePlaceholders})
        AND (
          UPPER(v.type) LIKE '%SALE%' 
          OR UPPER(v.type) LIKE '%RETURN%' 
          OR UPPER(v.type) LIKE '%CREDIT%'
        )
        ${dateCond}
      GROUP BY v.accountCode, v.accountCode2, v.partyName, vi.itemCode, v.type
    `);

    const accMap = new Map();
    allMasterAccounts.forEach(a => {
      const key = String(a.masterCode || a.id).trim();
      if (key) accMap.set(key, a);
    });

    const isPartyAccount = (acc) => {
      if (!acc) return false;
      const grp = (acc.parentGrp || '').toLowerCase();
      const name = (acc.name || '').toLowerCase();
      if (grp.includes('sale') || grp.includes('purchase') || grp.includes('tax') || grp.includes('duty') || grp.includes('expense') || grp.includes('income')) {
        return false;
      }
      if (name.includes('gst') || name.includes('sale') || name.includes('purchase')) {
        return false;
      }
      return true;
    };

    const partySalesMap = new Map();

    (rawSales || []).forEach(row => {
      const vType = String(row.voucherType || '').toUpperCase();
      let qty = Number(row.totalQty || 0);

      const accCode1 = String(row.accountCode || '').trim();
      const accCode2 = String(row.accountCode2 || '').trim();

      const acc1 = accMap.get(accCode1);
      const acc2 = accMap.get(accCode2);

      let partyAcc = null;
      let targetPartyCode = '';

      if (isPartyAccount(acc2)) {
        partyAcc = acc2;
        targetPartyCode = accCode2;
      } else if (isPartyAccount(acc1)) {
        partyAcc = acc1;
        targetPartyCode = accCode1;
      } else {
        partyAcc = acc1 || acc2;
        targetPartyCode = accCode1 || accCode2;
      }

      if (!targetPartyCode) return;

      const partyGroup = partyAcc ? (partyAcc.parentGrp || '').trim() : '';

      if (selectedGrp !== 'ALL' && partyGroup.toLowerCase() !== selectedGrp.toLowerCase()) {
        return;
      }

      const itemCode = String(row.itemCode || '').trim();
      let grossQty = 0;
      let returnQty = 0;
      let netQty = 0;

      const isReturn = vType.includes('RETURN') || vType.includes('CREDIT');
      if (isReturn) {
        returnQty = qty;
        netQty = -qty;
      } else {
        grossQty = qty;
        netQty = qty;
      }

      if (!partySalesMap.has(targetPartyCode)) {
        partySalesMap.set(targetPartyCode, {
          accountCode: targetPartyCode,
          partyName: partyAcc ? partyAcc.name : (row.partyName || `Account ${targetPartyCode}`),
          address: partyAcc ? (partyAcc.address || '—') : '—',
          mobile: partyAcc ? (partyAcc.mobileNo || '—') : '—',
          itemQuantities: {},
          itemGrossSales: {},
          itemReturns: {},
          totalNetSaleQty: 0,
          totalGrossSaleQty: 0,
          totalReturnQty: 0
        });
      }

      const partyObj = partySalesMap.get(targetPartyCode);
      partyObj.itemQuantities[itemCode] = (partyObj.itemQuantities[itemCode] || 0) + netQty;
      partyObj.itemGrossSales[itemCode] = (partyObj.itemGrossSales[itemCode] || 0) + grossQty;
      partyObj.itemReturns[itemCode] = (partyObj.itemReturns[itemCode] || 0) + returnQty;
    });

    const itemHeaderList = targetItems.map(i => ({
      itemCode: String(i.itemCode || i.id).trim(),
      name: i.name || `Item ${i.itemCode}`,
      unit: ''
    }));

    const rows = [];
    const itemTotals = {};
    const itemGrossTotals = {};
    const itemReturnTotals = {};
    itemHeaderList.forEach(i => {
      itemTotals[i.itemCode] = 0;
      itemGrossTotals[i.itemCode] = 0;
      itemReturnTotals[i.itemCode] = 0;
    });
    let grandTotalQty = 0;
    let grandGrossSaleQty = 0;
    let grandReturnQty = 0;

    partySalesMap.forEach((partyObj) => {
      let partyTotalNet = 0;
      let partyTotalGross = 0;
      let partyTotalReturn = 0;

      itemHeaderList.forEach(i => {
        const net = partyObj.itemQuantities[i.itemCode] || 0;
        const gross = partyObj.itemGrossSales[i.itemCode] || 0;
        const ret = partyObj.itemReturns[i.itemCode] || 0;

        partyTotalNet += net;
        partyTotalGross += gross;
        partyTotalReturn += ret;

        itemTotals[i.itemCode] += net;
        itemGrossTotals[i.itemCode] += gross;
        itemReturnTotals[i.itemCode] += ret;
      });

      partyObj.totalNetSaleQty = partyTotalNet;
      partyObj.totalGrossSaleQty = partyTotalGross;
      partyObj.totalReturnQty = partyTotalReturn;

      grandTotalQty += partyTotalNet;
      grandGrossSaleQty += partyTotalGross;
      grandReturnQty += partyTotalReturn;

      if (partyTotalNet !== 0 || partyTotalGross !== 0 || Object.values(partyObj.itemQuantities).some(q => q !== 0)) {
        rows.push(partyObj);
      }
    });

    rows.sort((a, b) => a.partyName.localeCompare(b.partyName));

    return {
      manufacturers: manufacturersList,
      accountGroups: accountGroupsList,
      itemGroups: itemGroupsList,
      selectedManufacturer: selectedMfg,
      selectedAccountGroup: selectedGrp,
      selectedItemGroup: selectedItemGrp,
      items: itemHeaderList,
      rows: rows,
      totals: {
        itemTotals: itemTotals,
        itemGrossTotals: itemGrossTotals,
        itemReturnTotals: itemReturnTotals,
        grandTotalQty: grandTotalQty,
        grandGrossSaleQty: grandGrossSaleQty,
        grandReturnQty: grandReturnQty
      }
    };
  }

  async shareManufacturerSales(body) {
    const { targetWhatsApp, manufacturer, accountGroup, datePeriod, pdfBase64, totalParties, grandTotalQty } = body;
    if (!targetWhatsApp) throw new Error('Target WhatsApp mobile number is required');

    let phone = targetWhatsApp.replace(/\D/g, '');
    if (phone.length === 10) phone = '91' + phone;

    let pdfBuffer = null;
    if (pdfBase64) {
      const base64Data = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
      pdfBuffer = Buffer.from(base64Data, 'base64');
    }

    const comp = await prisma.company.findFirst();
    const caption = `📊 *MANUFACTURER-WISE SALES REGISTER*\n` +
      `🏭 *Manufacturer:* ${manufacturer || 'All'}\n` +
      `🏢 *Account Group:* ${accountGroup || 'All'}\n` +
      `📅 *Period:* ${datePeriod || 'All Dates'}\n` +
      `👥 *Total Parties:* ${totalParties || 0}\n` +
      `📦 *Total Net Sale Qty:* ${grandTotalQty || 0}\n\n` +
      `Please find attached detailed sales register PDF.\n\n` +
      `Generated by BusySync | ${comp?.name || 'BusySync'}`;

    const whatsappService = require('./whatsappService');
    await whatsappService.sendMediaMessage(phone, pdfBuffer, caption, 'MFG_SALES_PDF');
    return { success: true, message: 'Manufacturer sales report scheduled via WhatsApp successfully.' };
  }

}

module.exports = new SalesDashboardService();

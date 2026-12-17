const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { resolveParty } = require('../utils/dashboardHelper');
const { getOrCompute } = require('../utils/dashboardCache');

class PurchaseDashboardService {
  async getPurchaseDashboard(filter, selectedMode = 'ALL') {
    const cacheKey = `${selectedMode || 'ALL'}::${JSON.stringify(filter || {})}`;
    return getOrCompute('purchaseDash', cacheKey, () => this._computePurchaseDashboard(filter, selectedMode), 120000);
  }

  async _computePurchaseDashboard(filter, selectedMode = 'ALL') {
    const grossPurchaseAgg = await prisma.voucher.aggregate({ _sum: { totalAmt: true }, where: { type: 'PURCHASE', ...filter } });
    const purchaseReturnAgg = await prisma.voucher.aggregate({ _sum: { totalAmt: true }, where: { type: 'PURCHASE_RETURN', ...filter } });
    
    let grossPurchase = grossPurchaseAgg._sum.totalAmt || 0;
    let purchaseReturns = purchaseReturnAgg._sum.totalAmt || 0;
    let netPurchase = grossPurchase - purchaseReturns;

    const purchaseVouchers = await prisma.voucher.findMany({
      where: { type: { in: ['PURCHASE', 'PURCHASE_RETURN'] }, ...filter },
      select: { 
        id: true, vchNo: true, date: true, totalAmt: true, type: true, 
        accountCode: true, accountCode2: true, partyName: true, 
        mobileNo: true, address: true, shortNarration: true, 
        longNarration: true, instType: true, instNo: true, refBillNo: true, refBillDate: true
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }]
    });
    
    const allAccountCodes = [...new Set(purchaseVouchers.flatMap(v => [v.accountCode, v.accountCode2].filter(Boolean)))];
    const accounts = await prisma.account.findMany({ where: { masterCode: { in: allAccountCodes } } });
    const accountMap = new Map(accounts.map(a => [a.masterCode, a]));

    const classifyVoucher = (vch) => {
      const vchAmt = Math.abs(vch.totalAmt || 0);
      let cash = 0, bank = 0, cred = 0;

      const a1 = accountMap.get(vch.accountCode);
      const a2 = accountMap.get(vch.accountCode2);
      const a1Name = (a1?.name || '').toLowerCase();
      const a2Name = (a2?.name || '').toLowerCase();
      const a1Grp = (a1?.parentGrp || '').toLowerCase();
      const a2Grp = (a2?.parentGrp || '').toLowerCase();
      const party = (vch.partyName || '').toLowerCase().trim();
      const narr = `${vch.shortNarration || ''} ${vch.longNarration || ''}`.toUpperCase();

      const isCash = vch.accountCode === '1' || vch.accountCode2 === '1' ||
                     party === 'cash' || party.startsWith('cash ') ||
                     a1Name.includes('cash') || a2Name.includes('cash') ||
                     a1Grp.includes('cash') || a2Grp.includes('cash');

      const isBank = vch.instType === 'UPI' || vch.instType === 'RTGS' || vch.instType === 'NEFT' ||
                     a1Grp.includes('bank') || a2Grp.includes('bank') ||
                     a1Name.includes('bank') || a2Name.includes('bank') ||
                     narr.includes('UPI') || narr.includes('NEFT') || narr.includes('RTGS') || narr.includes('CHQ');

      if (isCash) {
        cash = vchAmt;
      } else if (isBank) {
        bank = vchAmt;
      } else {
        cred = vchAmt;
      }

      const primaryMode = cash > 0 ? 'CASH' : bank > 0 ? 'UPI' : 'CREDIT';
      const modeDisplay = primaryMode === 'CASH' ? 'Cash' : primaryMode === 'UPI' ? 'Bank / RTGS' : 'Credit / Payable';

      return { cash, bank, upi: bank, credit: cred, primaryMode, modeDisplay };
    };

    const months = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
    const monthlyMap = new Map(months.map(m => [m, { 
      name: m, purchase: 0, return: 0, gross: 0, net: 0, returns: 0, 
      cash: 0, bank: 0, upi: 0, credit: 0 
    }]));

    const supplierVols = new Map();
    let cashTotal = 0, cashCount = 0;
    let bankTotal = 0, bankCount = 0;
    let creditTotal = 0, creditCount = 0;
    let filteredGross = 0;
    let filteredReturns = 0;

    for (const v of purchaseVouchers) {
      if (!v.date) continue;
      const d = new Date(v.date);
      const m = d.toLocaleString('default', { month: 'short' });
      const amt = v.totalAmt || 0;
      const cls = classifyVoucher(v);

      if (v.type === 'PURCHASE') {
        if (cls.primaryMode === 'CASH') { cashTotal += amt; cashCount++; }
        else if (cls.primaryMode === 'UPI') { bankTotal += amt; bankCount++; }
        else { creditTotal += amt; creditCount++; }
      }

      if (selectedMode !== 'ALL' && cls.primaryMode !== selectedMode) {
        continue;
      }

      if (v.type === 'PURCHASE') filteredGross += amt;
      else filteredReturns += amt;

      if (monthlyMap.has(m)) {
        const item = monthlyMap.get(m);
        if (v.type === 'PURCHASE') {
          item.purchase += amt;
          item.gross += amt;
          item.cash += cls.cash;
          item.bank += cls.bank;
          item.upi += cls.bank;
          item.credit += cls.credit;
        } else {
          item.return += amt;
          item.returns += amt;
        }
        item.net = Math.max(0, item.gross - item.returns);
      }
      
      const party = resolveParty(v, accountMap);
      const key = party.accountCode || v.accountCode2 || v.accountCode;
      if (key) {
        let vol = supplierVols.get(key) || { name: party.name || `Supplier ${key}`, gross: 0, returns: 0, count: 0 };
        if (party.name) vol.name = party.name;
        if (v.type === 'PURCHASE') {
          vol.gross += amt;
          vol.count++;
        } else {
          vol.returns += amt;
        }
        supplierVols.set(key, vol);
      }
    }

    if (selectedMode !== 'ALL') {
      grossPurchase = filteredGross;
      purchaseReturns = filteredReturns;
      netPurchase = grossPurchase - purchaseReturns;
    }

    const monthlyTrend = Array.from(monthlyMap.values());

    const totalProcuredForBif = (cashTotal + bankTotal + creditTotal) || 1;
    const bifurcation = {
      cash: {
        amount: Math.round(cashTotal),
        count: cashCount,
        percentage: Number(((cashTotal / totalProcuredForBif) * 100).toFixed(1))
      },
      upi: {
        amount: Math.round(bankTotal),
        count: bankCount,
        percentage: Number(((bankTotal / totalProcuredForBif) * 100).toFixed(1))
      },
      bank: {
        amount: Math.round(bankTotal),
        count: bankCount,
        percentage: Number(((bankTotal / totalProcuredForBif) * 100).toFixed(1))
      },
      credit: {
        amount: Math.round(creditTotal),
        count: creditCount,
        percentage: Number(((creditTotal / totalProcuredForBif) * 100).toFixed(1))
      }
    };

    const topSuppliers = Array.from(supplierVols.entries()).map(([code, vols]) => {
      const acc = accountMap.get(code);
      return { 
        accountCode: code, 
        partyCode: code,
        name: vols.name, 
        address: acc?.address || '',
        netPurchase: vols.gross - vols.returns, 
        gross: vols.gross, 
        returns: vols.returns,
        count: vols.count,
        sales: vols.gross - vols.returns
      };
    }).filter(s => !s.name.toLowerCase().includes('sgst') && !s.name.toLowerCase().includes('cgst') && !s.name.toLowerCase().includes('igst'))
      .sort((a, b) => b.netPurchase - a.netPurchase).slice(0, 50);

    // ── Option 1: Manufacturer / Brand & Category Sourcing Aggregation ──
    const allPurchaseItemsAgg = await prisma.voucherItem.groupBy({
      by: ['itemCode'],
      _sum: { amount: true, qty: true },
      where: { voucher: { type: 'PURCHASE', ...filter } },
      orderBy: { _sum: { amount: 'desc' } }
    });

    const allItemCodes = allPurchaseItemsAgg.map(i => i.itemCode).filter(Boolean);
    const itemRecords = await prisma.item.findMany({
      where: { itemCode: { in: allItemCodes } },
      select: { itemCode: true, name: true, mfgData: true, parentGrp: true }
    });
    const itemMap = new Map(itemRecords.map(i => [i.itemCode, i]));

    const brandTotals = {};
    const categoryTotals = {};
    let totalProcurementItemVolume = 0;

    const allPurchasedProducts = allPurchaseItemsAgg.map(agg => {
      const itm = itemMap.get(agg.itemCode);
      const name = itm ? itm.name : `Item ${agg.itemCode}`;
      const brand = (itm?.mfgData || '').trim() || 'Other / Unassigned';
      const category = (itm?.parentGrp || '').trim() || 'General / Uncategorized';
      const amount = agg._sum.amount || 0;
      const qty = agg._sum.qty || 0;

      totalProcurementItemVolume += amount;

      if (!brandTotals[brand]) {
        brandTotals[brand] = { name: brand, amount: 0, qty: 0, itemCount: 0 };
      }
      brandTotals[brand].amount += amount;
      brandTotals[brand].qty += qty;
      brandTotals[brand].itemCount += 1;

      if (!categoryTotals[category]) {
        categoryTotals[category] = { name: category, amount: 0, qty: 0, itemCount: 0 };
      }
      categoryTotals[category].amount += amount;
      categoryTotals[category].qty += qty;
      categoryTotals[category].itemCount += 1;

      return {
        itemCode: agg.itemCode,
        name,
        brand,
        category,
        totalAmount: amount,
        totalQty: qty,
        amount,
        qty
      };
    });

    const topBrands = Object.values(brandTotals)
      .sort((a, b) => b.amount - a.amount)
      .map(b => ({
        name: b.name,
        amount: Math.round(b.amount),
        qty: Math.round(b.qty),
        itemCount: b.itemCount,
        percentage: totalProcurementItemVolume > 0 ? Number(((b.amount / totalProcurementItemVolume) * 100).toFixed(1)) : 0
      }));

    const topCategories = Object.values(categoryTotals)
      .sort((a, b) => b.amount - a.amount)
      .map(c => ({
        name: c.name,
        amount: Math.round(c.amount),
        qty: Math.round(c.qty),
        itemCount: c.itemCount,
        percentage: totalProcurementItemVolume > 0 ? Number(((c.amount / totalProcurementItemVolume) * 100).toFixed(1)) : 0
      }));

    const topItems = allPurchasedProducts.slice(0, 50);

    const totalInvoices = selectedMode === 'ALL'
      ? await prisma.voucher.count({ where: { type: 'PURCHASE', ...filter } })
      : purchaseVouchers.filter(v => v.type === 'PURCHASE' && classifyVoucher(v).primaryMode === selectedMode).length;

    const filteredVouchersForList = purchaseVouchers
      .filter(v => v.type === 'PURCHASE')
      .filter(v => selectedMode === 'ALL' || classifyVoucher(v).primaryMode === selectedMode)
      .slice(0, 50);

    const recentWithParty = filteredVouchersForList.map(v => {
      const party = resolveParty(v, accountMap);
      const cls = classifyVoucher(v);
      const invDate = v.date ? new Date(v.date) : new Date();
      const calcDueDate = new Date(invDate.getTime() + 30 * 24 * 60 * 60 * 1000);
      return { 
        ...v, 
        amount: v.totalAmt || 0,
        dueDate: calcDueDate,
        partyName: party.name || v.partyName, 
        mobileNo: party.mobileNo || v.mobileNo, 
        address: party.address || v.address,
        primaryMode: cls.primaryMode,
        modeDisplay: cls.modeDisplay,
        cashAmt: cls.cash,
        upiAmt: cls.bank,
        bankAmt: cls.bank,
        creditAmt: cls.credit
      };
    });

    const itemsRegister = allPurchasedProducts.map(p => ({
      ...p,
      avgRate: p.totalQty > 0 ? Math.round((p.totalAmount / p.totalQty) * 100) / 100 : 0,
      percentage: totalProcurementItemVolume > 0 ? Number(((p.totalAmount / totalProcurementItemVolume) * 100).toFixed(1)) : 0
    }));

    const suppliersRegister = Array.from(supplierVols.entries()).map(([code, vols]) => {
      const acc = accountMap.get(code);
      const net = vols.gross - vols.returns;
      return {
        accountCode: code,
        name: vols.name,
        address: acc?.address || '',
        mobileNo: acc?.mobileNo || '',
        invoicesCount: vols.count,
        gross: vols.gross,
        returns: vols.returns,
        netPurchase: net,
        percentage: netPurchase > 0 ? Number(((net / netPurchase) * 100).toFixed(1)) : 0
      };
    }).filter(s => !s.name.toLowerCase().includes('sgst') && !s.name.toLowerCase().includes('cgst') && !s.name.toLowerCase().includes('igst'))
      .sort((a, b) => b.netPurchase - a.netPurchase);

    return { 
      kpis: { 
        grossPurchase: Math.round(grossPurchase * 100) / 100, 
        purchaseReturns: Math.round(purchaseReturns * 100) / 100, 
        netPurchase: Math.round(netPurchase * 100) / 100, 
        totalInvoices,
        grossSales: Math.round(grossPurchase * 100) / 100, // alias for consistency
        salesReturns: Math.round(purchaseReturns * 100) / 100, // alias
        netSales: Math.round(netPurchase * 100) / 100 // alias
      }, 
      bifurcation,
      monthlyTrend, 
      topSuppliers, 
      topCustomers: topSuppliers, // alias for matching UI
      topItems, 
      topBrands,
      topCategories,
      itemsRegister,
      suppliersRegister,
      categoriesRegister: topCategories,
      brandsRegister: topBrands,
      recentInvoices: recentWithParty,
      recentTransactions: recentWithParty // alias
    };
  }
}

module.exports = new PurchaseDashboardService();

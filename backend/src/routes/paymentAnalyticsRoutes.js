const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { resolveCompanyAndFy } = require('../utils/companyHelper');

function applyIstDateFilter(baseWhere, startDate, endDate) {
  if (startDate || endDate) {
    baseWhere.date = {};
    if (startDate && typeof startDate === 'string' && startDate.trim()) {
      const s = startDate.trim().slice(0, 10);
      baseWhere.date.gte = new Date(`${s}T00:00:00+05:30`);
    }
    if (endDate && typeof endDate === 'string' && endDate.trim()) {
      const e = endDate.trim().slice(0, 10);
      baseWhere.date.lte = new Date(`${e}T23:59:59.999+05:30`);
    }
  }
}

// GET /api/dashboards/payment-analytics/overview
router.get('/overview', async (req, res) => {
  try {
    const { companyId, financialYearId, voucherWhere, accountWhere } = await resolveCompanyAndFy(prisma, {
      ...req.query,
      companyId: req.query.companyId || req.headers['x-company-id']
    });
    const { startDate, endDate } = req.query;

    const baseWhere = { ...voucherWhere };
    applyIstDateFilter(baseWhere, startDate, endDate);

    // 1. Fetch Receipts (Customer Inflow)
    const receipts = await prisma.voucher.findMany({
      where: { ...baseWhere, type: 'RECEIPT' },
      select: { totalAmt: true, accountCode: true, date: true }
    });

    // 2. Fetch Payments (Supplier / Expense Outflow)
    const payments = await prisma.voucher.findMany({
      where: { ...baseWhere, type: 'PAYMENT' },
      select: { totalAmt: true, accountCode: true, date: true }
    });

    // 3. Fetch POS Settlements on Sales (Direct Counter Inflow)
    const posSales = await prisma.posSettlement.findMany({
      where: {
        voucher: baseWhere
      },
      select: { cashAmt: true, chequeAmt: true, ccAmt1: true, ccAmt2: true, ccAmt3: true }
    });

    // 4. Fetch Bank / Cash Account classifications
    const accounts = await prisma.account.findMany({
      where: accountWhere,
      select: { masterCode: true, name: true, parentGrp: true }
    });
    const accountMap = new Map();
    accounts.forEach(a => accountMap.set(a.masterCode, a));

    let cashReceipts = 0;
    let bankReceipts = 0;
    let otherReceipts = 0;

    receipts.forEach(r => {
      const acc = accountMap.get(r.accountCode);
      const grp = (acc?.parentGrp || '').toLowerCase();
      const name = (acc?.name || '').toLowerCase();

      if (grp.includes('cash') || name.includes('cash')) {
        cashReceipts += (r.totalAmt || 0);
      } else if (grp.includes('bank') || name.includes('bank') || name.includes('upi') || name.includes('gpay') || name.includes('phonepe') || name.includes('qr')) {
        bankReceipts += (r.totalAmt || 0);
      } else {
        cashReceipts += (r.totalAmt || 0);
      }
    });

    let posCash = 0;
    let posDigital = 0;
    let posCheque = 0;

    posSales.forEach(p => {
      posCash += (p.cashAmt || 0);
      posCheque += (p.chequeAmt || 0);
      posDigital += ((p.ccAmt1 || 0) + (p.ccAmt2 || 0) + (p.ccAmt3 || 0));
    });

    const totalInflow = cashReceipts + bankReceipts + otherReceipts + posCash + posDigital + posCheque;
    const totalCashInflow = cashReceipts + posCash;
    const totalDigitalInflow = bankReceipts + posDigital + posCheque;

    let totalOutflow = 0;
    let cashOutflow = 0;
    let bankOutflow = 0;

    payments.forEach(p => {
      const amt = p.totalAmt || 0;
      totalOutflow += amt;
      const acc = accountMap.get(p.accountCode);
      const grp = (acc?.parentGrp || '').toLowerCase();
      const name = (acc?.name || '').toLowerCase();
      if (grp.includes('cash') || name.includes('cash')) {
        cashOutflow += amt;
      } else {
        bankOutflow += amt;
      }
    });

    const netCashFlow = totalInflow - totalOutflow;
    const digitalAdoptionPct = totalInflow > 0 ? Math.round((totalDigitalInflow / totalInflow) * 100) : 0;
    const totalTransactions = receipts.length + payments.length + posSales.length;
    const avgCollectionSize = (receipts.length + posSales.length) > 0 
      ? Math.round(totalInflow / (receipts.length + posSales.length)) 
      : 0;

    res.json({
      totalInflow: Math.round(totalInflow),
      totalOutflow: Math.round(totalOutflow),
      netCashFlow: Math.round(netCashFlow),
      totalCashInflow: Math.round(totalCashInflow),
      totalDigitalInflow: Math.round(totalDigitalInflow),
      cashOutflow: Math.round(cashOutflow),
      bankOutflow: Math.round(bankOutflow),
      digitalAdoptionPct,
      totalTransactions,
      receiptCount: receipts.length,
      paymentCount: payments.length,
      posCount: posSales.length,
      avgCollectionSize
    });
  } catch (error) {
    console.error('Error in payment analytics overview:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dashboards/payment-analytics/modes
router.get('/modes', async (req, res) => {
  try {
    const { companyId, financialYearId, voucherWhere, accountWhere } = await resolveCompanyAndFy(prisma, {
      ...req.query,
      companyId: req.query.companyId || req.headers['x-company-id']
    });
    const { startDate, endDate } = req.query;

    const baseWhere = { ...voucherWhere };
    applyIstDateFilter(baseWhere, startDate, endDate);

    const [receipts, posSettlements, accounts] = await Promise.all([
      prisma.voucher.findMany({
        where: { ...baseWhere, type: 'RECEIPT' },
        select: { totalAmt: true, accountCode: true }
      }),
      prisma.posSettlement.findMany({
        where: { voucher: baseWhere },
        select: { cashAmt: true, chequeAmt: true, ccAmt1: true, ccAmt2: true, ccAmt3: true }
      }),
      prisma.account.findMany({
        where: accountWhere,
        select: { masterCode: true, name: true, parentGrp: true }
      })
    ]);

    const accountMap = new Map();
    accounts.forEach(a => accountMap.set(a.masterCode, a));

    let cashTotal = 0;
    let cashTxCount = 0;
    let bankTransferTotal = 0;
    let bankTxCount = 0;
    let upiCardTotal = 0;
    let upiCardTxCount = 0;
    let chequeTotal = 0;
    let chequeTxCount = 0;

    receipts.forEach(r => {
      const amt = r.totalAmt || 0;
      const acc = accountMap.get(r.accountCode);
      const grp = (acc?.parentGrp || '').toLowerCase();
      const name = (acc?.name || '').toLowerCase();

      if (grp.includes('cash') || name.includes('cash')) {
        cashTotal += amt;
        cashTxCount++;
      } else if (name.includes('upi') || name.includes('gpay') || name.includes('phonepe') || name.includes('qr') || name.includes('card')) {
        upiCardTotal += amt;
        upiCardTxCount++;
      } else if (name.includes('cheque') || name.includes('chq')) {
        chequeTotal += amt;
        chequeTxCount++;
      } else {
        bankTransferTotal += amt;
        bankTxCount++;
      }
    });

    posSettlements.forEach(p => {
      if (p.cashAmt > 0) {
        cashTotal += p.cashAmt;
        cashTxCount++;
      }
      if (p.chequeAmt > 0) {
        chequeTotal += p.chequeAmt;
        chequeTxCount++;
      }
      const cardUpi = (p.ccAmt1 || 0) + (p.ccAmt2 || 0) + (p.ccAmt3 || 0);
      if (cardUpi > 0) {
        upiCardTotal += cardUpi;
        upiCardTxCount++;
      }
    });

    const grandTotal = cashTotal + bankTransferTotal + upiCardTotal + chequeTotal;

    const modes = [
      {
        mode: 'Cash In-Hand',
        amount: Math.round(cashTotal),
        txCount: cashTxCount,
        percentage: grandTotal > 0 ? Number(((cashTotal / grandTotal) * 100).toFixed(1)) : 0,
        color: '#10b981',
        icon: 'Banknote'
      },
      {
        mode: 'Bank Transfer (NEFT/RTGS)',
        amount: Math.round(bankTransferTotal),
        txCount: bankTxCount,
        percentage: grandTotal > 0 ? Number(((bankTransferTotal / grandTotal) * 100).toFixed(1)) : 0,
        color: '#3b82f6',
        icon: 'Landmark'
      },
      {
        mode: 'UPI / QR & POS Cards',
        amount: Math.round(upiCardTotal),
        txCount: upiCardTxCount,
        percentage: grandTotal > 0 ? Number(((upiCardTotal / grandTotal) * 100).toFixed(1)) : 0,
        color: '#8b5cf6',
        icon: 'Smartphone'
      },
      {
        mode: 'Cheques & DD',
        amount: Math.round(chequeTotal),
        txCount: chequeTxCount,
        percentage: grandTotal > 0 ? Number(((chequeTotal / grandTotal) * 100).toFixed(1)) : 0,
        color: '#f59e0b',
        icon: 'FileText'
      }
    ];

    res.json({ grandTotal: Math.round(grandTotal), modes });
  } catch (error) {
    console.error('Error in payment modes breakdown:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dashboards/payment-analytics/trends
router.get('/trends', async (req, res) => {
  try {
    const { companyId, financialYearId, voucherWhere } = await resolveCompanyAndFy(prisma, {
      ...req.query,
      companyId: req.query.companyId || req.headers['x-company-id']
    });
    const { startDate, endDate } = req.query;

    const baseWhere = {
      ...voucherWhere,
      type: { in: ['RECEIPT', 'PAYMENT'] }
    };
    applyIstDateFilter(baseWhere, startDate, endDate);

    const vouchers = await prisma.voucher.findMany({
      where: baseWhere,
      select: {
        type: true,
        date: true,
        totalAmt: true
      },
      orderBy: { date: 'asc' }
    });

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthlyMap = new Map();

    vouchers.forEach(v => {
      if (!v.date) return;
      const d = new Date(v.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;

      if (!monthlyMap.has(key)) {
        monthlyMap.set(key, { key, label, inflow: 0, outflow: 0, net: 0 });
      }
      const entry = monthlyMap.get(key);
      const amt = Number(v.totalAmt) || 0;

      if (v.type === 'RECEIPT') {
        entry.inflow += amt;
      } else if (v.type === 'PAYMENT') {
        entry.outflow += amt;
      }
      entry.net = entry.inflow - entry.outflow;
    });

    const monthlyTrends = Array.from(monthlyMap.values()).map(m => ({
      ...m,
      inflow: Math.round(m.inflow),
      outflow: Math.round(m.outflow),
      net: Math.round(m.net)
    }));

    res.json(monthlyTrends);
  } catch (error) {
    console.error('Error in payment trends:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dashboards/payment-analytics/parties
router.get('/parties', async (req, res) => {
  try {
    const { companyId, financialYearId, voucherWhere, accountWhere } = await resolveCompanyAndFy(prisma, {
      ...req.query,
      companyId: req.query.companyId || req.headers['x-company-id']
    });
    const { startDate, endDate } = req.query;

    const baseWhere = { ...voucherWhere };
    applyIstDateFilter(baseWhere, startDate, endDate);

    const [receipts, payments, accounts] = await Promise.all([
      prisma.voucher.findMany({
        where: { ...baseWhere, type: 'RECEIPT' },
        select: { partyName: true, accountCode2: true, totalAmt: true, date: true }
      }),
      prisma.voucher.findMany({
        where: { ...baseWhere, type: 'PAYMENT' },
        select: { partyName: true, accountCode2: true, totalAmt: true, date: true }
      }),
      prisma.account.findMany({
        where: accountWhere,
        select: { masterCode: true, name: true, mobileNo: true, parentGrp: true }
      })
    ]);

    const accountMap = new Map();
    accounts.forEach(a => accountMap.set(a.masterCode, a));

    // Customer Inflow Map
    const customerMap = new Map();
    receipts.forEach(r => {
      const code = r.accountCode2 || r.partyName || 'Unknown';
      const acc = accountMap.get(r.accountCode2);
      const name = acc?.name || r.partyName || 'Customer';

      if (!customerMap.has(code)) {
        customerMap.set(code, {
          partyCode: code,
          partyName: name,
          mobileNo: acc?.mobileNo || '',
          group: acc?.parentGrp || 'Debtors',
          totalPaid: 0,
          txCount: 0,
          lastPaymentDate: r.date
        });
      }
      const entry = customerMap.get(code);
      entry.totalPaid += (r.totalAmt || 0);
      entry.txCount++;
      if (new Date(r.date) > new Date(entry.lastPaymentDate)) {
        entry.lastPaymentDate = r.date;
      }
    });

    const topCustomers = Array.from(customerMap.values())
      .map(c => ({
        ...c,
        totalPaid: Math.round(c.totalPaid),
        avgPayment: Math.round(c.totalPaid / c.txCount)
      }))
      .sort((a, b) => b.totalPaid - a.totalPaid)
      .slice(0, 25);

    // Supplier Outflow Map
    const supplierMap = new Map();
    payments.forEach(p => {
      const code = p.accountCode2 || p.partyName || 'Unknown';
      const acc = accountMap.get(p.accountCode2);
      const name = acc?.name || p.partyName || 'Vendor';

      if (!supplierMap.has(code)) {
        supplierMap.set(code, {
          partyCode: code,
          partyName: name,
          mobileNo: acc?.mobileNo || '',
          group: acc?.parentGrp || 'Creditors',
          totalDisbursed: 0,
          txCount: 0,
          lastPaymentDate: p.date
        });
      }
      const entry = supplierMap.get(code);
      entry.totalDisbursed += (p.totalAmt || 0);
      entry.txCount++;
      if (new Date(p.date) > new Date(entry.lastPaymentDate)) {
        entry.lastPaymentDate = p.date;
      }
    });

    const topSuppliers = Array.from(supplierMap.values())
      .map(s => ({
        ...s,
        totalDisbursed: Math.round(s.totalDisbursed),
        avgPayout: Math.round(s.totalDisbursed / s.txCount)
      }))
      .sort((a, b) => b.totalDisbursed - a.totalDisbursed)
      .slice(0, 25);

    res.json({ topCustomers, topSuppliers });
  } catch (error) {
    console.error('Error in party payment analytics:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dashboards/payment-analytics/transactions
router.get('/transactions', async (req, res) => {
  try {
    const { companyId, financialYearId, voucherWhere, accountWhere } = await resolveCompanyAndFy(prisma, {
      ...req.query,
      companyId: req.query.companyId || req.headers['x-company-id']
    });
    const { type, search, startDate, endDate, page = 1, limit = 50 } = req.query;

    const baseWhere = { ...voucherWhere };

    if (type && type !== 'ALL') {
      baseWhere.type = type;
    } else {
      baseWhere.type = { in: ['RECEIPT', 'PAYMENT', 'JOURNAL', 'CONTRA'] };
    }

    applyIstDateFilter(baseWhere, startDate, endDate);

    if (search) {
      baseWhere.OR = [
        { partyName: { contains: search } },
        { vchNo: { contains: search } },
        { mobileNo: { contains: search } }
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [items, total, accounts] = await Promise.all([
      prisma.voucher.findMany({
        where: baseWhere,
        orderBy: { date: 'desc' },
        skip,
        take: Number(limit)
      }),
      prisma.voucher.count({ where: baseWhere }),
      prisma.account.findMany({
        where: accountWhere,
        select: { masterCode: true, name: true, parentGrp: true }
      })
    ]);

    const accountMap = new Map();
    accounts.forEach(a => accountMap.set(a.masterCode, a));

    const enrichedItems = items.map(item => {
      const primaryAcc = accountMap.get(item.accountCode);
      const secondaryAcc = accountMap.get(item.accountCode2);
      return {
        id: item.id,
        vchCode: item.vchCode,
        vchNo: item.vchNo || '—',
        type: item.type,
        date: item.date,
        partyName: secondaryAcc?.name || item.partyName || 'General',
        accountName: primaryAcc?.name || (item.type === 'RECEIPT' ? 'Cash/Bank' : 'General'),
        amount: Math.round(item.totalAmt),
        mode: (primaryAcc?.name || '').toLowerCase().includes('cash') ? 'CASH' : 'BANK/DIGITAL'
      };
    });

    res.json({
      items: enrichedItems,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / Number(limit))
    });
  } catch (error) {
    console.error('Error in payment transactions:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

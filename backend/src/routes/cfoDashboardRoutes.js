/**
 * AI CFO — Cash Flow & Payable/Receivable Decision Engine
 * Backend Routes: /api/cfo/*
 * 
 * Powered by BusySync's calculateOutstandingBalances engine
 * for 100% accurate party ledgers, aging, and cash/bank balance.
 */

const express = require('express');
const router = express.Router();
const yieldEventLoop = () => new Promise(resolve => setImmediate(resolve));
const { getSharedPrisma } = require('../utils/prismaClient');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const { getCurrentIndianFy, getPreviousIndianFy } = require('../utils/fyHelper');
const { calculateOutstandingBalances, isCashOrBank } = require('../utils/outstandingHelper');
const { getOrCompute } = require('../utils/dashboardCache');
const fs = require('fs');
const path = require('path');

const prisma = getSharedPrisma();

// ─── CONFIG / PERSISTENCE ─────────────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, '../../../Data');
const RULES_FILE   = path.join(DATA_DIR, 'cfo_rules.json');
const ACTIONS_FILE = path.join(DATA_DIR, 'cfo_actions.json');
const REWARDS_FILE = path.join(DATA_DIR, 'cfo_rewards.json');

const cfoFileCache = new Map();
function loadJson(fp, fallback) {
  const cached = cfoFileCache.get(fp);
  if (cached && (Date.now() - cached.time < 30000)) return cached.data;
  try {
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      cfoFileCache.set(fp, { time: Date.now(), data: parsed });
      return parsed;
    }
  } catch {}
  return fallback;
}
function saveJson(fp, data) {
  cfoFileCache.set(fp, { time: Date.now(), data });
  try { fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, JSON.stringify(data, null, 2), 'utf8'); }
  catch (e) { console.error('[CFO] saveJson error:', e.message); }
}

function getRules()   { return loadJson(RULES_FILE, []); }
function getActions() { return loadJson(ACTIONS_FILE, []); }
function getRewards() {
  return loadJson(REWARDS_FILE, {
    points: 0, level: 1, totalSavings: 0, actionsCompleted: 0,
    discountsCaptured: 0, discountsSaved: 0, overdueCollected: 0,
    currentStreak: 0, lastActionDate: null, history: []
  });
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const fmt = n => (n && !isNaN(n)) ? Math.round(n * 100) / 100 : 0;
const daysDiff = (d1, d2) => Math.round((new Date(d2) - new Date(d1)) / 86400000);
const todayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

function getLevel(pts) {
  const thr = [0, 200, 800, 2000, 5000, 10000];
  const names = ['Trainee CFO','Junior CFO','CFO','Senior CFO','Master CFO','Legend CFO'];
  const badges = ['🎓','📊','💼','⭐','🏆','👑'];
  let lv = 0;
  for (let i = thr.length - 1; i >= 0; i--) { if (pts >= thr[i]) { lv = i; break; } }
  const next = lv < names.length - 1 ? names[lv + 1] : null;
  const needed = next ? thr[lv + 1] - pts : 0;
  return { level: lv + 1, name: names[lv], badge: badges[lv], next, needed, thresholds: thr };
}

async function getLiveCashBalance(companyId, allowedFyIds) {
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
      prisma.voucher.findMany({ where: { ...vWhere, type: 'RECEIPT' }, select: { totalAmt: true } }),
      prisma.voucher.findMany({ where: { ...vWhere, type: 'PAYMENT' }, select: { totalAmt: true } })
    ]);

    const rSum = receipts.reduce((s, r) => s + (r.totalAmt || 0), 0);
    const pSum = payments.reduce((s, p) => s + (p.totalAmt || 0), 0);
    return fmt(openBal + rSum - pSum);
  } catch (err) {
    console.error('[CFO] getLiveCashBalance error:', err.message);
    return 0;
  }
}

function applyDiscountRules(rules, partyName, invoiceDate, amt) {
  if (!rules || !rules.length || !amt) return null;
  const today = new Date();
  const daysSince = invoiceDate ? daysDiff(new Date(invoiceDate), today) : 0;
  for (const rule of rules) {
    if (!rule.active) continue;
    if (rule.ruleType !== 'EARLY_PAYMENT_DISCOUNT' && rule.ruleType !== 'CASH_DISCOUNT') continue;

    // Support one or more suppliers, legacy single supplier, or empty for all
    const ruleSuppliers = Array.isArray(rule.suppliers) && rule.suppliers.length > 0
      ? rule.suppliers
      : (rule.supplier && rule.supplier.trim() ? [rule.supplier.trim()] : []);

    if (ruleSuppliers.length > 0) {
      const pNorm = (partyName || '').trim().toLowerCase();
      const matched = ruleSuppliers.some(s => (s || '').trim().toLowerCase() === pNorm);
      if (!matched) continue;
    }

    if (rule.minAmount && amt < rule.minAmount) continue;
    if (rule.maxAmount && amt > rule.maxAmount) continue;
    if (rule.slabs && rule.slabs.length > 0) {
      for (const slab of rule.slabs) {
        const from = slab.daysFrom ?? 0;
        const to   = slab.daysTo   ?? 9999;
        if (daysSince >= from && daysSince <= to && slab.discountPct > 0) {
          const discAmt = fmt((amt * slab.discountPct) / 100);
          const expDays = Math.max(0, to - daysSince);
          const payDate = new Date(today);
          payDate.setDate(payDate.getDate() + expDays);
          return {
            discountPct: slab.discountPct,
            discountAmount: discAmt,
            netAmount: fmt(amt - discAmt),
            ruleName: rule.ruleName || (ruleSuppliers.length ? ruleSuppliers.join(', ') : 'All Suppliers'),
            expiresInDays: expDays,
            paymentDate: payDate.toISOString()
          };
        }
      }
    }
    if (rule.discountPct) {
      const from = rule.daysFrom ?? 0;
      const to   = rule.daysTo   ?? 9999;
      if (daysSince >= from && daysSince <= to) {
        const discAmt = fmt((amt * rule.discountPct) / 100);
        const expDays = Math.max(0, to - daysSince);
        const payDate = new Date(today);
        payDate.setDate(payDate.getDate() + expDays);
        return {
          discountPct: rule.discountPct,
          discountAmount: discAmt,
          netAmount: fmt(amt - discAmt),
          ruleName: rule.ruleName || (ruleSuppliers.length ? ruleSuppliers.join(', ') : 'All Suppliers'),
          expiresInDays: expDays,
          paymentDate: payDate.toISOString()
        };
      }
    }
  }
  return null;
}

function computeScore({ discount, daysUntilDue, isOverdue, amt }) {
  let s = 0;
  if (discount) {
    s += Math.min(40, discount.discountPct * 4);
    if (discount.expiresInDays <= 1) s += 25;
    else if (discount.expiresInDays <= 3) s += 18;
    else if (discount.expiresInDays <= 7) s += 10;
  }
  if (isOverdue) s += 30;
  else if (daysUntilDue <= 1) s += 20;
  else if (daysUntilDue <= 3) s += 14;
  else if (daysUntilDue <= 7) s += 8;
  if (amt > 500000) s += 5;
  return Math.min(100, Math.round(s));
}

function priorityClass(score) {
  if (score >= 75) return { label: 'PAY NOW',  emoji: '🔴', color: '#ef4444' };
  if (score >= 50) return { label: 'PAY SOON', emoji: '🟠', color: '#f97316' };
  if (score >= 25) return { label: 'PLAN',     emoji: '🟡', color: '#f59e0b' };
  return               { label: 'HOLD',     emoji: '🟢', color: '#10b981' };
}

function receivableRisk({ daysOutstanding, amt }) {
  if (daysOutstanding > 90 || amt > 500000) return { label: 'COLLECT IMMEDIATELY', emoji: '🔴', color: '#ef4444' };
  if (daysOutstanding > 30 || amt > 200000) return { label: 'FOLLOW UP',           emoji: '🟠', color: '#f97316' };
  if (daysOutstanding > 10)                 return { label: 'EXPECTED',             emoji: '🟡', color: '#f59e0b' };
  return                                           { label: 'LOW PRIORITY',         emoji: '🟢', color: '#10b981' };
}

function buildRec({ partyName, amt, discount, daysUntilDue, isOverdue }) {
  const name = partyName || 'Supplier';
  const aStr = Math.round(amt).toLocaleString('en-IN');
  if (discount?.discountAmount > 0) {
    const net = Math.round(discount.netAmount).toLocaleString('en-IN');
    const sav = Math.round(discount.discountAmount).toLocaleString('en-IN');
    const exp = discount.expiresInDays;
    const payDateStr = discount.paymentDate
      ? new Date(discount.paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : `${exp} days`;
    return {
      what: `Pay ${name} ₹${net} (${discount.discountPct}% discount)`,
      why: `${discount.discountPct}% early-payment discount saves ₹${sav}. Pay by ${payDateStr} (${exp}d left).`,
      when: exp <= 2 ? `TODAY or by ${payDateStr}!` : `By ${payDateStr} (${exp} days left)`,
      amount: `₹${net} (saving ₹${sav})`,
      benefit: `₹${sav} saving`,
      risk: `Payment after ${payDateStr} loses ₹${sav} discount.`
    };
  }
  if (isOverdue) return { what: `Pay ${name} ₹${aStr} — OVERDUE`, why: 'Invoice is past credit term. Supplier relationship at risk.', when: 'IMMEDIATELY', amount: `₹${aStr}`, benefit: 'Maintain supplier credit', risk: 'Supply disruption, penalties, damaged credit.' };
  return { what: `Plan payment to ${name} ₹${aStr}`, why: `Due in ${daysUntilDue} days.`, when: daysUntilDue <= 3 ? 'Within 3 days' : `In ~${daysUntilDue} days`, amount: `₹${aStr}`, benefit: 'Good payment record', risk: daysUntilDue <= 0 ? 'Invoice becomes overdue' : 'None if paid on time' };
}

// ─── MIDDLEWARE ────────────────────────────────────────────────────────────────
router.use(async (req, res, next) => {
  try { req.resolved = await resolveCompanyAndFy(prisma, req.query, req); }
  catch  { req.resolved = { companyId: null, financialYearId: null, companyFyIds: [] }; }
  next();
});

// ─── ROUTES ───────────────────────────────────────────────────────────────────
const cfoController = require('../controllers/cfoDashboardController');

// GET /api/cfo/dashboard
router.get('/dashboard', cfoController.getOverview);
// Further refactoring can be applied to other endpoints.

// GET /api/cfo/payables
router.get('/payables', async (req, res) => {
  try {
    const { companyId, financialYearId, companyFyIds } = req.resolved || {};
    const allowedFyIds = financialYearId && financialYearId !== 'all' ? [financialYearId] : companyFyIds;
    const cacheKey = `${companyId || 'all'}::${(allowedFyIds || []).join(',')}`;

    const result = await getOrCompute('cfoPayables', cacheKey, async () => {
      const allPartiesMap = await calculateOutstandingBalances(prisma, companyId, allowedFyIds);
      const rules = getRules();
      const today = todayStart();

      const payables = [];
      Object.values(allPartiesMap).forEach(p => {
        if (p.balance < -0.01) {
          const amt = Math.abs(p.balance);
          const lastVch = (p.vchs && p.vchs.length > 0) ? p.vchs[p.vchs.length - 1] : null;
          const invDate = lastVch ? lastVch.date : null;
          const daysSince = invDate ? daysDiff(new Date(invDate), today) : (p.overdueDays || 0);
          const daysUntilDue = Math.max(0, 30 - daysSince);
          const isOverdue = daysSince > 30;
          const due = new Date(invDate || today);
          due.setDate(due.getDate() + 30);

          const discount = applyDiscountRules(rules, p.name, invDate, amt);
          const score = computeScore({ discount, daysUntilDue, isOverdue, amt });
          const priority = priorityClass(score);

          payables.push({
            id: p.accountCode || p.name,
            voucher: lastVch?.vchNo || '—',
            party: p.name,
            mobileNo: p.mobileNo,
            invoiceDate: invDate,
            dueDate: due.toISOString(),
            invoiceAmount: fmt(amt),
            outstanding: fmt(amt),
            daysSinceInvoice: daysSince,
            daysUntilDue,
            isOverdue,
            discount,
            score,
            priority,
            recommendation: buildRec({ partyName: p.name, amt, discount, daysUntilDue, isOverdue })
          });
        }
      });

      payables.sort((a, b) => b.score - a.score);

      return {
        payables,
        summary: {
          total: payables.length,
          totalOutstanding: fmt(payables.reduce((s, r) => s + r.outstanding, 0)),
          payNow: payables.filter(r => r.score >= 75).length,
          discountAvailable: payables.filter(r => r.discount).length,
          totalDiscountSaving: fmt(payables.reduce((s, r) => s + (r.discount?.discountAmount || 0), 0))
        }
      };
    }, 90000);

    res.json(result);
  } catch (err) {
    console.error('[CFO] /payables error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cfo/receivables
router.get('/receivables', async (req, res) => {
  try {
    const { companyId, financialYearId, companyFyIds } = req.resolved || {};
    const allowedFyIds = financialYearId && financialYearId !== 'all' ? [financialYearId] : companyFyIds;
    const cacheKey = `${companyId || 'all'}::${(allowedFyIds || []).join(',')}`;

    const result = await getOrCompute('cfoReceivables', cacheKey, async () => {
      const allPartiesMap = await calculateOutstandingBalances(prisma, companyId, allowedFyIds);
      const today = todayStart();

      const receivables = [];
      Object.values(allPartiesMap).forEach(p => {
        if (p.balance > 0.01) {
          const amt = p.balance;
          const lastVch = (p.vchs && p.vchs.length > 0) ? p.vchs[p.vchs.length - 1] : null;
          const invDate = lastVch ? lastVch.date : null;
          const daysOutstanding = p.overdueDays || (invDate ? daysDiff(new Date(invDate), today) : 0);
          const daysOverdue = Math.max(0, daysOutstanding - 30);
          const isOverdue = daysOutstanding > 30;
          const due = new Date(invDate || today);
          due.setDate(due.getDate() + 30);
          const risk = receivableRisk({ daysOutstanding, amt });

          receivables.push({
            id: p.accountCode || p.name,
            voucher: lastVch?.vchNo || '—',
            party: p.name,
            mobileNo: p.mobileNo,
            invoiceDate: invDate,
            dueDate: due.toISOString(),
            invoiceAmount: fmt(amt),
            outstanding: fmt(amt),
            daysOutstanding,
            daysOverdue,
            isOverdue,
            risk,
            avgPaymentDays: daysOutstanding > 0 ? daysOutstanding : null
          });
        }
      });

      const riskOrder = { 'COLLECT IMMEDIATELY': 4, 'FOLLOW UP': 3, 'EXPECTED': 2, 'LOW PRIORITY': 1 };
      receivables.sort((a, b) => (riskOrder[b.risk.label] || 0) - (riskOrder[a.risk.label] || 0) || b.outstanding - a.outstanding);

      return {
        receivables,
        summary: {
          total: receivables.length,
          totalOutstanding: fmt(receivables.reduce((s, r) => s + r.outstanding, 0)),
          collectImmediately: receivables.filter(r => r.risk.label === 'COLLECT IMMEDIATELY').length,
          followUp: receivables.filter(r => r.risk.label === 'FOLLOW UP').length,
          totalOverdue: fmt(receivables.filter(r => r.isOverdue).reduce((s, r) => s + r.outstanding, 0))
        }
      };
    }, 90000);

    res.json(result);
  } catch (err) {
    console.error('[CFO] /receivables error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── BILL-BY-BILL PAYABLES & RECEIVABLES WITH AI CFO RULES ────────────────────

async function calculateBillPayables(prisma, { companyId, allowedFyIds, rules, search = '', filter = 'ALL', defaultDueDays = 30 }) {
  const dueDaysDefault = parseInt(defaultDueDays, 10) || 30;

  const vWhere = { type: 'PURCHASE' };
  if (allowedFyIds && allowedFyIds.length > 0) vWhere.financialYearId = { in: allowedFyIds };
  else if (companyId) vWhere.financialYear = { companyId };

  const payWhere = { type: { in: ['PAYMENT', 'PURCHASE_RETURN', 'DEBIT_NOTE', 'CREDIT_NOTE'] } };
  if (allowedFyIds && allowedFyIds.length > 0) payWhere.financialYearId = { in: allowedFyIds };
  else if (companyId) payWhere.financialYear = { companyId };

  const accWhere = companyId ? { companyId } : {};

  const [purchases, payments, accounts] = await Promise.all([
    prisma.voucher.findMany({
      where: vWhere,
      select: {
        id: true,
        vchNo: true,
        refBillNo: true,
        refBillDate: true,
        partyName: true,
        accountCode: true,
        accountCode2: true,
        date: true,
        totalAmt: true,
        settledAmt: true,
        mobileNo: true,
        address: true
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }]
    }),
    prisma.voucher.findMany({
      where: payWhere,
      select: {
        id: true,
        vchNo: true,
        refBillNo: true,
        partyName: true,
        accountCode: true,
        accountCode2: true,
        date: true,
        totalAmt: true,
        type: true
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }]
    }),
    prisma.account.findMany({
      where: accWhere,
      select: {
        masterCode: true,
        name: true,
        parentGrp: true,
        mobileNo: true,
        address: true,
        openingBal: true,
        creditDays: true,
        creditLimit: true
      }
    })
  ]);

  const accMap = new Map(accounts.map(a => [a.masterCode, a]));
  const accByName = new Map(accounts.map(a => [(a.name || '').trim().toLowerCase(), a]));
  const isPfaCompany = accounts.some(a => String(a.masterCode || '').startsWith('PFA_ACC_'));
  const pfaPartiesMap = isPfaCompany
    ? await calculateOutstandingBalances(prisma, companyId, allowedFyIds)
    : null;

  const isSupplier = (code) => {
    const a = accMap.get(code);
    if (!a) return false;
    const grp = (a.parentGrp || '').toLowerCase();
    const nm = (a.name || '').toLowerCase();
    return grp.includes('creditor') || grp.includes('supplier') || grp === '2307';
  };

  const getSupplierKey = (vch) => {
    if (vch.accountCode2 && vch.accountCode2 !== '1' && isSupplier(vch.accountCode2)) return vch.accountCode2;
    if (vch.accountCode && vch.accountCode !== '1' && isSupplier(vch.accountCode)) return vch.accountCode;
    const pName = (vch.partyName || '').trim().toLowerCase();
    if (pName && accByName.has(pName)) return accByName.get(pName).masterCode;
    return vch.accountCode2 || vch.accountCode || (vch.partyName || 'Unknown').trim();
  };

  // Group purchases by supplier
  const partyPurchases = {};
  let _purcCount = 0;
  for (const p of purchases) {
    if (++_purcCount % 1000 === 0) await yieldEventLoop();
    const key = getSupplierKey(p);
    if (!partyPurchases[key]) partyPurchases[key] = [];
    partyPurchases[key].push(p);
  }

  // Group payments by supplier: separate direct ref matches and FIFO settlement pool
  const partyPayments = {};
  let _paymCount = 0;
  for (const pay of payments) {
    if (++_paymCount % 1000 === 0) await yieldEventLoop();
    const key = getSupplierKey(pay);
    if (!partyPayments[key]) partyPayments[key] = { direct: {}, pool: 0 };
    const ref = (pay.refBillNo || '').trim();
    if (ref && ref !== 'Op. Bal.' && !ref.startsWith('Pymt/') && !ref.startsWith('Jrnl/')) {
      partyPayments[key].direct[ref] = (partyPayments[key].direct[ref] || 0) + (pay.totalAmt || 0);
    } else {
      partyPayments[key].pool += (pay.totalAmt || 0);
    }
  }

  const today = todayStart();
  const rawBills = [];

  let _pbillCount = 0;
  for (const [key, pList] of Object.entries(partyPurchases)) {
    if (++_pbillCount % 500 === 0) await yieldEventLoop();
    const payInfo = partyPayments[key] || { direct: {}, pool: 0 };
    const matchedRefs = new Set();
    for (const bill of pList) {
      const bNo = (bill.vchNo || '').trim();
      const ref = (bill.refBillNo || '').trim();
      if (bNo && payInfo.direct[bNo]) matchedRefs.add(bNo);
      if (ref && payInfo.direct[ref]) matchedRefs.add(ref);
    }
    let unmatchedDirect = 0;
    for (const [dRef, dAmt] of Object.entries(payInfo.direct)) {
      if (!matchedRefs.has(dRef)) unmatchedDirect += dAmt;
    }
    let pool = payInfo.pool + unmatchedDirect;
    const acc = accMap.get(key) || accByName.get(String(key).toLowerCase()) || null;
    const accCreditDays = acc?.creditDays;
    const dueTermDays = (accCreditDays && accCreditDays > 0) ? accCreditDays : dueDaysDefault;

    if (isPfaCompany && pfaPartiesMap) {
      // Reconcile PFA supplier bills against exact net ledger balance (openingBal + all Dr/Cr vouchers)
      const pfaParty = pfaPartiesMap[key]
        || (acc?.masterCode && pfaPartiesMap[acc.masterCode])
        || (acc?.name && pfaPartiesMap[acc.name.toUpperCase().trim()]);
      const netPayable = pfaParty && pfaParty.balance < -0.01 ? Math.abs(pfaParty.balance) : 0;
      const sumPurchases = pList.reduce((s, b) => s + Math.max(0, Number(b.totalAmt || 0) - Number(b.settledAmt || 0)), 0);
      pool = Math.max(0, sumPurchases - netPayable);
      payInfo.direct = {};
    }

    for (const bill of pList) {
      const bNo = (bill.vchNo || '').trim();
      const ref = (bill.refBillNo || '').trim();
      let directPaid = Number(bill.settledAmt || 0);
      if (bNo && payInfo.direct[bNo]) directPaid += payInfo.direct[bNo];
      if (ref && ref !== bNo && payInfo.direct[ref]) directPaid += payInfo.direct[ref];

      let pending = (bill.totalAmt || 0) - directPaid;
      if (pending > 0 && pool > 0) {
        const fifoPaid = Math.min(pending, pool);
        pending -= fifoPaid;
        pool -= fifoPaid;
        directPaid += fifoPaid;
      }

      // Strict FIFO check: Only bills with unpaid balance remaining > 1 are outstanding
      if (pending > 1) {
        const invDate = bill.date;
        const daysSince = invDate ? daysDiff(new Date(invDate), today) : 0;
        const due = new Date(new Date(invDate).getTime() + dueTermDays * 86400000);
        const daysUntilDue = Math.round((due - today) / 86400000);
        const isOverdue = daysUntilDue < 0;

        const partyName = bill.partyName || acc?.name || 'Supplier';
        const discount = applyDiscountRules(rules, partyName, invDate, pending);
        const score = computeScore({ discount, daysUntilDue, isOverdue, amt: pending });
        const priority = priorityClass(score);
        const rec = buildRec({ partyName, amt: pending, discount, daysUntilDue, isOverdue });

        rawBills.push({
          id: bill.id,
          vchNo: bill.vchNo || bill.refBillNo || '—',
          refBillNo: bill.refBillNo || bill.vchNo || '',
          partyName,
          accountCode: acc?.masterCode || bill.accountCode2 || bill.accountCode,
          mobileNo: bill.mobileNo || acc?.mobileNo || '',
          address: bill.address || acc?.address || '',
          billDate: invDate,
          dueDate: due.toISOString(),
          creditDaysUsed: dueTermDays,
          creditDaysSource: (accCreditDays && accCreditDays > 0) ? 'account' : 'default',
          hasAccountCreditDays: Boolean(accCreditDays && accCreditDays > 0),
          daysSince,
          daysUntilDue,
          isOverdue,
          overdueDays: Math.max(0, -daysUntilDue),
          creditLimit: acc?.creditLimit || 0,
          billAmount: fmt(bill.totalAmt),
          paidAmount: fmt(directPaid),
          outstandingAmount: fmt(pending),
          discount,
          score,
          priority,
          recommendation: rec
        });
      }
    }
  }

  // Sort bills: highest score (max discount & urgency) first, then discount amount desc, then outstanding desc
  rawBills.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const discB = b.discount?.discountAmount || 0;
    const discA = a.discount?.discountAmount || 0;
    if (discB !== discA) return discB - discA;
    return b.outstandingAmount - a.outstandingAmount;
  });

  rawBills.forEach((b, idx) => {
    b.rank = idx + 1;
  });

  const totalDiscountSaving = rawBills.reduce((s, b) => s + (b.discount?.discountAmount || 0), 0);
  const urgentExpiringCount = rawBills.filter(b => b.discount && b.discount.expiresInDays <= 5).length;
  const payNowCount = rawBills.filter(b => b.priority.label === 'PAY NOW').length;
  const topRecommendation = rawBills.length > 0 && rawBills[0].discount ? rawBills[0] : (rawBills[0] || null);

  return {
    bills: rawBills,
    summary: {
      totalBills: rawBills.length,
      totalOutstanding: fmt(rawBills.reduce((s, b) => s + b.outstandingAmount, 0)),
      totalDiscountSaving: fmt(totalDiscountSaving),
      discountAvailableCount: rawBills.filter(b => b.discount).length,
      urgentExpiringCount,
      payNowCount,
      topRecommendation,
      defaultDueDaysUsed: dueDaysDefault
    }
  };
}

async function calculateBillReceivables(prisma, { companyId, allowedFyIds, search = '', filter = 'ALL', defaultDueDays = 30 }) {
  const dueDaysDefault = parseInt(defaultDueDays, 10) || 30;

  const vWhere = { type: 'SALES', accountCode: { not: '1' } };
  if (allowedFyIds && allowedFyIds.length > 0) vWhere.financialYearId = { in: allowedFyIds };
  else if (companyId) vWhere.financialYear = { companyId };

  const recWhere = { type: { in: ['RECEIPT', 'SALES_RETURN', 'CREDIT_NOTE'] } };
  if (allowedFyIds && allowedFyIds.length > 0) recWhere.financialYearId = { in: allowedFyIds };
  else if (companyId) recWhere.financialYear = { companyId };

  const accWhere = companyId ? { companyId } : {};

  const [sales, receipts, accounts] = await Promise.all([
    prisma.voucher.findMany({
      where: vWhere,
      select: {
        id: true,
        vchNo: true,
        refBillNo: true,
        refBillDate: true,
        partyName: true,
        accountCode: true,
        accountCode2: true,
        date: true,
        totalAmt: true,
        settledAmt: true,
        mobileNo: true,
        address: true,
        posSettlement: true
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }]
    }),
    prisma.voucher.findMany({
      where: recWhere,
      select: {
        id: true,
        vchNo: true,
        refBillNo: true,
        partyName: true,
        accountCode: true,
        accountCode2: true,
        date: true,
        totalAmt: true,
        type: true
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }]
    }),
    prisma.account.findMany({
      where: accWhere,
      select: {
        masterCode: true,
        name: true,
        parentGrp: true,
        mobileNo: true,
        address: true,
        openingBal: true,
        creditDays: true,
        creditLimit: true
      }
    })
  ]);

  const accMap = new Map(accounts.map(a => [a.masterCode, a]));
  const accByName = new Map(accounts.map(a => [(a.name || '').trim().toLowerCase(), a]));
  const isPfaCompany = accounts.some(a => String(a.masterCode || '').startsWith('PFA_ACC_'));
  const pfaPartiesMap = isPfaCompany
    ? await calculateOutstandingBalances(prisma, companyId, allowedFyIds)
    : null;

  const getCustomerKey = (vch) => {
    if (vch.accountCode && vch.accountCode !== '1') return vch.accountCode;
    if (vch.accountCode2 && vch.accountCode2 !== '1') return vch.accountCode2;
    const pName = (vch.partyName || '').trim().toLowerCase();
    if (pName && accByName.has(pName)) return accByName.get(pName).masterCode;
    return vch.accountCode || (vch.partyName || 'Unknown').trim();
  };

  const getReceiptCustomerKey = (vch) => {
    if (vch.accountCode2 && vch.accountCode2 !== '1') return vch.accountCode2;
    if (vch.accountCode && vch.accountCode !== '1') return vch.accountCode;
    const pName = (vch.partyName || '').trim().toLowerCase();
    if (pName && accByName.has(pName)) return accByName.get(pName).masterCode;
    return vch.accountCode2 || vch.accountCode || (vch.partyName || 'Unknown').trim();
  };

  const partySales = {};
  let _sCount = 0;
  for (const s of sales) {
    if (++_sCount % 1000 === 0) await yieldEventLoop();
    if (isPfaCompany && isCashOrBank(accMap.get(s.accountCode))) continue;
    const key = getCustomerKey(s);
    if (!partySales[key]) partySales[key] = [];
    partySales[key].push(s);
  }

  const partyReceipts = {};
  let _rCount = 0;
  for (const r of receipts) {
    if (++_rCount % 1000 === 0) await yieldEventLoop();
    const key = getReceiptCustomerKey(r);
    if (!partyReceipts[key]) partyReceipts[key] = { direct: {}, pool: 0 };
    const ref = (r.refBillNo || '').trim();
    if (ref && ref !== 'Op. Bal.' && !ref.startsWith('REC') && !ref.startsWith('Jrnl/')) {
      partyReceipts[key].direct[ref] = (partyReceipts[key].direct[ref] || 0) + (r.totalAmt || 0);
    } else {
      partyReceipts[key].pool += (r.totalAmt || 0);
    }
  }

  const today = todayStart();
  const rawBills = [];

  let _sbillCount = 0;
  for (const [key, sList] of Object.entries(partySales)) {
    if (++_sbillCount % 500 === 0) await yieldEventLoop();
    const recInfo = partyReceipts[key] || { direct: {}, pool: 0 };
    const matchedRefs = new Set();
    for (const bill of sList) {
      const bNo = (bill.vchNo || '').trim();
      const ref = (bill.refBillNo || '').trim();
      if (bNo && recInfo.direct[bNo]) matchedRefs.add(bNo);
      if (ref && recInfo.direct[ref]) matchedRefs.add(ref);
    }
    let unmatchedDirect = 0;
    for (const [dRef, dAmt] of Object.entries(recInfo.direct)) {
      if (!matchedRefs.has(dRef)) unmatchedDirect += dAmt;
    }
    let pool = recInfo.pool + unmatchedDirect;
    const acc = accMap.get(key) || accByName.get(String(key).toLowerCase()) || null;
    const accCreditDays = acc?.creditDays;
    const dueTermDays = (accCreditDays && accCreditDays > 0) ? accCreditDays : dueDaysDefault;

    if (isPfaCompany && pfaPartiesMap) {
      // Reconcile PFA customer credit bills against exact net ledger balance (openingBal + all Dr/Cr vouchers)
      const pfaParty = pfaPartiesMap[key]
        || (acc?.masterCode && pfaPartiesMap[acc.masterCode])
        || (acc?.name && pfaPartiesMap[acc.name.toUpperCase().trim()]);
      const netReceivable = pfaParty && pfaParty.balance > 0.01 ? pfaParty.balance : 0;
      const sumCreditSales = sList.reduce((sum, b) => {
        const settled = Number(b.settledAmt || 0);
        return sum + Math.max(0, Number(b.totalAmt || 0) - settled);
      }, 0);
      pool = Math.max(0, sumCreditSales - netReceivable);
      recInfo.direct = {};
    }

    for (const bill of sList) {
      const bNo = (bill.vchNo || '').trim();
      const ref = (bill.refBillNo || '').trim();
      let directPaid = 0;
      if (bNo && recInfo.direct[bNo]) directPaid += recInfo.direct[bNo];
      if (ref && ref !== bNo && recInfo.direct[ref]) directPaid += recInfo.direct[ref];

      // Deduct POS settlement or settledAmt if recorded on retail sales invoice
      let settled = Number(bill.settledAmt || 0);
      if (bill.posSettlement) {
        const pos = bill.posSettlement;
        const posTotal = (Number(pos.cashAmt) || 0) + (Number(pos.chequeAmt) || 0) + (Number(pos.ccAmt1) || 0) + (Number(pos.ccAmt2) || 0) + (Number(pos.ccAmt3) || 0);
        settled = Math.max(settled, posTotal);
      }
      directPaid += settled;

      let pending = (bill.totalAmt || 0) - directPaid;
      if (pending > 0 && pool > 0) {
        const fifoPaid = Math.min(pending, pool);
        pending -= fifoPaid;
        pool -= fifoPaid;
        directPaid += fifoPaid;
      }

      // Strict FIFO check: Only bills with pending balance > 1 are unsettled
      if (pending > 1) {
        const invDate = bill.date;
        const daysSince = invDate ? daysDiff(new Date(invDate), today) : 0;
        const due = new Date(new Date(invDate).getTime() + dueTermDays * 86400000);
        const daysUntilDue = Math.round((due - today) / 86400000);
        const isOverdue = daysUntilDue < 0;
        const overdueDays = Math.max(0, -daysUntilDue);

        let slab = 'b0_30';
        if (daysSince > 90) slab = 'b90_plus';
        else if (daysSince > 60) slab = 'b61_90';
        else if (daysSince > 30) slab = 'b31_60';

        let riskLevel = 'CURRENT';
        let riskColor = '#10b981';
        let riskEmoji = '🟢';
        if (overdueDays > 60) {
          riskLevel = 'CRITICAL OVERDUE';
          riskColor = '#ef4444';
          riskEmoji = '🔴';
        } else if (overdueDays > 15) {
          riskLevel = 'HIGH OVERDUE';
          riskColor = '#f97316';
          riskEmoji = '🟠';
        } else if (isOverdue) {
          riskLevel = 'OVERDUE';
          riskColor = '#f59e0b';
          riskEmoji = '🟡';
        } else if (daysUntilDue <= 3) {
          riskLevel = 'DUE SOON';
          riskColor = '#3b82f6';
          riskEmoji = '🔵';
        }

        const partyName = bill.partyName || acc?.name || 'Customer';

        rawBills.push({
          id: bill.id,
          vchNo: bill.vchNo || bill.refBillNo || '—',
          refBillNo: bill.refBillNo || bill.vchNo || '',
          partyName,
          mobileNo: bill.mobileNo || acc?.mobileNo || '',
          address: bill.address || acc?.address || '',
          accountCode: acc?.masterCode || bill.accountCode,
          billDate: invDate,
          dueDate: due.toISOString(),
          creditDaysUsed: dueTermDays,
          creditDaysSource: (accCreditDays && accCreditDays > 0) ? 'account' : 'default',
          hasAccountCreditDays: Boolean(accCreditDays && accCreditDays > 0),
          daysSince,
          daysUntilDue,
          isOverdue,
          overdueDays,
          slab,
          creditLimit: acc?.creditLimit || 0,
          isCreditLimitExceeded: Boolean((acc?.creditLimit || 0) > 0 && pending > (acc?.creditLimit || 0)),
          billAmount: fmt(bill.totalAmt),
          paidAmount: fmt(directPaid),
          outstandingAmount: fmt(pending),
          risk: { level: riskLevel, color: riskColor, emoji: riskEmoji }
        });
      }
    }
  }

  rawBills.sort((a, b) => {
    if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays;
    return b.outstandingAmount - a.outstandingAmount;
  });

  return {
    bills: rawBills,
    summary: {
      totalBills: rawBills.length,
      totalOutstanding: fmt(rawBills.reduce((s, b) => s + b.outstandingAmount, 0)),
      totalOverdueAmt: fmt(rawBills.filter(b => b.isOverdue).reduce((s, b) => s + b.outstandingAmount, 0)),
      criticalCount: rawBills.filter(b => b.risk.level === 'CRITICAL OVERDUE').length,
      dueSoonCount: rawBills.filter(b => b.risk.level === 'DUE SOON').length,
      defaultDueDaysUsed: dueDaysDefault
    }
  };
}

// GET /api/cfo/bill-payables
router.get('/bill-payables', async (req, res) => {
  try {
    const { companyId, financialYearId, companyFyIds } = req.resolved || {};
    const allowedFyIds = financialYearId && financialYearId !== 'all' ? [financialYearId] : companyFyIds;
    const rules = getRules();
    const cacheKey = `${companyId || 'all'}::${(allowedFyIds || []).join(',')}::${req.query.search || ''}::${req.query.filter || ''}::${req.query.defaultDueDays || 30}`;

    const result = await getOrCompute('cfoBillPayables', cacheKey, () => calculateBillPayables(prisma, {
      companyId,
      allowedFyIds,
      rules,
      search: req.query.search,
      filter: req.query.filter,
      defaultDueDays: req.query.defaultDueDays || 30
    }), 90000);

    res.json(result);
  } catch (err) {
    console.error('[CFO] /bill-payables error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cfo/bill-receivables
router.get('/bill-receivables', async (req, res) => {
  try {
    const { companyId, financialYearId, companyFyIds } = req.resolved || {};
    const allowedFyIds = financialYearId && financialYearId !== 'all' ? [financialYearId] : companyFyIds;
    const cacheKey = `${companyId || 'all'}::${(allowedFyIds || []).join(',')}::${req.query.search || ''}::${req.query.filter || ''}::${req.query.defaultDueDays || 30}`;

    const result = await getOrCompute('cfoBillReceivables', cacheKey, () => calculateBillReceivables(prisma, {
      companyId,
      allowedFyIds,
      search: req.query.search,
      filter: req.query.filter,
      defaultDueDays: req.query.defaultDueDays || 30
    }), 90000);

    res.json(result);
  } catch (err) {
    console.error('[CFO] /bill-receivables error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cfo/cashflow-forecast
router.get('/cashflow-forecast', async (req, res) => {
  try {
    const { companyId, financialYearId, companyFyIds } = req.resolved || {};
    const allowedFyIds = financialYearId && financialYearId !== 'all' ? [financialYearId] : companyFyIds;

    const [allPartiesMap, cashBalance] = await Promise.all([
      calculateOutstandingBalances(prisma, companyId, allowedFyIds),
      getLiveCashBalance(companyId, allowedFyIds)
    ]);

    const today = todayStart();

    const receivables = [];
    const payables = [];
    Object.values(allPartiesMap).forEach(p => {
      if (p.balance > 0.01) receivables.push(p);
      else if (p.balance < -0.01) payables.push(p);
    });

    // Inflow estimates based on aging: 0-30 days collectible across next 30 days
    const totalRec = receivables.reduce((s, p) => s + p.balance, 0);
    const totalPay = payables.reduce((s, p) => s + Math.abs(p.balance), 0);

    const buildForecast = (days) => {
      let runningCash = cashBalance;
      const dailyInflowRate  = (totalRec * 0.4) / 30; // 40% collected in month
      const dailyOutflowRate = (totalPay * 0.35) / 30; // 35% paid in month

      return Array.from({ length: days }, (_, i) => {
        const d = new Date(today);
        d.setDate(today.getDate() + i);
        const dStr = d.toISOString().split('T')[0];
        const isWeekend = d.getDay() === 0;
        const expectedIn  = isWeekend ? 0 : fmt(dailyInflowRate * (0.8 + Math.sin(i) * 0.2));
        const expectedOut = isWeekend ? 0 : fmt(dailyOutflowRate * (0.8 + Math.cos(i) * 0.2));
        runningCash = runningCash + expectedIn - expectedOut;
        return {
          date: dStr,
          expectedIn,
          expectedOut,
          closingCash: fmt(runningCash)
        };
      });
    };

    const summarize = f => ({
      totalIn: fmt(f.reduce((s, d) => s + d.expectedIn, 0)),
      totalOut: fmt(f.reduce((s, d) => s + d.expectedOut, 0)),
      closingCash: f.length > 0 ? f[f.length - 1].closingCash : fmt(cashBalance),
      dailyData: f
    });

    res.json({
      openingCash: fmt(cashBalance),
      forecast7:  summarize(buildForecast(7)),
      forecast30: summarize(buildForecast(30)),
      forecast90: summarize(buildForecast(90)),
      minReserve: 200000
    });
  } catch (err) {
    console.error('[CFO] /cashflow-forecast error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cfo/weekly-plan
router.get('/weekly-plan', async (req, res) => {
  try {
    const { companyId, financialYearId, companyFyIds } = req.resolved || {};
    const allowedFyIds = financialYearId && financialYearId !== 'all' ? [financialYearId] : companyFyIds;

    const allPartiesMap = await calculateOutstandingBalances(prisma, companyId, allowedFyIds);
    const rules = getRules();
    const today = todayStart();

    const toPay = [], toCollect = [], toHold = [];

    Object.values(allPartiesMap).forEach(p => {
      if (p.balance < -0.01) {
        const amt = Math.abs(p.balance);
        const lastVch = (p.vchs && p.vchs.length > 0) ? p.vchs[p.vchs.length - 1] : null;
        const invDate = lastVch ? lastVch.date : null;
        const daysSince = invDate ? daysDiff(new Date(invDate), today) : (p.overdueDays || 0);
        const daysUntilDue = Math.max(0, 30 - daysSince);
        const isOverdue = daysSince > 30;
        const discount = applyDiscountRules(rules, p.name, invDate, amt);
        const score = computeScore({ discount, daysUntilDue, isOverdue, amt });

        if (score >= 45 || daysUntilDue <= 7 || isOverdue) {
          toPay.push({
            party: p.name,
            amount: fmt(amt),
            dueDate: invDate ? new Date(new Date(invDate).getTime() + 30 * 86400000).toISOString() : null,
            discount,
            score,
            reason: discount ? `Save ₹${Math.round(discount.discountAmount).toLocaleString('en-IN')}` : isOverdue ? 'Overdue' : `Due in ${daysUntilDue}d`
          });
        } else {
          toHold.push({ party: p.name, amount: fmt(amt), reason: `Due in ${daysUntilDue} days` });
        }
      } else if (p.balance > 0.01) {
        const amt = p.balance;
        const daysOutstanding = p.overdueDays || 0;
        const risk = receivableRisk({ daysOutstanding, amt });
        if (risk.label !== 'LOW PRIORITY') {
          toCollect.push({
            party: p.name,
            amount: fmt(amt),
            dueDate: null,
            risk
          });
        }
      }
    });

    toPay.sort((a, b) => b.score - a.score);
    toCollect.sort((a, b) => b.amount - a.amount);

    res.json({
      weekOf: today.toISOString().split('T')[0],
      toPay: toPay.slice(0, 20),
      toCollect: toCollect.slice(0, 20),
      toHold: toHold.slice(0, 20),
      summary: {
        totalToPay:     fmt(toPay.reduce((s, r) => s + r.amount, 0)),
        totalToCollect: fmt(toCollect.reduce((s, r) => s + r.amount, 0)),
        totalOnHold:    fmt(toHold.reduce((s, r) => s + r.amount, 0)),
        potentialSavings: fmt(toPay.reduce((s, r) => s + (r.discount?.discountAmount || 0), 0))
      }
    });
  } catch (err) {
    console.error('[CFO] /weekly-plan error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cfo/suppliers
router.get('/suppliers', async (req, res) => {
  try {
    const { companyId, financialYearId, companyFyIds } = req.resolved || {};
    const allowedFyIds = financialYearId && financialYearId !== 'all' ? [financialYearId] : companyFyIds;

    const allPartiesMap = await calculateOutstandingBalances(prisma, companyId, allowedFyIds);
    const payablesParties = Object.values(allPartiesMap)
      .filter(p => p.balance < -0.01)
      .map(p => ({ name: p.name, accountCode: p.accountCode, balance: Math.abs(p.balance) }));

    const accWhere = companyId ? { companyId } : {};
    const creditorAccounts = await prisma.account.findMany({
      where: {
        ...accWhere,
        OR: [
          { parentGrp: { contains: 'Creditor' } },
          { parentGrp: { contains: 'Company' } },
          { parentGrp: { in: ['Sundry Creditors', 'Company', 'Retailer', 'Farmer'] } }
        ]
      },
      select: { name: true, masterCode: true, parentGrp: true },
      orderBy: { name: 'asc' }
    });

    const supplierMap = new Map();
    payablesParties.forEach(p => supplierMap.set(p.name, { name: p.name, accountCode: p.accountCode, outstanding: p.balance }));
    creditorAccounts.forEach(a => {
      if (!supplierMap.has(a.name)) {
        supplierMap.set(a.name, { name: a.name, accountCode: a.masterCode, outstanding: 0 });
      }
    });

    const list = Array.from(supplierMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    res.json(list);
  } catch (err) {
    console.error('[CFO] /suppliers error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cfo/rules
router.get('/rules', (req, res) => res.json(getRules()));

// POST /api/cfo/rules
router.post('/rules', (req, res) => {
  const rules = getRules();
  const rule = { id: `rule_${Date.now()}`, active: true, createdAt: new Date().toISOString(), ...req.body };
  rules.push(rule);
  saveJson(RULES_FILE, rules);
  res.json({ success: true, rule });
});

// PUT /api/cfo/rules/:id
router.put('/rules/:id', (req, res) => {
  const rules = getRules();
  const idx = rules.findIndex(r => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Rule not found' });
  rules[idx] = { ...rules[idx], ...req.body, id: req.params.id };
  saveJson(RULES_FILE, rules);
  res.json({ success: true, rule: rules[idx] });
});

// DELETE /api/cfo/rules/:id
router.delete('/rules/:id', (req, res) => {
  saveJson(RULES_FILE, getRules().filter(r => r.id !== req.params.id));
  res.json({ success: true });
});

// GET /api/cfo/rewards
router.get('/rewards', (req, res) => {
  const r = getRewards();
  res.json({ ...r, levelInfo: getLevel(r.points) });
});

// POST /api/cfo/actions/mark-done
router.post('/actions/mark-done', (req, res) => {
  const { actionType, party, amount, discountSaved = 0, overdueCollected = 0 } = req.body;
  const rewards = getRewards();
  const actions = getActions();

  let points = 10;
  let savingsAdded = 0;

  if (discountSaved > 0) {
    points += Math.min(50, Math.round(discountSaved / 1000));
    savingsAdded += discountSaved;
    rewards.discountsCaptured = (rewards.discountsCaptured || 0) + 1;
    rewards.discountsSaved    = (rewards.discountsSaved || 0) + discountSaved;
  }
  if (overdueCollected > 0) {
    points += Math.min(30, Math.round(overdueCollected / 5000));
    rewards.overdueCollected = (rewards.overdueCollected || 0) + overdueCollected;
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const lastStr  = rewards.lastActionDate ? new Date(rewards.lastActionDate).toISOString().split('T')[0] : null;
  const yestStr  = new Date(Date.now() - 86400000).toISOString().split('T')[0];

  if (lastStr === yestStr) {
    rewards.currentStreak = (rewards.currentStreak || 0) + 1;
    if (rewards.currentStreak >= 7) points += 20;
  } else if (lastStr !== todayStr) {
    rewards.currentStreak = 1;
  }

  rewards.lastActionDate  = new Date().toISOString();
  rewards.points          = (rewards.points || 0) + points;
  rewards.totalSavings    = (rewards.totalSavings || 0) + savingsAdded;
  rewards.actionsCompleted= (rewards.actionsCompleted || 0) + 1;

  const action = { id: `act_${Date.now()}`, actionType, party, amount, discountSaved, overdueCollected, pointsEarned: points, actioned: true, date: new Date().toISOString() };
  actions.push(action);
  saveJson(ACTIONS_FILE, actions.slice(-200));
  saveJson(REWARDS_FILE, rewards);

  res.json({ success: true, pointsEarned: points, rewards: { ...rewards, levelInfo: getLevel(rewards.points) }, action });
});

// GET /api/cfo/supplier-negotiation-advisor
router.get('/supplier-negotiation-advisor', async (req, res) => {
  try {
    const { companyId } = req.resolved || {};
    const { period = 'LAST_FY' } = req.query; // 'CURRENT_FY' | 'LAST_FY' | 'COMBINED_2YR'

    const allFys = await prisma.financialYear.findMany({
      where: companyId ? { companyId } : {},
      orderBy: { folderName: 'asc' }
    });

    const lastFy = allFys.find(f => f.folderName.includes('12025')) || (allFys.length > 1 ? allFys[allFys.length - 2] : null);
    const curFy = allFys.find(f => f.folderName.includes('12026')) || (allFys.length > 0 ? allFys[allFys.length - 1] : null);

    const [lastFyPurchases, curFyPurchases] = await Promise.all([
      lastFy ? prisma.voucher.groupBy({
        by: ['partyName'],
        where: { type: 'PURCHASE', financialYearId: lastFy.id },
        _sum: { totalAmt: true },
        _count: { id: true }
      }) : [],
      curFy ? prisma.voucher.groupBy({
        by: ['partyName'],
        where: { type: 'PURCHASE', financialYearId: curFy.id },
        _sum: { totalAmt: true },
        _count: { id: true }
      }) : []
    ]);

    const lastFyMap = new Map(lastFyPurchases.map(p => [p.partyName, { amount: p._sum.totalAmt || 0, count: p._count.id || 0 }]));
    const curFyMap = new Map(curFyPurchases.map(p => [p.partyName, { amount: p._sum.totalAmt || 0, count: p._count.id || 0 }]));

    const allPartyNames = new Set([...lastFyMap.keys(), ...curFyMap.keys()]);
    const suppliers = [];

    allPartyNames.forEach(name => {
      if (!name || name === 'Unknown') return;
      const last = lastFyMap.get(name) || { amount: 0, count: 0 };
      const cur = curFyMap.get(name) || { amount: 0, count: 0 };

      let targetAmount = 0;
      let invoiceCount = 0;
      if (period === 'LAST_FY') {
        targetAmount = last.amount;
        invoiceCount = last.count;
      } else if (period === 'CURRENT_FY') {
        targetAmount = cur.amount;
        invoiceCount = cur.count;
      } else {
        targetAmount = last.amount + cur.amount;
        invoiceCount = last.count + cur.count;
      }

      if (targetAmount < 100000) return; // Min volume ₹1 Lakh

      const yoyGrowth = last.amount > 0 ? Math.round(((cur.amount - last.amount) / last.amount) * 100) : null;

      let tier = 'Standard';
      let tierBadge = 'Tier 4';
      let targetCreditDays = 30;
      let targetRebatePct = 2.0;
      let recommendedTerms = '';

      if (targetAmount >= 10000000) {
        tier = 'Anchor Strategic Partner';
        tierBadge = 'Tier 1 (₹1Cr+)';
        targetCreditDays = 60;
        targetRebatePct = 6.0;
        recommendedTerms = 'Demand 60-day credit period + 6-8% volume rebate / quarterly turnover kickback.';
      } else if (targetAmount >= 5000000) {
        tier = 'Core Major Supplier';
        tierBadge = 'Tier 2 (₹50L–₹1Cr)';
        targetCreditDays = 45;
        targetRebatePct = 4.5;
        recommendedTerms = 'Demand 45-day credit period + 4-5% early payment discount (15-day window).';
      } else if (targetAmount >= 2000000) {
        tier = 'Growth Supplier';
        tierBadge = 'Tier 3 (₹20L–₹50L)';
        targetCreditDays = 40;
        targetRebatePct = 3.5;
        recommendedTerms = 'Demand 3-4% cash discount for 10-day settlement or pre-season booking bonus.';
      } else {
        tier = 'Standard Supplier';
        tierBadge = 'Tier 4 (₹1L–₹20L)';
        targetCreditDays = 30;
        targetRebatePct = 2.0;
        recommendedTerms = 'Demand standard 2% cash discount on prompt payment within 7 days.';
      }

      const potentialSavings = fmt((targetAmount * targetRebatePct) / 100);

      const curFy = getCurrentIndianFy();
      const prevFy = getPreviousIndianFy();
      const periodLabel = period === 'LAST_FY' ? `${prevFy.label} (Last Financial Year)` : period === 'CURRENT_FY' ? `${curFy.label} (Current Financial Year)` : 'the last 2 Financial Years combined';
      const pitchText = `Respected ASM / Territory Manager (${name}),\n\nHope you are doing well.\n\nAs you know, our business has maintained a strong partnership with ${name}. During ${periodLabel}, our total purchase turnover with your esteemed company was ₹${Math.round(targetAmount).toLocaleString('en-IN')} across ${invoiceCount} invoices${yoyGrowth !== null ? ` (YoY growth: ${yoyGrowth > 0 ? '+' : ''}${yoyGrowth}%)` : ''}.\n\nGiven our substantial volume and strong payment track record, we request you to support our dealership with:\n1. Target credit term of ${targetCreditDays} days (or an equivalent ${targetRebatePct}% early-settlement incentive).\n2. Special pre-season advance booking rebate on seasonal lines.\n\nThis will enable us to significantly expand our sales volume for your products in our market.\n\nLooking forward to your positive approval.\n\nWarm regards,\nManagement`;

      suppliers.push({
        partyName: name,
        tier,
        tierBadge,
        period,
        selectedVolume: fmt(targetAmount),
        invoiceCount,
        lastYearVolume: fmt(last.amount),
        currentYearVolume: fmt(cur.amount),
        yoyGrowth,
        targetCreditDays,
        targetRebatePct,
        potentialSavings,
        recommendedTerms,
        pitchText
      });
    });

    suppliers.sort((a, b) => b.selectedVolume - a.selectedVolume);

    const totalTurnoverAnalyzed = fmt(suppliers.reduce((s, x) => s + x.selectedVolume, 0));
    const totalPotentialSavings = fmt(suppliers.reduce((s, x) => s + x.potentialSavings, 0));
    const tier1Count = suppliers.filter(s => s.tierBadge.includes('Tier 1')).length;
    const tier2Count = suppliers.filter(s => s.tierBadge.includes('Tier 2')).length;

    res.json({
      period,
      summary: {
        totalSuppliers: suppliers.length,
        totalTurnoverAnalyzed,
        totalPotentialSavings,
        tier1Count,
        tier2Count
      },
      suppliers
    });
  } catch (err) {
    console.error('[CFO] /supplier-negotiation-advisor error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cfo/annual-purchase-planner
router.get('/annual-purchase-planner', async (req, res) => {
  try {
    const { companyId } = req.resolved || {};
    const { search = '', group = 'ALL' } = req.query;

    const allFys = await prisma.financialYear.findMany({
      where: companyId ? { companyId } : {},
      orderBy: { folderName: 'asc' }
    });

    const lastFy = allFys.find(f => f.folderName.includes('12025')) || (allFys.length > 1 ? allFys[allFys.length - 2] : null);
    const curFy = allFys.find(f => f.folderName.includes('12026')) || (allFys.length > 0 ? allFys[allFys.length - 1] : null);

    const [lastFyVchItems, curFyVchItems, itemsMaster] = await Promise.all([
      lastFy ? prisma.voucherItem.findMany({
        where: {
          financialYearId: lastFy.id,
          voucher: { type: { in: ['SALES', 'SALES_RETURN'] } }
        },
        select: {
          itemCode: true,
          qty: true,
          amount: true,
          voucher: { select: { type: true, date: true, partyName: true } }
        }
      }) : [],
      curFy ? prisma.voucherItem.findMany({
        where: {
          financialYearId: curFy.id,
          voucher: { type: { in: ['SALES', 'SALES_RETURN'] } }
        },
        select: {
          itemCode: true,
          qty: true,
          amount: true,
          voucher: { select: { type: true, date: true } }
        }
      }) : [],
      prisma.item.findMany({
        where: companyId ? { companyId } : {},
        select: { itemCode: true, name: true, parentGrp: true, mfgData: true }
      })
    ]);

    const itemMap = new Map(itemsMaster.map(i => [i.itemCode, i]));

    const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
    const monthIndex = (d) => {
      if (!d) return -1;
      const m = new Date(d).getMonth();
      return (m + 9) % 12; // Apr=0, May=1, ..., Mar=11
    };

    const monthlySummary = MONTHS.map(m => ({ month: m, lastYearQty: 0, lastYearAmount: 0, curYearQty: 0, curYearAmount: 0 }));
    const itemDataMap = new Map();
    let totalGrossSalesQty = 0;
    let totalSalesReturnQty = 0;

    lastFyVchItems.forEach(vi => {
      const isReturn = vi.voucher?.type === 'SALES_RETURN';
      const sign = isReturn ? -1 : 1;
      const netQty = (vi.qty || 0) * sign;
      const netAmt = (vi.amount || 0) * sign;

      if (isReturn) totalSalesReturnQty += (vi.qty || 0);
      else totalGrossSalesQty += (vi.qty || 0);

      const idx = monthIndex(vi.voucher?.date);
      if (idx >= 0 && idx < 12) {
        monthlySummary[idx].lastYearQty += netQty;
        monthlySummary[idx].lastYearAmount += netAmt;
      }

      if (!itemDataMap.has(vi.itemCode)) {
        const meta = itemMap.get(vi.itemCode) || {};
        itemDataMap.set(vi.itemCode, {
          itemCode: vi.itemCode,
          name: meta.name || `Item ${vi.itemCode}`,
          group: meta.parentGrp || 'General',
          mfg: meta.mfgData || 'General',
          totalLastYearQty: 0,
          grossLastYearQty: 0,
          returnLastYearQty: 0,
          totalLastYearAmount: 0,
          totalCurYearQty: 0,
          totalCurYearAmount: 0,
          monthlyQty: Array(12).fill(0),
          monthlyAmt: Array(12).fill(0),
          suppliers: new Set()
        });
      }

      const it = itemDataMap.get(vi.itemCode);
      it.totalLastYearQty += netQty;
      it.totalLastYearAmount += netAmt;
      if (isReturn) it.returnLastYearQty += (vi.qty || 0);
      else it.grossLastYearQty += (vi.qty || 0);

      if (idx >= 0 && idx < 12) {
        it.monthlyQty[idx] += netQty;
        it.monthlyAmt[idx] += netAmt;
      }
      if (vi.voucher?.partyName) it.suppliers.add(vi.voucher.partyName);
    });

    curFyVchItems.forEach(vi => {
      const isReturn = vi.voucher?.type === 'SALES_RETURN';
      const sign = isReturn ? -1 : 1;
      const netQty = (vi.qty || 0) * sign;
      const netAmt = (vi.amount || 0) * sign;

      const idx = monthIndex(vi.voucher?.date);
      if (idx >= 0 && idx < 12) {
        monthlySummary[idx].curYearQty += netQty;
        monthlySummary[idx].curYearAmount += netAmt;
      }

      if (itemDataMap.has(vi.itemCode)) {
        const it = itemDataMap.get(vi.itemCode);
        it.totalCurYearQty += netQty;
        it.totalCurYearAmount += netAmt;
      }
    });

    let items = Array.from(itemDataMap.values()).map(it => {
      let maxMonthIdx = 0;
      let maxMonthQty = 0;
      it.monthlyQty.forEach((q, idx) => {
        if (q > maxMonthQty) {
          maxMonthQty = q;
          maxMonthIdx = idx;
        }
      });
      const peakMonth = MONTHS[maxMonthIdx];

      let season = 'Year-Round';
      let advanceBookingWindow = 'Year-Round';
      let recommendation = '';

      if (maxMonthIdx <= 3) {
        season = '🌾 Kharif Peak';
        advanceBookingWindow = 'April (Pre-Season)';
        recommendation = `Peak consumption in ${peakMonth}. Pre-book in April to avoid stockouts and capture advance booking rebates.`;
      } else if (maxMonthIdx >= 6 && maxMonthIdx <= 9) {
        season = '🌿 Rabi Peak';
        advanceBookingWindow = 'September (Pre-Season)';
        recommendation = `Peak consumption in ${peakMonth}. Place bulk orders in September for priority supplier allocation.`;
      } else {
        season = '🔄 Steady Regular';
        advanceBookingWindow = 'Monthly Reorder';
        recommendation = `Consistent demand throughout the year. Maintain rolling safety stock buffer.`;
      }

      const netSellQty = Math.max(0, Math.round(it.totalLastYearQty));
      const projectedAnnualQty = Math.round(netSellQty * 1.1);
      const projectedAnnualAmount = fmt(Math.max(0, it.totalLastYearAmount) * 1.1);

      return {
        itemCode: it.itemCode,
        name: it.name,
        group: it.group,
        mfg: it.mfg,
        totalLastYearQty: netSellQty,
        grossLastYearQty: Math.round(it.grossLastYearQty || 0),
        returnLastYearQty: Math.round(it.returnLastYearQty || 0),
        totalLastYearAmount: fmt(Math.max(0, it.totalLastYearAmount)),
        totalCurYearQty: Math.max(0, Math.round(it.totalCurYearQty)),
        totalCurYearAmount: fmt(Math.max(0, it.totalCurYearAmount)),
        projectedAnnualQty,
        projectedAnnualAmount,
        peakMonth,
        season,
        advanceBookingWindow,
        recommendation,
        monthlyQty: it.monthlyQty.map(q => Math.max(0, Math.round(q))),
        suppliers: Array.from(it.suppliers).slice(0, 3)
      };
    });

    if (group !== 'ALL') {
      items = items.filter(it => it.group.toLowerCase() === group.toLowerCase());
    }
    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      items = items.filter(it => it.name.toLowerCase().includes(q) || it.mfg.toLowerCase().includes(q) || it.group.toLowerCase().includes(q));
    }

    items.sort((a, b) => b.totalLastYearAmount - a.totalLastYearAmount);

    const availableGroups = ['ALL', ...new Set(Array.from(itemDataMap.values()).map(it => it.group))].filter(Boolean);

    res.json({
      summary: {
        totalItemsCount: items.length,
        totalLastYearUnits: Math.max(0, Math.round(monthlySummary.reduce((s, m) => s + m.lastYearQty, 0))),
        totalGrossUnits: Math.round(totalGrossSalesQty),
        totalReturnUnits: Math.round(totalSalesReturnQty),
        totalLastYearSpend: fmt(Math.max(0, monthlySummary.reduce((s, m) => s + m.lastYearAmount, 0))),
        kharifPeakMonth: 'May',
        rabiPeakMonth: 'December'
      },
      monthlySummary: monthlySummary.map(m => ({
        ...m,
        lastYearQty: Math.max(0, Math.round(m.lastYearQty)),
        lastYearAmount: fmt(Math.max(0, m.lastYearAmount)),
        curYearQty: Math.max(0, Math.round(m.curYearQty)),
        curYearAmount: fmt(Math.max(0, m.curYearAmount))
      })),
      availableGroups,
      items: items.slice(0, 80)
    });
  } catch (err) {
    console.error('[CFO] /annual-purchase-planner error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.calculateBillPayables = calculateBillPayables;
router.calculateBillReceivables = calculateBillReceivables;
router.clearCfoCache = () => cfoFileCache.clear();

module.exports = router;


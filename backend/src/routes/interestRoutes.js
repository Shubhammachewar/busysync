const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const { runMonthlyVyaajClosing, getClosingHistory, calculateTieredInterestForBill } = require('../services/vyaajCronService');

const dataDir = path.join(__dirname, '..', '..', 'data');
const configPath = path.join(dataDir, 'interest_config.json');
const waiverLogPath = path.join(dataDir, 'interest_waiver_logs.json');

if (!fs.existsSync(dataDir)) {
  try { fs.mkdirSync(dataDir, { recursive: true }); } catch (_) {}
}

const DEFAULT_SLABS = [
  { minDays: 0, maxDays: 30, rate: 0, label: 'Grace Period' },
  { minDays: 31, maxDays: 60, rate: 1.5, label: 'Standard Rate' },
  { minDays: 61, maxDays: 90, rate: 2.0, label: 'Overdue Penalty' },
  { minDays: 91, maxDays: 9999, rate: 2.5, label: 'High-Risk Penalty' }
];

function getInterestConfig() {
  try {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch (_) {}
  return {
    monthlyRate: 1.5,
    gracePeriodDays: 30,
    calculationMode: 'TIERED', // 'TIERED' or 'FLAT'
    slabs: DEFAULT_SLABS,
    upiVpa: '',
    shopName: '',
    ownerPhone: '',
    autoCronEnabled: true
  };
}

function saveInterestConfig(cfg) {
  try {
    fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[InterestConfig] Save failed:', err.message);
    return false;
  }
}

function getWaiverLogs() {
  try {
    if (fs.existsSync(waiverLogPath)) {
      return JSON.parse(fs.readFileSync(waiverLogPath, 'utf8'));
    }
  } catch (_) {}
  return [];
}

function logWaiver(entry) {
  try {
    const list = getWaiverLogs();
    list.unshift({ ...entry, id: 'WAIVE-' + Date.now(), timestamp: new Date().toISOString() });
    fs.writeFileSync(waiverLogPath, JSON.stringify(list.slice(0, 500), null, 2), 'utf8');
  } catch (_) {}
}

/**
 * GET /api/interest/config
 */
router.get('/config', (req, res) => {
  res.json({ success: true, config: getInterestConfig() });
});

/**
 * POST /api/interest/config
 */
router.post('/config', (req, res) => {
  const { monthlyRate, gracePeriodDays, calculationMode, slabs, upiVpa, shopName, ownerPhone, autoCronEnabled } = req.body;
  const current = getInterestConfig();
  const updated = {
    ...current,
    monthlyRate: Number(monthlyRate) > 0 ? Number(monthlyRate) : current.monthlyRate,
    gracePeriodDays: Number(gracePeriodDays) >= 0 ? Number(gracePeriodDays) : current.gracePeriodDays,
    calculationMode: calculationMode || current.calculationMode || 'TIERED',
    slabs: Array.isArray(slabs) && slabs.length > 0 ? slabs : current.slabs || DEFAULT_SLABS,
    upiVpa: upiVpa !== undefined ? upiVpa : current.upiVpa,
    shopName: shopName || current.shopName,
    ownerPhone: ownerPhone !== undefined ? ownerPhone : current.ownerPhone,
    autoCronEnabled: autoCronEnabled !== undefined ? autoCronEnabled : current.autoCronEnabled
  };
  saveInterestConfig(updated);
  res.json({ success: true, message: 'Vyaaj & Slab settings updated successfully', config: updated });
});

/**
 * GET /api/interest/parties
 * Calculates accrued interest for each party with Tiered Slabs & Next-Slab Urgency
 */
router.get('/parties', async (req, res) => {
  try {
    const config = getInterestConfig();
    const mode = req.query.calculationMode || config.calculationMode || 'TIERED';
    const slabs = config.slabs || DEFAULT_SLABS;
    const flatRate = Number(req.query.monthlyRate) || config.monthlyRate;
    const flatGrace = Number(req.query.gracePeriodDays) >= 0 ? Number(req.query.gracePeriodDays) : config.gracePeriodDays;

    const rawCompanyId = req.query.companyId || req.query.companyCode || null;
    const financialYearId = req.query.financialYearId || null;

    let targetCompanyId = null;
    let allowedFyIds = [];

    try {
      const resolvedComp = await resolveCompanyAndFy(prisma, { companyId: rawCompanyId, financialYearId });
      targetCompanyId = resolvedComp.companyId;

      const allFys = await prisma.financialYear.findMany({ orderBy: { folderName: 'asc' } });
      if (financialYearId && financialYearId !== 'all' && financialYearId !== 'ALL') {
        allowedFyIds = [financialYearId];
      } else if (resolvedComp.companyFyIds && resolvedComp.companyFyIds.length > 0) {
        allowedFyIds = resolvedComp.companyFyIds;
      } else if (targetCompanyId) {
        const companyFys = allFys.filter(f => f.companyId === targetCompanyId);
        if (companyFys.length > 0) allowedFyIds = [companyFys[companyFys.length - 1].id];
      } else if (allFys.length > 0) {
        allowedFyIds = [allFys[allFys.length - 1].id];
      }
    } catch (resolveErr) {
      console.warn('[InterestEngine] Company resolve notice:', resolveErr.message);
    }

    const outstandingMap = await calculateOutstandingBalances(prisma, targetCompanyId, allowedFyIds);
    const now = new Date();

    const resultList = [];
    let totalPrincipal = 0;
    let totalVyaaj = 0;

    for (const [code, p] of Object.entries(outstandingMap || {})) {
      if (p.balance > 0.01) {
        const partyPrincipal = p.balance;
        let partyInterest = 0;
        let maxOverdueDays = p.overdueDays || 0;
        let partyCurrentSlab = slabs[0];
        let partyNextSlab = null;
        let daysUntilNextSlab = 0;
        const overdueBills = [];

        if (Array.isArray(p.vchs) && p.vchs.length > 0) {
          let remBalance = partyPrincipal;
          const sortedVchs = [...p.vchs].sort((a, b) => new Date(b.date) - new Date(a.date));

          for (const v of sortedVchs) {
            if (remBalance <= 0) break;
            const allocated = Math.min(remBalance, v.amt);
            const vDate = new Date(v.date);
            const daysSinceBill = Math.floor((now - vDate) / (1000 * 60 * 60 * 24));
            if (daysSinceBill > maxOverdueDays) maxOverdueDays = daysSinceBill;

            let billInterest = 0;
            if (mode === 'TIERED') {
              const resTier = calculateTieredInterestForBill(allocated, daysSinceBill, slabs);
              billInterest = resTier.interest;
              if (resTier.currentSlab && resTier.currentSlab.rate >= partyCurrentSlab.rate) {
                partyCurrentSlab = resTier.currentSlab;
                partyNextSlab = resTier.nextSlab;
                daysUntilNextSlab = resTier.daysUntilNextSlab;
              }
            } else {
              // Flat calculation
              const overdue = Math.max(0, daysSinceBill - flatGrace);
              if (overdue > 0) {
                billInterest = Math.round(allocated * (flatRate / 100) * (overdue / 30));
              }
            }

            partyInterest += billInterest;

            overdueBills.push({
              voucherNo: v.vchNo || v.billNo || 'BILL',
              date: v.date,
              amount: allocated,
              daysSinceBill,
              interest: billInterest
            });

            remBalance -= allocated;
          }

          if (remBalance > 0) {
            const fallbackDays = p.overdueDays || 45;
            if (mode === 'TIERED') {
              const resTier = calculateTieredInterestForBill(remBalance, fallbackDays, slabs);
              partyInterest += resTier.interest;
            } else {
              const overdue = Math.max(0, fallbackDays - flatGrace);
              if (overdue > 0) {
                partyInterest += Math.round(remBalance * (flatRate / 100) * (overdue / 30));
              }
            }
          }
        } else {
          const days = p.overdueDays || 45;
          maxOverdueDays = days;
          if (mode === 'TIERED') {
            const resTier = calculateTieredInterestForBill(partyPrincipal, days, slabs);
            partyInterest = resTier.interest;
            partyCurrentSlab = resTier.currentSlab;
            partyNextSlab = resTier.nextSlab;
            daysUntilNextSlab = resTier.daysUntilNextSlab;
          } else {
            const overdue = Math.max(0, days - flatGrace);
            if (overdue > 0) {
              partyInterest = Math.round(partyPrincipal * (flatRate / 100) * (overdue / 30));
            }
          }
        }

        totalPrincipal += partyPrincipal;
        totalVyaaj += partyInterest;

        // Generate urgency incentive text for WhatsApp / UI
        let urgencyText = '';
        if (partyNextSlab && daysUntilNextSlab > 0 && daysUntilNextSlab <= 30) {
          urgencyText = `Rate increases from ${partyCurrentSlab.rate}% to ${partyNextSlab.rate}% in ${daysUntilNextSlab} days`;
        }

        resultList.push({
          partyCode: p.accountCode || code,
          partyName: p.name || 'Unknown Party',
          mobile: p.mobile || p.phone || p.mobileNo || '',
          village: p.station || p.village || p.city || p.address || '',
          principalBalance: partyPrincipal,
          maxOverdueDays,
          accruedVyaaj: partyInterest,
          totalPayable: partyPrincipal + partyInterest,
          currentSlab: partyCurrentSlab,
          nextSlab: partyNextSlab,
          daysUntilNextSlab,
          urgencyText,
          bills: overdueBills.slice(0, 10)
        });
      }
    }

    resultList.sort((a, b) => b.accruedVyaaj - a.accruedVyaaj);

    res.json({
      success: true,
      summary: {
        totalParties: resultList.length,
        totalPrincipal: Math.round(totalPrincipal),
        totalVyaaj: Math.round(totalVyaaj),
        grandTotal: Math.round(totalPrincipal + totalVyaaj),
        calculationMode: mode,
        slabs,
        activeRate: flatRate,
        gracePeriodDays: flatGrace
      },
      parties: resultList
    });
  } catch (err) {
    console.error('[InterestEngine Error]:', err.message);
    res.status(500).json({ success: false, error: err.message, parties: [], summary: {} });
  }
});

/**
 * POST /api/interest/cron/run-now
 * Manually trigger Monthly Closing Run
 */
router.post('/cron/run-now', async (req, res) => {
  try {
    const companyId = req.query.companyId || req.body?.companyId || req.query.companyCode || req.body?.companyCode || null;
    const result = await runMonthlyVyaajClosing({
      manual: true,
      triggerBy: req.user?.username || 'MANUAL_DASHBOARD',
      companyId
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/interest/cron/history
 */
router.get('/cron/history', (req, res) => {
  res.json({ success: true, history: getClosingHistory() });
});

/**
 * POST /api/interest/waive
 */
router.post('/waive', (req, res) => {
  const { partyCode, partyName, principal, accruedInterest, waiverAmount, settledAmount, note } = req.body;
  if (!partyCode || waiverAmount === undefined) {
    return res.status(400).json({ success: false, error: 'Party code and waiver amount are required' });
  }

  logWaiver({
    partyCode,
    partyName,
    principal: Number(principal) || 0,
    accruedInterest: Number(accruedInterest) || 0,
    waiverAmount: Number(waiverAmount) || 0,
    settledAmount: Number(settledAmount) || 0,
    note: note || 'Interest waiver settlement'
  });

  res.json({
    success: true,
    message: `Successfully recorded waiver of ₹${waiverAmount} for ${partyName || partyCode}`
  });
});

/**
 * GET /api/interest/waiver-logs
 */
router.get('/waiver-logs', (req, res) => {
  res.json({ success: true, logs: getWaiverLogs() });
});

/**
 * POST /api/interest/whatsapp-statement
 * Dispatches formal WhatsApp Vyaaj statement with urgency slab warning
 */
router.post('/whatsapp-statement', async (req, res) => {
  try {
    const { mobile, partyName, principal, accruedVyaaj, totalPayable, overdueDays, currentSlab, nextSlab, daysUntilNextSlab, upiVpa } = req.body;

    if (!mobile) {
      return res.status(400).json({ success: false, error: 'Customer mobile number is required' });
    }

    const cfg = getInterestConfig();
    const shop = cfg.shopName || 'Kisan Agro Center';
    const vpa = upiVpa || cfg.upiVpa || '';

    let upiSection = '';
    if (vpa) {
      upiSection = `\n📲 *Direct UPI Payment Link:*\nupi://pay?pa=${vpa}&am=${Math.round(totalPayable)}&pn=${encodeURIComponent(shop)}&tn=BILL-INTEREST\n`;
    }

    let urgencyNotice = '';
    if (nextSlab && daysUntilNextSlab > 0 && daysUntilNextSlab <= 30) {
      urgencyNotice = `\n⏳ *RATE INCREASE NOTICE:*\n⚠️ Your interest rate is scheduled to increase from *${currentSlab?.rate || 1.5}%* to *${nextSlab.rate}%* in *${daysUntilNextSlab} days*. Clear today to freeze penalty.\n`;
    }

    const message = `📋 *${shop.toUpperCase()} - OVERDUE INTEREST (ब्याज) STATEMENT*\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 *Customer:* ${partyName}\n` +
      `📅 *Date:* ${new Date().toLocaleDateString('en-IN')}\n` +
      `⏳ *Overdue Period:* ${overdueDays} Days\n` +
      `📈 *Current Slab:* ${currentSlab?.label || 'Overdue'} (${currentSlab?.rate || 1.5}% / month)\n\n` +
      `💵 *Principal Balance:* ₹${Math.round(principal).toLocaleString('en-IN')}\n` +
      `⚠️ *Accrued Vyaaj (Interest):* ₹${Math.round(accruedVyaaj).toLocaleString('en-IN')}\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `💰 *Total Amount Payable:* ₹${Math.round(totalPayable).toLocaleString('en-IN')}\n` +
      `━━━━━━━━━━━━━━━━━━━━${urgencyNotice}${upiSection}\n` +
      `🎁 *Special Settlement Offer:*\n` +
      `Pay your principal balance promptly to discuss a *100% Interest Waiver*.\n\n` +
      `Thank you,\n*${shop}*`;

    try {
      const whatsappService = require('../services/whatsappService');
      if (whatsappService && typeof whatsappService.sendMessage === 'function') {
        const cleanMobile = String(mobile).replace(/\D/g, '');
        const targetNumber = cleanMobile.startsWith('91') ? cleanMobile : '91' + cleanMobile;
        await whatsappService.sendMessage(targetNumber, message);
        return res.json({ success: true, message: 'WhatsApp statement sent successfully!' });
      }
    } catch (_) {}

    const cleanMobile = String(mobile).replace(/\D/g, '');
    const targetNumber = cleanMobile.startsWith('91') ? cleanMobile : '91' + cleanMobile;
    const waLink = `https://wa.me/${targetNumber}?text=${encodeURIComponent(message)}`;

    res.json({
      success: true,
      message: 'Generated WhatsApp statement link',
      waLink,
      rawMessage: message
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

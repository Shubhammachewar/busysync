const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const whatsappService = require('./whatsappService');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

const dataDir = path.join(__dirname, '..', '..', 'data');
const configPath = path.join(dataDir, 'interest_config.json');
const historyPath = path.join(dataDir, 'vyaaj_closing_history.json');
const waiverLogPath = path.join(dataDir, 'interest_waiver_logs.json');

function getConfig() {
  try {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch (_) {}
  return {
    monthlyRate: 1.5,
    gracePeriodDays: 30,
    calculationMode: 'TIERED',
    slabs: [
      { minDays: 0, maxDays: 30, rate: 0, label: 'Grace Period' },
      { minDays: 31, maxDays: 60, rate: 1.5, label: 'Standard Rate' },
      { minDays: 61, maxDays: 90, rate: 2.0, label: 'Overdue Penalty' },
      { minDays: 91, maxDays: 9999, rate: 2.5, label: 'High-Risk Penalty' }
    ],
    ownerPhone: '',
    shopName: '',
    autoCronEnabled: true
  };
}

function getClosingHistory() {
  try {
    if (fs.existsSync(historyPath)) {
      return JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    }
  } catch (_) {}
  return [];
}

function logClosing(runResult) {
  try {
    const list = getClosingHistory();
    list.unshift(runResult);
    fs.writeFileSync(historyPath, JSON.stringify(list.slice(0, 50), null, 2), 'utf8');
  } catch (_) {}
}

/**
 * Calculates interest for an individual bill using Tiered Stepped Slabs
 */
function calculateTieredInterestForBill(amount, daysSinceBill, slabs) {
  if (amount <= 0 || daysSinceBill <= 0) {
    return { interest: 0, currentSlab: slabs[0], nextSlab: slabs[1] || null, daysUntilNextSlab: 0 };
  }

  let totalInterest = 0;
  let currentSlab = slabs[0];
  let nextSlab = null;
  let daysUntilNextSlab = 0;

  for (let i = 0; i < slabs.length; i++) {
    const s = slabs[i];
    if (daysSinceBill >= s.minDays) {
      currentSlab = s;
      nextSlab = slabs[i + 1] || null;
      if (nextSlab) {
        daysUntilNextSlab = Math.max(0, nextSlab.minDays - daysSinceBill);
      }

      // Compute days in this specific slab
      const slabEffectiveDays = Math.min(daysSinceBill, s.maxDays) - s.minDays + 1;
      if (slabEffectiveDays > 0 && s.rate > 0) {
        totalInterest += Math.round(amount * (s.rate / 100) * (slabEffectiveDays / 30));
      }
    }
  }

  return {
    interest: totalInterest,
    currentSlab,
    nextSlab,
    daysUntilNextSlab
  };
}

/**
 * Core engine for executing Monthly Vyaaj Closing Run
 */
async function runMonthlyVyaajClosing({ manual = false, triggerBy = 'SYSTEM', companyId = null } = {}) {
  const cfg = getConfig();
  console.log(`[VyaajCron] Starting ${manual ? 'Manual' : 'Scheduled'} Monthly Closing Run...`);

  try {
    let targetCompany = null;
    if (companyId) {
      targetCompany = await prisma.company.findFirst({
        where: {
          OR: [
            { id: String(companyId) },
            { companyCode: String(companyId).trim().toUpperCase() }
          ]
        }
      });
    }
    if (!targetCompany) {
      targetCompany = await prisma.company.findFirst();
    }

    const compId = targetCompany ? targetCompany.id : null;
    const fyWhere = compId ? { companyId: compId } : {};
    const activeFy = await prisma.financialYear.findFirst({
      where: fyWhere,
      orderBy: { startDate: 'desc' }
    });
    const allowedFyIds = activeFy ? [activeFy.id] : [];
    const outstandingMap = await calculateOutstandingBalances(prisma, compId, allowedFyIds);

    const slabs = cfg.slabs || [
      { minDays: 0, maxDays: 30, rate: 0, label: 'Grace Period' },
      { minDays: 31, maxDays: 60, rate: 1.5, label: 'Standard Rate' },
      { minDays: 61, maxDays: 90, rate: 2.0, label: 'Overdue Penalty' },
      { minDays: 91, maxDays: 9999, rate: 2.5, label: 'High-Risk Penalty' }
    ];

    let totalPrincipal = 0;
    let totalVyaaj = 0;
    let partiesWithVyaajCount = 0;
    let highRiskCount = 0;
    let highRiskVyaaj = 0;
    const debitParties = [];
    const now = new Date();

    for (const [code, p] of Object.entries(outstandingMap || {})) {
      if (p.balance > 0.01) {
        let pPrincipal = p.balance;
        let pVyaaj = 0;
        let maxDays = p.overdueDays || 0;
        let partyCurrentSlab = slabs[0];
        let partyNextSlab = null;
        let minDaysToNext = 999;

        if (Array.isArray(p.vchs) && p.vchs.length > 0) {
          let remBal = pPrincipal;
          const sorted = [...p.vchs].sort((a, b) => new Date(b.date) - new Date(a.date));

          for (const v of sorted) {
            if (remBal <= 0) break;
            const allocated = Math.min(remBal, v.amt);
            const vDate = new Date(v.date);
            const days = Math.floor((now - vDate) / (1000 * 60 * 60 * 24));
            if (days > maxDays) maxDays = days;

            const res = calculateTieredInterestForBill(allocated, days, slabs);
            pVyaaj += res.interest;

            if (res.currentSlab && res.currentSlab.rate >= partyCurrentSlab.rate) {
              partyCurrentSlab = res.currentSlab;
              partyNextSlab = res.nextSlab;
              minDaysToNext = res.daysUntilNextSlab;
            }
            remBal -= allocated;
          }

          if (remBal > 0) {
            const fallbackDays = p.overdueDays || 45;
            const res = calculateTieredInterestForBill(remBal, fallbackDays, slabs);
            pVyaaj += res.interest;
          }
        } else {
          const days = p.overdueDays || 45;
          maxDays = days;
          const res = calculateTieredInterestForBill(pPrincipal, days, slabs);
          pVyaaj = res.interest;
          partyCurrentSlab = res.currentSlab;
          partyNextSlab = res.nextSlab;
          minDaysToNext = res.daysUntilNextSlab;
        }

        totalPrincipal += pPrincipal;
        totalVyaaj += pVyaaj;

        if (pVyaaj > 0) {
          partiesWithVyaajCount++;
        }
        if (maxDays > 90) {
          highRiskCount++;
          highRiskVyaaj += pVyaaj;
        }

        debitParties.push({
          partyCode: p.accountCode || code,
          partyName: p.name,
          mobile: p.mobile || p.mobileNo || p.phone,
          principal: pPrincipal,
          vyaaj: pVyaaj,
          maxDays,
          currentSlab: partyCurrentSlab,
          nextSlab: partyNextSlab,
          daysUntilNextSlab: minDaysToNext
        });
      }
    }

    // Recovered in last 30 days from waiver logs
    let recoveredLastMonth = 0;
    try {
      if (fs.existsSync(waiverLogPath)) {
        const waivers = JSON.parse(fs.readFileSync(waiverLogPath, 'utf8'));
        const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
        recoveredLastMonth = waivers
          .filter(w => new Date(w.timestamp).getTime() >= thirtyDaysAgo)
          .reduce((sum, w) => sum + (w.settledAmount || 0), 0);
      }
    } catch (_) {}

    const runResult = {
      id: 'RUN-' + Date.now(),
      runDate: new Date().toISOString(),
      type: manual ? 'MANUAL' : 'SCHEDULED_MONTHLY',
      companyId: compId,
      companyCode: targetCompany?.companyCode || await resolvePrimaryCompanyCode(prisma),
      triggerBy,
      totalParties: debitParties.length,
      partiesWithVyaaj: partiesWithVyaajCount,
      totalPrincipal: Math.round(totalPrincipal),
      totalVyaaj: Math.round(totalVyaaj),
      grandTotal: Math.round(totalPrincipal + totalVyaaj),
      recoveredLastMonth: Math.round(recoveredLastMonth),
      highRiskCount,
      highRiskVyaaj: Math.round(highRiskVyaaj),
      whatsappStatus: 'QUEUED'
    };

    // Format WhatsApp report for owner
    const shop = targetCompany?.name || cfg.shopName || 'BusySync Business';
    const message = `🏛️ *${shop.toUpperCase()} - MONTHLY VYAAJ CLOSING REPORT*\n` +
      `📅 *Closing Date:* ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} (08:00 AM)\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📊 *Executive Overview:*\n` +
      `• Total Debit Accounts: *${debitParties.length}*\n` +
      `• Accounts with Vyaaj: *${partiesWithVyaajCount}*\n` +
      `• Total Principal: *₹${Math.round(totalPrincipal).toLocaleString('en-IN')}*\n` +
      `• Total Accrued Vyaaj: *₹${Math.round(totalVyaaj).toLocaleString('en-IN')}*\n` +
      `• Grand Total Receivable: *₹${Math.round(totalPrincipal + totalVyaaj).toLocaleString('en-IN')}*\n` +
      `• Settled / Recovered (30d): *₹${Math.round(recoveredLastMonth).toLocaleString('en-IN')}*\n\n` +
      `🚨 *High-Risk Defaulters (>90d @ 2.5%):*\n` +
      `• *${highRiskCount} Parties* owe *₹${Math.round(highRiskVyaaj).toLocaleString('en-IN')}* in interest.\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `⚡ *Action Required:*\n` +
      `Open BusySync ➔ Operations ➔ Overdue Interest to review queue and blast 1-click settlement reminders.\n\n` +
      `_Automated by BusySync Vyaaj Supervisor_`;

    runResult.summaryMessage = message;

    // Send WhatsApp to owner if number configured
    if (cfg.ownerPhone) {
      try {
        const cleanPhone = String(cfg.ownerPhone).replace(/\D/g, '');
        const target = cleanPhone.startsWith('91') ? cleanPhone : '91' + cleanPhone;
        if (whatsappService && typeof whatsappService.sendMessage === 'function') {
          await whatsappService.sendMessage(target, message);
          runResult.whatsappStatus = 'SENT';
          console.log(`[VyaajCron] Owner WhatsApp report sent to ${target}`);
        } else {
          runResult.whatsappStatus = 'WHATSAPP_SERVICE_OFFLINE';
        }
      } catch (waErr) {
        runResult.whatsappStatus = 'FAILED: ' + waErr.message;
        console.warn('[VyaajCron] WhatsApp dispatch notice:', waErr.message);
      }
    }

    logClosing(runResult);
    return { success: true, runResult, parties: debitParties };
  } catch (err) {
    console.error('[VyaajCron Error]:', err.message);
    throw err;
  }
}

if (process.env.BUSYSYNC_ENABLE_CRONS === 'true') {
  cron.schedule('0 8 1 * *', async () => {
    const cfg = getConfig();
    if (cfg.autoCronEnabled !== false) {
      console.log('[VyaajCron] Triggering automatic 1st-of-month closing run...');
      try {
        await runMonthlyVyaajClosing({ manual: false, triggerBy: 'MONTHLY_CRON' });
      } catch (e) {
        console.error('[VyaajCron Failed]:', e.message);
      }
    }
  });
  console.log('[VyaajCron] Monthly Vyaaj Closing Cron scheduled for 1st of every month at 08:00 AM');
}

module.exports = {
  runMonthlyVyaajClosing,
  getClosingHistory,
  calculateTieredInterestForBill
};

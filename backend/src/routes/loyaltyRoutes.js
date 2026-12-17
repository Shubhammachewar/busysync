const { resolveCompanyAndFy, resolvePrimaryCompanyCode } = require('../utils/companyHelper');
const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

router.use(async (req, res, next) => {
  try {
    req.resolved = await resolveCompanyAndFy(prisma, { ...req.query, ...(req.body || {}) });
  } catch  {
    req.resolved = { companyId: null, accountWhere: {}, itemWhere: {} };
  }
  next();
});

const getOrCreateSettings = async (companyId = '') => {
  const effectiveCompId = (companyId && String(companyId).trim()) || await resolvePrimaryCompanyCode(prisma);
  let settings = await prisma.loyaltySettings.findFirst({
    where: effectiveCompId ? { companyId: effectiveCompId } : {}
  });
  if (!settings) {
    settings = await prisma.loyaltySettings.findFirst();
  }
  if (!settings) {
    settings = await prisma.loyaltySettings.create({
      data: { companyId: effectiveCompId, enabled: true, autoCalculateOnSync: false }
    });
  }
  return settings;
};

// ─── 1. Executive Loyalty Analytics & KPIs ──────────────────────────────────
router.get('/analytics', async (req, res) => {
  try {
    const compId = req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma);

    // 1. Fetch loyalty settings
    const settings = await getOrCreateSettings(compId);

    // 2. Fetch tiers
    let tiers = await prisma.loyaltyTier.findMany({
      orderBy: { minPoints: 'asc' }
    });

    // Seed default tiers if none exist
    if (tiers.length === 0) {
      const defaultTiers = [
        { name: 'Bronze Member', minPoints: 0, benefits: 'Standard earning rate (1x)', companyId: compId },
        { name: 'Silver Member', minPoints: 250, benefits: '1.1x Points multiplier + Early seasonal deals', companyId: compId },
        { name: 'Gold VIP', minPoints: 600, benefits: '1.25x Points + Priority billing & free delivery', companyId: compId },
        { name: 'Platinum Elite', minPoints: 1500, benefits: '1.5x Points + Exclusive agro-expert consulting', companyId: compId }
      ];
      for (const dt of defaultTiers) {
        try { await prisma.loyaltyTier.create({ data: dt }); } catch  {}
      }
      tiers = await prisma.loyaltyTier.findMany({ orderBy: { minPoints: 'asc' } });
    }

    // 3. Customer Loyalty Stats (Excluding non-customer system ledger accounts)
    let customers = await prisma.customerLoyalty.findMany({
      include: {
        account: { select: { name: true, mobileNo: true, parentGrp: true, address: true } },
        tier: { select: { id: true, name: true, minPoints: true } }
      },
      orderBy: { totalPoints: 'desc' }
    });

    const nonCustomerGroups = new Set([
      'duties & taxes', 'sale', 'purchase', 'stock-in-hand',
      'expenses (indirect/admn.)', 'expenses (direct/mfg.)',
      'fixed assets', 'provisions/expenses payable', 'income (indirect)',
      'profit & loss', 'current assets', 'capital account', 'bank accounts',
      'income (direct/opr.)', 'investments', 'unsecured loans', 'suspense account'
    ]);

    const isNonCustomer = (c) => {
      if (c.accountCode === '1' && (!c.account?.name || c.account.name.toLowerCase() === 'cash')) return true;
      const grp = (c.account?.parentGrp || '').toLowerCase().trim();
      const name = (c.account?.name || '').toLowerCase().trim();
      if (nonCustomerGroups.has(grp)) return true;
      if (name.includes('output') || name.includes('input') || name.includes('sgst') || name.includes('cgst') || name.includes('igst') || name.includes('sales of') || name.includes('round off')) return true;
      return false;
    };

    customers = customers.filter(c => !isNonCustomer(c));

    const totalMembers = customers.length;
    let totalActivePoints = 0;
    const tierCounts = {};
    tiers.forEach(t => { tierCounts[t.name] = 0; });
    tierCounts['Unranked'] = 0;

    customers.forEach(c => {
      totalActivePoints += (c.totalPoints || 0);
      const tierName = c.tier?.name || 'Unranked';
      tierCounts[tierName] = (tierCounts[tierName] || 0) + 1;
    });

    // 4. Transaction Stats
    const transactions = await prisma.loyaltyTransaction.findMany({
      take: 200,
      orderBy: { createdAt: 'desc' }
    });

    let totalPointsIssued = 0;
    let totalPointsRedeemed = 0;
    transactions.forEach(t => {
      if (t.pointsAdded > 0) totalPointsIssued += t.pointsAdded;
      else totalPointsRedeemed += Math.abs(t.pointsAdded);
    });

    // Map account names to recent 15 transactions
    const recentAccountCodes = [...new Set(transactions.slice(0, 15).map(t => t.accountCode))];
    const txAccounts = await prisma.account.findMany({
      where: { masterCode: { in: recentAccountCodes } },
      select: { masterCode: true, name: true, mobileNo: true }
    });
    const txAccMap = new Map(txAccounts.map(a => [a.masterCode, a]));

    const recentActivity = transactions.slice(0, 15).map(t => {
      const acc = txAccMap.get(t.accountCode);
      return {
        id: t.id,
        voucherId: t.voucherId,
        accountCode: t.accountCode,
        accountName: acc?.name || 'Customer (' + t.accountCode + ')',
        mobileNo: acc?.mobileNo || '',
        points: t.pointsAdded,
        type: t.pointsAdded >= 0 ? 'EARNED' : 'REDEEMED',
        date: t.createdAt
      };
    });

    // Estimated monetary value (1 Point = ₹1 base)
    const monetaryValue = totalActivePoints;

    res.json({
      settings,
      tiers,
      kpis: {
        totalMembers,
        totalActivePoints,
        totalPointsIssued,
        totalPointsRedeemed,
        monetaryValue,
        tierCounts
      },
      topMembers: customers.slice(0, 5).map(c => ({
        accountCode: c.accountCode,
        name: c.account?.name || 'Customer',
        mobileNo: c.account?.mobileNo || '',
        points: c.totalPoints,
        tier: c.tier?.name || 'Member'
      })),
      recentActivity
    });
  } catch (error) {
    console.error('Error fetching loyalty analytics:', error);
    res.status(500).json({ error: error.message });
  }
});

// ─── 2. Customer Directory & Leaderboard with Tier Progress ─────────────────
router.get('/customers', async (req, res) => {
  try {
    const compId = req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma);
    const { q, tierId } = req.query;

    const tiers = await prisma.loyaltyTier.findMany({
      where: compId ? { companyId: compId } : {},
      orderBy: { minPoints: 'asc' }
    });

    const whereClause = {};
    if (tierId && tierId !== 'all') {
      whereClause.tierId = parseInt(tierId);
    }

    let customers = await prisma.customerLoyalty.findMany({
      where: whereClause,
      include: { 
        account: { select: { masterCode: true, name: true, mobileNo: true, address: true, openingBal: true, parentGrp: true } },
        tier: { select: { id: true, name: true, minPoints: true, benefits: true } }
      },
      orderBy: { totalPoints: 'desc' }
    });

    const nonCustomerGroups = new Set([
      'duties & taxes', 'sale', 'purchase', 'stock-in-hand',
      'expenses (indirect/admn.)', 'expenses (direct/mfg.)',
      'fixed assets', 'provisions/expenses payable', 'income (indirect)',
      'profit & loss', 'current assets', 'capital account', 'bank accounts',
      'income (direct/opr.)', 'investments', 'unsecured loans', 'suspense account'
    ]);

    const isNonCustomer = (c) => {
      if (c.accountCode === '1' && (!c.account?.name || c.account.name.toLowerCase() === 'cash')) return true;
      const grp = (c.account?.parentGrp || '').toLowerCase().trim();
      const name = (c.account?.name || '').toLowerCase().trim();
      if (nonCustomerGroups.has(grp)) return true;
      if (name.includes('output') || name.includes('input') || name.includes('sgst') || name.includes('cgst') || name.includes('igst') || name.includes('sales of') || name.includes('round off')) return true;
      return false;
    };

    customers = customers.filter(c => !isNonCustomer(c));

    if (q && q.trim()) {
      const search = q.toLowerCase().trim();
      customers = customers.filter(c => 
        (c.account?.name || '').toLowerCase().includes(search) ||
        (c.account?.mobileNo || '').includes(search) ||
        (c.accountCode || '').includes(search)
      );
    }

    // Enrich with next tier progress
    const enriched = customers.map(c => {
      const curTier = c.tier;
      let nextTier = null;
      let pointsToNext = 0;
      let progressPercent = 100;

      for (const t of tiers) {
        if (t.minPoints > c.totalPoints) {
          nextTier = t;
          pointsToNext = Math.max(0, t.minPoints - c.totalPoints);
          const prevPoints = curTier ? curTier.minPoints : 0;
          const range = t.minPoints - prevPoints;
          progressPercent = range > 0 ? Math.min(100, Math.round(((c.totalPoints - prevPoints) / range) * 100)) : 0;
          break;
        }
      }

      return {
        id: c.id,
        accountCode: c.accountCode,
        name: c.account?.name || 'Customer ' + c.accountCode,
        mobileNo: c.account?.mobileNo || '',
        address: c.account?.address || '',
        totalPoints: c.totalPoints,
        tier: curTier?.name || 'Bronze Member',
        tierId: curTier?.id || null,
        tierBenefits: curTier?.benefits || 'Standard perks',
        nextTier: nextTier ? nextTier.name : 'Max Tier Achieved 🏆',
        pointsToNext,
        progressPercent,
        updatedAt: c.updatedAt
      };
    });

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── 3. Single Customer Loyalty Deep-Dive Profile ───────────────────────────
router.get('/customers/:accountCode', async (req, res) => {
  try {
    const { accountCode } = req.params;
    const compId = req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma);

    const account = await prisma.account.findUnique({
      where: { masterCode: accountCode }
    });
    if (!account) return res.status(404).json({ error: 'Customer account not found' });

    let loyalty = await prisma.customerLoyalty.findUnique({
      where: { accountCode },
      include: { tier: true }
    });

    if (!loyalty) {
      loyalty = await prisma.customerLoyalty.create({
        data: { accountCode, totalPoints: 0 },
        include: { tier: true }
      });
    }

    const tiers = await prisma.loyaltyTier.findMany({
      where: { companyId: compId },
      orderBy: { minPoints: 'asc' }
    });

    // Calculate next tier
    let nextTier = null;
    let pointsToNext = 0;
    let progressPercent = 100;
    for (const t of tiers) {
      if (t.minPoints > loyalty.totalPoints) {
        nextTier = t;
        pointsToNext = t.minPoints - loyalty.totalPoints;
        const prevPoints = loyalty.tier ? loyalty.tier.minPoints : 0;
        const range = t.minPoints - prevPoints;
        progressPercent = range > 0 ? Math.min(100, Math.round(((loyalty.totalPoints - prevPoints) / range) * 100)) : 0;
        break;
      }
    }

    // Fetch history
    const transactions = await prisma.loyaltyTransaction.findMany({
      where: { accountCode },
      orderBy: { createdAt: 'desc' },
      take: 50
    });

    // Fetch associated vouchers
    const voucherIds = transactions.map(t => parseInt(t.voucherId)).filter(id => !isNaN(id));
    const vouchers = await prisma.voucher.findMany({
      where: { id: { in: voucherIds } },
      select: { id: true, vchNo: true, date: true, type: true, totalAmt: true }
    });
    const vchMap = new Map(vouchers.map(v => [String(v.id), v]));

    const history = transactions.map(t => {
      const v = vchMap.get(t.voucherId);
      return {
        id: t.id,
        voucherId: t.voucherId,
        vchNo: v ? v.vchNo : t.voucherId,
        date: v ? v.date : t.createdAt,
        type: v ? v.type : (t.pointsAdded >= 0 ? 'BONUS_REWARD' : 'MANUAL_REDEMPTION'),
        voucherAmount: v ? v.totalAmt : 0,
        points: t.pointsAdded,
        description: t.pointsAdded >= 0 ? `Earned +${t.pointsAdded} Points` : `Redeemed ${t.pointsAdded} Points`
      };
    });

    res.json({
      account,
      loyalty: {
        totalPoints: loyalty.totalPoints,
        tier: loyalty.tier?.name || 'Bronze Member',
        tierId: loyalty.tier?.id,
        tierBenefits: loyalty.tier?.benefits || 'Standard perks',
        nextTier: nextTier ? nextTier.name : 'Max Tier Achieved 🏆',
        pointsToNext,
        progressPercent,
        history
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── 4. Manual Point Adjustment (Credit / Debit) ───────────────────────────
router.post('/adjust-points', async (req, res) => {
  try {
    const { accountCode, points, reason, type = 'ADJUSTMENT' } = req.body || {};
    if (!accountCode) return res.status(400).json({ error: 'Account code is required' });
    const pts = Number(points);
    if (isNaN(pts) || pts === 0) return res.status(400).json({ error: 'Valid non-zero points value is required' });

    const compId = req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma);

    let loyalty = await prisma.customerLoyalty.findUnique({ where: { accountCode } });
    if (!loyalty) {
      loyalty = await prisma.customerLoyalty.create({ data: { accountCode, totalPoints: 0 } });
    }

    const newTotal = Math.max(0, loyalty.totalPoints + pts);

    // Create unique pseudo transaction record
    const pseudoVchId = `MANUAL-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    await prisma.loyaltyTransaction.create({
      data: {
        voucherId: pseudoVchId,
        accountCode,
        pointsAdded: pts
      }
    });

    // Check tier upgrade / downgrade
    const tiers = await prisma.loyaltyTier.findMany({
      where: { companyId: compId },
      orderBy: { minPoints: 'desc' }
    });
    const newTier = tiers.find(t => newTotal >= t.minPoints) || null;

    await prisma.customerLoyalty.update({
      where: { accountCode },
      data: {
        totalPoints: newTotal,
        tierId: newTier ? newTier.id : null
      }
    });

    res.json({
      success: true,
      newTotalPoints: newTotal,
      tier: newTier?.name || 'Bronze Member',
      message: `Successfully ${pts > 0 ? 'credited +' + pts : 'deducted ' + pts} points! New balance: ${newTotal} pts.`
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── 5. Item Rules Management ──────────────────────────────────────────────
router.get('/rules', async (req, res) => {
  try {
    const rules = await prisma.loyaltyRule.findMany({
      include: { item: { select: { name: true, parentGrp: true, companyId: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json(rules);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/items', async (req, res) => {
  try {
    const items = await prisma.item.findMany({
      where: req.resolved ? req.resolved.itemWhere : {},
      select: { itemCode: true, name: true, parentGrp: true },
      orderBy: { name: 'asc' }
    });
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/rules', async (req, res) => {
  try {
    const { itemCode, pointsPerUnit, pointsPerAmount, isActive } = req.body || {};
    const item = await prisma.item.findUnique({ where: { itemCode } });
    if (!item) return res.status(404).json({ error: 'Item not found' });

    const rule = await prisma.loyaltyRule.upsert({
      where: { itemCode },
      update: { 
        pointsPerUnit: Number(pointsPerUnit) || 0, 
        pointsPerAmount: Number(pointsPerAmount) || 0,
        isActive: isActive !== undefined ? isActive : true 
      },
      create: { 
        itemCode, 
        pointsPerUnit: Number(pointsPerUnit) || 0, 
        pointsPerAmount: Number(pointsPerAmount) || 0,
        isActive: isActive !== undefined ? isActive : true 
      }
    });
    res.json(rule);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/rules/:itemCode', async (req, res) => {
  try {
    await prisma.loyaltyRule.delete({ where: { itemCode: req.params.itemCode } });
    res.json({ success: true, message: 'Item rule deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── 6. Tier Management ────────────────────────────────────────────────────
router.get('/tiers', async (req, res) => {
  try {
    const compId = req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma);
    let tiers = await prisma.loyaltyTier.findMany({
      include: {
        _count: { select: { customers: true } }
      },
      orderBy: { minPoints: 'asc' }
    });

    if (tiers.length === 0) {
      const defaultTiers = [
        { name: 'Bronze Member', minPoints: 0, benefits: 'Standard earning rate (1x)', companyId: compId },
        { name: 'Silver Member', minPoints: 250, benefits: '1.1x Points multiplier + Early seasonal deals', companyId: compId },
        { name: 'Gold VIP', minPoints: 600, benefits: '1.25x Points + Priority billing & free delivery', companyId: compId },
        { name: 'Platinum Elite', minPoints: 1500, benefits: '1.5x Points + Exclusive agro-expert consulting', companyId: compId }
      ];
      for (const dt of defaultTiers) {
        try { await prisma.loyaltyTier.create({ data: dt }); } catch  {}
      }
      tiers = await prisma.loyaltyTier.findMany({
        include: {
          _count: { select: { customers: true } }
        },
        orderBy: { minPoints: 'asc' }
      });
    }

    res.json(tiers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/tiers', async (req, res) => {
  try {
    const { id, name, minPoints, benefits, companyId } = req.body || {};
    const compId = companyId || req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma);
    let tier;
    if (id) {
      tier = await prisma.loyaltyTier.update({
        where: { id: parseInt(id) },
        data: { name, minPoints: Number(minPoints), benefits }
      });
    } else {
      tier = await prisma.loyaltyTier.create({
        data: { name, minPoints: Number(minPoints), benefits, companyId: compId }
      });
    }
    res.json(tier);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/tiers/:id', async (req, res) => {
  try {
    await prisma.loyaltyTier.delete({ where: { id: parseInt(req.params.id) } });
    res.json({ success: true, message: 'Tier deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── 7. Loyalty Settings ───────────────────────────────────────────────────
router.get('/settings', async (req, res) => {
  try {
    const compId = req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma);
    const settings = await getOrCreateSettings(compId);
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/settings', async (req, res) => {
  try {
    const { messageTemplate, startDate, globalPointsPerAmount, enabled, autoCalculateOnSync } = req.body || {};
    const updateData = {};
    if (messageTemplate !== undefined) updateData.messageTemplate = messageTemplate;
    if (enabled !== undefined) updateData.enabled = Boolean(enabled);
    if (autoCalculateOnSync !== undefined) updateData.autoCalculateOnSync = Boolean(autoCalculateOnSync);
    if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
    if (globalPointsPerAmount !== undefined) updateData.globalPointsPerAmount = parseFloat(globalPointsPerAmount) || 0;

    let existing = await prisma.loyaltySettings.findFirst();
    let settings;
    if (existing) {
      settings = await prisma.loyaltySettings.update({
        where: { id: existing.id },
        data: updateData
      });
    } else {
      settings = await prisma.loyaltySettings.create({
        data: {
          companyId: req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma),
          enabled: true,
          autoCalculateOnSync: false,
          ...updateData
        }
      });
    }
    res.json(settings);
  } catch (error) {
    console.error('Error saving loyalty settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// ─── 8. Send WhatsApp Loyalty Statement to Customer ────────────────────────
router.post('/notify-customer', async (req, res) => {
  try {
    const { accountCode, customMessage } = req.body || {};
    if (!accountCode) return res.status(400).json({ error: 'Account code is required' });

    const account = await prisma.account.findUnique({ where: { masterCode: accountCode } });
    if (!account || !account.mobileNo) {
      return res.status(400).json({ error: 'Customer mobile number not found in directory' });
    }

    const loyalty = await prisma.customerLoyalty.findUnique({
      where: { accountCode },
      include: { tier: true }
    });

    const settings = await prisma.loyaltySettings.findFirst();
    const company = await prisma.company.findFirst();
    const compName = company?.name || 'our firm';

    let text = customMessage || settings?.messageTemplate || 
      `*LOYALTY REWARDS STATEMENT*\n\nDear *{{name}}*,\n\nThank you for choosing *${compName}*! Here is your current rewards status:\n\n⭐ *Active Points Balance:* {{totalPoints}} Points\n🏆 *Membership Tier:* {{tier}}\n🎁 *Perks:* {{benefits}}\n\nRedeem your points on your next purchase for exclusive discounts & rewards!`;

    text = text.replace(/{{name}}/g, account.name)
               .replace(/{{totalPoints}}/g, String(loyalty?.totalPoints || 0))
               .replace(/{{tier}}/g, loyalty?.tier?.name || 'Bronze Member')
               .replace(/{{benefits}}/g, loyalty?.tier?.benefits || 'Standard perks')
               .replace(/{{companyName}}/g, compName);

    const whatsappService = require('../services/whatsappService');
    const result = await whatsappService.sendMessage(account.mobileNo, text);

    res.json({
      success: true,
      recipient: account.name,
      mobileNo: account.mobileNo,
      message: 'Loyalty statement sent via WhatsApp successfully!'
    });
  } catch (error) {
    console.error('Error sending loyalty notification:', error);
    res.status(500).json({ error: error.message });
  }
});

// ─── 9. Test Notification ──────────────────────────────────────────────────
router.post('/settings/test', async (req, res) => {
  try {
    const { mobileNo, messageTemplate } = req.body || {};
    if (!mobileNo) return res.status(400).json({ error: 'Mobile number is required' });

    let text = messageTemplate || "Hello {{name}}, you have earned {{points}} loyalty points on your recent purchase! Your total points: {{totalPoints}}. You are now a {{tier}} member. Thanks for shopping with us!";
    text = text.replace(/{{name}}/g, 'Test Customer')
               .replace(/{{points}}/g, '50')
               .replace(/{{totalPoints}}/g, '250')
               .replace(/{{tier}}/g, 'Gold VIP')
               .replace(/{{companyName}}/g, 'BusySync ERP');

    const whatsappService = require('../services/whatsappService');
    await whatsappService.sendMessage(mobileNo, text);

    res.json({ success: true, message: 'Test WhatsApp message sent!' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── 10. Manual Loyalty Recalculation ──────────────────────────────────────
router.post('/recalculate', async (req, res) => {
  try {
    const SyncEngine = require('../services/syncEngine');
    const compId = req.resolved?.companyId || await resolvePrimaryCompanyCode(prisma);

    const settings = await prisma.loyaltySettings.findUnique({ where: { companyId: compId } });
    if (settings && settings.enabled === false) {
      return res.json({ success: false, disabled: true, message: 'Loyalty calculation system is currently DISABLED in Settings.' });
    }

    // 1. Clear old transactions and customer point balances
    await prisma.loyaltyTransaction.deleteMany({});
    await prisma.customerLoyalty.deleteMany({});
    
    // 2. Trigger calculation engine
    const engine = new SyncEngine();
    await engine.processLoyalty(compId, true);

    const progressEmitter = require('../services/progressEmitter');
    progressEmitter.emit('progress', { progress: 100, message: 'Loyalty recalculation complete!' });

    res.json({ success: true, message: 'All customer loyalty points and VIP tiers recalculated successfully!' });
  } catch (error) {
    console.error('Recalculation error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

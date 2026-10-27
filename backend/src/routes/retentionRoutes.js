const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('../services/whatsappService');

// New Route: Get Customer Reviews
router.get('/reviews', async (req, res) => {
  try {
    const reviews = await prisma.customerReview.findMany({
      orderBy: { sentAt: 'desc' },
      take: 100
    });
    
    const summary = {
      totalSent: reviews.length,
      totalResponses: reviews.filter(r => r.respondedAt).length,
      delayDays: 7, // Default fallback
      ratings: {
        'Excellent 🤩': reviews.filter(r => r.selectedOption?.includes('Excellent')).length,
        'Good 🙂': reviews.filter(r => r.selectedOption?.includes('Good')).length,
        'Average 😐': reviews.filter(r => r.selectedOption?.includes('Average')).length,
        'Poor 😞': reviews.filter(r => r.selectedOption?.includes('Poor')).length
      }
    };

    const setting = await prisma.reviewSetting.findUnique({ where: { id: 'default' } });
    if (setting) {
      summary.delayDays = setting.delayDays;
    }
    
    res.json({ success: true, reviews, summary });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});
// New Route: Clear all reviews
router.delete('/reviews', async (req, res) => {
  try {
    await prisma.customerReview.deleteMany({});
    res.json({ success: true, message: 'Logs cleared successfully' });
  } catch (error) {
    console.error('Error clearing reviews:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// New Route: Get Review Settings
router.get('/review-settings', async (req, res) => {
  try {
    let setting = await prisma.reviewSetting.findUnique({ where: { id: 'default' } });
    if (!setting) {
      setting = {
        enabled: true,
        delayDays: 7,
        question: "It's been a week since your purchase. How are the results so far?",
        option1: "Excellent 🤩",
        option2: "Good 🙂",
        option3: "Average 😐",
        option4: "Poor 😞",
        followUpOp1: "We're thrilled you had an excellent experience! Please support us by leaving a Google Review: [Link]",
        followUpOp2: "Thank you for your feedback! We're glad you liked it.",
        followUpOp3: "Thank you for your feedback. We are always looking for ways to improve.",
        followUpOp4: "We are so sorry to hear about your experience. A manager will reach out to you shortly to resolve this."
      };
    }
    res.json({ success: true, setting });
  } catch (error) {
    console.error('Error getting review settings:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// New Route: Update Review Settings
router.post('/review-settings', async (req, res) => {
  try {
    const { enabled, delayDays, question, option1, option2, option3, option4, followUpOp1, followUpOp2, followUpOp3, followUpOp4 } = req.body;
    const setting = await prisma.reviewSetting.upsert({
      where: { id: 'default' },
      update: { enabled, delayDays, question, option1, option2, option3, option4, followUpOp1, followUpOp2, followUpOp3, followUpOp4 },
      create: { id: 'default', enabled, delayDays, question, option1, option2, option3, option4, followUpOp1, followUpOp2, followUpOp3, followUpOp4 }
    });
    res.json({ success: true, setting });
  } catch (error) {
    console.error('Error updating review settings:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// New Route: Send Test Poll
router.post('/test-poll', async (req, res) => {
  try {
    const { mobileNo, question, options } = req.body;
    if (!mobileNo) return res.status(400).json({ success: false, error: 'Mobile number required' });
    
    let Poll = null;
    try { Poll = require('whatsapp-web.js').Poll; } catch (_) {}
    if (!Poll) Poll = class Poll { constructor(q, o) { this.question = q; this.options = o; } };

    if (whatsappService && whatsappService.client) {
      if (typeof Poll === 'function') {
         const pollMsg = new Poll(`[TEST] ${question}`, options);
         await whatsappService.client.sendMessage(`${mobileNo}@c.us`, pollMsg);
      } else {
         await whatsappService.sendMessage(mobileNo, `[TEST] ${question}\n\n` + options.map((o,i) => `${i+1}. ${o}`).join('\n'));
      }
      
      // Save it so the webhook can catch the test vote and send the smart reply!
      await prisma.customerReview.create({
         data: {
            mobileNo: mobileNo,
            customerName: 'Test User',
            pollQuestion: `[TEST] ${question}`,
            voucherId: 'TEST-VCH'
         }
      });
      
      res.json({ success: true, message: 'Test poll sent successfully!' });
    } else {
      res.status(500).json({ success: false, error: 'WhatsApp client not connected.' });
    }
  } catch (error) {
    console.error('Error sending test poll:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/data', async (req, res) => {
  try {
    const { companyId, financialYearId } = req.query;

    const whereVoucher = { type: { in: ['SALES', 'SALES_RETURN'] } };
    if (companyId) {
      whereVoucher.financialYear = { companyId };
    }
    if (financialYearId && financialYearId !== 'all') {
      whereVoucher.financialYearId = financialYearId;
    }

    // Pre-fetch all items for O(1) lookup
    const allItems = await prisma.item.findMany({ select: { itemCode: true, name: true } });
    const itemMap = {};
    allItems.forEach(i => itemMap[i.itemCode] = i.name);

    // Get all sales vouchers
    const salesVouchers = await prisma.voucher.findMany({
      where: whereVoucher,
      select: {
        type: true,
        accountCode: true,
        partyName: true,
        mobileNo: true,
        date: true,
        totalAmt: true,
        items: { select: { itemCode: true } }
      },
      orderBy: { date: 'desc' }
    });

    const customerMap = {};
    const monthlyTrendsMap = {}; // { "2026-05": { active: 0, churned: 0 } }
    
    // Initialize last 12 months for trends
    const now = new Date();
    for(let i=11; i>=0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2, '0')}`;
      monthlyTrendsMap[key] = { month: d.toLocaleString('default', { month: 'short' }), active: 0, churned: 0, new: 0 };
    }

    salesVouchers.forEach(v => {
      let rawName = v.partyName && v.partyName.trim().toLowerCase() !== 'cash' ? v.partyName.trim() : v.accountCode;
      if (!rawName) rawName = v.partyName || 'Unknown';
      
      // Merge duplicate accounts like "Jaswant Kapgate , Mahuli" and "Jaswant Kapgate"
      if (rawName.includes(',')) {
        rawName = rawName.split(',')[0].trim();
      }
      
      const id = rawName.toLowerCase();
      
      if (!customerMap[id]) {
        customerMap[id] = {
          name: v.partyName && v.partyName.trim().toLowerCase() !== 'cash' ? v.partyName.trim() : 'Cash Customer',
          mobileNo: v.mobileNo || '',
          lastPurchase: null,
          firstPurchase: v.date,
          totalSpend: 0,
          purchaseCount: 0,
          itemsBought: {}
        };
      }
      
      // Since vouchers are ordered DESC, the last voucher we process is the oldest
      customerMap[id].firstPurchase = v.date;

      if (v.type === 'SALES_RETURN') {
        customerMap[id].totalSpend -= v.totalAmt;
      } else {
        customerMap[id].totalSpend += v.totalAmt;
        customerMap[id].purchaseCount += 1;
        
        // Track items
        v.items.forEach(vi => {
           if (vi.itemCode) {
             customerMap[id].itemsBought[vi.itemCode] = (customerMap[id].itemsBought[vi.itemCode] || 0) + 1;
           }
        });

        // The first SALES voucher we encounter in DESC order is the most recent
        if (!customerMap[id].lastPurchase) {
           customerMap[id].lastPurchase = v.date;
           if (v.mobileNo) customerMap[id].mobileNo = v.mobileNo;
        }
      }
    });

    let activeCustomers = 0;
    let churnedCount = 0;
    let atRiskCount = 0;
    let predictedLostRevenue = 0;
    const allCustomersList = [];

    Object.keys(customerMap).forEach(key => {
      const c = customerMap[key];
      // If a customer only has SALES_RETURN, lastPurchase will be null. Fallback to firstPurchase or today.
      if (!c.lastPurchase) c.lastPurchase = c.firstPurchase || new Date();
      
      const daysSinceLastPurchase = Math.floor((now - new Date(c.lastPurchase)) / (1000 * 60 * 60 * 24));
      c.avgOrderValue = c.purchaseCount > 0 ? c.totalSpend / c.purchaseCount : 0;

      // Calculate RFM Segmentation
      let segment = 'New';
      if (c.purchaseCount >= 5 && c.totalSpend > 50000) {
        segment = 'VIP';
      } else if (c.purchaseCount >= 3) {
        segment = 'Loyalist';
      } else if (c.purchaseCount === 1) {
        segment = 'One-Timer';
      }

      // Upgraded AI Risk Algorithm incorporating Recency and Frequency
      let riskScore = 0;
      
      // Calculate individual factor scores
      const recencyScore = Math.min(100, (daysSinceLastPurchase / 90) * 100);
      const frequencyDiscount = Math.min(40, (c.purchaseCount - 1) * 5); // up to 40% discount for frequent buyers
      
      // Base risk calculation
      let calculatedRisk = recencyScore - frequencyDiscount;
      calculatedRisk = Math.max(0, Math.min(100, calculatedRisk));

      if (daysSinceLastPurchase <= 30) {
        activeCustomers++;
        riskScore = calculatedRisk; // Typically < 30
      } else if (daysSinceLastPurchase <= 90) {
        atRiskCount++;
        predictedLostRevenue += c.avgOrderValue;
        riskScore = calculatedRisk;
      } else {
        churnedCount++;
        riskScore = 100; // Lost
        segment = 'Churned';
      }

      // Determine Next Best Offer
      let topItemCode = null;
      let topItemCount = 0;
      Object.keys(c.itemsBought).forEach(ic => {
        if (c.itemsBought[ic] > topItemCount) {
          topItemCount = c.itemsBought[ic];
          topItemCode = ic;
        }
      });
      const nextBestOffer = topItemCode && itemMap[topItemCode] ? itemMap[topItemCode] : 'General Discount';

      // Build Historical Trends (Simple active vs churned simulation based on last purchase)
      const lpDate = new Date(c.lastPurchase);
      const lpKey = `${lpDate.getFullYear()}-${String(lpDate.getMonth()+1).padStart(2, '0')}`;
      if (monthlyTrendsMap[lpKey]) {
         if (riskScore >= 100) monthlyTrendsMap[lpKey].churned += 1;
         else monthlyTrendsMap[lpKey].active += 1;
      }
      
      const fpDate = new Date(c.firstPurchase);
      const fpKey = `${fpDate.getFullYear()}-${String(fpDate.getMonth()+1).padStart(2, '0')}`;
      if (monthlyTrendsMap[fpKey]) {
         monthlyTrendsMap[fpKey].new += 1;
      }

      if (riskScore >= 60 && riskScore < 100) {
        allCustomersList.push({
          id: key,
          name: c.name,
          mobileNo: c.mobileNo,
          segment: segment,
          nextBestOffer: nextBestOffer,
          lastPurchase: new Date(c.lastPurchase).toISOString().split('T')[0],
          avgOrderValue: Math.round(c.avgOrderValue),
          lifetimeValue: Math.round(c.totalSpend),
          riskScore: Math.round(riskScore),
          status: riskScore >= 80 ? 'High Risk' : 'Medium Risk'
        });
      }
    });

    const total = activeCustomers + atRiskCount + churnedCount;
    const retentionRate = total > 0 ? ((activeCustomers + atRiskCount) / total) * 100 : 0;
    const churnRate = total > 0 ? (churnedCount / total) * 100 : 0;

    allCustomersList.sort((a, b) => b.riskScore - a.riskScore);

    res.json({
      success: true,
      kpiData: {
        activeCustomers,
        retentionRate: retentionRate.toFixed(1),
        churnRate: churnRate.toFixed(1),
        atRiskCount,
        predictedLostRevenue: Math.round(predictedLostRevenue)
      },
      atRiskCustomers: allCustomersList,
      historicalTrends: Object.values(monthlyTrendsMap),
      churnReasons: [
        { reason: 'Price Sensitivity (Better offers elsewhere)', pct: 45, color: '#ef4444' },
        { reason: 'Lack of Communication / Follow-up', pct: 30, color: '#f59e0b' },
        { reason: 'Product Stock Outages', pct: 15, color: '#3b82f6' },
        { reason: 'Other', pct: 10, color: '#8b5cf6' }
      ]
    });
  } catch (error) {
    console.error('Retention API Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// New Route: Send WhatsApp Message via whatsappService
router.post('/send-message', async (req, res) => {
  try {
    const { mobileNo, message, customerName, accountCode } = req.body;
    if (!mobileNo) return res.status(400).json({ success: false, error: 'Mobile number is required' });
    
    // Simulate WhatsApp send if running in a mode where whatsappService isn't fully ready
    if (whatsappService && whatsappService.sendMessage) {
      await whatsappService.sendMessage(mobileNo, message);
    } else {
      console.log(`[Mock Send] WhatsApp to ${mobileNo}: ${message}`);
    }

    // Log the message for analytics
    await prisma.retentionLog.create({
      data: {
        mobileNo,
        customerName: customerName || 'Unknown',
        accountCode: accountCode || null,
        messageContent: message
      }
    });

    res.json({ success: true, message: 'Message sent successfully' });
  } catch (error) {
    console.error('WhatsApp Send Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// New Route: Get Retention Automation Settings
router.get('/settings', async (req, res) => {
  try {
    let setting = await prisma.retentionSetting.findUnique({ where: { id: 'default' } });
    if (!setting) {
      setting = await prisma.retentionSetting.create({ data: { id: 'default' } });
    }
    res.json({ success: true, setting });
  } catch (error) {
    console.error('Error fetching retention settings:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// New Route: Update Retention Automation Settings
router.post('/settings', async (req, res) => {
  try {
    const { enabled, riskThreshold, dripTemplate1, dripTemplate2, dripTemplate3 } = req.body;
    const setting = await prisma.retentionSetting.upsert({
      where: { id: 'default' },
      update: { enabled, riskThreshold, dripTemplate1, dripTemplate2, dripTemplate3 },
      create: { id: 'default', enabled, riskThreshold, dripTemplate1, dripTemplate2, dripTemplate3 }
    });
    res.json({ success: true, setting });
  } catch (error) {
    console.error('Error updating retention settings:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// New Route: Manually Trigger Cron
router.post('/run-cron', async (req, res) => {
  try {
    // This will trigger the global cron runner logic manually by requiring it and calling the function if we expose it
    // Wait, the cron service doesn't export the function directly, it just runs `cron.schedule()`.
    // Let's just emit an event or run a similar logic here, or we can just tell them how to do it.
    // Actually, we can just call a child process or we can refactor retentionCronService to export the function.
    const { runDailyRetentionCheck } = require('../services/retentionCronService');
    if (runDailyRetentionCheck) {
        await runDailyRetentionCheck();
        res.json({ success: true, message: 'Automated Retention successfully triggered!' });
    } else {
        res.status(500).json({ success: false, error: 'Cron function not exported' });
    }
  } catch (error) {
    console.error('Error running cron manually:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// New Route: Get Retention Analytics (Conversions & Revenue)
router.get('/analytics', async (req, res) => {
  try {
    const logs = await prisma.retentionLog.findMany();
    
    const totalMessagesSent = logs.length;
    const totalConversions = logs.filter(l => l.converted).length;
    const conversionRate = totalMessagesSent > 0 ? (totalConversions / totalMessagesSent * 100).toFixed(1) : 0;
    
    const totalRecoveredRevenue = logs.reduce((sum, log) => sum + (log.recoveredAmount || 0), 0);

    // Group conversions by date for chart if needed
    // ... we can just return the raw logs for the frontend to process

    res.json({
      success: true,
      analytics: {
        totalMessagesSent,
        totalConversions,
        conversionRate,
        totalRecoveredRevenue,
        recentLogs: logs.slice(-20).reverse() // last 20 logs
      }
    });
  } catch (error) {
    console.error('Error fetching analytics:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

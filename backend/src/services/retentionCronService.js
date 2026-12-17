const cron = require('node-cron');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('./whatsappService');

// Run everyday at 10:00 AM
const runDailyRetentionCheck = async () => {
  try {
    const setting = await prisma.retentionSetting.findUnique({ where: { id: 'default' } });
    
    // ----------------------------------------------------
    // PART 1: SEND CUSTOMER FEEDBACK POLLS (7 DAYS POST-PURCHASE)
    // ----------------------------------------------------
    console.log('[RetentionCron] Checking for 7-day post-purchase feedback...');
    try {
       const revSetting = await prisma.reviewSetting.findUnique({ where: { id: 'default' } });
       
       if (!revSetting || revSetting.enabled) {
         const delayDays = revSetting?.delayDays !== undefined ? revSetting.delayDays : 7;
         if (delayDays > 0) {
           const question = revSetting?.question || "It's been a week since your purchase. How are the results so far?";
           const options = [
             revSetting?.option1 || 'Excellent 🤩',
             revSetting?.option2 || 'Good 🙂',
             revSetting?.option3 || 'Average 😐',
             revSetting?.option4 || 'Poor 😞'
           ].filter(Boolean);
           const sevenDaysAgoStart = new Date();
           sevenDaysAgoStart.setDate(sevenDaysAgoStart.getDate() - delayDays);
           sevenDaysAgoStart.setHours(0,0,0,0);
           
           const sevenDaysAgoEnd = new Date(sevenDaysAgoStart);
           sevenDaysAgoEnd.setHours(23,59,59,999);
           
           const reviewVouchers = await prisma.voucher.findMany({
              where: { 
                 type: 'SALES', 
                 date: { gte: sevenDaysAgoStart, lte: sevenDaysAgoEnd },
                 mobileNo: { not: null, not: '' }
              }
           });
       
       const reviewMap = {};
       reviewVouchers.forEach(v => {
          let rawName = v.partyName && v.partyName.trim().toLowerCase() !== 'cash' ? v.partyName.trim() : v.accountCode;
          if (rawName && rawName.includes(',')) rawName = rawName.split(',')[0].trim();
          reviewMap[v.mobileNo] = { name: rawName, voucherId: v.voucherNo || v.id.toString() };
       });
       
       let Poll = null;
       try { Poll = require('whatsapp-web.js').Poll; } catch (_) {}
       if (!Poll) Poll = class Poll { constructor(q, o) { this.question = q; this.options = o; } };
       
       for (const phone of Object.keys(reviewMap)) {
          // Check if already asked recently
          const existing = await prisma.customerReview.findFirst({
             where: { mobileNo: phone, sentAt: { gt: sevenDaysAgoStart } }
          });
          if (!existing && whatsappService && whatsappService.sendMessage) {
             try {
                // If the library supports Poll objects, we use them. Otherwise fallback to text.
                if (typeof Poll === 'function' && whatsappService.client) {
                   const pollMsg = new Poll(`Hi ${reviewMap[phone].name}! ${question}`, options);
                   await whatsappService.client.sendMessage(`${phone}@c.us`, pollMsg).catch(e => console.log('Poll send err:', e.message));
                } else {
                   await whatsappService.sendMessage(phone, `Hi ${reviewMap[phone].name}! ${question}` + '\n\n' + options.map((o,i) => `${i+1}. ${o}`).join('\n'));
                }
                
                await prisma.customerReview.create({
                   data: {
                      mobileNo: phone,
                      customerName: reviewMap[phone].name,
                      pollQuestion: question,
                      voucherId: reviewMap[phone].voucherId
                   }
                });
                console.log(`[RetentionCron] Sent review poll to ${phone}`);
             } catch(e) {
                console.log(`[RetentionCron] Failed to send poll to ${phone}: ${e.message}`);
             }
          }
       }
         }
       }
    } catch (e) {
       console.log('[RetentionCron] Review poll error:', e);
    }
    // ----------------------------------------------------

    if (!setting || !setting.enabled) {
      console.log('[RetentionCron] Retention AI disabled. Skipping retention checks.');
      return;
    }

    console.log('[RetentionCron] Starting daily retention AI check...');
    
    // We can fetch data by making a pseudo-request or refactoring the logic from retentionRoutes.js
    // For simplicity here, we'll duplicate a simplified logic or fetch the most recent data
    // Usually it's better to extract the logic from retentionRoutes to a service.
    
    // Quick simplified logic to find high risk customers:
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const recentVouchers = await prisma.voucher.findMany({
      where: { type: 'SALES', date: { gt: ninetyDaysAgo } },
      orderBy: { date: 'desc' }
    });

    const customerMap = {};
    recentVouchers.forEach(v => {
      if (!v.partyName && !v.accountCode) return;
      let rawName = v.partyName && v.partyName.trim().toLowerCase() !== 'cash' ? v.partyName.trim() : v.accountCode;
      
      if (rawName && rawName.includes(',')) {
        rawName = rawName.split(',')[0].trim();
      }
      
      const id = rawName.toLowerCase();

      if (!customerMap[id]) {
         customerMap[id] = { name: rawName, lastPurchase: v.date, mobileNo: v.mobileNo, purchaseCount: 1 };
      } else {
         customerMap[id].purchaseCount += 1;
      }
    });

    const now = new Date();
    for (const id in customerMap) {
      const c = customerMap[id];
      const daysSinceLastPurchase = Math.floor((now - new Date(c.lastPurchase)) / (1000 * 60 * 60 * 24));
      
      // Upgraded AI Risk Algorithm incorporating Recency and Frequency
      const recencyScore = Math.min(100, (daysSinceLastPurchase / 90) * 100);
      const frequencyDiscount = Math.min(40, (c.purchaseCount - 1) * 5); 
      
      let riskScore = recencyScore - frequencyDiscount;
      riskScore = Math.max(0, Math.min(100, riskScore));
      
      if (daysSinceLastPurchase > 90) {
        riskScore = 100;
      }

      // Find if we already sent a message to this person
      const previousLog = await prisma.retentionLog.findFirst({
        where: { mobileNo: c.mobileNo, converted: false },
        orderBy: { sentAt: 'desc' }
      });
      
      let nextDripStage = 1;
      let shouldSend = false;

      if (!previousLog) {
         // Never sent, or they converted last time and this is a new cycle
         if (riskScore >= setting.riskThreshold) {
            nextDripStage = 1;
            shouldSend = true;
         }
      } else {
         // Already sent something
         const daysSinceLastMessage = Math.floor((now - new Date(previousLog.sentAt)) / (1000 * 60 * 60 * 24));
         if (daysSinceLastMessage >= 15) { // Wait 15 days between follow-ups
            if (previousLog.dripStage === 1 && riskScore >= setting.riskThreshold) {
               nextDripStage = 2;
               shouldSend = true;
            } else if (previousLog.dripStage === 2 && riskScore >= setting.riskThreshold) {
               nextDripStage = 3;
               shouldSend = true;
            }
         }
      }

      if (shouldSend && c.mobileNo) {
        let template = setting.dripTemplate1;
        if (nextDripStage === 2) template = setting.dripTemplate2;
        if (nextDripStage === 3) template = setting.dripTemplate3;

        let msg = template
          .replace('{{customerName}}', c.name.split(' ')[0] || 'Customer')
          .replace('{{nextBestOffer}}', 'our top products')
          .replace('{{lastPurchase}}', new Date(c.lastPurchase).toLocaleDateString());

        if (whatsappService && whatsappService.sendMessage) {
          console.log(`[RetentionCron] Sending Drip Stage ${nextDripStage} to ${c.mobileNo}`);
          await whatsappService.sendMessage(c.mobileNo, msg);
        } else {
           console.log(`[RetentionCron] Mock Drip ${nextDripStage} to ${c.mobileNo}: ${msg}`);
        }

        await prisma.retentionLog.create({
          data: {
            mobileNo: c.mobileNo,
            customerName: c.name,
            accountCode: id, // id is the accountCode / rawName in this context
            messageContent: msg,
            dripStage: nextDripStage
          }
        });
      }
    }
    
    console.log('[RetentionCron] Daily retention check completed.');

    // --- CONVERSION TRACKING ---
    console.log('[RetentionCron] Checking for conversions...');
    const unconvertedLogs = await prisma.retentionLog.findMany({
      where: { converted: false }
    });

    for (const log of unconvertedLogs) {
      // Find a sales voucher for this customer AFTER the message was sent
      const recentSale = await prisma.voucher.findFirst({
        where: {
          type: 'SALES',
          date: { gt: log.sentAt },
          OR: [
             { accountCode: log.accountCode },
             { partyName: log.customerName },
             { mobileNo: log.mobileNo }
          ]
        },
        orderBy: { date: 'asc' }
      });

      if (recentSale) {
        await prisma.retentionLog.update({
          where: { id: log.id },
          data: {
            converted: true,
            convertedAt: recentSale.date,
            recoveredAmount: recentSale.totalAmt
          }
        });
        console.log(`[RetentionCron] Conversion tracked for ${log.mobileNo} - ₹${recentSale.totalAmt}`);
      }
    }
    
  } catch (error) {
    console.error('[RetentionCron] Error running cron:', error);
  }
};

if (process.env.BUSYSYNC_ENABLE_CRONS === 'true') {
  cron.schedule('0 10 * * *', runDailyRetentionCheck);
}

module.exports = { runDailyRetentionCheck, evaluateInstantPolls: async (salesVouchers) => {
  try {
    const revSetting = await prisma.reviewSetting.findUnique({ where: { id: 'default' } });
    if (!revSetting || !revSetting.enabled || revSetting.delayDays !== 0) return;

    const question = revSetting?.question || "How are the results so far?";
    const options = [
      revSetting?.option1,
      revSetting?.option2,
      revSetting?.option3,
      revSetting?.option4
    ].filter(Boolean);

    let Poll = null;
    try { Poll = require('whatsapp-web.js').Poll; } catch (_) {}
    if (!Poll) Poll = class Poll { constructor(q, o) { this.question = q; this.options = o; } };

    // Filter valid mobile numbers
    const targets = salesVouchers.filter(v => v.mobileNo && v.mobileNo.length >= 10);
    
    for (const v of targets) {
       // Avoid spamming the same person if they got a poll recently
       const existing = await prisma.customerReview.findFirst({
          where: { mobileNo: v.mobileNo, sentAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
       });
       
       if (!existing && whatsappService && whatsappService.sendMessage) {
          let rawName = v.partyName && v.partyName.trim().toLowerCase() !== 'cash' ? v.partyName.trim() : v.accountCode;
          if (rawName && rawName.includes(',')) rawName = rawName.split(',')[0].trim();
          
          try {
             if (typeof Poll === 'function' && whatsappService.client) {
                const pollMsg = new Poll(`Hi ${rawName}! ${question}`, options);
                await whatsappService.client.sendMessage(`${v.mobileNo}@c.us`, pollMsg);
             } else {
                await whatsappService.sendMessage(v.mobileNo, `Hi ${rawName}! ${question}\n\n` + options.map((o,i) => `${i+1}. ${o}`).join('\n'));
             }
             
             await prisma.customerReview.create({
                data: {
                   mobileNo: v.mobileNo,
                   customerName: rawName,
                   pollQuestion: question,
                   voucherId: v.voucherNo || v.vchCode
                }
             });
             console.log(`[InstantPoll] Sent review poll to ${v.mobileNo}`);
          } catch(e) {
             console.log(`[InstantPoll] Failed to send poll to ${v.mobileNo}: ${e.message}`);
          }
       }
    }
  } catch (err) {
    console.error('[InstantPoll] Error:', err);
  }
} };

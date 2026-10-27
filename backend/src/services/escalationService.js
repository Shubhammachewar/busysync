const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { addMessageToQueue } = require('./queueService');

const runEscalationEngine = async () => {
  console.log('[EscalationEngine] Starting Automated Dues Escalation...');
  
  // 1. Fetch Outstanding Balances
  const allPartiesMap = await calculateOutstandingBalances(prisma, null, null);
  
  // 2. Fetch Accounts
  const accounts = await prisma.account.findMany();
  
  let escalatedCount = 0;
  const now = new Date();

  // Define Escalation Thresholds (Days Overdue beyond Credit Days)
  const STAGE_1 = 15; // Gentle Reminder
  const STAGE_2 = 45; // Warning
  const STAGE_3 = 90; // Final Notice

  for (const acc of accounts) {
    const code = acc.masterCode;
    const balance = allPartiesMap[code] ? allPartiesMap[code].balance : 0;
    
    // Only target debtors
    if (balance <= 0 || !acc.mobileNo) continue;
    
    const creditDays = acc.creditDays || 30;
    
    // 3. Find the oldest unpaid bill to calculate days overdue
    // This is an approximation. In a real scenario, we'd look at bill-by-bill aging.
    // Assuming the oldest unpaid voucher dictates the 'Days Overdue'
    const oldestUnpaid = await prisma.voucher.findFirst({
      where: { accountCode: code, type: 'Sales', totalAmt: { gt: 0 } },
      orderBy: { date: 'asc' }
    });

    if (!oldestUnpaid) continue;

    const daysSinceBill = Math.floor((now - new Date(oldestUnpaid.date)) / (1000 * 60 * 60 * 24));
    const daysOverdue = daysSinceBill - creditDays;

    if (daysOverdue < STAGE_1) continue; // Not overdue enough for escalation

    // Throttle: Don't escalate if we reminded them in the last 7 days
    if (acc.lastReminderSentAt && (now - new Date(acc.lastReminderSentAt)) / (1000 * 60 * 60 * 24) < 7) {
      continue;
    }

    let messageTemplate = '';
    let priority = 'LOW';
    
    if (daysOverdue >= STAGE_3) {
      messageTemplate = `[URGENT] Dear ${acc.name}, your payment of Rs. ${balance} is severely overdue (${daysOverdue} days). Please clear your dues immediately to avoid account suspension.`;
      priority = 'HIGH';
    } else if (daysOverdue >= STAGE_2) {
      messageTemplate = `Dear ${acc.name}, this is a reminder that your outstanding balance of Rs. ${balance} is now ${daysOverdue} days overdue. Kindly process the payment at your earliest convenience.`;
      priority = 'MEDIUM';
    } else {
      messageTemplate = `Dear ${acc.name}, a gentle reminder for your outstanding dues of Rs. ${balance}. Thank you for your prompt payment.`;
      priority = 'LOW';
    }

    // Interactive message options
    const options = {
      buttons: [
        { id: 'pay_now', body: 'Pay Now' },
        { id: 'request_call', body: 'Request Call' }
      ],
      title: 'Payment Reminder',
      footer: 'Automated Escalation System'
    };

    // 4. Create Scheduled Message
    const scheduledMessage = await prisma.scheduledMessage.create({
      data: {
        mobileNo: acc.mobileNo,
        customerName: acc.name,
        message: messageTemplate,
        messageType: 'DUES',
        status: 'PENDING',
        scheduledDate: new Date(),
        options: JSON.stringify(options)
      }
    });

    // 5. Add to BullMQ
    await addMessageToQueue(scheduledMessage.id, priority, 0);

    // Update throttle timer
    await prisma.account.update({
      where: { id: acc.id },
      data: { lastReminderSentAt: new Date() }
    });

    escalatedCount++;
  }

  console.log(`[EscalationEngine] Dispatched ${escalatedCount} escalation reminders to BullMQ.`);
};

module.exports = {
  runEscalationEngine
};

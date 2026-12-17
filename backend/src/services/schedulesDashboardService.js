const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { getSchedules, saveSchedule, deleteSchedule, deleteAllSchedules } = require('../utils/reportScheduleHelper');

class SchedulesDashboardService {
  async saveGovernmentReportSchedule(body) {
    const { phone, category, dayOfMonth, timeOfDay, label } = body;
    if (!phone) {
      throw new Error('Recipient phone number is required');
    }
    const schedule = saveSchedule({ phone, category, dayOfMonth, timeOfDay, label });
    return { success: true, schedule, message: `Monthly auto-send scheduled for ${category} category on day ${dayOfMonth} of every month!` };
  }

  async getGovernmentReportSchedules() {
    const schedules = getSchedules();
    return { schedules };
  }

  async deleteGovernmentReportSchedule(id) {
    deleteSchedule(id);
    return { success: true, message: 'Schedule removed successfully' };
  }

  async getAllScheduledMessages() {
    const unified = [];

    const govtSchedules = getSchedules();
    govtSchedules.forEach(s => {
      unified.push({
        id: s.id,
        source: 'GOVT_REPORT',
        type: 'Stock Register',
        title: `${s.category || 'ALL'} Monthly Category Stock Register Report`,
        category: s.category || 'ALL',
        recipientPhone: s.phone,
        frequency: `Monthly (Day ${s.dayOfMonth} at ${s.timeOfDay || '09:00'})`,
        dayOfMonth: s.dayOfMonth,
        timeOfDay: s.timeOfDay || '09:00',
        status: 'ACTIVE',
        lastSentAt: s.lastSentAt,
        createdAt: s.createdAt
      });
    });

    try {
      const reminderRules = await prisma.paymentReminderRule.findMany({
        include: { accounts: true }
      });
      reminderRules.forEach(rule => {
        rule.accounts.forEach(acc => {
          unified.push({
            id: `PR_${rule.id}_${acc.id}`,
            ruleId: rule.id,
            source: 'PAYMENT_REMINDER',
            type: 'Payment Reminder',
            title: `Payment Dues Reminder: ${rule.name} (${acc.partyName})`,
            partyName: acc.partyName,
            recipientPhone: acc.mobileNo,
            frequency: `${rule.frequency} ${rule.frequency === 'WEEKLY' ? '(Day ' + (rule.dayOfWeek || 1) + ')' : rule.frequency === 'MONTHLY' ? '(Day ' + (rule.dayOfMonth || 1) + ')' : ''}`,
            status: rule.isActive ? 'ACTIVE' : 'PAUSED',
            lastSentAt: rule.lastSentAt,
            createdAt: rule.createdAt
          });
        });
      });
    } catch (e) {
      console.warn('Notice fetching payment reminder rules:', e.message);
    }

    try {
      const cropSchedules = await prisma.activeCropSchedule.findMany({
        include: { cropTemplate: true }
      });
      cropSchedules.forEach(crop => {
        unified.push({
          id: `CROP_${crop.id}`,
          source: 'CROP_ADVISORY',
          type: 'Crop Advisory',
          title: `Crop Schedule: ${crop.cropTemplate?.name || 'Advisory Plan'} (${crop.customerName || 'Customer'})`,
          partyName: crop.customerName || 'Customer',
          recipientPhone: crop.mobileNo,
          frequency: `Automated Drip (Started: ${new Date(crop.startDate).toLocaleDateString('en-IN')})`,
          status: crop.status || 'ACTIVE',
          lastSentAt: null,
          createdAt: crop.createdAt
        });
      });
    } catch (e) {
      console.warn('Notice fetching crop schedules:', e.message);
    }

    return { schedules: unified, total: unified.length };
  }

  async deleteAllScheduledMessages(fs) {
    deleteAllSchedules();

    await prisma.activeCropSchedule.deleteMany({});

    await prisma.paymentReminderRuleAccount.deleteMany({});

    const pendingMsgs = await prisma.scheduledMessage.findMany({
      where: { status: 'PENDING' }
    });
    for (const msg of pendingMsgs) {
      if (msg.mediaUrl && typeof msg.mediaUrl === 'string' && msg.mediaUrl.includes('queued_media') && fs.existsSync(msg.mediaUrl)) {
        try { fs.unlinkSync(msg.mediaUrl); } catch  {}
      }
    }
    await prisma.scheduledMessage.deleteMany({
      where: { status: 'PENDING' }
    });

    return { success: true, message: 'All scheduled messages, rules, and pending queues have been cleared successfully.' };
  }

  async deleteScheduledMessage(id, source) {
    if (!id || id === 'undefined' || id === 'null') {
      throw new Error('Valid schedule ID is required');
    }
    if (id === 'all' || id === 'clear') {
      const fs = require('fs');
      return this.deleteAllScheduledMessages(fs);
    }

    if (source === 'GOVT_REPORT' || (typeof id === 'string' && id.startsWith('SCH_'))) {
      deleteSchedule(id);
      return { success: true, message: 'Government report schedule deleted successfully' };
    }

    if (source === 'PAYMENT_REMINDER' || (typeof id === 'string' && id.startsWith('PR_'))) {
      if (typeof id === 'string' && id.startsWith('PR_')) {
        const parts = id.split('_'); 
        if (parts.length >= 3) {
          const accId = parseInt(parts[2], 10);
          if (!isNaN(accId)) {
            await prisma.paymentReminderRuleAccount.delete({ where: { id: accId } }).catch(() => null);
          }
        } else if (parts.length === 2) {
          const ruleId = parseInt(parts[1], 10);
          if (!isNaN(ruleId)) {
            await prisma.paymentReminderRule.delete({ where: { id: ruleId } }).catch(() => null);
          }
        }
      } else {
        const numId = parseInt(id, 10);
        if (!isNaN(numId)) {
          await prisma.paymentReminderRule.delete({ where: { id: numId } }).catch(() => null);
        }
      }
      return { success: true, message: 'Payment reminder schedule removed successfully' };
    }

    if (source === 'CROP_ADVISORY' || (typeof id === 'string' && id.startsWith('CROP_'))) {
      let cropId = id;
      if (typeof id === 'string' && id.startsWith('CROP_')) {
        cropId = id.replace('CROP_', '');
      }
      const numId = parseInt(cropId, 10);
      if (!isNaN(numId)) {
        await prisma.activeCropSchedule.delete({ where: { id: numId } }).catch(() => null);
      }
      return { success: true, message: 'Crop advisory schedule removed successfully' };
    }

    const numId = parseInt(id, 10);
    if (!isNaN(numId)) {
      await prisma.scheduledMessage.delete({ where: { id: numId } }).catch(() => null);
      return { success: true, message: 'Scheduled message deleted successfully' };
    }

    throw new Error('Schedule item not found or unrecognized ID format');
  }
}

module.exports = new SchedulesDashboardService();

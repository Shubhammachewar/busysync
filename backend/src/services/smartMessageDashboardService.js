const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('../services/whatsappService');
const fs = require('fs');

class SmartMessageDashboardService {
  async getMessageStats() {
    const totalAllLogs = await prisma.messageLog.count();
    const totalSentLogs = await prisma.messageLog.count({ where: { status: 'SENT' } });
    const totalFailedLogs = await prisma.messageLog.count({ where: { status: 'FAILED' } });
    const totalBotLogs = await prisma.chatbotLog.count({
      where: {
        NOT: [
          { mobileNo: '917020954451' },
          { mobileNo: '7020954451' }
        ]
      }
    });
    const totalPendingQueue = await prisma.scheduledMessage.count({ where: { status: 'PENDING' } });

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const sentTodayLogs = await prisma.messageLog.count({
      where: {
        createdAt: { gte: startOfToday },
        status: 'SENT'
      }
    });

    const sentTodayBot = await prisma.chatbotLog.count({
      where: {
        createdAt: { gte: startOfToday },
        NOT: [
          { mobileNo: '917020954451' },
          { mobileNo: '7020954451' }
        ]
      }
    });

    const sentToday = sentTodayLogs;
    const totalSystemMessages = totalSentLogs;

    return {
      totalSystemMessages,
      totalActualShares: totalSentLogs,
      totalAllLogs,
      totalSentLogs,
      totalFailedLogs,
      totalBotLogs,
      totalPendingQueue,
      sentToday,
      sentTodayBot
    };
  }

  async getMessageLogs() {
    return await prisma.messageLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200
    });
  }

  async clearMessageLogs() {
    await prisma.messageLog.deleteMany();
    return { success: true };
  }

  async deleteMessageLog(idParam) {
    if (!idParam || idParam === 'all' || idParam === 'clear') {
      return this.clearMessageLogs();
    }
    const id = parseInt(idParam, 10);
    if (isNaN(id) || !id) {
      throw new Error('Valid log ID is required');
    }
    await prisma.messageLog.delete({ where: { id } }).catch(() => null);
    return { success: true };
  }

  async getMessageQueue() {
    return await prisma.scheduledMessage.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' }
    });
  }

  async sendNow(idParam) {
    const id = parseInt(idParam, 10);
    if (isNaN(id) || !id) {
      throw new Error('Valid message ID is required');
    }
    return await whatsappService.processMessageQueue(id);
  }

  async sendAll() {
    return await whatsappService.processMessageQueue();
  }

  async clearMessageQueue() {
    const pendingMsgs = await prisma.scheduledMessage.findMany({
      where: { status: 'PENDING' }
    });
    for (const msg of pendingMsgs) {
      if (msg.mediaUrl && typeof msg.mediaUrl === 'string' && msg.mediaUrl.includes('queued_media') && fs.existsSync(msg.mediaUrl)) {
        try { fs.unlinkSync(msg.mediaUrl); } catch  {}
      }
    }
    const deleted = await prisma.scheduledMessage.deleteMany({
      where: { status: 'PENDING' }
    });
    return { success: true, count: deleted.count, message: `Successfully deleted ${deleted.count} pending messages` };
  }

  async deleteMessageQueueItem(idParam) {
    if (!idParam || idParam === 'all' || idParam === 'clear') {
      return this.clearMessageQueue();
    }
    const id = parseInt(idParam, 10);
    if (isNaN(id) || !id) {
      throw new Error('Valid message ID is required');
    }
    const msg = await prisma.scheduledMessage.findUnique({ where: { id } });
    if (msg && msg.mediaUrl && typeof msg.mediaUrl === 'string' && msg.mediaUrl.includes('queued_media') && fs.existsSync(msg.mediaUrl)) {
      try { fs.unlinkSync(msg.mediaUrl); } catch  {}
    }
    await prisma.scheduledMessage.delete({ where: { id } }).catch(() => null);
    return { success: true, message: 'Message removed from pending queue' };
  }
}

module.exports = new SmartMessageDashboardService();

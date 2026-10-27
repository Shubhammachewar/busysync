const { Queue, Worker, QueueEvents } = require('bullmq');
const IORedis = require('ioredis');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Configure Redis Connection
const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: null,
  retryStrategy: (times) => Math.min(times * 1000, 5000)
});
connection.on('error', () => { /* suppress spam */ });

// Create the WhatsApp Message Queue
const whatsappQueue = new Queue('whatsapp-queue', { connection });
const queueEvents = new QueueEvents('whatsapp-queue', { connection });

whatsappQueue.on('error', () => {});
queueEvents.on('error', () => {});

// Function to add a message to the queue
const addMessageToQueue = async (scheduledMessageId, priority = 'MEDIUM', delay = 0) => {
  // Convert priority to BullMQ priority (lower number is higher priority)
  const priorityMap = { 'IMMEDIATE': 1, 'HIGH': 2, 'MEDIUM': 3, 'LOW': 4 };
  const bullPriority = priorityMap[priority] || 3;

  await whatsappQueue.add(
    'send-message',
    { scheduledMessageId },
    { 
      priority: bullPriority, 
      delay, 
      attempts: 3, 
      backoff: { type: 'exponential', delay: 5000 } 
    }
  );
};

// Initialize the Worker (This should be started only after WhatsApp is connected)
let whatsappWorker = null;

const initWorker = (whatsappService) => {
  if (whatsappWorker) return;

  whatsappWorker = new Worker('whatsapp-queue', async (job) => {
    const { scheduledMessageId } = job.data;
    
    // Fetch the scheduled message from DB
    const msg = await prisma.scheduledMessage.findUnique({
      where: { id: scheduledMessageId }
    });

    if (!msg || msg.status !== 'PENDING') {
      return { skipped: true, reason: 'Message not found or not pending' };
    }

    try {
      console.log(`[BullMQ Worker] Processing message ID: ${msg.id} for ${msg.mobileNo}`);
      
      // Dispatch via WhatsApp Service
      const result = await whatsappService.sendMessageRaw(msg.mobileNo, msg.message, msg.mediaPath);
      
      if (result.success) {
        await prisma.scheduledMessage.update({
          where: { id: msg.id },
          data: { status: 'SENT', sentAt: new Date() }
        });
        
        await prisma.messageLog.create({
          data: {
            recipientPhone: msg.mobileNo,
            messageBody: msg.message,
            status: 'SENT',
            type: msg.messageType || 'SYSTEM',
            whatsappId: result.messageId
          }
        });
        return { success: true };
      } else {
        throw new Error(result.message || 'WhatsApp send failed');
      }

    } catch (error) {
      console.error(`[BullMQ Worker] Failed to process message ID: ${msg.id}`, error);
      
      await prisma.scheduledMessage.update({
        where: { id: msg.id },
        data: { status: 'FAILED', failureReason: error.message }
      });
      throw error; // Let BullMQ handle retries
    }

  }, { 
    connection,
    concurrency: 1, // Start with 1 for anti-ban pacing; can be increased
    limiter: {
      max: 5,       // Max 5 messages
      duration: 30000 // Per 30 seconds (Pacing mechanism)
    }
  });

  whatsappWorker.on('completed', (job) => {
    console.log(`[BullMQ] Job ${job.id} completed successfully`);
  });

  whatsappWorker.on('failed', (job, err) => {
    console.log(`[BullMQ] Job ${job.id} failed with error ${err.message}`);
  });

  whatsappWorker.on('error', () => {});
};

module.exports = {
  whatsappQueue,
  addMessageToQueue,
  initWorker
};

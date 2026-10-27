const { Queue, Worker, QueueEvents } = require('bullmq');
const IORedis = require('ioredis');
const executiveDashboardService = require('./executiveDashboardService');

// Configure Redis Connection
const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: null,
  enableOfflineQueue: false,
  lazyConnect: true,
  retryStrategy: (times) => Math.min(times * 1000, 5000)
});
connection.on('error', () => { /* suppress spam */ });

let analyticsQueue = null;
let analyticsWorker = null;
let queueEvents = null;

try {
  analyticsQueue = new Queue('dashboard-analytics-queue', { connection });
  queueEvents = new QueueEvents('dashboard-analytics-queue', { connection });

  analyticsQueue.on('error', () => { /* Suppress when Redis offline */ });
  queueEvents.on('error', () => { /* Suppress when Redis offline */ });

  // Background Worker to process heavy SQLite queries off the main thread
  analyticsWorker = new Worker('dashboard-analytics-queue', async (job) => {
    console.log(`[Analytics Worker] Processing background analytics for Job: ${job.id}`);
    
    const { fyId, compId, rawFyWhere, cumulativeFyIds } = job.data;
    
    const result = await executiveDashboardService.getExecutiveDashboard(
      fyId, compId, rawFyWhere, cumulativeFyIds
    );
    
    try {
      if (connection.status === 'ready') {
        const cacheKey = `analytics:exec:${compId || 'all'}_${fyId || 'all'}`;
        await connection.set(cacheKey, JSON.stringify(result), 'EX', 3600);
      }
    } catch (_) {}
    
    return result;
  }, { 
    connection,
    concurrency: 1
  });

  analyticsWorker.on('error', () => { /* Suppress when Redis offline */ });
  analyticsWorker.on('failed', (job, err) => {
    console.error(`[Analytics Worker] Job ${job?.id} failed with error:`, err.message);
  });
} catch (e) {
  console.warn('[AnalyticsQueue] Redis queue init failed:', e.message);
}

// Helper to trigger background calculation
async function enqueueExecutiveDashboardCalc(fyId, compId, rawFyWhere, cumulativeFyIds) {
  try {
    if (connection.status === 'ready' && analyticsQueue && queueEvents) {
      const cacheKey = `analytics:exec:${compId || 'all'}_${fyId || 'all'}`;
      const cached = await Promise.race([
        connection.get(cacheKey),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1000))
      ]);
      
      if (cached) {
        analyticsQueue.add('calc-exec', { fyId, compId, rawFyWhere, cumulativeFyIds }, { removeOnComplete: true }).catch(() => {});
        return JSON.parse(cached);
      }

      const job = await analyticsQueue.add('calc-exec', { fyId, compId, rawFyWhere, cumulativeFyIds }, { removeOnComplete: true });
      return await job.waitUntilFinished(queueEvents);
    }
  } catch (err) {
    // Redis unavailable or errored, proceed to direct calculation
  }

  return await executiveDashboardService.getExecutiveDashboard(fyId, compId, rawFyWhere, cumulativeFyIds);
}

module.exports = {
  analyticsQueue,
  enqueueExecutiveDashboardCalc
};

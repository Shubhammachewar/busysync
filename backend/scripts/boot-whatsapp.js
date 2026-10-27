console.log('[System] Initializing WhatsApp background services...');
// Initialize BullMQ worker if exists
try {
  const queueService = require('../src/services/queueService');
  const whatsappEngineManager = require('../src/services/whatsappEngineManager');
  if (typeof queueService.initWorker === 'function') {
    queueService.initWorker(whatsappEngineManager);
    console.log('[System] BullMQ Worker initialized with WhatsAppEngineManager.');
  }
} catch (e) {
  console.error('[System] Could not initialize BullMQ Worker:', e.message);
}

const cron = require('node-cron');
const monthlyLedgerService = require('./monthlyLedgerService');
const whatsappService = require('./whatsappService');

/**
 * 1st-of-the-Month Automated Ledger Recovery Cron
 * Automatically runs at 09:00 AM on the 1st day of each month.
 */
class MonthlyLedgerCronService {
  constructor() {
    this.cronExpression = '0 9 1 * *'; // 9:00 AM on 1st of every month
    if (process.env.BUSYSYNC_ENABLE_CRONS === 'true') {
      this.init();
    }
  }

  init() {
    console.log('[MonthlyLedgerCron] Initialized 1st-of-the-month ledger auto-recovery cron (0 9 1 * *).');
    cron.schedule(this.cronExpression, async () => {
      console.log('⏰ [MonthlyLedgerCron] Triggering 1st-of-the-month Ledger Statements Dispatch...');

      if (whatsappService.getStatus().status !== 'CONNECTED') {
        console.warn('⚠️ [MonthlyLedgerCron] WhatsApp client not connected. Skipping automated dispatch.');
        return;
      }

      try {
        const result = await monthlyLedgerService.dispatchMonthlyStatements({
          minBalance: 500,
          language: 'MARATHI',
          dryRun: false,
          sendPdf: true
        });

        console.log(`✅ [MonthlyLedgerCron] Completed dispatch: Enqueued ${result.enqueuedCount} statements (₹${result.totalOutstanding} total recoverable).`);
      } catch (err) {
        console.error('❌ [MonthlyLedgerCron] Error running monthly ledger cron:', err);
      }
    });
  }
}

module.exports = new MonthlyLedgerCronService();


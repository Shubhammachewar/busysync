const fs = require('fs');
const path = require('path');
const os = require('os');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('./whatsappService');
const tunnelService = require('./tunnelService');
const { getSupportPhone } = require('../config/appConfig');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

class FeedbackReportService {
  constructor() {
    this.uploadsDir = path.join(__dirname, '..', '..', 'uploads', 'feedback');
    this.ensureTablesAndDir();
  }

  ensureTablesAndDir() {
    try {
      if (!fs.existsSync(this.uploadsDir)) {
        fs.mkdirSync(this.uploadsDir, { recursive: true });
      }

      // Initialize SQLite tables using prisma raw queries
      prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS system_feedback (
          id TEXT PRIMARY KEY,
          companyName TEXT,
          companyCode TEXT,
          developerPhone TEXT,
          senderName TEXT,
          senderPhone TEXT,
          category TEXT,
          location TEXT,
          message TEXT,
          hasErrorLogs INTEGER DEFAULT 0,
          errorSnippet TEXT,
          txtFileName TEXT,
          txtFilePath TEXT,
          status TEXT DEFAULT 'SENT',
          errorMessage TEXT,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `).catch(err => console.warn('[FeedbackReportService] Table init notice:', err.message));

      prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS developer_feedback_config (
          id TEXT PRIMARY KEY,
          developerPhone TEXT,
          autoSendOnCriticalError INTEGER DEFAULT 0,
          updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `).catch(err => console.warn('[FeedbackReportService] Config table init notice:', err.message));
    } catch (e) {
      console.warn('[FeedbackReportService] Setup warning:', e.message);
    }
  }

  async getConfig() {
    let devPhone = getSupportPhone();
    let autoSend = false;

    try {
      const rows = await prisma.$queryRawUnsafe('SELECT * FROM developer_feedback_config WHERE id = ?', 'default');
      if (rows && rows.length > 0) {
        devPhone = rows[0].developerPhone || devPhone;
        autoSend = Boolean(rows[0].autoSendOnCriticalError);
      }
    } catch (_) {}

    let companyName = 'Enterprise Client';
    let companyCode = '';
    try {
      const comp = await prisma.company.findFirst({ where: { companyCode: { not: 'DEMO_CORP' } } });
      if (comp) {
        companyName = comp.name || companyName;
        companyCode = comp.companyCode || companyCode;
      } else {
        companyCode = await resolvePrimaryCompanyCode(prisma);
      }
    } catch (_) {}

    let activeBaseUrl = '';
    let tunnelRunning = false;
    let tunnelType = 'QUICK';
    try {
      const tunnelStatus = await tunnelService.getStatus();
      activeBaseUrl = tunnelStatus.publicUrl || tunnelService.getPublicUrl() || '';
      tunnelRunning = Boolean(tunnelStatus.running);
      tunnelType = tunnelStatus.tunnelType || 'QUICK';
    } catch (_) {}

    return {
      developerPhone: devPhone,
      autoSendOnCriticalError: autoSend,
      companyName,
      companyCode,
      activeBaseUrl,
      tunnelRunning,
      tunnelType,
      whatsappStatus: whatsappService.getStatus().status
    };
  }

  async saveConfig({ developerPhone, autoSendOnCriticalError }) {
    let cleanPhone = String(developerPhone || getSupportPhone() || '').replace(/\D/g, '');
    if (cleanPhone.length > 10 && cleanPhone.startsWith('91')) cleanPhone = cleanPhone.slice(2);

    const autoVal = autoSendOnCriticalError ? 1 : 0;
    const now = new Date().toISOString();

    await prisma.$executeRawUnsafe(`
      INSERT INTO developer_feedback_config (id, developerPhone, autoSendOnCriticalError, updatedAt)
      VALUES ('default', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        developerPhone = excluded.developerPhone,
        autoSendOnCriticalError = excluded.autoSendOnCriticalError,
        updatedAt = excluded.updatedAt;
    `, cleanPhone, autoVal, now);

    return { success: true, developerPhone: cleanPhone, autoSendOnCriticalError: Boolean(autoVal) };
  }

  getRecentSystemErrors(limit = 60) {
    const buffer = global.serverLogBuffer || [];
    const errorLogs = [];

    // Filter buffer for real runtime errors and warnings only
    for (let i = buffer.length - 1; i >= 0 && errorLogs.length < limit; i--) {
      const entry = buffer[i];
      const str = typeof entry === 'string' ? entry : (entry.message || entry.text || JSON.stringify(entry));

      // Skip normal info, debug, routine heartbeat, or media dispatching messages
      if (
        (entry && (entry.level === 'INFO' || entry.level === 'LOG' || entry.level === 'DEBUG')) ||
        str.includes('[INFO]') ||
        str.includes('[DEBUG]') ||
        str.includes('Sending media to') ||
        str.includes('Sending message to') ||
        str.includes('Simulating human typing') ||
        str.includes('Cleaned old client') ||
        str.includes('Cleaned Chrome lock') ||
        str.includes('Socket.io Client connected') ||
        str.includes('QUEUE: Checking for') ||
        str.includes('CRON: Auto-Sync')
      ) {
        continue;
      }

      const isRealError = (entry && (entry.level === 'ERROR' || entry.level === 'FATAL' || entry.level === 'WARN')) ||
        str.includes('[ERROR]') ||
        str.includes('uncaughtException') ||
        str.includes('unhandledRejection') ||
        str.includes('Error: ') ||
        str.includes('Exception: ') ||
        (str.includes('at ') && str.includes('.js:')) ||
        (/\b(crashed|fatal|rejected)\b/i.test(str));

      if (isRealError) {
        errorLogs.unshift(str);
      }
    }

    // Check disk recovery log if buffer has few items
    if (errorLogs.length < 10) {
      const recoveryLogPath = path.join(__dirname, '..', '..', 'logs', 'recovery.log');
      if (fs.existsSync(recoveryLogPath)) {
        try {
          const raw = fs.readFileSync(recoveryLogPath, 'utf8');
          const lines = raw.trim().split(/\r?\n/).slice(-30);
          for (const line of lines) {
            if (line.trim() && !line.includes('[INFO]') && !errorLogs.includes(line)) {
              errorLogs.unshift(`[RecoveryLog] ${line}`);
            }
          }
        } catch (_) {}
      }
    }

    return errorLogs;
  }

  async getTelemetryContext() {
    const mem = process.memoryUsage();
    let companyName = 'Enterprise Client';
    let companyCode = '';
    let gstin = '';
    let vouchersCount = 0;
    let accountsCount = 0;
    let itemsCount = 0;

    try {
      const comp = await prisma.company.findFirst();
      if (comp) {
        companyName = comp.name || companyName;
        companyCode = comp.companyCode || companyCode;
        gstin = comp.gstin || '';
      }
      [vouchersCount, accountsCount, itemsCount] = await Promise.all([
        prisma.voucher.count().catch(() => 0),
        prisma.account.count().catch(() => 0),
        prisma.item.count().catch(() => 0)
      ]);
    } catch (_) {}

    let shopPhone = '';
    try {
      const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      if (waSetting && waSetting.busyShopPhone) shopPhone = waSetting.busyShopPhone;
      else if (comp && (comp.phone || comp.mobileNo)) shopPhone = comp.phone || comp.mobileNo;
    } catch (_) {}

    let activeBaseUrl = process.env.SERVER_BASE_URL || `http://localhost:${process.env.PORT || 3001}`;
    let tunnelStatusStr = 'OFFLINE';
    try {
      const tunnelStatus = await tunnelService.getStatus();
      activeBaseUrl = tunnelStatus.publicUrl || tunnelService.getPublicUrl() || activeBaseUrl;
      tunnelStatusStr = tunnelStatus.running ? `ONLINE (${tunnelStatus.tunnelType || 'CLOUDFLARE'})` : (tunnelStatus.starting ? 'STARTING' : 'OFFLINE');
    } catch (_) {}

    return {
      companyName,
      companyCode,
      gstin,
      shopPhone,
      activeBaseUrl,
      tunnelStatusStr,
      appVersion: 'BusySync v1.3.1',
      platform: `${os.platform()} ${os.release()} (${os.arch()})`,
      hostname: os.hostname(),
      nodeVersion: process.version,
      uptimeMinutes: Math.floor(process.uptime() / 60),
      freeMemMb: Math.round(os.freemem() / (1024 * 1024)),
      totalMemMb: Math.round(os.totalmem() / (1024 * 1024)),
      processRssMb: Math.round(mem.rss / (1024 * 1024)),
      dbStats: { vouchersCount, accountsCount, itemsCount },
      whatsappStatus: whatsappService.getStatus().status
    };
  }

  generateTextReport({ id, timestamp, telemetry, category, location, message, senderName, senderPhone, errorLogs }) {
    const divider = '='.repeat(74);
    const subDivider = '-'.repeat(74);

    let content = `${divider}\n`;
    content += `BUSYSYNC ERP INTEGRATION SUITE - SYSTEM ERROR & FEEDBACK REPORT\n`;
    content += `${divider}\n`;
    content += `Report ID         : ${id}\n`;
    content += `Company Name      : ${telemetry.companyName}\n`;
    content += `Company Code      : ${telemetry.companyCode}\n`;
    content += `Active Base Link  : ${telemetry.activeBaseUrl || 'Not Configured'}\n`;
    content += `Tunnel Status     : ${telemetry.tunnelStatusStr || 'OFFLINE'}\n`;
    content += `Report Category   : ${category || 'ERROR_REPORT'}\n`;
    content += `Where It Happened : ${location || 'General System'}\n`;
    content += `Sender / User     : ${senderName || 'Software User'} (${senderPhone || telemetry.shopPhone})\n`;
    content += `Timestamp         : ${new Date(timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST\n`;
    content += `Software Version  : ${telemetry.appVersion}\n`;
    content += `System Hostname   : ${telemetry.hostname}\n`;
    content += `OS Environment    : ${telemetry.platform}\n`;
    content += `Node.js Version   : ${telemetry.nodeVersion}\n`;
    content += `App Uptime        : ${telemetry.uptimeMinutes} minutes\n`;
    content += `System RAM        : Free ${telemetry.freeMemMb} MB / Total ${telemetry.totalMemMb} MB (RSS: ${telemetry.processRssMb} MB)\n`;
    content += `WhatsApp Gateway  : ${telemetry.whatsappStatus}\n`;
    content += `Database State    : Vouchers: ${telemetry.dbStats.vouchersCount}, Accounts: ${telemetry.dbStats.accountsCount}, Items: ${telemetry.dbStats.itemsCount}\n`;
    content += `${subDivider}\n\n`;

    content += `--------------------------------------------------------------------------\n`;
    content += `USER FEEDBACK / BUG DESCRIPTION:\n`;
    content += `--------------------------------------------------------------------------\n`;
    content += `${message ? message.trim() : 'No manual comments provided.'}\n\n`;

    content += `--------------------------------------------------------------------------\n`;
    content += `DIAGNOSTIC & RECENT ERROR LOGS (WHERE ERROR HAPPENED):\n`;
    content += `--------------------------------------------------------------------------\n`;
    if (errorLogs && errorLogs.length > 0) {
      errorLogs.forEach((log, index) => {
        content += `[Log #${index + 1}] ${log}\n`;
      });
    } else {
      content += `No critical errors currently logged in active server buffer.\n`;
    }

    content += `\n${divider}\n`;
    content += `END OF BUSYSYNC DIAGNOSTIC REPORT\n`;
    content += `${divider}\n`;

    return content;
  }

  async submitFeedback({ developerPhone, senderName, senderPhone, category, location, message, includeLogs = true }) {
    this.ensureTablesAndDir();

    const config = await this.getConfig();
    let targetPhone = developerPhone || config.developerPhone || getSupportPhone() || '';
    targetPhone = String(targetPhone).replace(/\D/g, '');
    if (targetPhone.length > 10 && targetPhone.startsWith('91')) targetPhone = targetPhone.slice(2);
    if (!targetPhone) {
      throw new Error('Support / Developer WhatsApp number is not configured.');
    }

    const id = `FB-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const timestamp = new Date();
    const telemetry = await this.getTelemetryContext();

    const errorLogs = includeLogs ? this.getRecentSystemErrors(80) : [];
    const errorSnippet = errorLogs.length > 0 ? errorLogs.slice(-3).join('\n') : '';

    // Generate .txt file with contextual filename
    const isError = category === 'BUG_REPORT' || category === 'CRITICAL_ERROR' || category === 'SYNC_ISSUE' || category === 'WHATSAPP_ISSUE' || category === 'URGENT_HELP';
    const filePrefix = isError ? 'Error_Report' : 'Feedback_Report';
    const safeCompCode = (telemetry.companyCode || 'COMP').replace(/[^a-zA-Z0-9]/g, '');
    const safeLocation = (location || 'System').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 20);
    const fileName = `${filePrefix}_${safeCompCode}_${safeLocation}_${Date.now()}.txt`;
    const filePath = path.join(this.uploadsDir, fileName);

    const txtContent = this.generateTextReport({
      id,
      timestamp,
      telemetry,
      category,
      location,
      message,
      senderName,
      senderPhone: senderPhone || telemetry.shopPhone,
      errorLogs
    });

    fs.writeFileSync(filePath, txtContent, 'utf8');

    // Build WhatsApp message caption
    const icon = isError ? '🚨' : '💬';
    const title = isError ? 'BusySync System Error & Diagnostic Report' : 'BusySync User Feedback & Suggestion';
    const caption = 
`${icon} *${title}*
🏢 *Company:* ${telemetry.companyName} (${telemetry.companyCode})
📍 *Where It Happened:* ${location || 'General Module'}
🏷️ *Category:* ${category || 'REPORT'}
👤 *Reporter:* ${senderName || 'Admin'} (${senderPhone || telemetry.shopPhone})
🌐 *Active Base Link:* ${telemetry.activeBaseUrl || 'Not Configured'}
⏰ *Time:* ${timestamp.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}, ${timestamp.toLocaleDateString('en-IN')}

💬 *User Message:*
"${(message || 'Detailed system environment report and logs attached.').slice(0, 400)}"

📎 *Attached:* Diagnostic report file (${fileName})`;

    let dispatchStatus = 'SENT';
    let errorMessage = null;

    try {
      // Send file to developer WhatsApp number
      await whatsappService.sendMediaMessage(targetPhone, filePath, caption, 'SYSTEM_FEEDBACK', {
        skipFooter: true,
        noFooter: true
      });
    } catch (sendErr) {
      console.error('[FeedbackReportService] WhatsApp dispatch error:', sendErr.message);
      dispatchStatus = 'FAILED';
      errorMessage = sendErr.message;
    }

    // Save record to database
    try {
      await prisma.$executeRawUnsafe(`
        INSERT INTO system_feedback (
          id, companyName, companyCode, developerPhone, senderName, senderPhone,
          category, location, message, hasErrorLogs, errorSnippet,
          txtFileName, txtFilePath, status, errorMessage, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
        id,
        telemetry.companyName,
        telemetry.companyCode,
        targetPhone,
        senderName || 'Admin',
        senderPhone || telemetry.shopPhone,
        category || 'BUG_REPORT',
        location || 'General',
        message || '',
        errorLogs.length > 0 ? 1 : 0,
        errorSnippet,
        fileName,
        filePath,
        dispatchStatus,
        errorMessage,
        timestamp.toISOString()
      );
    } catch (dbErr) {
      console.error('[FeedbackReportService] DB insert error:', dbErr.message);
    }

    return {
      success: dispatchStatus === 'SENT',
      feedbackId: id,
      fileName,
      developerPhone: targetPhone,
      status: dispatchStatus,
      errorMessage,
      message: dispatchStatus === 'SENT' 
        ? `Diagnostic report and error log .txt file dispatched directly to Developer WhatsApp (${targetPhone})!`
        : `Report saved, but WhatsApp dispatch failed: ${errorMessage}`
    };
  }

  async getFeedbackHistory(limit = 50) {
    this.ensureTablesAndDir();
    try {
      const rows = await prisma.$queryRawUnsafe(`
        SELECT * FROM system_feedback
        ORDER BY createdAt DESC
        LIMIT ?
      `, limit);
      return rows || [];
    } catch (e) {
      console.warn('[FeedbackReportService] Error reading history:', e.message);
      return [];
    }
  }

  async resendFeedback(feedbackId) {
    this.ensureTablesAndDir();
    const rows = await prisma.$queryRawUnsafe('SELECT * FROM system_feedback WHERE id = ?', feedbackId);
    if (!rows || rows.length === 0) {
      throw new Error(`Feedback report "${feedbackId}" not found`);
    }

    const item = rows[0];
    if (!item.txtFilePath || !fs.existsSync(item.txtFilePath)) {
      throw new Error(`Attached .txt log file no longer exists on disk`);
    }

    const caption = 
`🔁 *[RE-SEND] BusySync System Report*
🏢 *Company:* ${item.companyName} (${item.companyCode})
📍 *Where Error Happened:* ${item.location}
🏷️ *Category:* ${item.category}
💬 *Message:* ${(item.message || 'No description').slice(0, 300)}
📎 *Attached:* ${item.txtFileName}`;

    await whatsappService.sendMediaMessage(item.developerPhone, item.txtFilePath, caption, 'SYSTEM_FEEDBACK', {
      skipFooter: true,
      noFooter: true
    });

    await prisma.$executeRawUnsafe(`
      UPDATE system_feedback SET status = 'SENT', errorMessage = NULL WHERE id = ?
    `, feedbackId);

    return { success: true, message: `Report re-sent successfully to developer (${item.developerPhone})` };
  }

  getRecentErrors(limit = 60) {
    return this.getRecentSystemErrors(limit);
  }

  async getHistory(limit = 50) {
    return this.getFeedbackHistory(limit);
  }

  async getDownloadFilePath(feedbackId) {
    this.ensureTablesAndDir();
    const rows = await prisma.$queryRawUnsafe('SELECT txtFilePath, txtFileName FROM system_feedback WHERE id = ?', feedbackId);
    if (!rows || rows.length === 0) return null;
    return { filePath: rows[0].txtFilePath, fileName: rows[0].txtFileName };
  }
}

module.exports = new FeedbackReportService();

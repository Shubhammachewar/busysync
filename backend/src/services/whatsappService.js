const fs = require('fs');
const path = require('path');
const qrcode = require('qrcode');
let Client = null, LocalAuth = null, Buttons = null, List = null;
try {
  const wweb = require('whatsapp-web.js');
  Client = wweb.Client;
  LocalAuth = wweb.LocalAuth;
  Buttons = wweb.Buttons;
  List = wweb.List;
} catch (_) {}
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const spintaxAi = require('../utils/spintaxAi');
const whatsappLogoutLogger = require('../utils/whatsappLogoutLogger');

function getChromeExecutablePath() {
  const possiblePaths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe') : null,
    process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'Google\\Chrome\\Application\\chrome.exe') : null,
    process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'Google\\Chrome\\Application\\chrome.exe') : null,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      return p;
    }
  }

  // Fallback: Check Puppeteer cache directory (~/.cache/puppeteer/chrome)
  try {
    const userHome = process.env.USERPROFILE || process.env.HOME || '';
    const puppeteerCacheDir = path.join(userHome, '.cache', 'puppeteer', 'chrome');
    if (fs.existsSync(puppeteerCacheDir)) {
      const findChrome = (dir) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            const res = findChrome(full);
            if (res) return res;
          } else if (entry.name.toLowerCase() === 'chrome.exe') {
            return full;
          }
        }
        return null;
      };
      const found = findChrome(puppeteerCacheDir);
      if (found) return found;
    }
  } catch  {}

  try {
    const puppeteer = require('puppeteer-core');
    const pPath = puppeteer.executablePath();
    if (pPath && fs.existsSync(pPath)) {
      return pPath;
    }
  } catch  {}

  return undefined;
}

const { execSync } = require('child_process');

function killOrphanedChromeProcesses() {
  try {
    if (process.platform === 'win32') {
      try {
        const psScript = `Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and ($_.CommandLine -like '*wwebjs_auth*' -or $_.CommandLine -like '*\\.wwebjs_auth*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
        const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
        execSync(`powershell.exe -NoProfile -NonInteractive -EncodedCommand ${encoded}`, { stdio: 'ignore', timeout: 6000 });
      } catch {}
    } else {
      try {
        execSync(`pkill -f "wwebjs_auth"`, { stdio: 'ignore', timeout: 3000 });
      } catch {}
    }
  } catch {}
}

function cleanChromeLockFiles() {
  try {
    killOrphanedChromeProcesses();
    // Micro-sleep (300ms) to allow OS kernel to release file handles after process exit
    try {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    } catch {}

    const backendAuthDir = path.resolve(__dirname, '../../.wwebjs_auth');
    const rootAuthDir = path.resolve(__dirname, '../../../.wwebjs_auth');
    const currentDirAuth = path.resolve(process.cwd(), '.wwebjs_auth');

    const authDirs = Array.from(new Set([backendAuthDir, rootAuthDir, currentDirAuth]));
    const lockFilePatterns = [
      'singletonlock', 
      'singletoncookie', 
      'singletonsocket', 
      'devtoolsactiveport', 
      'lockfile', 
      'parent.lock'
    ];

    authDirs.forEach(baseDir => {
      if (fs.existsSync(baseDir)) {
        const removeLocks = (dir) => {
          try {
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
              const fullPath = path.join(dir, entry.name);
              if (entry.isDirectory()) {
                removeLocks(fullPath);
              } else {
                const lowerName = entry.name.toLowerCase();
                const isLock = lockFilePatterns.includes(lowerName) ||
                  lowerName.includes('singleton') ||
                  lowerName.includes('devtoolsactiveport') ||
                  lowerName === 'lockfile';

                if (isLock) {
                  try {
                    fs.chmodSync(fullPath, 0o666);
                    fs.unlinkSync(fullPath);
                    console.log(`[WhatsAppService] Cleaned Chrome lock file: ${fullPath}`);
                  } catch {}
                }
              }
            }
          } catch {}
        };
        removeLocks(baseDir);
      }
    });
  } catch (e) {
    console.error('[WhatsAppService] Error cleaning Chrome lock files:', e.message);
  }
}

class WhatsAppService {
  constructor() {
    this.qrDataUrl = null;
    this.rawQrString = null;  // Raw QR string fallback for frontend rendering
    this.status = 'INITIALIZING';
    this.isProcessingMessages = false;
    this.isInitializing = false;
    this.initScheduled = false;  // Guard: prevents multiple pending reinit timers from stacking
    this.heartbeatTimer = null;
    this.botSentMessageIds = new Set();
    this.retryCount = 0;
    this.burstTimestamps = [];
    this.consecutiveFailures = 0;
    this.circuitBreakerUntil = 0;
    this.consecutiveUnpairedCount = 0;
    this.initClient();
  }

  /**
   * Safe reinit scheduler — prevents concurrent initClient() calls by checking both
   * isInitializing (currently running) and initScheduled (already queued) before scheduling.
   */
  scheduleReinit(delayMs = 5000) {
    if (this.isInitializing || this.initScheduled) {
      console.log(`[WhatsAppService] scheduleReinit: skipped (isInitializing=${this.isInitializing}, initScheduled=${this.initScheduled}).`);
      return;
    }
    if (this.activeSendCount && this.activeSendCount > 0) {
      console.log(`[WhatsAppService] scheduleReinit: postponed by ${delayMs}ms because ${this.activeSendCount} message(s) are actively sending.`);
      setTimeout(() => this.scheduleReinit(delayMs), delayMs);
      return;
    }
    this.initScheduled = true;
    console.log(`[WhatsAppService] scheduleReinit: queued in ${delayMs / 1000}s.`);
    setTimeout(() => {
      this.initScheduled = false;
      if (!this.isInitializing) {
        if (this.activeSendCount && this.activeSendCount > 0) {
          console.log('[WhatsAppService] scheduleReinit: postponed fired re-init because active message send is in progress.');
          return;
        }
        this.initClient();
      } else {
        console.log('[WhatsAppService] scheduleReinit: fired but init already in progress — skipping.');
      }
    }, delayMs);
  }

  trackBotSentMessage(res) {
    if (!this.botSentMessageIds) {
      this.botSentMessageIds = new Set();
    }
    if (res && res.id && res.id._serialized) {
      this.botSentMessageIds.add(res.id._serialized);
      if (this.botSentMessageIds.size > 500) {
        const first = this.botSentMessageIds.values().next().value;
        this.botSentMessageIds.delete(first);
      }
    }
  }

  async destroyExistingClient() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.client) {
      try {
        this.client.removeAllListeners();
        await Promise.race([
          this.client.destroy().catch(() => {}),
          new Promise(resolve => setTimeout(resolve, 4000))
        ]);
      } catch {
        console.log('[WhatsAppService] Cleaned old client instance.');
      }
      this.client = null;
    }
  }

  async dismissModals() {
    if (!this.client?.pupPage) return;
    try {
      await this.client.pupPage.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button, div[role="button"], span[role="button"]'));
        for (const btn of buttons) {
          const txt = (btn.textContent || '').trim().toLowerCase();
          if (
            txt === 'continue' || 
            txt === 'ok' || 
            txt === 'dismiss' || 
            txt === 'close' || 
            txt === 'got it'
          ) {
            btn.click();
          }
        }
      });
    } catch  {}
  }

  async setupPageKeepAlive() {
    if (!this.client?.pupPage) return;
    try {
      await this.client.pupPage.evaluate(() => {
        if (window.__busySyncKeepAliveInstalled) return;
        window.__busySyncKeepAliveInstalled = true;

        // Keep session active without calling internal socket functions
        setInterval(() => {
          try {
            window.dispatchEvent(new Event('focus'));
          } catch  {}
        }, 60000);
      });
    } catch  {}
  }

  startSessionHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);

    // 30s interval (NOT 15s) — constant polling is a detectable automation fingerprint
    this.heartbeatTimer = setInterval(async () => {
      if (!this.client || this.status !== 'CONNECTED') return;
      if (this.activeSendCount && this.activeSendCount > 0) return;

      try {
        await this.dismissModals();
        const state = await this.client.getState().catch(() => null);

        // Modern WhatsApp Web frequently updates internal Socket models causing getState() to return null.
        // Check active DOM / WWebJS session before flagging disconnect.
        let isAlive = (state === 'CONNECTED');
        if (!isAlive && this.client?.pupPage && !this.client.pupPage.isClosed()) {
          isAlive = await this.client.pupPage.evaluate(() => {
            try {
              const hasChatPane = Boolean(
                document.querySelector('#pane-side') || 
                document.querySelector('[data-testid="chat-list"]') || 
                document.querySelector('div[contenteditable="true"]') ||
                document.querySelector('#main') ||
                document.querySelector('header')
              );
              if (hasChatPane) return true;

              const hasLastWid = Boolean(
                localStorage.getItem('last-wid') || 
                localStorage.getItem('last-wid-md') ||
                localStorage.getItem('WAToken1')
              );
              if (hasLastWid) return true;

              if (typeof window.require === 'function') {
                const meUser = window.require('WAWebUserPrefsMeUser')?.getMaybeMePnUser?.() || 
                               window.require('WAWebUserPrefsMeUser')?.getMaybeMeLidUser?.() ||
                               window.require('WAWebConnModel')?.Conn?.me;
                if (meUser) return true;
              }
              return false;
            } catch {
              return false;
            }
          }).catch(() => false);
        }

        if (state === 'CONFLICT') {
          // On conflict: log and let WhatsApp resolve naturally — do NOT takeover aggressively
          console.log('[WhatsAppService Heartbeat] Session conflict detected. Waiting for natural resolution (no forced takeover)...');
          this.consecutiveUnpairedCount = 0;
        } else if (state === 'UNPAIRED' || state === 'UNLAUNCHED') {
          this.consecutiveUnpairedCount = (this.consecutiveUnpairedCount || 0) + 1;
          console.log(`[WhatsAppService Heartbeat] Transient state: ${state} (${this.consecutiveUnpairedCount}/5). Awaiting auto-recovery...`);
          if (this.consecutiveUnpairedCount >= 5) {
            console.log('[WhatsAppService Heartbeat] Persistent disconnect detected. Scheduling safe re-init...');
            this.consecutiveUnpairedCount = 0;
            this.scheduleReinit(5000);
          }
        } else {
          // WhatsApp connection is active and stable
          this.status = 'CONNECTED';
          this.consecutiveUnpairedCount = 0;
        }
      } catch (err) {
        console.warn('[WhatsAppService Heartbeat] Page error:', err.message);
        if (err.message.includes('Execution context was destroyed') || err.message.includes('Session closed') || err.message.includes('Target closed')) {
          console.log('[WhatsAppService Heartbeat] Recovering destroyed session context...');
          this.scheduleReinit(5000);
        }
      }
    }, 30000);
  }

  async initClient() {
    let engineConfig = 'baileys';
    try {
      const cfgPath = path.resolve(__dirname, '../../data/whatsapp_engine.json');
      if (fs.existsSync(cfgPath)) {
        engineConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8')).engine || 'baileys';
      }
    } catch (_) {}

    if (engineConfig === 'baileys' || !Client) {
      console.log('[WhatsAppService] Active engine is BAILEYS (Chrome-free socket mode). Skipping Chrome launch.');
      this.isInitializing = false;
      this.status = 'SOCKET_ACTIVE';
      return;
    }

    if (this.isInitializing) {
      console.log('[WhatsAppService] Initialization already in progress. Skipping redundant call.');
      return;
    }
    this.isInitializing = true;

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    await this.destroyExistingClient();
    cleanChromeLockFiles();

    // Dynamically match User-Agent to the installed Chrome version to prevent Client Hints (sec-ch-ua) fingerprint mismatch
    const chromePath = getChromeExecutablePath();
    let chromeMajor = '152';
    try {
      if (chromePath && fs.existsSync(chromePath)) {
        const { execSync } = require('child_process');
        const verStr = execSync(`powershell -NoProfile -Command "(Get-Item '${chromePath}').VersionInfo.FileVersion"`, { encoding: 'utf8' }).trim();
        if (verStr) {
          chromeMajor = verStr.split('.')[0] || '152';
        }
      }
    } catch  {}
    const modernUserAgent = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor}.0.0.0 Safari/537.36`;

    const puppeteerConfig = {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-features=CalculateNativeWinOcclusion',
        '--enable-features=NetworkService,NetworkServiceInProcess',
        // REMOVED: --disable-ipc-flooding-protection (flags as automation)
        // REMOVED: --disable-background-networking (breaks WhatsApp Web background sync)
        '--disable-gpu',
        '--disable-extensions',
        '--disable-component-extensions-with-background-pages',
        '--disable-default-apps',
        '--disable-breakpad',
        '--disable-component-update',
        '--disable-domain-reliability',
        '--disable-hang-monitor',
        '--disable-popup-blocking',
        '--disable-prompt-on-repost',
        '--disable-sync',
        '--metrics-recording-only',
        '--safebrowsing-disable-auto-update',
        '--password-store=basic',
        '--disable-blink-features=AutomationControlled',
        `--user-agent=${modernUserAgent}`
      ]
    };

    if (chromePath) {
      puppeteerConfig.executablePath = chromePath;
    }

    const authDataPath = path.resolve(__dirname, '../../.wwebjs_auth');

    this.client = new Client({
      authStrategy: new LocalAuth({ dataPath: authDataPath }),
      // Disabled aggressive takeover — server-side takeover triggers post_logout=1
      takeoverOnConflict: false,
      takeoverTimeoutMs: 10000,
      userAgent: modernUserAgent,
      evalOnNewDoc: () => {
        try {
          Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
          window.chrome = { runtime: {}, loadTimes: () => {}, csi: () => {}, app: {} };
        } catch  {}
      },
      webVersionCache: {
        type: 'none'
      },
      puppeteer: puppeteerConfig
    });

    this.qrDataUrl = null;
    this.rawQrString = null;
    this.status = 'INITIALIZING';

    this.client.on('qr', async (qr) => {
      console.log('WhatsApp QR Code received');
      this.retryCount = 0;
      this.status = 'QR_READY';
      this.rawQrString = qr; // Always store raw QR string as immediate fallback
      try {
        this.qrDataUrl = await qrcode.toDataURL(qr, { margin: 1, scale: 8 });
      } catch (err) {
        console.error('Failed to generate QR data URL (scale=8), retrying with scale=4...', err.message);
        try {
          this.qrDataUrl = await qrcode.toDataURL(qr, { margin: 1, scale: 4 });
          console.log('[WhatsAppService] QR data URL generated with fallback scale=4.');
        } catch (err2) {
          console.error('QR data URL generation failed entirely, raw QR string available as fallback.', err2.message);
          this.qrDataUrl = null;
        }
      }
    });

    this.client.on('ready', async () => {
      console.log('WhatsApp Client is READY');
      this.retryCount = 0;
      this.consecutiveUnpairedCount = 0;
      this.status = 'CONNECTED';
      this.qrDataUrl = null;
      this.rawQrString = null;
      await this.setupPageKeepAlive();
      this.startSessionHeartbeat();
      // 90s warm-up (NOT 30s) — firing burst messages right after connect triggers server-side rate limiting
      console.log('[OfflineQueue] System online & WhatsApp connected! Warming up connection for 90s before dispatching queue...');
      setTimeout(() => {
        if (this.status === 'CONNECTED') {
          console.log('[OfflineQueue] Connection warm. Triggering automatic message queue dispatch...');
          this.processMessageQueue().catch(err => console.error('[OfflineQueue] Auto queue dispatch error:', err.message));
        }
      }, 90000);
    });

    this.client.on('authenticated', () => {
      console.log('WhatsApp Client Authenticated. Waiting for READY verification...');
      this.retryCount = 0;
      this.consecutiveUnpairedCount = 0;
      this.status = 'AUTHENTICATING';
      this.qrDataUrl = null;

      const checkReady = setInterval(async () => {
        try {
          if (this.status === 'CONNECTED') {
            clearInterval(checkReady);
            return;
          }
          const state = await this.client?.getState().catch(() => null);
          const isReadyInBrowser = await this.client?.pupPage?.evaluate(() => {
            try {
              if (typeof window.WWebJS === 'undefined') return false;
              const conn = window.require('WAWebConnModel')?.Conn;
              const meUser = window.require('WAWebUserPrefsMeUser')?.getMaybeMePnUser() || window.require('WAWebUserPrefsMeUser')?.getMaybeMeLidUser();
              return Boolean(meUser && conn);
            } catch  {
              return false;
            }
          }).catch(() => false);

          if (state === 'CONNECTED' || isReadyInBrowser) {
            console.log('[WhatsAppService] Client is verified READY and connected.');
            this.status = 'CONNECTED';
            this.consecutiveUnpairedCount = 0;
            clearInterval(checkReady);
            await this.setupPageKeepAlive();
            this.startSessionHeartbeat();
            setTimeout(() => {
              if (this.status === 'CONNECTED') {
                console.log('[OfflineQueue] Connection warm. Triggering automatic message queue dispatch...');
                this.processMessageQueue().catch(() => {});
              }
            }, 90000);
          }
        } catch  {}
      }, 2000);

      setTimeout(() => clearInterval(checkReady), 45000);
    });

    this.client.on('auth_failure', msg => {
      console.error('WhatsApp Authentication Failure notice (preserving session folder):', msg);
      this.status = 'AUTH_FAILED';
      whatsappLogoutLogger.logLogout('AUTH_FAILURE', typeof msg === 'string' ? msg : JSON.stringify(msg));
      // Wait 60s before retry — rapid reconnects after auth failure trigger server suspicion
      console.log('[WhatsAppService] Scheduling automatic reconnection in 60s (auth_failure)...');
      this.scheduleReinit(60000);
    });

    this.client.on('disconnected', async (reason) => {
      const dcReason = String(reason || '');
      console.log('WhatsApp Client Disconnected notice:', dcReason);

      // Resilient check: Is Chrome page still alive and showing the chat UI?
      try {
        if (this.client?.pupPage && !this.client.pupPage.isClosed()) {
          const currentUrl = this.client.pupPage.url() || '';
          if (!currentUrl.includes('post_logout=1')) {
            const hasChatUi = await this.client.pupPage.evaluate(() => {
              return Boolean(document.querySelector('#pane-side, [data-testid="chat-list"], div[role="region"], div[role="textbox"]'));
            }).catch(() => false);

            if (hasChatUi) {
              console.log('[WhatsAppService] Disconnect event was transient. Chat interface is still active in browser! Preserving session.');
              this.status = 'CONNECTED';
              return;
            }

            console.log('[WhatsAppService] Page alive without post_logout. Reloading page in-place to restore session...');
            await this.client.pupPage.reload({ waitUntil: 'load' }).catch(() => {});
            await this.setupPageKeepAlive();
            return;
          }
        }
      } catch (checkErr) {
        console.warn('[WhatsAppService] Disconnect check notice:', checkErr.message);
      }

      // Diagnose and log root cause of this disconnection
      try {
        let currentUrl = '';
        if (this.client?.pupPage && !this.client.pupPage.isClosed()) {
          currentUrl = this.client.pupPage.url() || '';
        }

        if (currentUrl.includes('post_logout=1')) {
          whatsappLogoutLogger.logLogout('POST_LOGOUT', `WhatsApp Web main frame navigated to post_logout=1 (Server-side revocation). Event reason: ${dcReason}`);
          console.log('[WhatsAppService] Server-side session revocation confirmed (post_logout=1). Purging dead session to break infinite logout loop and generating clean QR code...');
          this.status = 'DISCONNECTED';
          if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
          }
          // Use scheduleReinit (forceClean path) — avoids racing with any in-progress init
          cleanChromeLockFiles();
          this.scheduleReinit(5000);
          return;
        } else if (dcReason.toUpperCase() === 'LOGOUT') {
          whatsappLogoutLogger.logLogout('PHONE_UNLINKED', `Client disconnected with reason LOGOUT (Device unlinked via phone Linked Devices or server command).`);
        } else if (dcReason.toUpperCase() === 'CONFLICT') {
          whatsappLogoutLogger.logLogout('SESSION_CONFLICT', `Session conflict detected (WhatsApp Web was opened in another browser, tab, or computer).`);
        } else if (dcReason.toUpperCase() === 'NAVIGATION') {
          whatsappLogoutLogger.logLogout('NETWORK_DROPPED', `Client disconnected during page navigation or socket reset (Reason: ${dcReason}).`);
        } else {
          whatsappLogoutLogger.logLogout('NETWORK_DROPPED', `WhatsApp client socket disconnected: ${dcReason || 'Network dropped / server closed'}`);
        }
      } catch (logErr) {
        console.warn('[WhatsAppService] Error recording logout audit log:', logErr.message);
      }

      this.status = 'DISCONNECTED';
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
      // Wait 30s before reconnect — rapid reconnects after a server-side revocation
      // (post_logout=1) trigger further bans. Give WhatsApp server time to settle.
      const reconnectDelay = 30000;
      console.log(`[WhatsAppService] Reconnect scheduled in ${reconnectDelay / 1000}s to avoid server-side suspicion...`);
      this.scheduleReinit(reconnectDelay);
    });

    this.client.on('vote_update', async (vote) => {
      try {
        console.log(`[WhatsAppService] Received poll vote from ${vote.voter}`);
        
        // Find which option was selected by the voter
        // In whatsapp-web.js, vote.selectedOptions contains the updated choices
        if (!vote.selectedOptions || vote.selectedOptions.length === 0) return;
        
        const option = vote.selectedOptions[0].name;
        const mobileNo = vote.voter.split('@')[0];
        
        // Find if this user has an open review
        const review = await prisma.customerReview.findFirst({
          where: { mobileNo: mobileNo, respondedAt: null },
          orderBy: { sentAt: 'desc' }
        });
        
        if (review) {
          await prisma.customerReview.update({
            where: { id: review.id },
            data: { selectedOption: option, respondedAt: new Date() }
          });
          console.log(`[WhatsAppService] Recorded review for ${mobileNo}: ${option}`);
          
          // Send smart follow up message based on option
          let followUpText = 'Thank you for your feedback! It helps us serve you better.';
          try {
             const setting = await prisma.reviewSetting.findUnique({ where: { id: 'default' } });
             if (setting) {
                if (option === setting.option1 && setting.followUpOp1) followUpText = setting.followUpOp1;
                else if (option === setting.option2 && setting.followUpOp2) followUpText = setting.followUpOp2;
                else if (option === setting.option3 && setting.followUpOp3) followUpText = setting.followUpOp3;
                else if (option === setting.option4 && setting.followUpOp4) followUpText = setting.followUpOp4;
             }
          } catch { /* ignore */ }
          
          if (followUpText) await this.sendMessage(vote.voter, followUpText);
        }
      } catch (e) {
        console.error('[WhatsAppService] Error handling vote_update:', e);
      }
    });

    this.client.on('message_create', async msg => {
      try {
        if (!msg || !msg.from) return;

        // Strict Guard: Never process or reply to Groups, Channels/Newsletters, Broadcasts, Status updates, or System notices
        const isGroupOrChannel = (
          msg.from.endsWith('@g.us') || 
          (msg.to && msg.to.endsWith('@g.us')) || 
          msg.from.includes('@newsletter') || 
          (msg.to && msg.to.includes('@newsletter')) || 
          msg.from.includes('@broadcast') || 
          (msg.to && msg.to.includes('@broadcast')) || 
          msg.from.includes('@temp') ||
          msg.from === 'status@broadcast' || 
          msg.to === 'status@broadcast' ||
          Boolean(msg.author) || // In WhatsApp groups, msg.author is populated for group members
          msg.isStatus ||
          msg.isGroupMsg ||
          msg.type === 'e2e_notification' ||
          msg.type === 'call_log' ||
          msg.type === 'gp2' ||
          msg.type === 'protocol' ||
          msg.type === 'broadcast_notification'
        );

        if (isGroupOrChannel) return;

        if (this.botSentMessageIds && msg.id && this.botSentMessageIds.has(msg.id._serialized)) {
          return;
        }

        if (msg.fromMe) {
          return;
        }

        let rawJid = msg.from;
        let targetJid = await this.resolvePhoneJid(rawJid);
        if (!targetJid) {
          targetJid = rawJid;
        }

        let mobileNo = targetJid.split('@')[0].replace(/[^0-9]/g, '');
        
        if (targetJid.endsWith('@c.us')) {
          try {
            const contact = await this.client.getContactById(targetJid);
            if (contact && contact.id && contact.id._serialized && contact.id._serialized.includes('@c.us')) {
              mobileNo = contact.id._serialized.split('@')[0];
              targetJid = contact.id._serialized;
            } else if (contact && contact.number) {
              mobileNo = contact.number;
            }
          } catch (err) {
            console.warn("[DEBUG] Contact lookup notice, using targetJid:", err.message);
          }
        }

        let localMobile = mobileNo;
        if (localMobile.length === 12 && localMobile.startsWith('91')) {
          localMobile = localMobile.substring(2);
        }

        const rawText = msg.body?.trim() || '';
        const text = rawText.toLowerCase();

        if (!text) return;

        // Check if customer is replying to a pending Google Review / Customer Feedback prompt
        const feedbackHandled = await this.handleFeedbackRatingReply(msg, targetJid, mobileNo, localMobile, rawText);
        if (feedbackHandled) return;

        let chatbotSetting = await prisma.chatbotSetting.findUnique({ where: { id: 'ledger_bot' } });
        if (!chatbotSetting) {
          chatbotSetting = { isActive: true, triggerWords: 'ledger,balance,statement,my account,hi,hello,hey,menu,start,help,0,1,2,3,4,5', messageTemplate: '' };
        }

        if (chatbotSetting.isActive !== false) {
          const handled = await this.handleMultiLevelChatbot(msg, targetJid, mobileNo, localMobile, rawText, text, chatbotSetting);
          if (handled) return;
        }

        const recentSent = await prisma.scheduledMessage.findFirst({
          where: {
            OR: [
              { mobileNo: mobileNo },
              { mobileNo: localMobile }
            ],
            status: 'SENT'
          },
          orderBy: { updatedAt: 'desc' }
        });

        if (recentSent) {
          await prisma.scheduledMessage.update({
            where: { id: recentSent.id },
            data: { reply: msg.body }
          });
        }
      } catch (err) {
        console.error('Error handling incoming message', err);
      }
    });

    (async () => {
      try {
        const initPromise = this.client.initialize();
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Initialization Timeout - Browser Hung')), 45000)
        );
        
        await Promise.race([initPromise, timeoutPromise]);
        this.retryCount = 0;
      } catch (err) {
        const errMsg = err?.message || '';
        const isBrowserLocked = errMsg.includes('already running') || errMsg.includes('userDataDir') || errMsg.includes('ProcessSingleton') || errMsg.includes('lockfile');

        if (errMsg.includes('Timeout') || isBrowserLocked) {
          console.error(`[WhatsAppService] Browser session lock or hang detected (${errMsg}). Force killing stale processes and clearing locks.`);
          killOrphanedChromeProcesses();
          cleanChromeLockFiles();
        }
        this.retryCount = (this.retryCount || 0) + 1;
        this.isInitializing = false;  // Release the guard before scheduling next attempt
        if (this.retryCount > 4) {
          console.warn(`[WhatsAppService] Initialization suspended after ${this.retryCount} attempts: ${errMsg}. Entering STANDBY mode.`);
          this.status = 'STANDBY';
          // Auto-recovery check every 60 seconds with full lock cleanup
          cleanChromeLockFiles();
          this.retryCount = 0;
          this.scheduleReinit(60000);
          return;
        }
        const delay = Math.min(3000 * this.retryCount, 15000);
        console.log(`[WhatsAppService] Initial startup notice (attempt ${this.retryCount}): ${errMsg}. Retrying in ${delay / 1000}s...`);
        this.scheduleReinit(delay);
      } finally {
        this.isInitializing = false;
      }
    })();
  }

  /**
   * Safely resolve any WhatsApp JID (including @lid) to a phone number JID (@c.us)
   */
  async resolvePhoneJid(jid) {
    if (!jid || typeof jid !== 'string') return null;
    const cleanJid = jid.trim();

    if (cleanJid.endsWith('@c.us')) return cleanJid;

    if (cleanJid.endsWith('@lid')) {
      try {
        if (this.client && this.client.pupPage) {
          const phoneJid = await this.client.pupPage.evaluate(async (rawJid) => {
            try {
              const wid = window.require('WAWebWidFactory').createWid(rawJid);
              
              if (window.WWebJS && window.WWebJS.enforceLidAndPnRetrieval) {
                const res = await window.WWebJS.enforceLidAndPnRetrieval(rawJid);
                if (res && res.phone && res.phone._serialized) {
                  return res.phone._serialized;
                }
              }

              try {
                const apiContact = window.require('WAWebApiContact');
                if (apiContact && apiContact.getPhoneNumber) {
                  const phoneWid = apiContact.getPhoneNumber(wid);
                  if (phoneWid && phoneWid._serialized) {
                    return phoneWid._serialized;
                  }
                }
              } catch  {}

              try {
                const lidUtils = window.require('WAWebLidMigrationUtils');
                if (lidUtils && lidUtils.toPn) {
                  const pnWid = await lidUtils.toPn(wid);
                  if (pnWid && pnWid._serialized) {
                    return pnWid._serialized;
                  }
                }
              } catch  {}

              try {
                const contact = window.require('WAWebCollections').Contact.get(wid);
                if (contact && contact.phoneNumber) {
                  return contact.phoneNumber._serialized || (contact.phoneNumber + '@c.us');
                }
              } catch  {}
            } catch  {}
            return null;
          }, cleanJid);

          if (phoneJid && phoneJid.endsWith('@c.us')) {
            console.log(`[WhatsAppService] Resolved @lid ${cleanJid} -> ${phoneJid}`);
            return phoneJid;
          }
        }
      } catch (err) {
        console.warn(`[WhatsAppService] Failed to resolve LID ${cleanJid}: ${err.message}`);
      }
    }

    const rawDigits = cleanJid.split('@')[0].replace(/[^0-9]/g, '');
    if (rawDigits.length >= 10 && rawDigits.length <= 13) {
      if (rawDigits.length === 10) return `91${rawDigits}@c.us`;
      if (rawDigits.length === 11 && rawDigits.startsWith('0')) return `91${rawDigits.substring(1)}@c.us`;
      if (rawDigits.length === 12 && rawDigits.startsWith('91')) return `${rawDigits}@c.us`;
      return `${rawDigits}@c.us`;
    }

    return null;
  }

  getStatus() {
    let engineConfig = 'baileys';
    try {
      const cfgPath = path.resolve(__dirname, '../../data/whatsapp_engine.json');
      if (fs.existsSync(cfgPath)) {
        engineConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8')).engine || 'baileys';
      }
    } catch (_) {}

    if (engineConfig === 'baileys' || !this.client) {
      const engineManager = require('./whatsappEngineManager');
      return engineManager.getStatus();
    }

    let clientInfo = null;
    try {
      if (this.client && this.client.info) {
        clientInfo = {
          pushname: this.client.info.pushname || '',
          phone: this.client.info.wid?.user || '',
          platform: this.client.info.platform || ''
        };
      }
    } catch  {}
    return {
      status: this.status,
      qr: this.qrDataUrl,
      rawQr: this.rawQrString || null, // Raw QR string fallback so frontend can render it via qrcode.js
      info: clientInfo
    };
  }

  async sendReply(msg, targetJid, replyText) {
    // Safety check: Never reply to groups, channels, or broadcasts
    if (
      (targetJid && (targetJid.includes('@g.us') || targetJid.includes('@newsletter') || targetJid.includes('@broadcast'))) ||
      (msg && (msg.from?.includes('@g.us') || msg.from?.includes('@newsletter') || msg.from?.includes('@broadcast') || msg.author))
    ) {
      return null;
    }

    let phoneJid = await this.resolvePhoneJid(targetJid);
    if (!phoneJid || phoneJid.endsWith('@lid')) {
      phoneJid = await this.resolvePhoneJid(msg.from);
    }
    
    let res = null;
    if (phoneJid && phoneJid.endsWith('@c.us')) {
      try {
        res = await this.sendMessage(phoneJid, replyText);
        this.trackBotSentMessage(res);
        return res;
      } catch (err) {
        console.warn(`sendMessage to ${phoneJid} failed (${err.message}). Trying fallback...`);
      }
    }

    if (!msg.fromMe && msg.from && !msg.from.includes('@lid')) {
      try {
        res = await msg.reply(replyText);
        this.trackBotSentMessage(res);
        return res;
      } catch (err) {
        console.warn(`msg.reply failed: ${err.message}`);
      }
    }

    if (targetJid && !targetJid.includes('@lid')) {
      res = await this.sendMessage(targetJid, replyText);
      this.trackBotSentMessage(res);
      return res;
    }
  }


  /**
   * Fully Dynamic Multi-Level Interactive WhatsApp Chatbot Handler
   */
  async handleMultiLevelChatbot(msg, targetJid, mobileNo, localMobile, rawText, text, chatbotSetting) {
    if (!this.chatbotSessions) {
      this.chatbotSessions = new Map();
    }

    const sessionKey = mobileNo || localMobile;
    let session = this.chatbotSessions.get(sessionKey);

    // Expire session after 15 minutes of inactivity
    if (session && (Date.now() - session.updatedAt > 15 * 60 * 1000)) {
      this.chatbotSessions.delete(sessionKey);
      session = null;
    }

    // Fetch all active Chatbot Nodes from DB
    let activeNodes = await prisma.chatbotNode.findMany({
      where: { isActive: true },
      orderBy: [
        { sortOrder: 'asc' },
        { triggerKey: 'asc' }
      ]
    });

    if (activeNodes.length === 0) {
      const DEFAULT_NODES = [
        { title: 'Account Ledger & Outstanding Balance', triggerKey: '1', parentKey: null, actionType: 'LEDGER_SUMMARY', replyText: '*Hello {{name}}!* 👋\nHere is your latest ledger summary.\n\n*Current Outstanding Balance:*\n{{balanceText}}\n\n*Recent Transactions:*\n{{recentTransactions}}\n\n_Thank you for your business!_\n_Reply 0 to return to Main Menu._', sortOrder: 1, isActive: true },
        { title: 'Product Catalogue & Categories', triggerKey: '2', parentKey: null, actionType: 'SUB_MENU', replyText: '*📦 Product Catalogue Categories:*\n\n21. *Fertilisers & Plant Nutrition*\n22. *Seeds & Hybrids*\n23. *Pesticides & Crop Protection*\n24. *Drip & Micro Irrigation Equipment*\n\n_Reply with the category number (e.g. 21) or reply 0 to return to Main Menu._', sortOrder: 2, isActive: true },
        { title: 'Fertilisers & Plant Nutrition', triggerKey: '21', parentKey: '2', actionType: 'CATALOGUE_ITEMS', categoryTerms: 'fertiliser,fertilizer,urea,dap,potash,npk,ssp,mop,10-26-26,20-20-0', replyText: '*📦 Category: Fertilisers & Plant Nutrition*\n\n{{itemList}}\n\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._', sortOrder: 1, isActive: true },
        { title: 'Seeds & Hybrids', triggerKey: '22', parentKey: '2', actionType: 'CATALOGUE_ITEMS', categoryTerms: 'seed,hybrid,cotton,soyabean,wheat,gram,chana,paddy', replyText: '*📦 Category: Seeds & Hybrids*\n\n{{itemList}}\n\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._', sortOrder: 2, isActive: true },
        { title: 'Pesticides & Crop Protection', triggerKey: '23', parentKey: '2', actionType: 'CATALOGUE_ITEMS', categoryTerms: 'pesticide,insecticide,fungicide,herbicide,tonic', replyText: '*📦 Category: Pesticides & Crop Protection*\n\n{{itemList}}\n\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._', sortOrder: 3, isActive: true },
        { title: 'Drip & Micro Irrigation', triggerKey: '24', parentKey: '2', actionType: 'CATALOGUE_ITEMS', categoryTerms: 'drip,pipe,lateral,sprinkler,filter,valve', replyText: '*📦 Category: Drip & Micro Irrigation*\n\n{{itemList}}\n\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._', sortOrder: 4, isActive: true },
        { title: 'Check Stock Availability', triggerKey: '3', parentKey: null, actionType: 'STOCK_SEARCH', replyText: '*🔍 Stock Availability Search*\n\nPlease reply with the name of the product or item you want to search (e.g., *Urea*, *DAP*, *Cotton*, *Coragen*).\n\n_Reply 0 anytime to return to Main Menu._', sortOrder: 3, isActive: true },
        { title: 'Current Offers & Loyalty Points', triggerKey: '4', parentKey: null, actionType: 'LOYALTY_SUMMARY', replyText: '*⭐ Loyalty & Reward Summary*\n\nDear *{{name}}*,\n• *Reward Points Balance:* *{{points}} Points*\n• *Membership Tier:* *{{tier}}*\n• *Store Benefit:* Earn 1 Loyalty Point for every ₹100 spent!\n\n_Thank you for being a valued customer!_\n_Reply 0 to return to Main Menu._', sortOrder: 4, isActive: true },
        { title: 'Talk to Store Representative', triggerKey: '5', parentKey: null, actionType: 'SUPPORT_REQUEST', replyText: '*📞 Customer Representative Assist*\n\nThank you for reaching out! A representative from *{{shopName}}* has been notified of your inquiry and will contact you shortly on this number.\n\nStore Phone: *{{shopPhone}}*\nWorking Hours: *9:00 AM - 7:00 PM*\n\n_Reply 0 to return to Main Menu._', sortOrder: 5, isActive: true }
      ];
      for (const n of DEFAULT_NODES) {
        await prisma.chatbotNode.create({ data: n });
      }
      activeNodes = await prisma.chatbotNode.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { triggerKey: 'asc' }] });
    }

    // Configured Trigger Keywords from Settings (e.g., "ledger, balance, statement, my account, menu, start, bot")
    const configuredTriggers = (chatbotSetting.triggerWords || 'ledger,balance,statement,my account,menu,start,bot')
      .split(',')
      .map(w => w.trim().toLowerCase())
      .filter(Boolean);

    // Strict trigger word check: matches exact string or whole word within text
    const isSpecificTriggerMatch = configuredTriggers.some(trigger => {
      if (!trigger) return false;
      if (text === trigger) return true;
      // Word boundary match
      const escaped = trigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|\\s|[^a-zA-Z0-9])${escaped}($|\\s|[^a-zA-Z0-9])`, 'i');
      return regex.test(text);
    });

    const isResetKey = text === '0' || text === 'menu' || text === 'start' || text === 'main';

    // 1. If user is in an active session waiting for stock query:
    if (session && session.level === 'STOCK_SEARCH_WAITING' && !isResetKey && !isSpecificTriggerMatch) {
      return await this.executeChatbotStockSearch(msg, targetJid, mobileNo, rawText, sessionKey);
    }

    // 2. If user is in an active session and enters a valid menu option key (e.g. 1, 2, 21, 3, 4, 5):
    if (session) {
      const matchedNode = activeNodes.find(n => n.triggerKey === text);
      if (matchedNode && !isResetKey) {
        return await this.executeDynamicChatbotNode(msg, targetJid, mobileNo, localMobile, matchedNode, activeNodes, rawText, sessionKey, chatbotSetting);
      }
    }

    // 3. Initiate or Reset Bot ONLY when a specific trigger keyword is received:
    if (isSpecificTriggerMatch || (session && isResetKey)) {
      this.chatbotSessions.set(sessionKey, { level: 'MAIN_MENU', updatedAt: Date.now() });

      const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      const shopName = syncSettings?.shopName || 'BusySync Business';

      const rootNodes = activeNodes.filter(n => !n.parentKey);
      let menuText = `*Welcome to ${shopName}!*\n\nPlease select an option by replying with a number:\n\n`;

      rootNodes.forEach(n => {
        menuText += `${n.triggerKey}️⃣ *${n.title}*\n`;
      });

      menuText += `\n_Reply with a number (e.g., 1, 2, 3). Reply 0 anytime to return to Main Menu._`;

      await this.sendReply(msg, targetJid, menuText);
      await this.logChatbotInteraction(mobileNo, rawText, menuText);
      return true;
    }

    // Never respond automatically to casual / other incoming messages
    return false;
  }

  /**
   * Executes a matched Chatbot Node based on its actionType
   */
  async executeDynamicChatbotNode(msg, targetJid, mobileNo, localMobile, node, activeNodes, rawText, sessionKey, chatbotSetting) {
    const action = node.actionType || 'TEXT_REPLY';

    if (action === 'SUB_MENU') {
      this.chatbotSessions.set(sessionKey, { level: `SUB_MENU_${node.triggerKey}`, parentNodeKey: node.triggerKey, updatedAt: Date.now() });
      const childNodes = activeNodes.filter(n => n.parentKey === node.triggerKey);
      
      let menuText = node.replyText;
      if (!menuText || !menuText.includes('{{')) {
        menuText = `*📦 ${node.title}:*\n\n`;
        childNodes.forEach(cn => {
          menuText += `${cn.triggerKey}. *${cn.title}*\n`;
        });
        menuText += `\n_Reply with the category number (e.g. ${childNodes[0]?.triggerKey || ''}) or reply 0 to return to Main Menu._`;
      }

      await this.sendReply(msg, targetJid, menuText);
      await this.logChatbotInteraction(mobileNo, rawText, menuText);
      return true;
    }

    if (action === 'LEDGER_SUMMARY') {
      const replyMsg = await this.handleLedgerRequest(msg, targetJid, mobileNo, localMobile, chatbotSetting, node);
      await this.logChatbotInteraction(mobileNo, rawText, replyMsg || 'Ledger delivered');
      return true;
    }

    if (action === 'CATALOGUE_ITEMS') {
      return await this.executeChatbotCatalogueItems(msg, targetJid, mobileNo, node, rawText);
    }

    if (action === 'STOCK_SEARCH') {
      return await this.executeChatbotOption3(msg, targetJid, mobileNo, sessionKey, node);
    }

    if (action === 'LOYALTY_SUMMARY') {
      return await this.executeChatbotOption4(msg, targetJid, mobileNo, localMobile, rawText, node);
    }

    if (action === 'SUPPORT_REQUEST') {
      return await this.executeChatbotOption5(msg, targetJid, mobileNo, rawText, node);
    }

    // Default TEXT_REPLY
    let textOut = node.replyText || `*${node.title}*`;
    const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
    textOut = textOut.replace(/{{shopName}}/g, syncSettings?.shopName || 'BusySync Business');
    textOut = textOut.replace(/{{shopPhone}}/g, syncSettings?.shopPhone || '');

    await this.sendReply(msg, targetJid, textOut);
    await this.logChatbotInteraction(mobileNo, rawText, textOut);
    return true;
  }

  async calculateClosingStockForItems(items) {
    if (!items || items.length === 0) return items;

    // 1. Get the latest Financial Year (Current active FY)
    const currentFY = await prisma.financialYear.findFirst({
      orderBy: { startDate: 'desc' }
    });

    // 2. Build inventoryMap keyed by itemCode initialized with current FY opening balance
    const inventoryMap = {};
    items.forEach(item => {
      const codeKey = String(item.itemCode || item.id || '').trim();
      if (!codeKey) return;
      inventoryMap[codeKey] = {
        balance: Number(item.openingStock) || 0
      };
    });

    const codeKeys = Object.keys(inventoryMap);
    if (codeKeys.length === 0) return items;

    // 3. Fetch vouchers for the current Financial Year ONLY
    const whereClause = { itemCode: { in: codeKeys } };
    if (currentFY && currentFY.id) {
      whereClause.voucher = { financialYearId: currentFY.id };
    }

    const voucherItems = await prisma.voucherItem.findMany({
      where: whereClause,
      select: {
        itemCode: true,
        qty: true,
        voucher: { select: { type: true } }
      }
    });

    // 4. Calculate net inward and outward movements for current FY
    voucherItems.forEach(vi => {
      if (!vi.itemCode || !vi.voucher) return;
      const code = String(vi.itemCode).trim();
      if (!inventoryMap[code]) return;

      const type = vi.voucher.type || '';
      const qty = vi.qty || 0;

      if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN') {
        inventoryMap[code].balance += qty;
      } else if (type === 'SALES' || type === 'PURCHASE_RETURN' || type === 'STOCK_JOURNAL_OUT' || type === 'MATERIAL_ISSUE') {
        inventoryMap[code].balance -= qty;
      }
    });

    // 5. Return items with computed closingStock, floored at 0
    return items.map(item => {
      const codeKey = String(item.itemCode || item.id || '').trim();
      const inv = inventoryMap[codeKey];
      const closingStock = inv ? Math.max(0, Math.round(inv.balance * 100) / 100) : 0;
      return { ...item, closingStock };
    });
  }






  async executeChatbotCatalogueItems(msg, targetJid, mobileNo, node, rawText) {
    const terms = (node.categoryTerms || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    
    const rawItems = await prisma.item.findMany({
      where: terms.length > 0 ? {
        OR: terms.map(st => ({
          OR: [
            { name: { contains: st } },
            { parentGrp: { contains: st } }
          ]
        }))
      } : {},
      take: 8
    });

    const items = await this.calculateClosingStockForItems(rawItems);

    let itemListStr = '';
    if (items.length === 0) {
      itemListStr = 'No specific items found in this category.\n';
    } else {
      items.forEach(it => {
        itemListStr += `• *${it.name}*\n  Stock: *${it.closingStock ?? (it.openingStock || 0)}* | Mfg: ${it.mfgData || 'General'}\n\n`;
      });
    }

    let textOut = node.replyText || `*📦 Category: ${node.title}*\n\n{{itemList}}\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._`;
    textOut = textOut.replace(/{{itemList}}/g, itemListStr.trim());

    await this.sendReply(msg, targetJid, textOut);
    await this.logChatbotInteraction(mobileNo, rawText, textOut);
    return true;
  }

  async executeChatbotOption3(msg, targetJid, mobileNo, sessionKey, node) {
    this.chatbotSessions.set(sessionKey, { level: 'STOCK_SEARCH_WAITING', updatedAt: Date.now() });
    const promptText = node?.replyText || 
`*🔍 Stock Availability Search*

Please reply with the name of the product or item you want to search (e.g., *Urea*, *DAP*, *Cotton*, *Coragen*).

_Reply 0 anytime to return to Main Menu._`;

    await this.sendReply(msg, targetJid, promptText);
    await this.logChatbotInteraction(mobileNo, '3', promptText);
    return true;
  }

  async executeChatbotStockSearch(msg, targetJid, mobileNo, rawText, sessionKey) {
    const term = rawText.trim();
    if (!term || term === '0') return false;

    const rawItems = await prisma.item.findMany({
      where: {
        OR: [
          { name: { contains: term } },
          { parentGrp: { contains: term } },
          { mfgData: { contains: term } }
        ]
      },
      take: 8
    });

    const items = await this.calculateClosingStockForItems(rawItems);

    let textOut = `*🔍 Stock Search Results for "${term}":*\n\n`;
    if (items.length === 0) {
      textOut += `No products found matching "${term}".\nTry searching another keyword (e.g., Fertilisers, DAP, Seeds).\n\n`;
    } else {
      items.forEach(it => {
        textOut += `• *${it.name}*\n  Available Stock: *${it.closingStock ?? (it.openingStock || 0)}* | Group: ${it.parentGrp || 'General'}\n\n`;
      });
    }
    textOut += `_Reply with another product name to search again, or reply 0 for Main Menu._`;

    await this.sendReply(msg, targetJid, textOut);
    await this.logChatbotInteraction(mobileNo, rawText, textOut);
    return true;
  }


  async executeChatbotOption4(msg, targetJid, mobileNo, localMobile, rawText, node) {
    const acc = await prisma.account.findFirst({
      where: {
        OR: [
          { mobileNo: { contains: localMobile } },
          { mobileNo: { contains: mobileNo } }
        ]
      },
      include: { customerLoyalty: { include: { tier: true } } }
    });

    let textOut = '';
    if (!acc) {
      textOut = `*⭐ Loyalty & Reward Summary*\n\nSorry, your mobile number is not registered as a loyalty member.\nPlease visit our store to register and start earning reward points!`;
    } else {
      const loyalty = acc.customerLoyalty;
      const pts = loyalty ? loyalty.totalPoints : 0;
      const tierName = loyalty?.tier?.name || 'Standard Member';
      
      textOut = node?.replyText || `*⭐ Loyalty & Reward Summary*\n\nDear *{{name}}*,\n• *Reward Points Balance:* *{{points}} Points*\n• *Membership Tier:* *{{tier}}*\n• *Store Benefit:* Earn 1 Loyalty Point for every ₹100 spent!\n\n_Thank you for being a valued customer!_\n_Reply 0 to return to Main Menu._`;
      
      textOut = textOut.replace(/{{name}}/g, acc.name);
      textOut = textOut.replace(/{{points}}/g, pts.toString());
      textOut = textOut.replace(/{{tier}}/g, tierName);
    }

    await this.sendReply(msg, targetJid, textOut);
    await this.logChatbotInteraction(mobileNo, rawText, textOut);
    return true;
  }

  async executeChatbotOption5(msg, targetJid, mobileNo, rawText, node) {
    const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
    let textOut = node?.replyText || 
`*📞 Customer Representative Assist*

Thank you for reaching out! A representative from *{{shopName}}* has been notified of your inquiry and will contact you shortly on this number.

Store Phone: *{{shopPhone}}*
Working Hours: *9:00 AM - 7:00 PM*

_Reply 0 to return to Main Menu._`;

    textOut = textOut.replace(/{{shopName}}/g, syncSettings?.shopName || 'BusySync Business');
    textOut = textOut.replace(/{{shopPhone}}/g, syncSettings?.shopPhone || '');

    await this.sendReply(msg, targetJid, textOut);
    await this.logChatbotInteraction(mobileNo, rawText, textOut);
    return true;
  }

  async logChatbotInteraction(mobileNo, incomingMsg, replyMsg) {
    try {
      await prisma.chatbotLog.create({
        data: {
          mobileNo: mobileNo || 'Unknown',
          incomingMsg: incomingMsg || '',
          replyMsg: replyMsg || '',
          status: 'SUCCESS'
        }
      });
    } catch (e) {
      console.error('Failed to log chatbot interaction:', e);
    }
  }


  async handleLedgerRequest(msg, targetJid, mobileNo, localMobile, chatbotSetting) {
    try {
      // 1. Find the customer account
      let account = await prisma.account.findFirst({
        where: {
          OR: [
            { mobileNo: { contains: localMobile } },
            { mobileNo: { contains: mobileNo } }
          ]
        }
      });

      let isTestMode = false;
      if (!account && msg.fromMe) {
        // Fallback for WhatsApp self-messaging / testing
        account = await prisma.account.findFirst({
          where: { mobileNo: { not: '' } }
        });
        isTestMode = true;
      }

      if (!account) {
        const notFoundMsg = 'Sorry, this mobile number is not registered as a customer in our system. Please contact support if you believe this is an error.';
        await this.sendReply(msg, targetJid, notFoundMsg);
        return notFoundMsg;
      }

      // 2. Fetch the ledger data securely from our own local API
      const localPort = process.env.PORT || 3001;
      const apiUrl = `http://127.0.0.1:${localPort}/api/dashboards/party-ledger?accountCode=${encodeURIComponent(account.masterCode)}`;
      const response = await fetch(apiUrl);
      
      if (!response.ok) {
        throw new Error(`API returned status ${response.status}`);
      }
      
      const data = await response.json();

      // Apply Data Duration Filter
      let filteredLedger = data.ledger;
      const now = new Date();
      const duration = chatbotSetting.dataDuration || 'ALL';
      
      if (duration === 'THIS_MONTH') {
        filteredLedger = data.ledger.filter(t => new Date(t.date).getMonth() === now.getMonth() && new Date(t.date).getFullYear() === now.getFullYear());
      } else if (duration === 'LAST_30_DAYS') {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        filteredLedger = data.ledger.filter(t => new Date(t.date) >= thirtyDaysAgo);
      } else if (duration === 'THIS_FY') {
        const currentYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
        const fyStart = new Date(currentYear, 3, 1);
        filteredLedger = data.ledger.filter(t => new Date(t.date) >= fyStart);
      }

      if (!filteredLedger || filteredLedger.length === 0) {
        let noDataMsg = `*Hello ${account.name}!* 👋\n\nThere are no recent transactions found for your account in the selected period.\n\n_Thank you for your business!_`;
        if (isTestMode) noDataMsg = `*[TEST MODE]* ${noDataMsg}`;
        await this.sendReply(msg, targetJid, noDataMsg);
        return noDataMsg;
      }

      // 3. Format the response
      const fmtQty = v => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Math.abs(v || 0));
      const fmtDate = d => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

      // data.ledger is sorted newest first. The first item is the closing balance of that period.
      const closingBalance = filteredLedger[0].balance || 0;
      let balanceText = `₹ ${fmtQty(closingBalance)}`;
      if (closingBalance > 0) balanceText += ' (Dr)';
      if (closingBalance < 0) balanceText += ' (Cr)';

      // Get last 5 transactions (ignoring opening balance if possible)
      const recentTxns = filteredLedger.filter(t => t.type !== 'OPENING_BALANCE').slice(0, 5);
      
      let recentTransactions = '';
      if (recentTxns.length > 0) {
        for (const txn of recentTxns) {
          const amt = txn.debit > 0 ? txn.debit : txn.credit;
          recentTransactions += `📅 ${fmtDate(txn.date)}: ${txn.type.replace(/_/g, ' ')} - ₹ ${fmtQty(amt)}\n`;
        }
      } else {
        recentTransactions = 'No recent transactions.';
      }

      // 4. Inject into Custom Template
      let replyText = chatbotSetting.messageTemplate || '*Hello {{name}}!* 👋\nHere is your latest ledger summary.\n\n*Current Outstanding Balance:*\n{{balanceText}}\n\n*Recent Transactions:*\n{{recentTransactions}}\n\n_Thank you for your business!_\n_This is an automated message._';
      
      // Ensure literal \n are parsed as actual newlines if stored weirdly
      replyText = replyText.replace(/\\n/g, '\n');
      
      replyText = replyText.replace(/{{name}}/g, account.name);
      replyText = replyText.replace(/{{balanceText}}/g, balanceText);
      replyText = replyText.replace(/{{recentTransactions}}/g, recentTransactions);

      if (isTestMode) {
        replyText = `*[TEST MODE]* _(Since you are testing from your own number, showing a random account)_ \n\n${replyText}`;
      }

      const finalReply = replyText.trim();
      
      if (chatbotSetting.includePdf) {
        const totalDebit = filteredLedger.reduce((sum, t) => sum + (t.debit || 0), 0);
        const totalCredit = filteredLedger.reduce((sum, t) => sum + (t.credit || 0), 0);
        const totals = { totalDebit, totalCredit, closingBalance };
        
        try {
          const { generatePartyLedgerPdf } = require('./pdfService');
          const { pdfBuffer } = await generatePartyLedgerPdf(account.name, account.mobileNo || '', account.address || '', filteredLedger, totals);
          const tempDir = require('os').tmpdir();
          const pdfPath = require('path').join(tempDir, `Ledger_${Date.now()}.pdf`);
          require('fs').writeFileSync(pdfPath, pdfBuffer);
          await this.sendMediaMessage(targetJid, pdfPath, finalReply);
          if (require('fs').existsSync(pdfPath)) require('fs').unlinkSync(pdfPath);
          return finalReply;
        } catch (pdfErr) {
          console.error("Failed to generate PDF, sending text only", pdfErr);
          await this.sendReply(msg, targetJid, finalReply);
          return finalReply;
        }
      } else {
        await this.sendReply(msg, targetJid, finalReply);
        return finalReply;
      }

    } catch (err) {
      console.error('Error in handleLedgerRequest:', err);
      const errMsg = 'Sorry, an error occurred while generating your ledger. Please try again later.';
      await this.sendReply(msg, targetJid, errMsg);
      return errMsg;
    }
  }

  async logout() {
    console.log('Forcing WhatsApp client reset (logout)...');
    this.status = 'DISCONNECTED';
    this.qrDataUrl = null;
    try {
      if (this.client) {
        await this.client.destroy();
      }
    } catch (e) {
      console.log('Error destroying client during logout:', e.message);
    }
    
    const fs = require('fs');
    const path = require('path');
    const authPath = path.join(__dirname, '../../.wwebjs_auth');
    const backupAuthPath = path.join(__dirname, '../../.wwebjs_auth_backup');
    if (fs.existsSync(authPath)) {
      try {
        fs.cpSync(authPath, backupAuthPath, { recursive: true, force: true });
        fs.rmSync(authPath, { recursive: true, force: true });
        console.log('Auth folder backed up and reset.');
      } catch(e) {
        console.log('Failed to reset auth folder:', e.message);
      }
    }

    cleanChromeLockFiles();
    setTimeout(() => {
      this.initClient();
    }, 500);
  }

  async reconnect(forceClean = false) {
    console.log(`[WhatsAppService] Initiating fast reconnect / QR refresh (forceClean=${forceClean})...`);
    this.status = 'INITIALIZING';
    this.qrDataUrl = null;

    if (this.client) {
      try {
        await this.client.destroy();
      } catch (e) {
        console.log('[WhatsAppService] Error destroying client during reconnect:', e.message);
      }
      this.client = null;
    }

    if (forceClean) {
      const fs = require('fs');
      const path = require('path');
      const authPath = path.join(__dirname, '../../.wwebjs_auth');
      const backupAuthPath = path.join(__dirname, '../../.wwebjs_auth_backup');
      if (fs.existsSync(authPath)) {
        try {
          fs.cpSync(authPath, backupAuthPath, { recursive: true, force: true });
          fs.rmSync(authPath, { recursive: true, force: true });
          console.log('[WhatsAppService] Auth directory backed up and purged for fresh QR initialization.');
        } catch (e) {
          console.log('[WhatsAppService] Failed to purge auth directory:', e.message);
        }
      }
    }

    cleanChromeLockFiles();
    setTimeout(() => {
      this.initClient();
    }, 500);
  }

  /**
   * Format the phone number to WhatsApp format (e.g., 919876543210@c.us)
   */
  formatNumber(phone) {
    if (!phone) {
      throw new Error('Phone number is missing or invalid');
    }
    const phoneStr = String(phone).trim();
    if (phoneStr.includes('@c.us') || phoneStr.includes('@g.us') || phoneStr.includes('@newsletter') || phoneStr.includes('@broadcast')) {
      return phoneStr;
    }
    if (phoneStr.includes('@lid')) {
      if (this.client && this.client.info && this.client.info.wid && this.client.info.wid._serialized) {
        console.warn(`[WhatsAppService] Resolving @lid "${phoneStr}" to logged-in user WID "${this.client.info.wid._serialized}"`);
        return this.client.info.wid._serialized;
      }
      throw new Error(`Invalid WhatsApp chat identifier "${phoneStr}". WhatsApp LID cannot be used as recipient address.`);
    }
    let num = phoneStr.replace(/[^0-9]/g, '');
    // If 11 digits starting with 0 (e.g. 09876543210), strip leading 0
    if (num.length === 11 && num.startsWith('0')) {
      num = num.substring(1);
    }
    // If 10 digit Indian number, prefix with 91
    if (num.length === 10) {
      num = `91${num}`;
    }
    if (!num || num.length < 10) {
      throw new Error(`Invalid phone number format: "${phone}"`);
    }
    return `${num}@c.us`;
  }

  async resolveRecipientChatId(phone) {
    const rawChatId = this.formatNumber(phone);
    if (rawChatId.endsWith('@g.us') || rawChatId.endsWith('@newsletter') || rawChatId.endsWith('@broadcast')) {
      return rawChatId;
    }

    if (this.client && this.status === 'CONNECTED') {
      try {
        const numberId = await this.client.getNumberId(rawChatId);
        // Strict guard: Only return standard @c.us phone identifiers.
        // Never use @lid addresses because sending to @lid causes "Lid is missing in chat table"
        // and crashes WhatsApp Web's internal state, triggering unexpected logouts.
        if (numberId && numberId._serialized && numberId._serialized.endsWith('@c.us')) {
          return numberId._serialized;
        }
      } catch (err) {
        console.warn(`[WhatsAppService] getNumberId resolution notice for ${rawChatId}:`, err.message);
      }
    }
    return rawChatId;
  }

  // ==========================================
  // Advanced Anti-Ban Engine Helpers
  // ==========================================

  applyAntiBanSpintax(text, setting) {
    if (!text || typeof text !== 'string') return text;
    if (setting?.spintaxEnabled === false) return text;

    return spintaxAi.processSpintax(text, {
      spintaxEnabled: setting?.spintaxEnabled !== false,
      spintaxAiEnabled: setting?.spintaxAiEnabled !== false,
      addSalt: true
    });
  }

  calculateWarmupStatus(setting, sentTodayCount = 0) {
    const isEnabled = setting?.warmupEnabled !== false;
    let startDate = setting?.warmupStartDate ? new Date(setting.warmupStartDate) : null;
    if (!startDate || isNaN(startDate.getTime())) {
      startDate = new Date();
    }

    const now = new Date();
    const diffTime = Math.max(0, now.getTime() - startDate.getTime());
    const dayIndex = Math.min(Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1, 30);

    // Automated Warm-Up Schedule (Day 1: 50 -> Day 2: 100 -> Day 3: 200 -> Day 4: 400 -> Day 5: 600 -> Day 6: 800 -> Day 7+: 1,000+)
    const schedule = {
      1: 50,
      2: 100,
      3: 200,
      4: 400,
      5: 600,
      6: 800
    };

    const isGraduated = dayIndex >= 7;
    const effectiveCeiling = isEnabled 
      ? (schedule[dayIndex] || setting?.warmupCustomCeiling || setting?.dailyCeilingLimit || 1000)
      : (setting?.dailyCeilingLimit || 200);

    return {
      warmupEnabled: isEnabled,
      warmupStartDate: startDate.toISOString(),
      currentDay: dayIndex,
      isGraduated,
      dailyCeiling: effectiveCeiling,
      sentToday: sentTodayCount,
      remaining: Math.max(0, effectiveCeiling - sentTodayCount),
      progressPercent: Math.min(100, Math.round((sentTodayCount / effectiveCeiling) * 100)),
      schedule
    };
  }

  async simulateHumanPresenceAndTyping(chatId, text, setting) {
    if (!this.client || this.status !== 'CONNECTED') return;
    if (setting?.humanSimulationEnabled === false) return;
    if (!chatId || chatId.includes('@newsletter') || chatId.includes('@broadcast')) return;

    try {
      if (this.client.sendPresenceAvailable) {
        await this.client.sendPresenceAvailable().catch(() => {});
      }

      if (this.client.pupPage) {
        await this.client.pupPage.evaluate(async (jid) => {
          try {
            const wid = window.require('WAWebWidFactory').createWid(jid);
            const chat = window.require('WAWebCollections').Chat.get(wid);
            if (chat && window.require('WAWebChatstateBridge')) {
              window.require('WAWebChatstateBridge').sendChatstateComposing(chat);
            }
          } catch  {}
        }, chatId).catch(() => {});
      }

      const textLen = (text && typeof text === 'string') ? text.length : 30;
      const delayMsPerChar = setting?.typingDelayPerCharMs || 30;
      const typingDuration = Math.min(Math.max(textLen * delayMsPerChar, 1200), 5000);
      
      console.log(`[Anti-Ban Engine] Simulating human typing indicator for ${chatId} (${typingDuration}ms)...`);
      await new Promise(resolve => setTimeout(resolve, typingDuration));

      if (this.client.pupPage) {
        await this.client.pupPage.evaluate(async (jid) => {
          try {
            const wid = window.require('WAWebWidFactory').createWid(jid);
            const chat = window.require('WAWebCollections').Chat.get(wid);
            if (chat && window.require('WAWebChatstateBridge')) {
              window.require('WAWebChatstateBridge').sendChatstatePaused(chat);
            }
          } catch  {}
        }, chatId).catch(() => {});
      }
    } catch (err) {
      console.warn('[Anti-Ban Engine] Typing presence simulation notice:', err.message);
    }
  }

  async checkBurstAndEnforceCoolOff(setting) {
    if (setting?.antiBanEnabled === false) return;
    const now = Date.now();
    // Burst window extended to 3 minutes (WhatsApp tracks rate over hours, not just 60s)
    const burstWindow = 180 * 1000;
    this.burstTimestamps = (this.burstTimestamps || []).filter(ts => (now - ts) < burstWindow);

    // Default burst limit lowered to 5 per 3-minute window (was 8 per 60s)
    const burstLimit = setting?.burstProtectionLimit || 5;
    const coolOffSec = setting?.burstCoolOffSeconds || 120;

    if (this.burstTimestamps.length >= burstLimit) {
      console.log(`[Anti-Ban Engine] ⚠️ Burst threshold reached (${this.burstTimestamps.length}/${burstLimit} msgs in 3min). Enforcing mandatory cool-off for ${coolOffSec}s...`);
      await new Promise(resolve => setTimeout(resolve, coolOffSec * 1000));
      this.burstTimestamps = [];
    }
    this.burstTimestamps.push(Date.now());
  }

  async getAdaptivePacingDelay(chatId, setting) {
    if (setting?.antiBanEnabled === false) return 0;

    // Dynamic delay jitter: 4 to 14 seconds (randomized Gaussian/uniform with fractional micro-jitter)
    const minDelay = setting?.minDelaySeconds !== undefined ? setting.minDelaySeconds : 4;
    const maxDelay = setting?.maxDelaySeconds !== undefined ? setting.maxDelaySeconds : 14;
    const min = Math.min(minDelay, maxDelay);
    const max = Math.max(minDelay, maxDelay);

    let baseDelay = Math.floor(Math.random() * (max - min + 1)) + min;
    const microJitter = Math.floor(Math.random() * 950) / 1000;
    baseDelay += microJitter;

    try {
      if (this.client && chatId) {
        const contact = await this.client.getContactById(chatId).catch(() => null);
        if (contact && contact.isMyContact === false) {
          const extra = setting?.unsavedNumberDelayExtra || 4;
          baseDelay += extra;
          console.log(`[Anti-Ban Engine] Recipient ${chatId} is not in saved contacts. Applying safety buffer (+${extra}s -> Total ${baseDelay.toFixed(2)}s)`);
        }
      }
    } catch  {}

    return baseDelay;
  }

  isCircuitBreakerActive() {
    if (!this.circuitBreakerUntil) return false;
    if (Date.now() < this.circuitBreakerUntil) {
      const remainingMin = Math.ceil((this.circuitBreakerUntil - Date.now()) / 60000);
      console.warn(`[Anti-Ban Engine] ⛔ Circuit Breaker ACTIVE: Standby cool-down active (${remainingMin}m remaining) to protect WhatsApp session.`);
      return true;
    }
    this.circuitBreakerUntil = 0;
    this.consecutiveFailures = 0;
    return false;
  }

  recordDispatchResult(success, setting) {
    if (success) {
      this.consecutiveFailures = 0;
    } else {
      this.consecutiveFailures = (this.consecutiveFailures || 0) + 1;
      if (this.consecutiveFailures >= 3 && setting?.autoCircuitBreaker !== false) {
        this.circuitBreakerUntil = Date.now() + (15 * 60 * 1000);
        console.warn(`[Anti-Ban Engine] 🚨 Auto Circuit Breaker Triggered after ${this.consecutiveFailures} consecutive dispatch failures. Queue paused for 15 minutes.`);
      }
    }
  }

  // ==========================================
  // Google Reviews & Customer Feedback Collector
  // ==========================================

  async scheduleInvoiceFeedback({ mobileNo, customerName = '', voucherNo = '', voucherDate = new Date(), voucherAmount = 0 }) {
    try {
      if (!mobileNo) return null;
      const cleanPhone = String(mobileNo).replace(/[^0-9]/g, '');
      if (!cleanPhone) return null;

      let setting = await prisma.googleReviewSetting.findUnique({ where: { id: 'default' } });
      if (!setting) {
        setting = await prisma.googleReviewSetting.create({
          data: { id: 'default' }
        });
      }

      if (setting.isEnabled === false) {
        console.log(`[GoogleReview] Feedback collector is disabled globally. Skipping invoice #${voucherNo}`);
        return null;
      }

      const billAmt = Number(voucherAmount) || 0;
      if (billAmt < (setting.minInvoiceAmount || 0)) {
        console.log(`[GoogleReview] Invoice amount (${billAmt}) below minimum threshold (${setting.minInvoiceAmount}). Skipping.`);
        return null;
      }

      // Check cooldown window (e.g. 30 days) to avoid repeatedly prompting the same customer
      const cooldownMs = (setting.cooldownDays || 30) * 24 * 60 * 60 * 1000;
      const cooldownSince = new Date(Date.now() - cooldownMs);

      const recentLog = await prisma.customerFeedback.findFirst({
        where: {
          mobileNo: cleanPhone,
          createdAt: { gte: cooldownSince }
        }
      });

      if (recentLog) {
        console.log(`[GoogleReview] Customer ${cleanPhone} already received review prompt recently (${recentLog.createdAt.toISOString()}). Cooldown active.`);
        return null;
      }

      const delayMs = (setting.delayHours || 24) * 60 * 60 * 1000;
      const scheduledAt = new Date(Date.now() + delayMs);

      const feedbackRecord = await prisma.customerFeedback.create({
        data: {
          mobileNo: cleanPhone,
          customerName: customerName || 'Valued Customer',
          voucherNo: voucherNo ? String(voucherNo) : 'POS Bill',
          voucherDate: voucherDate ? new Date(voucherDate) : new Date(),
          voucherAmount: billAmt,
          scheduledAt,
          status: 'SCHEDULED'
        }
      });

      console.log(`[GoogleReview] Scheduled feedback request for ${cleanPhone} (Bill #${voucherNo}) at ${scheduledAt.toISOString()}`);
      return feedbackRecord;
    } catch (err) {
      console.error('[GoogleReview] Error scheduling feedback request:', err.message);
      return null;
    }
  }

  async processFeedbackQueue() {
    try {
      if (this.status !== 'CONNECTED' || !this.client) return;

      if (this.isCircuitBreakerActive()) {
        console.log('[GoogleReview] Circuit breaker active. Skipping feedback queue dispatch.');
        return;
      }

      const dueFeedbacks = await prisma.customerFeedback.findMany({
        where: {
          status: 'SCHEDULED',
          scheduledAt: { lte: new Date() }
        },
        take: 10
      });

      if (dueFeedbacks.length === 0) return;

      const [setting, globalSetting] = await Promise.all([
        prisma.googleReviewSetting.findUnique({ where: { id: 'default' } }),
        prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null)
      ]);

      if (setting && setting.isEnabled === false) return;

      const antiBanOn = globalSetting?.antiBanEnabled ?? true;
      const ceilingLimit = globalSetting?.dailyCeilingLimit || 200;
      const startWork = globalSetting?.workingHoursStart || '09:00';
      const endWork = globalSetting?.workingHoursEnd || '19:00';

      // Anti-Ban Working Hours Check
      const now = new Date();
      const currentHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (antiBanOn && (currentHM < startWork || currentHM > endWork)) {
        console.log(`[GoogleReview Anti-Ban] Outside business hours (${startWork} - ${endWork}). Skipping feedback batch.`);
        return;
      }

      // Anti-Ban Daily Ceiling Check
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const sentTodayCount = await prisma.messageLog.count({
        where: { createdAt: { gte: startOfDay }, status: 'SENT' }
      }).catch(() => 0);

      if (antiBanOn && sentTodayCount >= ceilingLimit) {
        console.log(`[GoogleReview Anti-Ban] Daily ceiling limit (${ceilingLimit}) reached (${sentTodayCount} sent). Pausing feedback dispatch.`);
        return;
      }

      const fallbackComp = await prisma.company.findFirst().catch(() => null);
      const shopName = setting?.shopName || fallbackComp?.name || 'Our Store';
      const promptTemplate = setting?.feedbackPromptTemplate || 
        "Namaste {{customerName}} ji 🙏\n\nThank you for shopping with *{{shopName}}* on {{voucherDate}} (Bill #{{voucherNo}}).\n\nHow was your experience today? Please reply with a rating from *1 to 5*:\n\n⭐ 5 - Excellent\n⭐ 4 - Good\n⭐ 3 - Average\n⭐ 2 - Below Average\n⭐ 1 - Poor\n\nYour feedback helps us serve you better!";

      for (const item of dueFeedbacks) {
        try {
          const vDateStr = item.voucherDate ? new Date(item.voucherDate).toLocaleDateString('en-IN') : 'recently';
          const msgContent = promptTemplate
            .replace(/{{customerName}}/g, item.customerName || 'Customer')
            .replace(/{{shopName}}/g, shopName)
            .replace(/{{voucherNo}}/g, item.voucherNo || '')
            .replace(/{{voucherDate}}/g, vDateStr);

          await this.sendMessage(item.mobileNo, msgContent, 'FEEDBACK_PROMPT');

          await prisma.customerFeedback.update({
            where: { id: item.id },
            data: {
              status: 'SENT',
              sentAt: new Date()
            }
          });

          console.log(`[GoogleReview] Sent feedback prompt to ${item.mobileNo} (Bill #${item.voucherNo})`);

          // Safe Anti-Ban Adaptive Pacing with Jitter
          const delaySec = await this.getAdaptivePacingDelay(item.mobileNo, globalSetting);
          console.log(`[GoogleReview Anti-Ban] Adaptive pacing: Waiting ${delaySec}s before next feedback prompt...`);
          await new Promise(r => setTimeout(r, delaySec * 1000));
        } catch (sendErr) {
          console.error(`[GoogleReview] Failed to send feedback prompt to ${item.mobileNo}:`, sendErr.message);
        }
      }
    } catch (err) {
      console.error('[GoogleReview] Error processing feedback queue:', err.message);
    }
  }

  async handleFeedbackRatingReply(msg, targetJid, mobileNo, localMobile, rawText) {
    try {
      const cleanPhone = String(mobileNo || '').replace(/[^0-9]/g, '');
      const cleanLocal = String(localMobile || '').replace(/[^0-9]/g, '');

      // Check if there is a pending sent feedback request in the last 7 days
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const pendingFeedback = await prisma.customerFeedback.findFirst({
        where: {
          OR: [
            { mobileNo: cleanPhone },
            { mobileNo: cleanLocal }
          ],
          status: 'SENT',
          sentAt: { gte: sevenDaysAgo }
        },
        orderBy: { sentAt: 'desc' }
      });

      if (!pendingFeedback) return false;

      // Check if rawText contains a star rating (1-5, "5", "5 star", "5*", "⭐⭐⭐⭐⭐")
      let rating = null;
      const textTrim = rawText.trim().toLowerCase();

      const starCount = (rawText.match(/⭐|★/g) || []).length;
      if (starCount >= 1 && starCount <= 5) {
        rating = starCount;
      } else if (/^[1-5](\s*(star|stars|\*|⭐))?$/i.test(textTrim)) {
        rating = parseInt(textTrim.charAt(0), 10);
      } else if (textTrim.startsWith('rating:') || textTrim.startsWith('score:')) {
        const match = textTrim.match(/[1-5]/);
        if (match) rating = parseInt(match[0], 10);
      }

      if (!rating) return false;

      const setting = await prisma.googleReviewSetting.findUnique({ where: { id: 'default' } });
      const fallbackComp = await prisma.company.findFirst().catch(() => null);
      const shopName = setting?.shopName || fallbackComp?.name || 'Our Store';
      const reviewUrl = setting?.googleReviewLink || '';

      // Update feedback record
      await prisma.customerFeedback.update({
        where: { id: pendingFeedback.id },
        data: {
          rating,
          feedbackComment: rawText,
          status: 'RATED',
          googleReviewSent: rating >= 4 && Boolean(reviewUrl)
        }
      });

      console.log(`[GoogleReview] Customer ${cleanPhone} submitted ${rating}⭐ rating (Feedback ID: ${pendingFeedback.id})`);

      if (rating >= 4) {
        let replyTpl = setting?.positiveReplyTemplate ||
          "Thank you so much for the {{rating}}⭐ rating, {{customerName}} ji! ⭐\n\nCould you please take 10 seconds to share your kind review on our official Google Profile? It helps our local business tremendously:\n\n👉 {{googleReviewLink}}\n\nThank you for supporting *{{shopName}}*!";
        
        let replyMsg = replyTpl
          .replace(/{{customerName}}/g, pendingFeedback.customerName || 'Customer')
          .replace(/{{rating}}/g, String(rating))
          .replace(/{{shopName}}/g, shopName)
          .replace(/{{googleReviewLink}}/g, reviewUrl || '(Google Review Profile)');

        await this.sendMessage(targetJid, replyMsg, 'GOOGLE_REVIEW_LINK');
      } else {
        let replyTpl = setting?.negativeReplyTemplate ||
          "Thank you for your honest feedback, {{customerName}} ji. We are sorry your experience wasn't 5-star. Our store manager has been notified and will look into this immediately to serve you better.";

        let replyMsg = replyTpl
          .replace(/{{customerName}}/g, pendingFeedback.customerName || 'Customer')
          .replace(/{{rating}}/g, String(rating))
          .replace(/{{shopName}}/g, shopName);

        await this.sendMessage(targetJid, replyMsg, 'FEEDBACK_RESOLUTION');
      }

      return true;
    } catch (err) {
      console.error('[GoogleReview] Error handling feedback rating reply:', err.message);
      return false;
    }
  }

  async sendMedia(phone, mediaPath, caption = '', type = 'SYSTEM', options = {}) {
    return await this.sendMediaMessage(phone, mediaPath, caption, type, options);
  }

  async queueOfflineMessage({ phone, message, mediaUrl = null, customerName = null, type = 'SYSTEM', options = {}, accountCode = null }) {
    try {
      const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
      let persistentMediaUrl = mediaUrl;

      // If mediaUrl is a local file, copy it into persistent queued_media folder so it doesn't get unlinked
      if (mediaUrl && typeof mediaUrl === 'string' && fs.existsSync(mediaUrl)) {
        try {
          const queueDir = path.resolve(__dirname, '../../../backend/uploads/queued_media');
          if (!fs.existsSync(queueDir)) {
            fs.mkdirSync(queueDir, { recursive: true });
          }
          const baseName = path.basename(mediaUrl);
          const safeName = `queued_${Date.now()}_${baseName}`;
          const targetPath = path.join(queueDir, safeName);
          fs.copyFileSync(mediaUrl, targetPath);
          persistentMediaUrl = targetPath;
          console.log(`[OfflineQueue] Copied media to persistent queue storage: ${targetPath}`);
        } catch (copyErr) {
          console.warn('[OfflineQueue] Warning copying media to queue folder:', copyErr.message);
        }
      }

      // Deduplication Guard: Do NOT queue duplicate messages if identical/similar message was already queued or sent in the last 10 minutes
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
      const recentQueued = await prisma.scheduledMessage.findFirst({
        where: {
          mobileNo: cleanPhone,
          messageType: type,
          createdAt: { gte: tenMinutesAgo },
          status: { in: ['PENDING', 'SENT'] }
        }
      });
      if (recentQueued) {
        const msgText = (message || '').trim();
        const queuedText = (recentQueued.message || '').trim();
        if (msgText === queuedText || (msgText && queuedText && (msgText.includes(queuedText.slice(0, 40)) || queuedText.includes(msgText.slice(0, 40))))) {
          console.log(`[OfflineQueue] Duplicate message detected for ${cleanPhone} (matches queue ID ${recentQueued.id}, status: ${recentQueued.status}). Skipping queue to prevent double-send.`);
          return recentQueued;
        }
      }

      const recentSentLog = await prisma.messageLog.findFirst({
        where: {
          recipientPhone: { in: [cleanPhone, `91${cleanPhone.slice(-10)}`, cleanPhone.slice(-10)] },
          type: type,
          status: 'SENT',
          createdAt: { gte: tenMinutesAgo }
        }
      });
      if (recentSentLog) {
        const msgText = (message || '').trim();
        const loggedText = (recentSentLog.content || '').trim();
        if (msgText === loggedText || (msgText && loggedText && (loggedText.includes(msgText.slice(0, 40)) || msgText.includes(loggedText.slice(0, 40))))) {
          console.log(`[OfflineQueue] Message was already dispatched live to ${cleanPhone} at ${recentSentLog.createdAt} (Log ID ${recentSentLog.id}). Skipping queue to prevent duplicate.`);
          return { id: recentSentLog.id, status: 'ALREADY_SENT' };
        }
      }

      const scheduledMsg = await prisma.scheduledMessage.create({
        data: {
          mobileNo: cleanPhone,
          customerName: customerName || null,
          accountCode: accountCode || null,
          message: message || '',
          mediaUrl: persistentMediaUrl || null,
          scheduledDate: new Date(),
          status: 'PENDING',
          messageType: type
        }
      });
      console.log(`[OfflineQueue] Enqueued message ID ${scheduledMsg.id} for ${cleanPhone} (Type: ${type})`);
      return scheduledMsg;
    } catch (err) {
      console.error('[OfflineQueue] Error queueing offline message:', err.message);
      throw err;
    }
  }

  /**
   * Official Meta WhatsApp Cloud API Text Dispatch
   */
  async sendViaMetaCloudApi(phone, message, options = {}) {
    const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
    if (!setting || !setting.metaAccessToken || !setting.metaPhoneNumberId) {
      throw new Error('Meta WhatsApp Cloud API credentials not configured');
    }

    const cleanPhone = String(phone).replace(/\D/g, '');
    const to = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const version = setting.metaApiVersion || 'v19.0';
    const url = `https://graph.facebook.com/${version}/${setting.metaPhoneNumberId}/messages`;

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to,
      type: 'text',
      text: { preview_url: false, body: String(message || '') }
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${setting.metaAccessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error?.message || `Meta Cloud API HTTP error ${response.status}`);
    }

    return {
      success: true,
      id: data?.messages?.[0]?.id || `META_${Date.now()}`,
      provider: 'META_CLOUD_API',
      to: to
    };
  }

  /**
   * Official Meta WhatsApp Cloud API Media Dispatch
   */
  async sendMediaViaMetaCloudApi(phone, mediaUrl, caption = '', options = {}) {
    const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
    if (!setting || !setting.metaAccessToken || !setting.metaPhoneNumberId) {
      throw new Error('Meta WhatsApp Cloud API credentials not configured');
    }

    const cleanPhone = String(phone).replace(/\D/g, '');
    const to = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const version = setting.metaApiVersion || 'v19.0';
    const url = `https://graph.facebook.com/${version}/${setting.metaPhoneNumberId}/messages`;

    const isPdf = String(mediaUrl).toLowerCase().endsWith('.pdf') || options.isPdf;
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to,
      type: isPdf ? 'document' : 'image',
      ...(isPdf
        ? { document: { link: mediaUrl, caption: caption || '', filename: options.fileName || 'document.pdf' } }
        : { image: { link: mediaUrl, caption: caption || '' } })
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${setting.metaAccessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error?.message || `Meta Cloud API HTTP error ${response.status}`);
    }

    return {
      success: true,
      id: data?.messages?.[0]?.id || `META_MEDIA_${Date.now()}`,
      provider: 'META_CLOUD_API',
      to: to
    };
  }

  async sendMessage(phone, message, type = 'SYSTEM', options = {}) {
    // 1. Dual Gateway Check: Check if Official Meta Cloud API is enabled or explicitly requested
    try {
      const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
      if (options.forceMetaCloudApi || (setting && setting.metaCloudApiEnabled && setting.metaAccessToken)) {
        return await this.sendViaMetaCloudApi(phone, message, options);
      }
    } catch (metaErr) {
      console.warn('[WhatsAppService] Meta Cloud API attempt failed, falling back to local gateway:', metaErr.message);
    }

    let engineConfig = 'baileys';
    try {
      const cfgPath = path.resolve(__dirname, '../../data/whatsapp_engine.json');
      if (fs.existsSync(cfgPath)) {
        engineConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8')).engine || 'baileys';
      }
    } catch (_) {}

    if (engineConfig === 'baileys' || !this.client) {
      const engineManager = require('./whatsappEngineManager');
      try {
        return await engineManager.baileysAdapter.sendMessage(phone, message, options);
      } catch (baileysErr) {
        // Fallback to Meta Cloud API if configured
        const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
        if (setting && setting.metaAccessToken && setting.metaPhoneNumberId) {
          console.log('[WhatsAppService] Baileys failed. Auto-fallback routing via Meta Cloud API...');
          return await this.sendViaMetaCloudApi(phone, message, options);
        }
        throw baileysErr;
      }
    }

    this.activeSendCount = (this.activeSendCount || 0) + 1;
    try {
      if (this.status !== 'CONNECTED' || !this.client) {
        console.log(`[OfflineQueue] System/WhatsApp offline (Status: ${this.status}). Placing message into PENDING queue for ${phone}`);
        const queued = await this.queueOfflineMessage({ phone, message, type, options });
        return { status: 'QUEUED', queued: true, queuedMessageId: queued.id };
      }

      const skipFooter = (options && (options.skipFooter || options.noFooter || options.skipMediaFooter)) ||
        (type && String(type).toLowerCase() === 'promo');

      let setting = null;
      try {
        setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
        if (!skipFooter && setting && setting.messageFooter) {
          message = message ? message + '\n\n' + setting.messageFooter : setting.messageFooter;
        } else if (skipFooter) {
          console.log(`[WhatsAppService] Skipping global footer for media/promo message (type: ${type})`);
        }
      } catch(e) { console.error('Error appending footer', e); }

      // Apply Anti-Ban Spintax & Variation
      message = this.applyAntiBanSpintax(message, setting);

      const chatId = await this.resolveRecipientChatId(phone);
      console.log(`Sending message to ${chatId}: ${message}`);
      await this.dismissModals();

      // Enforce Anti-Ban Burst Protection & Typing Simulation
      await this.checkBurstAndEnforceCoolOff(setting);
      await this.simulateHumanPresenceAndTyping(chatId, message, setting);
      let retries = 3;
      while (retries > 0) {
        try {
          let content = message;
          if (options && options.buttons) {
            content = new Buttons(message, options.buttons, options.title || '', options.footer || '');
          } else if (options && options.list) {
            content = new List(message, options.buttonText || 'Menu', options.list, options.title || '', options.footer || '');
          }

          let response = await this.client.sendMessage(chatId, content, { sendSeen: false }).catch(() => null);

          if (!response) {
            throw new Error(`WhatsApp Web was unable to dispatch message to ${chatId}. Recipient chat not found or number is not registered on WhatsApp.`);
          }

          // Record anti-ban success result
          this.recordDispatchResult(true, setting);

          const logType = (typeof type === 'string') ? type : (type && type.type ? String(type.type) : 'SYSTEM');

          // Log success
          await prisma.messageLog.create({
            data: {
              recipientPhone: String(phone || ''),
              content: message,
              type: logType,
              status: 'SENT'
            }
          });
          
          return response;
        } catch (err) {
          retries--;
          const errMsg = (err && err.message) ? String(err.message) : (typeof err === 'string' ? err : JSON.stringify(err));
          const isMemoizeError = errMsg.includes('memoize') || errMsg.includes('getter must include an id');
          const isColdNumberError = errMsg.includes('enqueue') || errMsg.includes('Lid is missing');
          const isTransient = errMsg.includes('detached Frame') || errMsg.includes('Execution context was destroyed') || errMsg.includes('Target closed') || isMemoizeError || isColdNumberError;
          console.error(`Failed to send message to ${phone} (retries left: ${retries}). Error:`, errMsg);
          
          if ((isMemoizeError || isColdNumberError) && this.client?.pupPage) {
            try {
              await this.client.pupPage.evaluate(async (jid) => {
                try {
                  const wid = window.require('WAWebWidFactory').createWid(jid);
                  if (window.require('WAWebCollections').Contact.find) {
                    const c = await window.require('WAWebCollections').Contact.find(wid).catch(() => null);
                    if (c && !c.id) c.id = wid;
                  }
                  const findAction = window.require('WAWebFindChatAction');
                  if (findAction && findAction.findOrCreateLatestChat) {
                    const chatRes = await findAction.findOrCreateLatestChat(wid);
                    if (chatRes && chatRes.chat && !chatRes.chat.contact) {
                      chatRes.chat.contact = window.require('WAWebCollections').Contact.get(wid);
                    }
                  }
                } catch  {}
              }, chatId);
            } catch  {}
          }

          if (retries === 0 || !isTransient) {
            this.recordDispatchResult(false, setting);
            const logType = (typeof type === 'string') ? type : (type && type.type ? String(type.type) : 'SYSTEM');
            // Log failure permanently
            await prisma.messageLog.create({
              data: {
                recipientPhone: String(phone || ''),
                content: message,
                type: logType,
                status: 'FAILED',
                errorMessage: errMsg
              }
            }).catch(e => console.error('Failed to log message error:', e));
            
            if (isTransient && retries === 0) {
               console.log('Transient error persisted. Triggering client restart and queuing message...');
               this.status = 'DISCONNECTED';
               await this.destroyExistingClient().catch(() => {});
               cleanChromeLockFiles();
               this.scheduleReinit(3000);

               try {
                 const queued = await this.queueOfflineMessage({ phone, message, type, options });
                 return { status: 'QUEUED', queued: true, queuedMessageId: queued?.id };
               } catch (qErr) {
                 console.error('[WhatsAppService] Fallback queue message failed:', qErr.message);
               }
            }
            throw err;
          }
          
          // Wait 2 seconds before retrying if transient
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }
    } finally {
      this.activeSendCount = Math.max(0, (this.activeSendCount || 1) - 1);
    }
  }

  async sendMediaMessage(phone, mediaPath, caption = '', type = 'SYSTEM', options = {}) {
    // 1. Dual Gateway Check: Check if Official Meta Cloud API is enabled or explicitly requested
    try {
      const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
      if (options.forceMetaCloudApi || (setting && setting.metaCloudApiEnabled && setting.metaAccessToken)) {
        return await this.sendMediaViaMetaCloudApi(phone, mediaPath, caption, options);
      }
    } catch (metaErr) {
      console.warn('[WhatsAppService] Meta Cloud API media attempt failed, falling back to local gateway:', metaErr.message);
    }

    let engineConfig = 'baileys';
    try {
      const cfgPath = path.resolve(__dirname, '../../data/whatsapp_engine.json');
      if (fs.existsSync(cfgPath)) {
        engineConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8')).engine || 'baileys';
      }
    } catch (_) {}

    if (engineConfig === 'baileys' || !this.client) {
      const engineManager = require('./whatsappEngineManager');
      try {
        return await engineManager.baileysAdapter.sendMediaMessage(phone, mediaPath, caption, type, options);
      } catch (baileysErr) {
        const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
        if (setting && setting.metaAccessToken && setting.metaPhoneNumberId) {
          console.log('[WhatsAppService] Baileys media send failed. Auto-fallback routing via Meta Cloud API...');
          return await this.sendMediaViaMetaCloudApi(phone, mediaPath, caption, options);
        }
        throw baileysErr;
      }
    }

    this.activeSendCount = (this.activeSendCount || 0) + 1;
    try {
      if (this.status !== 'CONNECTED' || !this.client) {
        console.log(`[OfflineQueue] System/WhatsApp offline (Status: ${this.status}). Placing media message into PENDING queue for ${phone}`);
        const queued = await this.queueOfflineMessage({ phone, message: caption, mediaUrl: mediaPath, type, options });
        return { status: 'QUEUED', queued: true, queuedMessageId: queued.id };
      }

      const skipFooter = (options && (options.skipFooter || options.noFooter || options.skipMediaFooter)) ||
        (type && String(type).toLowerCase() === 'promo');

      let setting = null;
      try {
        setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
        if (!skipFooter && setting && setting.messageFooter) {
          caption = caption ? caption + '\n\n' + setting.messageFooter : setting.messageFooter;
        } else if (skipFooter) {
          console.log(`[WhatsAppService] Skipping global footer for media/promo message (type: ${type})`);
        }
      } catch(e) { console.error('Error appending footer', e); }

      // Apply Anti-Ban Spintax on media caption
      caption = this.applyAntiBanSpintax(caption, setting);

      const { MessageMedia } = require('whatsapp-web.js');
      const chatId = await this.resolveRecipientChatId(phone);
      console.log(`Sending media to ${chatId}: ${mediaPath}`);
      await this.dismissModals();

      // Verify file exists and is not 0 bytes
      if (!mediaPath || (typeof mediaPath === 'string' && !fs.existsSync(mediaPath))) {
        throw new Error(`Media file does not exist at path: ${mediaPath}`);
      }

      if (typeof mediaPath === 'string' && fs.statSync(mediaPath).size === 0) {
        throw new Error(`Media file is empty (0 bytes): ${mediaPath}`);
      }

      // Enforce Anti-Ban Burst Protection & Typing Simulation
      await this.checkBurstAndEnforceCoolOff(setting);
      await this.simulateHumanPresenceAndTyping(chatId, caption, setting);

      // Read media into memory buffer to guarantee complete data transmission
      const fileBuffer = typeof mediaPath === 'string' ? fs.readFileSync(mediaPath) : mediaPath;
      const base64Data = fileBuffer.toString('base64');
      let ext = typeof mediaPath === 'string' ? path.extname(mediaPath).toLowerCase() : '.pdf';
      let mimeType = 'application/pdf';
      if (ext === '.jpg' || ext === '.jpeg') mimeType = 'image/jpeg';
      else if (ext === '.png') mimeType = 'image/png';
      else if (ext === '.webp') mimeType = 'image/webp';
      else if (ext === '.txt') mimeType = 'text/plain';

      let displayFilename = typeof mediaPath === 'string' ? path.basename(mediaPath) : 'Document.pdf';
      if (displayFilename.startsWith('tmp_') || displayFilename.startsWith('queued_')) {
        displayFilename = displayFilename.replace(/^tmp_ledger_/, 'Ledger_')
                                         .replace(/^tmp_pdf_/, 'Statement_')
                                         .replace(/^tmp_govt_report_/, 'Govt_Report_')
                                         .replace(/^queued_\d+_/, '')
                                         .replace(/_\d+\.pdf$/i, '.pdf');
      }
      if (!displayFilename.toLowerCase().endsWith('.pdf') && mimeType === 'application/pdf') {
        displayFilename += '.pdf';
      }

      const media = new MessageMedia(mimeType, base64Data, displayFilename);

      const sendOptions = { caption, sendSeen: false };
      if ((mimeType === 'application/pdf' || ext === '.pdf') && !chatId.includes('@newsletter')) {
        sendOptions.sendMediaAsDocument = true;
      }
      // Pre-prime recipient contact and getter protection to prevent memoize errors on un-messaged contacts
      if (this.client?.pupPage) {
        try {
          await this.client.pupPage.evaluate(async (targetChatId) => {
            try {
              const getterModules = [
                'WAWebContactGetters',
                'WAWebFrontendContactGetters',
                'WAWebChatGetters',
                'WAWebFrontendChatGetters',
                'WAWebMsgGetters',
                'WAWebFrontendMsgGetters',
                'WAWebGetEphemeralFieldsMsgActionsUtils'
              ];
              for (const modName of getterModules) {
                try {
                  const mod = window.require(modName);
                  if (!mod) continue;
                  for (const k of Object.keys(mod)) {
                    if (typeof mod[k] === 'function' && !mod[k].__memoizeProtected) {
                      const orig = mod[k];
                      const wrapped = function(...args) {
                        try {
                          if (!args[0] || !args[0].id) return undefined;
                          return orig.apply(this, args);
                        } catch (e) {
                          if (e && e.message && (e.message.includes('memoize') || e.message.includes('getter must include an id'))) {
                            return undefined;
                          }
                          throw e;
                        }
                      };
                      wrapped.__memoizeProtected = true;
                      mod[k] = wrapped;
                    }
                  }
                } catch  {}
              }

              const wid = window.require('WAWebWidFactory').createWid(targetChatId);
              let c = window.require('WAWebCollections').Contact.get(wid);
              if (!c && window.require('WAWebCollections').Contact.find) {
                c = await window.require('WAWebCollections').Contact.find(wid).catch(() => null);
              }
              if (c && !c.id) c.id = wid;
            } catch  {}
          }, chatId);
        } catch  {}
      }

      let retries = 3;
      while (retries > 0) {
        try {
          let response = null;
          if (chatId.includes('@newsletter')) {
            // Channels require sending media first, then text follow-up
            response = await this.client.sendMessage(chatId, media, { sendSeen: false });
            if (caption) {
              await new Promise(r => setTimeout(r, 1200));
              await this.client.sendMessage(chatId, caption, { sendSeen: false });
            }
          } else {
            response = await this.client.sendMessage(chatId, media, sendOptions);
          }
          if (!response) {
            throw new Error(`WhatsApp Web was unable to deliver media to ${chatId}. Recipient chat not found or number is not registered.`);
          }
          
          // Record anti-ban success result
          this.recordDispatchResult(true, setting);

          // Log success
          await prisma.messageLog.create({
            data: {
              recipientPhone: String(phone || ''),
              content: `[MEDIA: ${displayFilename}] ${caption}`,
              type: type,
              status: 'SENT'
            }
          });
          
          return response;
        } catch (err) {
          retries--;
          const errMsg = (err && err.message) ? String(err.message) : (typeof err === 'string' ? err : JSON.stringify(err));
          const isMemoizeError = errMsg.includes('memoize') || errMsg.includes('getter must include an id');
          const isColdNumberError = errMsg.includes('enqueue') || errMsg.includes('Lid is missing');
          const isTransient = errMsg.includes('detached Frame') || errMsg.includes('Execution context was destroyed') || errMsg.includes('Target closed') || isMemoizeError || isColdNumberError;
          console.error(`Failed to send media to ${phone} (retries left: ${retries}). Error:`, errMsg);
          
          if ((isMemoizeError || isColdNumberError) && this.client?.pupPage) {
            try {
              await this.client.pupPage.evaluate(async (jid) => {
                try {
                  const wid = window.require('WAWebWidFactory').createWid(jid);
                  if (window.require('WAWebCollections').Contact.find) {
                    const c = await window.require('WAWebCollections').Contact.find(wid).catch(() => null);
                    if (c && !c.id) c.id = wid;
                  }
                  const findAction = window.require('WAWebFindChatAction');
                  if (findAction && findAction.findOrCreateLatestChat) {
                    const chatRes = await findAction.findOrCreateLatestChat(wid);
                    if (chatRes && chatRes.chat && !chatRes.chat.contact) {
                      chatRes.chat.contact = window.require('WAWebCollections').Contact.get(wid);
                    }
                  }
                } catch  {}
              }, chatId);
            } catch  {}
          }

          if (retries === 0 || !isTransient) {
            this.recordDispatchResult(false, setting);
            // Log failure
            await prisma.messageLog.create({
              data: {
                recipientPhone: String(phone || ''),
                content: `[MEDIA: ${displayFilename}] ${caption}`,
                type: type,
                status: 'FAILED',
                errorMessage: errMsg
              }
            }).catch(e => console.error('Failed to log media error:', e));
            
            if (isTransient && retries === 0) {
               console.log('Transient error persisted. Triggering client restart and queuing media message...');
               this.status = 'DISCONNECTED';
               await this.destroyExistingClient().catch(() => {});
               cleanChromeLockFiles();
               this.scheduleReinit(3000);

               try {
                 const queued = await this.queueOfflineMessage({ phone, message: caption, mediaUrl: mediaPath, type, options });
                 return { status: 'QUEUED', queued: true, queuedMessageId: queued?.id };
               } catch (qErr) {
                 console.error('[WhatsAppService] Fallback queue media message failed:', qErr.message);
               }
            }
            throw err;
          }
          
          // Wait 2 seconds before retrying if transient
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }
    } finally {
      this.activeSendCount = Math.max(0, (this.activeSendCount || 1) - 1);
    }
  }

  async getHealthStatus() {
    const currentStatus = typeof this.getStatus === 'function' ? this.getStatus() : { status: this.status };
    const isConnected = currentStatus.status === 'CONNECTED';
    let setting = null;
    try {
      setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
    } catch  {}

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    let sentToday = 0;
    let failedToday = 0;
    let pendingQueue = 0;

    try {
      sentToday = await prisma.messageLog.count({
        where: { createdAt: { gte: startOfDay }, status: 'SENT' }
      });
      failedToday = await prisma.messageLog.count({
        where: { createdAt: { gte: startOfDay }, status: 'FAILED' }
      });
      pendingQueue = await prisma.scheduledMessage.count({
        where: { status: 'PENDING' }
      });
    } catch  {}

    const warmup = this.calculateWarmupStatus(setting, sentToday);
    const minDelay = setting?.minDelaySeconds !== undefined ? setting.minDelaySeconds : 4;
    const maxDelay = setting?.maxDelaySeconds !== undefined ? setting.maxDelaySeconds : 14;
    const workingHours = `${setting?.workingHoursStart || '09:00'} - ${setting?.workingHoursEnd || '19:00'}`;
    const ceilingLimit = warmup?.dailyCeiling || 200;

    let healthScore = '100% EXCELLENT';
    if (!isConnected) healthScore = '0% DISCONNECTED';
    else if (failedToday > 10) healthScore = '75% ATTENTION NEEDED';
    else if (sentToday >= ceilingLimit) healthScore = '90% CEILING LIMIT REACHED';

    const connectedNumber = currentStatus.info?.phone || currentStatus.info?.user || this.client?.info?.wid?.user || '';
    const pushname = currentStatus.info?.pushname || this.client?.info?.pushname || 'BusySync System';

    return {
      status: currentStatus.status || (isConnected ? 'CONNECTED' : 'DISCONNECTED'),
      connectedNumber,
      pushname,
      battery: '100% (Plugged In)',
      healthScore,
      sentToday,
      failedToday,
      pendingQueue,
      antiBanEnabled: setting?.antiBanEnabled ?? true,
      minDelaySeconds: minDelay,
      maxDelaySeconds: maxDelay,
      workingHours,
      dailyCeilingLimit: ceilingLimit,
      warmup,
      busyApiPriority: setting?.busyApiPriority || 'IMMEDIATE',
      duesPriority: setting?.duesPriority || 'HIGH',
      invoicePriority: setting?.invoicePriority || 'MEDIUM',
      promoPriority: setting?.promoPriority || 'LOW',
      humanSimulationEnabled: setting?.humanSimulationEnabled ?? true,
      typingDelayPerCharMs: setting?.typingDelayPerCharMs || 30,
      spintaxEnabled: setting?.spintaxEnabled ?? true,
      spintaxAiEnabled: setting?.spintaxAiEnabled ?? true,
      burstProtectionLimit: setting?.burstProtectionLimit || 8,
      burstCoolOffSeconds: setting?.burstCoolOffSeconds || 45,
      unsavedNumberDelayExtra: setting?.unsavedNumberDelayExtra || 15,
      autoCircuitBreaker: setting?.autoCircuitBreaker ?? true,
      circuitBreakerActive: this.isCircuitBreakerActive()
    };
  }

  async processMessageQueue(specificId = null) {
    if (this.isProcessingMessages) {
      console.log('QUEUE: Previous queue is still processing. Skipping.');
      return { success: false, message: 'Queue is currently processing' };
    }
    
    if (!this.isConnected) {
      console.log('QUEUE: WhatsApp not connected. Skipping.');
      return { success: false, message: 'WhatsApp not connected' };
    }

    if (this.isCircuitBreakerActive()) {
      return { success: false, message: 'Circuit breaker is active. Queue paused for session safety.' };
    }

    this.isProcessingMessages = true;
    console.log('QUEUE: Checking for scheduled WhatsApp messages...');

    let sentCount = 0;
    try {
      const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
      const antiBanOn = setting?.antiBanEnabled ?? true;
      const minDelay = setting?.minDelaySeconds !== undefined ? setting.minDelaySeconds : 4;
      const maxDelay = setting?.maxDelaySeconds !== undefined ? setting.maxDelaySeconds : 14;
      const startWork = setting?.workingHoursStart || '09:00';
      const endWork = setting?.workingHoursEnd || '19:00';

      // Check Business Working Hours Window
      const now = new Date();
      const currentHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (antiBanOn && !specificId && (currentHM < startWork || currentHM > endWork)) {
        console.log(`QUEUE Anti-Ban: Current time (${currentHM}) is outside business hours (${startWork} - ${endWork}). Skipping queue batch.`);
        return { success: true, message: `Outside working hours (${startWork} - ${endWork})`, count: 0 };
      }

      // Check Daily Ceiling Limit & Automated Warm-up Stage
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const sentTodayCount = await prisma.messageLog.count({
        where: { createdAt: { gte: startOfDay }, status: 'SENT' }
      }).catch(() => 0);

      const warmupStatus = this.calculateWarmupStatus(setting, sentTodayCount);
      const ceilingLimit = antiBanOn ? warmupStatus.dailyCeiling : 999999;

      if (antiBanOn && !specificId && sentTodayCount >= ceilingLimit) {
        console.log(`QUEUE Anti-Ban: Daily ceiling limit of ${ceilingLimit} reached for Warmup Day ${warmupStatus.currentDay} (${sentTodayCount} sent today). Pausing dispatch.`);
        return { success: true, message: `Daily ceiling limit (${ceilingLimit}) reached for Warmup Day ${warmupStatus.currentDay}`, count: 0, warmup: warmupStatus };
      }

      const whereClause = { status: 'PENDING' };
      if (specificId) {
        whereClause.id = specificId;
      } else {
        whereClause.scheduledDate = { lte: new Date() };
      }

      let pendingMessages = await prisma.scheduledMessage.findMany({
        where: whereClause
      });

      if (pendingMessages.length === 0) {
        return { success: true, message: 'No pending messages found', count: 0 };
      }

      // Grace window filter: BUSY_API messages created less than 120 seconds ago are skipped by the
      // cron (they are still being actively handled by the live handleBusySend HTTP request).
      // This prevents the cron from immediately re-dispatching a message that's mid-flight.
      if (!specificId) {
        const graceMs = 120000; // 2 minutes
        const graceThreshold = new Date(Date.now() - graceMs);
        const beforeFilter = pendingMessages.length;
        pendingMessages = pendingMessages.filter(msg => {
          if (msg.messageType === 'BUSY_API' && msg.createdAt && new Date(msg.createdAt) > graceThreshold) {
            console.log(`QUEUE: Skipping fresh BUSY_API message ID ${msg.id} (created ${Math.round((Date.now() - new Date(msg.createdAt)) / 1000)}s ago \u2014 within 120s grace window).`);
            return false;
          }
          return true;
        });
        if (pendingMessages.length < beforeFilter) {
          console.log(`QUEUE: Grace window filtered ${beforeFilter - pendingMessages.length} fresh BUSY_API message(s) from this batch.`);
        }
      }

      // Priority Sorting (IMMEDIATE [5] -> HIGH [3] -> MEDIUM [2] -> LOW [1])
      const priorityMap = { 'IMMEDIATE': 5, 'HIGH': 3, 'MEDIUM': 2, 'LOW': 1 };
      const busyPrio = setting?.busyApiPriority || 'IMMEDIATE';
      const duesPrio = setting?.duesPriority || 'HIGH';
      const invPrio = setting?.invoicePriority || 'MEDIUM';
      const promoPrio = setting?.promoPriority || 'LOW';

      pendingMessages.sort((a, b) => {
        const getPrioScore = (msg) => {
          if (msg.messageType === 'BUSY_API' || msg.messageType === 'REALTIME_SALE') return priorityMap[busyPrio] || 5;
          if (msg.messageType === 'PAYMENT_REMINDER' || msg.messageType === 'DUES') return priorityMap[duesPrio] || 3;
          if (msg.messageType === 'INVOICE' || msg.messageType === 'SALES') return priorityMap[invPrio] || 2;
          return priorityMap[promoPrio] || 1;
        };
        return getPrioScore(b) - getPrioScore(a);
      });

      console.log(`QUEUE: Found ${pendingMessages.length} priority-sorted messages to dispatch.`);

      const template = await prisma.messageTemplate.findUnique({
        where: { name: 'FEEDBACK' }
      });

      for (const msg of pendingMessages) {
        let text = msg.message;
        
        if (!text && template && template.content) {
          text = template.content
            .replace(/{{partyName}}/g, msg.customerName || 'Customer')
            .replace(/{{itemName}}/g, msg.itemName || 'your recent purchase');
        }

        if (!text) continue;

        // Dedup guard for BUSY_API: check if message was already sent live via direct HTTP dispatch
        if (msg.messageType === 'BUSY_API') {
          const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
          const cleanPhone = String(msg.mobileNo || '').replace(/[^0-9]/g, '');
          const alreadySent = await prisma.messageLog.findFirst({
            where: {
              recipientPhone: { in: [cleanPhone, `91${cleanPhone.slice(-10)}`, cleanPhone.slice(-10)] },
              type: 'BUSY_API',
              status: 'SENT',
              createdAt: { gte: fifteenMinAgo }
            }
          });
          if (alreadySent) {
            console.log(`QUEUE: Message to ${msg.mobileNo} was already dispatched live at ${alreadySent.createdAt} (Log ID ${alreadySent.id}). Cancelling queue ID ${msg.id} to prevent duplicate send.`);
            await prisma.scheduledMessage.update({
              where: { id: msg.id },
              data: { status: 'CANCELLED_DUPLICATE' }
            });
            continue;
          }
        }

        try {
          // Dynamic fallback: If SALES_INVOICE or PAYMENT_RECEIPT is missing mediaUrl, generate PDF on-the-fly
          if (!msg.mediaUrl && msg.voucherId) {
            try {
              const pdfService = require('./pdfService');
              if (msg.messageType === 'SALES_INVOICE' || msg.messageType === 'INVOICE') {
                const res = await pdfService.generateVoucherPdf(msg.voucherId);
                msg.mediaUrl = typeof res === 'string' ? res : (res?.pdfPath || null);
              }
            } catch (_) {}
          }

          const dispatchType = msg.messageType || (msg.message ? 'SMART_MESSAGE' : 'FEEDBACK');
          if (msg.mediaUrl) {
            await this.sendMediaMessage(msg.mobileNo, msg.mediaUrl, text, dispatchType);
            console.log(`QUEUE: Sent media message (${dispatchType}) to ${msg.mobileNo}`);
          } else {
            await this.sendMessage(msg.mobileNo, text, dispatchType);
            console.log(`QUEUE: Sent text message (${dispatchType}) to ${msg.mobileNo}`);
          }
          
          await prisma.scheduledMessage.update({
            where: { id: msg.id },
            data: { status: 'SENT' }
          });

          if (msg.accountCode) {
            try {
              await prisma.account.updateMany({
                where: { masterCode: msg.accountCode },
                data: { lastReminderSentAt: new Date() }
              });
            } catch  {}
          }
          
          // Clean up persistent queue file if stored in queued_media
          if (msg.mediaUrl && typeof msg.mediaUrl === 'string' && msg.mediaUrl.includes('queued_media') && fs.existsSync(msg.mediaUrl)) {
            try { fs.unlinkSync(msg.mediaUrl); } catch  {}
          }

          sentCount++;
          
          // Anti-Ban Smart Delay System: Adaptive delay based on contact status & jitter
          if (!specificId) {
            const delaySec = await this.getAdaptivePacingDelay(msg.mobileNo, setting);
            console.log(`[Anti-Ban Engine] Adaptive pacing: Waiting ${delaySec}s before next queue dispatch...`);
            await new Promise(r => setTimeout(r, delaySec * 1000));
          }
        } catch (err) {
          console.error(`QUEUE: Failed to send to ${msg.mobileNo}`, err);
          await prisma.scheduledMessage.update({
            where: { id: msg.id },
            data: { status: 'FAILED' }
          });
        }
      }
      
      // Process Feedback Queue AFTER main queue finishes (not simultaneously)
      // Running both queues at the same time doubles the send rate and triggers burst detection
      if (sentCount > 0) {
        console.log('[GoogleReview] Main queue complete. Starting feedback queue sequentially...');
        await this.processFeedbackQueue().catch(e => console.error('[GoogleReview] Feedback queue notice:', e.message));
      } else {
        this.processFeedbackQueue().catch(e => console.error('[GoogleReview] Feedback queue notice:', e.message));
      }

      return { success: true, count: sentCount, message: `Successfully sent ${sentCount} messages` };
    } catch (err) {
      console.error('QUEUE Error:', err);
      return { success: false, message: err.message };
    } finally {
      this.isProcessingMessages = false;
    }
  }

  // --- Group Operations ---
  
  async getChats() {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.getChats();
    }
    if (this.status !== 'CONNECTED' || !this.client) {
      throw new Error('WhatsApp client is not connected');
    }
    const timeoutPromise = (ms) => new Promise(r => setTimeout(() => r([]), ms));
    
    // Method 1: Check client.pupPage evaluation (chats + channels)
    if (this.client.pupPage) {
      try {
        const evaluated = await Promise.race([
          this.client.pupPage.evaluate(() => {
            try {
              let chatModels = [];
              let newsModels = [];

              // 1. Extract regular chats & groups
              if (window.Store && window.Store.Chat && typeof window.Store.Chat.getModelsArray === 'function') {
                chatModels = window.Store.Chat.getModelsArray();
              } else if (window.require) {
                try {
                  const chatColl = window.require('WAWebCollections')?.Chat || window.require('WAWebChatCollection');
                  if (chatColl && typeof chatColl.getModelsArray === 'function') {
                    chatModels = chatColl.getModelsArray();
                  } else if (chatColl && chatColl.models) {
                    chatModels = chatColl.models;
                  }
                } catch  {}
              }

              // 2. Extract channels / newsletters from WAWebNewsletterCollection
              if (window.require) {
                try {
                  const colls = window.require('WAWebCollections');
                  const nc = colls?.WAWebNewsletterCollection || colls?.Newsletter || colls?.NewsletterCollection;
                  if (nc) {
                    newsModels = nc.getModelsArray ? nc.getModelsArray() : (nc.models || []);
                  }
                } catch  {}
                if (!newsModels || newsModels.length === 0) {
                  try {
                    const nc = window.require('WAWebNewsletterCollection');
                    if (nc) newsModels = nc.getModelsArray ? nc.getModelsArray() : (nc.models || []);
                  } catch  {}
                }
              }
              if ((!newsModels || newsModels.length === 0) && window.Store) {
                const nc = window.Store.Newsletter || window.Store.NewsletterCollection;
                if (nc) newsModels = nc.getModelsArray ? nc.getModelsArray() : (nc.models || []);
              }

              const formattedChats = (chatModels || []).map(m => {
                const jid = m.id?._serialized || m.id;
                const isGrp = Boolean(m.isGroup || (typeof jid === 'string' && jid.includes('@g.us')));
                const isCh = Boolean(m.isChannel || (typeof jid === 'string' && jid.includes('@newsletter')));
                return {
                  id: jid,
                  name: m.name || m.formattedTitle || (isGrp ? 'WhatsApp Group' : 'WhatsApp Chat'),
                  isGroup: isGrp && !isCh,
                  isChannel: isCh,
                  type: isCh ? 'Channel' : (isGrp ? 'Group' : 'Direct Chat'),
                  unreadCount: m.unreadCount || 0
                };
              }).filter(x => x.id);

              const formattedChannels = (newsModels || []).map(m => {
                const jid = m.id?._serialized || (typeof m.id === 'string' ? m.id : String(m.id || ''));
                const name = m.name || m.formattedTitle || m.newsletterMetadata?.name || m.title || 'WhatsApp Channel';
                const role = m.newsletterMetadata?.membershipType || m.membershipType || 'subscriber';
                return {
                  id: jid,
                  name: name,
                  isGroup: false,
                  isChannel: true,
                  role: role,
                  type: 'Channel',
                  unreadCount: m.unreadCount || 0
                };
              }).filter(x => x.id && x.id.includes('@newsletter'));

              const seen = new Set();
              const combined = [];
              [...formattedChannels, ...formattedChats].forEach(item => {
                if (item.id && !seen.has(item.id)) {
                  seen.add(item.id);
                  combined.push(item);
                }
              });

              return combined;
            } catch  { return []; }
          }),
          timeoutPromise(4000)
        ]);
        if (Array.isArray(evaluated) && evaluated.length > 0) {
          return evaluated;
        }
      } catch  {}
    }

    // Method 2: client.getChats() fallback
    try {
      if (typeof this.client.getChats === 'function') {
        const raw = await Promise.race([
          this.client.getChats().catch(() => []),
          timeoutPromise(3000)
        ]);
        if (Array.isArray(raw) && raw.length > 0) {
          let list = raw.map(c => {
            const jid = c.id?._serialized || c.id;
            const isGrp = Boolean(c.isGroup || jid?.endsWith('@g.us'));
            const isCh = Boolean(c.isChannel || jid?.endsWith('@newsletter'));
            return {
              id: jid,
              name: c.name || c.formattedTitle || (isGrp ? 'WhatsApp Group' : 'WhatsApp Chat'),
              isGroup: isGrp && !isCh,
              isChannel: isCh,
              type: isCh ? 'Channel' : (isGrp ? 'Group' : 'Direct Chat'),
              unreadCount: c.unreadCount || 0
            };
          });
          // Merge channels if missing
          try {
            const chs = await this.getChannels();
            if (chs && chs.length > 0) {
              const seen = new Set(list.map(x => x.id));
              const newChs = chs.filter(x => !seen.has(x.id));
              list = [...newChs, ...list];
            }
          } catch  {}
          return list;
        }
      }
    } catch  {}

    return [];
  }

  async getGroups() {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.getGroups();
    }
    if (this.status !== 'CONNECTED' || !this.client) {
      throw new Error('WhatsApp client is not connected');
    }
    const timeoutPromise = (ms) => new Promise(r => setTimeout(() => r([]), ms));

    // Try live puppeteer evaluation first
    if (this.client.pupPage) {
      try {
        const liveGroups = await Promise.race([
          this.client.pupPage.evaluate(() => {
            try {
              let models = [];
              if (window.Store && window.Store.Chat && typeof window.Store.Chat.getModelsArray === 'function') {
                models = window.Store.Chat.getModelsArray();
              } else if (window.require) {
                const chatColl = window.require('WAWebCollections')?.Chat || window.require('WAWebChatCollection');
                if (chatColl && typeof chatColl.getModelsArray === 'function') {
                  models = chatColl.getModelsArray();
                }
              }
              return (models || []).filter(m => {
                const jid = m.id?._serialized || m.id || '';
                return (m.isGroup || jid.includes('@g.us')) && !jid.includes('@newsletter');
              }).map(g => ({
                id: g.id?._serialized || g.id,
                name: g.name || g.formattedTitle || 'WhatsApp Group',
                isGroup: true,
                isChannel: false,
                participantsCount: g.groupMetadata?.participants?.length || 0
              }));
            } catch  { return []; }
          }),
          timeoutPromise(3000)
        ]);
        if (Array.isArray(liveGroups) && liveGroups.length > 0) {
          return liveGroups;
        }
      } catch  {}
    }

    try {
      const contacts = await this.client.getContacts();
      const groups = contacts.filter(c => c.isGroup && !c.id?._serialized?.endsWith('@newsletter'));
      return groups.map(g => ({
        id: g.id._serialized,
        name: g.name || g.pushname || 'WhatsApp Group',
        isGroup: true,
        isChannel: false
      }));
    } catch  {
      return [];
    }
  }

  async getGroupParticipants(groupId) {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.getGroupParticipants(groupId);
    }
    if (this.status !== 'CONNECTED' || !this.client) {
      throw new Error('WhatsApp client is not connected');
    }

    const timeoutPromise = (ms) => new Promise(r => setTimeout(() => r(null), ms));

    // Method 1: Live Puppeteer evaluation (fastest and retrieves pushnames/names)
    if (this.client.pupPage) {
      try {
        const liveResult = await Promise.race([
          this.client.pupPage.evaluate(async (targetGid) => {
            try {
              let chat = null;
              if (window.Store && window.Store.Chat) {
                chat = window.Store.Chat.get(targetGid);
              }
              if (!chat && window.require) {
                try {
                  const chatColl = window.require('WAWebCollections')?.Chat || window.require('WAWebChatCollection');
                  if (chatColl) chat = chatColl.get(targetGid);
                } catch (e) {}
              }

              let metadata = chat?.groupMetadata;
              if (!metadata || !metadata.participants || metadata.participants.length === 0) {
                if (window.Store && window.Store.GroupMetadata) {
                  metadata = window.Store.GroupMetadata.get(targetGid);
                  if (!metadata && typeof window.Store.GroupMetadata.find === 'function') {
                    metadata = await window.Store.GroupMetadata.find(targetGid);
                  }
                }
              }

              let rawParts = [];
              if (metadata && metadata.participants) {
                if (typeof metadata.participants.getModelsArray === 'function') {
                  rawParts = metadata.participants.getModelsArray();
                } else if (Array.isArray(metadata.participants)) {
                  rawParts = metadata.participants;
                }
              }

              if ((!rawParts || rawParts.length === 0) && chat && chat.participants) {
                if (typeof chat.participants.getModelsArray === 'function') {
                  rawParts = chat.participants.getModelsArray();
                } else if (Array.isArray(chat.participants)) {
                  rawParts = chat.participants;
                }
              }

              const list = [];
              for (const p of (rawParts || [])) {
                const wid = p.id?._serialized || (typeof p.id === 'string' ? p.id : (p.id?.user ? `${p.id.user}@c.us` : ''));
                const user = p.id?.user || (typeof wid === 'string' ? wid.split('@')[0] : '');

                let phone = '';
                if (p.phoneNumber) phone = String(p.phoneNumber);
                if (!phone && p.jid && p.jid.includes('@c.us')) phone = p.jid.split('@')[0];
                if (!phone && wid && wid.includes('@c.us')) phone = wid.split('@')[0];

                let contactName = '';
                let pushname = '';
                try {
                  let c = null;
                  if (window.Store && window.Store.Contact) {
                    c = window.Store.Contact.get(wid);
                  }
                  if (!c && window.require) {
                    const cColl = window.require('WAWebCollections')?.Contact || window.require('WAWebContactCollection');
                    if (cColl) c = cColl.get(wid);
                  }
                  if (c) {
                    contactName = c.name || c.formattedTitle || '';
                    pushname = c.pushname || '';
                    if (!phone && c.phoneNumber) phone = String(c.phoneNumber);
                    if (!phone && c.id?._serialized?.includes('@c.us')) phone = c.id.user;
                    if (!phone && c.userid && !c.userid.includes('@')) phone = c.userid;
                  }
                } catch (ce) {}

                // If still empty and wid has @lid, check WAWebLidUtils
                if (!phone && (wid.includes('@lid') || (p.id && String(p.id).includes('lid')))) {
                  try {
                    if (window.Store && window.Store.LidUtils && typeof window.Store.LidUtils.getPhoneNumber === 'function') {
                      const pn = window.Store.LidUtils.getPhoneNumber(wid);
                      if (pn) phone = String(pn);
                    } else if (window.require) {
                      const lidUtils = window.require('WAWebLidUtils') || window.require('WAWebLid')?.LidUtils;
                      if (lidUtils && typeof lidUtils.getPhoneNumber === 'function') {
                        const pn = lidUtils.getPhoneNumber(wid);
                        if (pn) phone = String(pn);
                      }
                    }
                  } catch (le) {}
                }

                const cleanPhone = phone ? String(phone).replace(/[^0-9]/g, '') : (user ? String(user).replace(/[^0-9]/g, '') : '');

                list.push({
                  id: wid,
                  user: cleanPhone || user,
                  mobileNo: cleanPhone || user,
                  name: contactName || pushname || '',
                  pushname: pushname || '',
                  isAdmin: !!p.isAdmin,
                  isSuperAdmin: !!p.isSuperAdmin,
                  role: p.isSuperAdmin ? 'SuperAdmin' : (p.isAdmin ? 'Admin' : 'Member')
                });
              }

              return {
                groupTitle: chat?.name || chat?.formattedTitle || metadata?.subject || 'WhatsApp Group',
                participants: list
              };
            } catch (err) {
              return { error: err.message, participants: [] };
            }
          }, groupId),
          timeoutPromise(6000)
        ]);

        if (liveResult && Array.isArray(liveResult.participants) && liveResult.participants.length > 0) {
          return liveResult;
        }
      } catch (err) {
        console.warn('[WhatsAppService] live participant extraction warning:', err.message);
      }
    }

    // Method 2: whatsapp-web.js standard API: client.getChatById
    try {
      const chat = await this.client.getChatById(groupId);
      if (chat && chat.participants) {
        const parts = [];
        for (const p of chat.participants) {
          const serialized = p.id?._serialized || `${p.id?.user}@c.us`;
          const user = p.id?.user || (serialized ? serialized.split('@')[0] : '');
          parts.push({
            id: serialized,
            user: user,
            mobileNo: user,
            name: '',
            pushname: '',
            isAdmin: !!p.isAdmin,
            isSuperAdmin: !!p.isSuperAdmin,
            role: p.isSuperAdmin ? 'SuperAdmin' : (p.isAdmin ? 'Admin' : 'Member')
          });
        }
        return {
          groupTitle: chat.name || 'WhatsApp Group',
          participants: parts
        };
      }
    } catch (e) {
      console.warn('[WhatsAppService] getChatById fallback failed:', e.message);
    }

    return { groupTitle: 'WhatsApp Group', participants: [] };
  }

  async getMultiGroupParticipants(groupIds = []) {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.getMultiGroupParticipants(groupIds);
    }
    if (this.status !== 'CONNECTED' || !this.client) {
      throw new Error('WhatsApp client is not connected');
    }

    const timeoutPromise = (ms) => new Promise(r => setTimeout(() => r(null), ms));

    if (this.client.pupPage) {
      try {
        const liveData = await Promise.race([
          this.client.pupPage.evaluate(async (targetGids) => {
            try {
              let chatModels = [];
              if (window.Store && window.Store.Chat && typeof window.Store.Chat.getModelsArray === 'function') {
                chatModels = window.Store.Chat.getModelsArray();
              } else if (window.require) {
                const chatColl = window.require('WAWebCollections')?.Chat || window.require('WAWebChatCollection');
                if (chatColl && typeof chatColl.getModelsArray === 'function') {
                  chatModels = chatColl.getModelsArray();
                }
              }

              const filterAll = !targetGids || targetGids.length === 0 || targetGids.includes('ALL');
              const selectedChats = (chatModels || []).filter(m => {
                const jid = m.id?._serialized || m.id || '';
                const isGrp = (m.isGroup || jid.includes('@g.us')) && !jid.includes('@newsletter');
                if (!isGrp) return false;
                return filterAll || targetGids.includes(jid);
              });

              const groupsSummary = [];
              const participantMap = {};
              let totalMemberships = 0;

              for (const chat of selectedChats) {
                const gId = chat.id?._serialized || chat.id || '';
                const gName = chat.name || chat.formattedTitle || 'WhatsApp Group';

                let meta = chat.groupMetadata;
                if (!meta && window.Store?.GroupMetadata) {
                  meta = window.Store.GroupMetadata.get(gId);
                }

                let rawParts = [];
                if (meta && meta.participants) {
                  rawParts = typeof meta.participants.getModelsArray === 'function'
                    ? meta.participants.getModelsArray()
                    : (Array.isArray(meta.participants) ? meta.participants : []);
                }
                if ((!rawParts || rawParts.length === 0) && chat.participants) {
                  rawParts = typeof chat.participants.getModelsArray === 'function'
                    ? chat.participants.getModelsArray()
                    : (Array.isArray(chat.participants) ? chat.participants : []);
                }

                groupsSummary.push({
                  id: gId,
                  name: gName,
                  count: rawParts.length
                });
                totalMemberships += rawParts.length;

                for (const p of rawParts) {
                  const wid = p.id?._serialized || (typeof p.id === 'string' ? p.id : (p.id?.user ? `${p.id.user}@c.us` : ''));
                  const user = p.id?.user || (typeof wid === 'string' ? wid.split('@')[0] : '');

                  let phone = '';
                  if (p.phoneNumber) phone = String(p.phoneNumber);
                  if (!phone && p.jid && p.jid.includes('@c.us')) phone = p.jid.split('@')[0];
                  if (!phone && wid && wid.includes('@c.us')) phone = wid.split('@')[0];

                  let contactName = '';
                  let pushname = '';
                  try {
                    let c = null;
                    if (window.Store && window.Store.Contact) {
                      c = window.Store.Contact.get(wid);
                    }
                    if (!c && window.require) {
                      const cColl = window.require('WAWebCollections')?.Contact || window.require('WAWebContactCollection');
                      if (cColl) c = cColl.get(wid);
                    }
                    if (c) {
                      contactName = c.name || c.formattedTitle || '';
                      pushname = c.pushname || '';
                      if (!phone && c.phoneNumber) phone = String(c.phoneNumber);
                      if (!phone && c.id?._serialized?.includes('@c.us')) phone = c.id.user;
                      if (!phone && c.userid && !c.userid.includes('@')) phone = c.userid;
                    }
                  } catch (ce) {}

                  // LID resolution
                  if (!phone && (wid.includes('@lid') || (p.id && String(p.id).includes('lid')))) {
                    try {
                      if (window.Store && window.Store.LidUtils && typeof window.Store.LidUtils.getPhoneNumber === 'function') {
                        const pn = window.Store.LidUtils.getPhoneNumber(wid);
                        if (pn) phone = String(pn);
                      } else if (window.require) {
                        const lidUtils = window.require('WAWebLidUtils') || window.require('WAWebLid')?.LidUtils;
                        if (lidUtils && typeof lidUtils.getPhoneNumber === 'function') {
                          const pn = lidUtils.getPhoneNumber(wid);
                          if (pn) phone = String(pn);
                        }
                      }
                    } catch (le) {}
                  }

                  const cleanPhone = phone ? String(phone).replace(/[^0-9]/g, '') : (user ? String(user).replace(/[^0-9]/g, '') : '');
                  const key = (cleanPhone && cleanPhone.length >= 10) ? cleanPhone.slice(-10) : (wid || user);
                  const role = p.isSuperAdmin ? 'SuperAdmin' : (p.isAdmin ? 'Admin' : 'Member');

                  if (!participantMap[key]) {
                    participantMap[key] = {
                      key,
                      id: wid,
                      mobileNo: cleanPhone || user,
                      name: contactName || pushname || '',
                      pushname: pushname || '',
                      whatsappName: contactName || pushname || '',
                      groups: [{ id: gId, name: gName, role }],
                      groupCount: 1,
                      isAdmin: !!p.isAdmin,
                      isSuperAdmin: !!p.isSuperAdmin,
                      role: role
                    };
                  } else {
                    const existing = participantMap[key];
                    if (!existing.groups.some(g => g.id === gId)) {
                      existing.groups.push({ id: gId, name: gName, role });
                      existing.groupCount = existing.groups.length;
                    }
                    if (p.isAdmin || p.isSuperAdmin) {
                      existing.isAdmin = true;
                      if (p.isSuperAdmin) existing.isSuperAdmin = true;
                      existing.role = 'Admin';
                    }
                    if (!existing.name && (contactName || pushname)) {
                      existing.name = contactName || pushname;
                      existing.whatsappName = contactName || pushname;
                    }
                  }
                }
              }

              const uniqueList = Object.values(participantMap);
              return {
                selectedGroupsCount: selectedChats.length,
                totalMemberships,
                uniqueReach: uniqueList.length,
                duplicateCount: totalMemberships - uniqueList.length,
                groups: groupsSummary,
                participants: uniqueList
              };
            } catch (err) {
              return { error: err.message, groups: [], participants: [] };
            }
          }, groupIds),
          timeoutPromise(15000)
        ]);

        if (liveData && Array.isArray(liveData.participants)) {
          return liveData;
        }
      } catch (err) {
        console.warn('[WhatsAppService] getMultiGroupParticipants error:', err.message);
      }
    }

    return {
      selectedGroupsCount: 0,
      totalMemberships: 0,
      uniqueReach: 0,
      duplicateCount: 0,
      groups: [],
      participants: []
    };
  }

  async getChannels() {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.getChannels();
    }
    if (this.status !== 'CONNECTED' || !this.client) {
      throw new Error('WhatsApp client is not connected');
    }
    const timeoutPromise = (ms) => new Promise(r => setTimeout(() => r([]), ms));

    // Method 1: Direct Puppeteer extraction of WAWebNewsletterCollection (100% reliable)
    if (this.client.pupPage) {
      try {
        const liveChannels = await Promise.race([
          this.client.pupPage.evaluate(() => {
            try {
              let arr = [];
              if (window.require) {
                try {
                  const colls = window.require('WAWebCollections');
                  const nc = colls?.WAWebNewsletterCollection || colls?.Newsletter || colls?.NewsletterCollection;
                  if (nc) {
                    arr = nc.getModelsArray ? nc.getModelsArray() : (nc.models || []);
                  }
                } catch  {}
                if (!arr || arr.length === 0) {
                  try {
                    const nc = window.require('WAWebNewsletterCollection');
                    if (nc) arr = nc.getModelsArray ? nc.getModelsArray() : (nc.models || []);
                  } catch  {}
                }
              }
              if ((!arr || arr.length === 0) && window.Store) {
                const nc = window.Store.Newsletter || window.Store.NewsletterCollection;
                if (nc) arr = nc.getModelsArray ? nc.getModelsArray() : (nc.models || []);
              }

              return (arr || []).map(m => {
                const jid = m.id?._serialized || (typeof m.id === 'string' ? m.id : String(m.id || ''));
                const name = m.name || m.formattedTitle || m.newsletterMetadata?.name || m.title || 'WhatsApp Channel';
                const role = m.newsletterMetadata?.membershipType || m.membershipType || 'subscriber';
                const canSend = Boolean(m.canSend || role === 'owner' || role === 'admin');
                return {
                  id: jid,
                  name: name,
                  isChannel: true,
                  isGroup: false,
                  type: 'Channel',
                  role: role,
                  canSend: canSend,
                  unreadCount: m.unreadCount || 0
                };
              }).filter(x => x.id && x.id.includes('@newsletter'));
            } catch  {
              return [];
            }
          }),
          timeoutPromise(3000)
        ]);

        if (Array.isArray(liveChannels) && liveChannels.length > 0) {
          return liveChannels;
        }
      } catch  {}
    }

    // Method 2: Fallback to client.getChannels() if available
    try {
      if (typeof this.client.getChannels === 'function') {
        const rawChannels = await Promise.race([
          this.client.getChannels().catch(() => []),
          timeoutPromise(2000)
        ]);
        if (Array.isArray(rawChannels) && rawChannels.length > 0) {
          return rawChannels.map(ch => ({
            id: ch.id?._serialized || ch.id,
            name: ch.name || 'WhatsApp Channel',
            isChannel: true,
            isGroup: false,
            type: 'Channel'
          }));
        }
      }
    } catch  {}

    return [];
  }

  async getContactGroups(mobileNo) {
    if (this.status !== 'CONNECTED' || !this.client) return [];
    
    const formattedNumber = this.formatNumber(mobileNo);
    const contacts = await this.client.getContacts();
    const groupContacts = contacts.filter(c => c.isGroup);
    
    const contactGroups = [];
    
    try {
      const groupIds = groupContacts.map(g => g.id._serialized);
      const groupsWithParticipant = await this.client.pupPage.evaluate(async (gIds, targetNumber) => {
        const found = [];
        const widFactory = window.require('WAWebWidFactory');
        const collections = window.require('WAWebCollections');
        
        for (const gId of gIds) {
          try {
            const groupWid = widFactory.createWid(gId);
            
            const meta = collections.GroupMetadata.get(groupWid);
            if (meta && meta.participants) {
              const participants = meta.participants.serialize();
              if (participants.some(p => p.id._serialized === targetNumber)) {
                found.push(gId);
              }
            }
          } catch {}
        }
        return found;
      }, groupIds, formattedNumber);
      
      for (const id of groupsWithParticipant) {
        const group = groupContacts.find(g => g.id._serialized === id);
        if (group) {
          contactGroups.push({ id: group.id._serialized, name: group.name || group.pushname || 'Unknown Group' });
        }
      }
    } catch (e) {
      console.error('Failed to fetch contact groups via evaluate', e);
    }
    
    return contactGroups;
  }

  async addToGroup(groupId, mobileNo) {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.addToGroup(groupId, mobileNo);
    }
    if (this.status !== 'CONNECTED' || !this.client) {
      throw new Error('WhatsApp client is not connected');
    }
    const formattedNumber = this.formatNumber(mobileNo);
    
    try {
      const result = await this.client.pupPage.evaluate(async (gId, pId) => {
        const groupWid = window.require('WAWebWidFactory').createWid(gId);
        const pWid = window.require('WAWebWidFactory').createWid(pId);
        
        // Directly call the underlying RPC function to bypass the broken Chat.get
        const rpcPromise = window.WWebJS.getAddParticipantsRpcResult(groupWid, pWid);
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout waiting for WhatsApp RPC')), 15000));
        const rpcResult = await Promise.race([rpcPromise, timeoutPromise]);
        
        if (rpcResult.code === 403) {
          throw new Error('This person\'s Privacy Settings prevent them from being added to groups by you.');
        } else if (rpcResult.code === 409) {
          throw new Error('This person is already a member of the group.');
        } else if (rpcResult.code === 404) {
          throw new Error('This person does not have a valid WhatsApp account.');
        } else if (rpcResult.code !== 200) {
          throw new Error(`WhatsApp rejected the addition (Code ${rpcResult.code}).`);
        }
        return true;
      }, groupId, formattedNumber);
      
      return result;
    } catch (e) {
      // The error from evaluate is prefixed with "Error: ", so we clean it up if possible
      const cleanMessage = e.message ? e.message.replace('Error: ', '') : String(e);
      throw new Error(cleanMessage);
    }
  }

  get isConnected() {
    let engineConfig = 'baileys';
    try {
      const cfgPath = path.resolve(__dirname, '../../data/whatsapp_engine.json');
      if (fs.existsSync(cfgPath)) {
        engineConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8')).engine || 'baileys';
      }
    } catch (_) {}
    if (engineConfig === 'baileys' || !this.client) {
      try {
        const engineManager = require('./whatsappEngineManager');
        return engineManager.getStatus().status === 'CONNECTED';
      } catch (_) {
        return false;
      }
    }
    return this.status === 'CONNECTED';
  }

  cleanChromeLockFiles() {
    return cleanChromeLockFiles();
  }

  async processScheduledMessages(specificId = null) {
    return await this.processMessageQueue(specificId);
  }

  async addParticipantToGroup(groupId, mobileNo) {
    return await this.addToGroup(groupId, mobileNo);
  }

  async removeParticipantFromGroup(groupId, mobileNo) {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.removeParticipantFromGroup(groupId, mobileNo);
    }
    if (this.status !== 'CONNECTED' || !this.client) {
      throw new Error('WhatsApp client is not connected');
    }
    const formattedNumber = this.formatNumber(mobileNo);
    try {
      const result = await this.client.pupPage.evaluate(async (gId, pId) => {
        const groupWid = window.require('WAWebWidFactory').createWid(gId);
        const pWid = window.require('WAWebWidFactory').createWid(pId);
        if (window.WWebJS && typeof window.WWebJS.getRemoveParticipantsRpcResult === 'function') {
          return await window.WWebJS.getRemoveParticipantsRpcResult(groupWid, pWid);
        }
        const chat = window.require('WAWebCollections').Chat.get(groupWid);
        if (chat && chat.groupMetadata && chat.groupMetadata.participants) {
          return await chat.groupMetadata.participants.remove([pWid]);
        }
        return true;
      }, groupId, formattedNumber);
      return result;
    } catch (e) {
      const cleanMessage = e.message.replace('Error: ', '');
      throw new Error(cleanMessage);
    }
  }

  async getGroupInviteLink(groupId) {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.getGroupInviteLink(groupId);
    }
    if (this.status !== 'CONNECTED' || !this.client) {
      throw new Error('WhatsApp client is not connected');
    }
    const cleanGid = String(groupId).includes('@g.us') ? String(groupId) : `${groupId}@g.us`;

    if (!this._groupInviteLinkCache) this._groupInviteLinkCache = new Map();
    if (this._groupInviteLinkCache.has(cleanGid)) {
      return this._groupInviteLinkCache.get(cleanGid);
    }

    // Strategy 1: Use chat object getInviteCode
    try {
      const chat = await this.client.getChatById(cleanGid).catch(() => null);
      if (chat && typeof chat.getInviteCode === 'function') {
        const code = await chat.getInviteCode();
        if (code) {
          const link = `https://chat.whatsapp.com/${code}`;
          this._groupInviteLinkCache.set(cleanGid, link);
          return link;
        }
      }
    } catch (e) {
      console.warn(`[WhatsAppService] getInviteCode via chat failed for ${cleanGid}:`, e.message);
    }

    // Strategy 2: Direct evaluate via puppeteer
    try {
      const code = await this.client.pupPage.evaluate(async (gId) => {
        try {
          if (window.WWebJS && typeof window.WWebJS.getGroupInviteCode === 'function') {
            const wid = window.require('WAWebWidFactory').createWid(gId);
            return await window.WWebJS.getGroupInviteCode(wid);
          }
          if (window.require) {
            const job = window.require('WAWebMexFetchGroupInviteCodeJob');
            if (job && typeof job.fetchMexGroupInviteCode === 'function') {
              const res = await job.fetchMexGroupInviteCode(gId);
              return res?.code || res;
            }
          }
        } catch (_) {}
        return null;
      }, cleanGid);

      if (code) {
        const link = `https://chat.whatsapp.com/${code}`;
        this._groupInviteLinkCache.set(cleanGid, link);
        return link;
      }
    } catch (e2) {
      console.warn(`[WhatsAppService] direct evaluate getInviteCode failed for ${cleanGid}:`, e2.message);
    }

    return null;
  }

  async logout() {
    console.log('[WhatsAppService] Manual user logout triggered.');
    whatsappLogoutLogger.logLogout('MANUAL_LOGOUT', 'User clicked Log Out button in BusySync settings.');
    try {
      if (this.client) {
        await this.client.logout().catch(() => {});
      }
    } catch  {}
    this.status = 'DISCONNECTED';
    await this.destroyExistingClient();
    cleanChromeLockFiles();
    this.scheduleReinit(2000);
  }

  async reconnect(forceClean = false) {
    console.log(`[WhatsAppService] Reconnect requested (forceClean: ${forceClean}).`);
    if (forceClean) {
      cleanChromeLockFiles();
    }
    this.status = 'INITIALIZING';
    // Reset both concurrency guards before destroying existing client
    this.isInitializing = false;
    this.initScheduled = false;
    await this.destroyExistingClient();
    this.scheduleReinit(1500);
  }

  async getGroupMetadata(groupId) {
    const engineManager = require('./whatsappEngineManager');
    if (engineManager && engineManager.currentEngine === 'baileys') {
      return await engineManager.getGroupMetadata(groupId);
    }
    if (this.client && typeof this.client.getChatById === 'function') {
      try {
        const chat = await this.client.getChatById(groupId);
        return chat ? { id: chat.id?._serialized || groupId, subject: chat.name, participants: chat.participants } : null;
      } catch (_) {}
    }
    return null;
  }

  getLogoutLogs(limit = 5) {
    return whatsappLogoutLogger.getLastLogs(limit);
  }

  clearLogoutLogs() {
    return whatsappLogoutLogger.clearLogs();
  }
}

// Export a singleton instance
const whatsappService = new WhatsAppService();
whatsappService.cleanChromeLockFiles = cleanChromeLockFiles;
module.exports = whatsappService;


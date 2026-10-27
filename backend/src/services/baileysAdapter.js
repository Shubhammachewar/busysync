const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const pino = require('pino');
const {
  default: makeWASocket,
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestWaWebVersion,
  makeCacheableSignalKeyStore,
  Browsers
} = require('@whiskeysockets/baileys');

let cachedWaVersion = [2, 3000, 1051706590];
let versionFetched = false;

async function getWaVersion() {
  if (versionFetched) return cachedWaVersion;
  try {
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Version fetch timeout')), 3500)
    );
    const result = await Promise.race([fetchLatestWaWebVersion(), timeoutPromise]);
    if (result && result.version) {
      cachedWaVersion = result.version;
      versionFetched = true;
      console.log(`[BaileysAdapter] WhatsApp Web version resolved: v${cachedWaVersion.join('.')}`);
    }
  } catch (err) {
    console.warn('[BaileysAdapter] Using default WA Web version fallback:', cachedWaVersion.join('.'), `(${err.message})`);
  }
  return cachedWaVersion;
}

class BaileysAdapter {
  constructor(options = {}) {
    this.authDir = options.authDir || path.resolve(__dirname, '../../data/baileys_auth');
    this.sock = null;
    this.status = 'DISCONNECTED'; // DISCONNECTED | INITIALIZING | QR_READY | PAIRING_CODE_READY | CONNECTED
    this.qrDataUrl = null;
    this.rawQrString = null;
    this.pairingCode = null;
    this.userInfo = null;
    this.isInitializing = false;
    this.reconnectTimer = null;
    this.saveCreds = null;
    this.reconnectAttempts = 0;
  }

  formatJid(recipient) {
    if (!recipient) return null;
    const str = String(recipient).trim();
    if (str.includes('@s.whatsapp.net') || str.includes('@g.us') || str.includes('@newsletter') || str.includes('@broadcast')) {
      return str;
    }
    const cleanDigits = str.replace(/\D/g, '');
    if (!cleanDigits) return null;
    const standardized = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
    return `${standardized}@s.whatsapp.net`;
  }

  async getGroups() {
    if (this.status !== 'CONNECTED' || !this.sock) {
      return this.cachedGroups || [];
    }
    try {
      if (typeof this.sock.groupFetchAllParticipating === 'function') {
        const groupData = await this.sock.groupFetchAllParticipating();
        const groups = Object.values(groupData).map(g => ({
          id: g.id,
          name: g.subject || 'WhatsApp Group',
          isGroup: true,
          isChannel: false,
          participantsCount: Array.isArray(g.participants) ? g.participants.length : 0,
          type: 'Group'
        })).filter(g => g.id);
        this.cachedGroups = groups;
        return groups;
      }
      return this.cachedGroups || [];
    } catch (err) {
      console.warn('[BaileysAdapter] Error fetching groups:', err.message);
      return this.cachedGroups || [];
    }
  }

  async getChannels() {
    if (this.cachedChannels && this.cachedChannels.length > 0) {
      return this.cachedChannels;
    }
    const cachePath = path.resolve(__dirname, '../../data/channels_cache.json');
    try {
      if (fs.existsSync(cachePath)) {
        this.cachedChannels = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
        return this.cachedChannels;
      }
    } catch (_) {}
    return [];
  }

  async getChats() {
    const groups = await this.getGroups();
    const channels = await this.getChannels();
    return [...channels, ...groups];
  }

  async initialize() {
    if (this.isInitializing) {
      console.log('[BaileysAdapter] Initialization already in progress. Skipping duplicate call.');
      return;
    }
    this.isInitializing = true;

    // Cleanly dismantle previous socket listeners before creating a new socket
    if (this.sock) {
      try {
        if (this.sock.ev && typeof this.sock.ev.removeAllListeners === 'function') {
          this.sock.ev.removeAllListeners();
        }
        if (typeof this.sock.end === 'function') {
          this.sock.end(undefined);
        }
      } catch (_) {}
      this.sock = null;
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Preserve pairing state if user has active QR or pairing code on screen
    if (!this.qrDataUrl && !this.pairingCode) {
      this.status = 'INITIALIZING';
    }

    try {
      if (!fs.existsSync(this.authDir)) {
        fs.mkdirSync(this.authDir, { recursive: true });
      }

      const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
      this.saveCreds = saveCreds;

      const version = await getWaVersion();
      const logger = pino({ level: 'silent' });

      this.sock = makeWASocket({
        version,
        logger,
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, logger)
        },
        printQRInTerminal: false,
        // Canonical Chrome on macOS browser string avoids WhatsApp 428 handshake termination
        browser: Browsers.macOS('Chrome'),
        syncFullHistory: false,
        markOnlineOnConnect: true,
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
        keepAliveIntervalMs: 25000,
        emitOwnEvents: false,
        retryRequestDelayMs: 250
      });

      this.sock.ev.on('creds.update', saveCreds);

      this.sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.rawQrString = qr;
          try {
            this.qrDataUrl = await QRCode.toDataURL(qr, { margin: 2, scale: 6 });
          } catch (qrErr) {
            console.error('[BaileysAdapter] QR Code conversion error:', qrErr.message);
          }
          this.reconnectAttempts = 0;
          // Maintain pairing code status if user is currently entering pairing code
          if (this.pairingCode) {
            this.status = 'PAIRING_CODE_READY';
          } else {
            this.status = 'QR_READY';
          }
          console.log('[BaileysAdapter] WhatsApp QR Code synced.');
        }

        if (connection === 'close') {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401 || statusCode === 403;
          console.log(`[BaileysAdapter] Connection closed. StatusCode: ${statusCode}. LoggedOut: ${isLoggedOut}`);

          // Status 515: Stream restart required -> WhatsApp standard handshake after pairing code or QR scan
          if (statusCode === DisconnectReason.restartRequired || statusCode === 515) {
            console.log('[BaileysAdapter] WhatsApp stream restart required (515). Reconnecting smoothly with saved creds...');
            this.reconnectAttempts = 0;
            this.scheduleReconnect(1000);
            return;
          }

          // Status 408: QR timed out -> renew token gracefully
          if (statusCode === DisconnectReason.timedOut || statusCode === 408) {
            console.log('[BaileysAdapter] Pairing token timed out (408). Refreshing session...');
            this.scheduleReconnect(2000);
            return;
          }

          // Status 428: Precondition required / transient network drop
          if (statusCode === 428) {
            this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 5);
            const delay = Math.min(2000 * this.reconnectAttempts, 8000);
            console.log(`[BaileysAdapter] Connection closed (428). Reconnecting in ${delay}ms...`);
            this.scheduleReconnect(delay);
            return;
          }

          if (isLoggedOut) {
            console.log('[BaileysAdapter] Session logged out / unlinked. Clearing credentials directory...');
            this.status = 'DISCONNECTED';
            this.qrDataUrl = null;
            this.rawQrString = null;
            this.userInfo = null;
            this.pairingCode = null;
            try {
              fs.rmSync(this.authDir, { recursive: true, force: true });
            } catch (_) {}
            this.scheduleReconnect(2500);
          } else {
            // General transient disconnect: keep pairing code and QR state in memory
            this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 5);
            const delay = Math.min(2000 * this.reconnectAttempts, 8000);
            this.scheduleReconnect(delay);
          }
        } else if (connection === 'open') {
          this.status = 'CONNECTED';
          this.qrDataUrl = null;
          this.rawQrString = null;
          this.pairingCode = null;
          this.reconnectAttempts = 0;

          const me = this.sock?.user;
          const phone = me?.id ? me.id.split(':')[0].replace(/\D/g, '') : '';
          this.userInfo = {
            pushname: me?.name || me?.notify || 'BusySync Gateway',
            phone,
            platform: 'Baileys Socket'
          };
          console.log(`[BaileysAdapter] 🟢 Connected to WhatsApp as ${this.userInfo.pushname} (+${phone})! RAM usage: ~30MB`);
        }
      });

      // Handle incoming messages for potential webhook / chatbot features
      this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const msg of messages) {
          if (!msg.key.fromMe) {
            this.handleIncomingMessage(msg);
          }
        }
      });

    } catch (err) {
      console.error('[BaileysAdapter] Initialization error:', err.message);
      this.scheduleReconnect(5000);
    } finally {
      this.isInitializing = false;
    }
  }

  scheduleReconnect(delayMs = 3000) {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.isInitializing = false;
      this.initialize().catch((err) => {
        console.error('[BaileysAdapter] Auto-reconnect failed:', err.message);
      });
    }, delayMs);
  }

  handleIncomingMessage(msg) {
    if (this.onIncomingMessage && typeof this.onIncomingMessage === 'function') {
      try {
        this.onIncomingMessage(msg);
      } catch (_) {}
    }
  }

  getStatus() {
    return {
      status: this.status,
      qr: this.qrDataUrl,
      rawQr: this.rawQrString,
      info: this.userInfo,
      pairingCode: this.pairingCode,
      engine: 'baileys',
      memoryOptimized: true
    };
  }

  async requestPairingCode(rawPhoneNumber) {
    const cleanDigits = String(rawPhoneNumber || '').replace(/\D/g, '');
    if (!cleanDigits || cleanDigits.length < 10) {
      throw new Error('Valid 10+ digit mobile number is required for pairing code generation.');
    }
    const standardNumber = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;

    if (!this.sock || typeof this.sock.requestPairingCode !== 'function') {
      await this.initialize();
      await new Promise(r => setTimeout(r, 2000));
    }

    if (this.sock?.authState?.creds?.registered) {
      throw new Error('Device is already registered and paired with WhatsApp.');
    }

    try {
      const code = await this.sock.requestPairingCode(standardNumber);
      this.pairingCode = code;
      this.status = 'PAIRING_CODE_READY';
      console.log(`[BaileysAdapter] Pairing code generated for ${standardNumber}: ${code}`);
      return { success: true, pairingCode: code, phone: standardNumber };
    } catch (err) {
      console.warn('[BaileysAdapter] requestPairingCode error, waiting 2s for socket readiness:', err.message);
      await new Promise(r => setTimeout(r, 2000));
      if (this.sock && typeof this.sock.requestPairingCode === 'function') {
        const code = await this.sock.requestPairingCode(standardNumber);
        this.pairingCode = code;
        this.status = 'PAIRING_CODE_READY';
        return { success: true, pairingCode: code, phone: standardNumber };
      }
      throw err;
    }
  }

  async sendMessage(recipientPhone, messageText, options = {}) {
    if (this.status !== 'CONNECTED' || !this.sock) {
      throw new Error('Baileys WhatsApp gateway is not connected');
    }
    const jid = this.formatJid(recipientPhone);
    if (!jid) throw new Error('Invalid recipient phone number');

    const result = await this.sock.sendMessage(jid, {
      text: String(messageText || '')
    });
    return { success: true, id: result?.key?.id, jid };
  }

  async sendMediaMessage(recipientPhone, mediaPath, caption = '', type = 'SYSTEM', options = {}) {
    if (this.status !== 'CONNECTED' || !this.sock) {
      throw new Error('Baileys WhatsApp gateway is not connected');
    }
    const jid = this.formatJid(recipientPhone);
    if (!jid) throw new Error('Invalid recipient phone number');

    let fileBuffer = null;
    let fileName = 'broadcast.png';
    let mimeType = 'image/png';

    if (Buffer.isBuffer(mediaPath)) {
      fileBuffer = mediaPath;
    } else if (typeof mediaPath === 'string' && mediaPath.startsWith('data:image')) {
      const b64 = mediaPath.replace(/^data:image\/[a-zA-Z0-9\+\-\.]+;base64,/i, '');
      fileBuffer = Buffer.from(b64, 'base64');
    } else if (typeof mediaPath === 'string' && fs.existsSync(mediaPath)) {
      fileBuffer = fs.readFileSync(mediaPath);
      fileName = path.basename(mediaPath);
      const ext = path.extname(mediaPath).toLowerCase();
      if (ext === '.pdf') mimeType = 'application/pdf';
      else if (ext === '.jpg' || ext === '.jpeg') mimeType = 'image/jpeg';
      else if (ext === '.png') mimeType = 'image/png';
      else if (ext === '.xlsx') mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      else if (ext === '.csv') mimeType = 'text/csv';
    } else if (typeof mediaPath === 'string' && mediaPath.length > 100) {
      fileBuffer = Buffer.from(mediaPath.replace(/\s+/g, ''), 'base64');
    } else {
      throw new Error(`Media file not found or invalid format: ${mediaPath}`);
    }

    let messagePayload;
    if (mimeType.startsWith('image/')) {
      messagePayload = {
        image: fileBuffer,
        caption: caption || '',
        mimetype: mimeType
      };
    } else {
      messagePayload = {
        document: fileBuffer,
        fileName,
        mimetype: mimeType,
        caption: caption || ''
      };
    }

    const result = await this.sock.sendMessage(jid, messagePayload);
    return { success: true, id: result?.key?.id, jid, fileName };
  }

  async logout() {
    console.log('[BaileysAdapter] Logout requested.');
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    try {
      if (this.sock) {
        await this.sock.logout().catch(() => {});
      }
    } catch (_) {}
    this.status = 'DISCONNECTED';
    this.qrDataUrl = null;
    this.rawQrString = null;
    this.userInfo = null;
    this.pairingCode = null;

    try {
      if (fs.existsSync(this.authDir)) {
        fs.rmSync(this.authDir, { recursive: true, force: true });
      }
    } catch (_) {}

    this.scheduleReconnect(1500);
  }

  async reconnect(forceClean = false) {
    console.log(`[BaileysAdapter] Reconnect requested (forceClean: ${forceClean}).`);
    this.pairingCode = null;
    this.qrDataUrl = null;
    this.rawQrString = null;
    if (forceClean) {
      try {
        if (fs.existsSync(this.authDir)) {
          fs.rmSync(this.authDir, { recursive: true, force: true });
        }
      } catch (_) {}
    }
    this.status = 'INITIALIZING';
    if (this.sock) {
      try {
        if (this.sock.ev && typeof this.sock.ev.removeAllListeners === 'function') {
          this.sock.ev.removeAllListeners();
        }
        if (typeof this.sock.end === 'function') {
          this.sock.end(undefined);
        }
      } catch (_) {}
      this.sock = null;
    }
    await this.initialize();
  }

  async destroy() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.sock) {
      try {
        if (this.sock.ev && typeof this.sock.ev.removeAllListeners === 'function') {
          this.sock.ev.removeAllListeners();
        }
        if (typeof this.sock.end === 'function') {
          this.sock.end(undefined);
        }
      } catch (_) {}
      this.sock = null;
    }
    this.status = 'DISCONNECTED';
  }
}

module.exports = BaileysAdapter;

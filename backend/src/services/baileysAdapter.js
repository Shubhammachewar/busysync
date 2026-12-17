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
    this.heartbeatTimer = null;
    this._sendChain = Promise.resolve();
    this._lastSendCompletedAt = 0;
    this._burstTimestamps = [];
    this._settingCache = { ts: 0, value: null };
  }

  _withSendLock(task) {
    const next = this._sendChain.then(task, task);
    this._sendChain = next.catch(() => {});
    return next;
  }

  async _getGlobalAntiBanSetting() {
    const now = Date.now();
    if (this._settingCache && (now - this._settingCache.ts) < 15000 && this._settingCache.value !== undefined) {
      return this._settingCache.value;
    }
    try {
      const { getSharedPrisma } = require('../utils/prismaClient');
      const prisma = getSharedPrisma();
      const s = prisma ? await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null) : null;
      this._settingCache = { ts: now, value: s };
      return s;
    } catch (_) {
      this._settingCache = { ts: now, value: null };
      return null;
    }
  }

  async _enforceSendPacing(jid, options = {}) {
    const isTest = Boolean(options?.isTest);
    const isFollowup = Boolean(options?.isFollowupMedia);
    const isInteractive = Boolean(options?.isInteractive);
    const setting = await this._getGlobalAntiBanSetting();
    const antiBanOn = setting?.antiBanEnabled ?? true;

    const minGapMs = isFollowup
      ? 1800
      : (isTest ? 400 : (isInteractive ? 1500 : (antiBanOn ? 2500 : 1000)));
    const elapsed = Date.now() - (this._lastSendCompletedAt || 0);
    if (elapsed < minGapMs) {
      const jitter = Math.floor(Math.random() * 450);
      await new Promise(r => setTimeout(r, (minGapMs - elapsed) + jitter));
    }

    if (antiBanOn && !isTest && !isFollowup && !isInteractive) {
      const now = Date.now();
      const burstWindowMs = 180 * 1000;
      this._burstTimestamps = (this._burstTimestamps || []).filter(ts => (now - ts) < burstWindowMs);
      const burstLimit = Math.max(2, Number(setting?.burstProtectionLimit) || 5);
      const coolOffSec = Math.max(15, Number(setting?.burstCoolOffSeconds) || 45);
      if (this._burstTimestamps.length >= burstLimit) {
        console.warn(`[BaileysAdapter] ⚠️ Anti-Burst Shield: ${this._burstTimestamps.length}/${burstLimit} msgs sent within 3m. Cooling off for ${coolOffSec}s...`);
        await new Promise(r => setTimeout(r, coolOffSec * 1000));
        this._burstTimestamps = [];
      }
    }

    if (antiBanOn && !isTest && !options?.skipPresence && this.sock?.sendPresenceUpdate && !jid.includes('@newsletter') && !jid.includes('@broadcast')) {
      try {
        await this.sock.sendPresenceUpdate('composing', jid).catch(() => {});
        await new Promise(r => setTimeout(r, isFollowup ? 400 : (650 + Math.floor(Math.random() * 450))));
        await this.sock.sendPresenceUpdate('paused', jid).catch(() => {});
      } catch (_) {}
    }
  }

  _recordSendCompleted(options = {}) {
    this._lastSendCompletedAt = Date.now();
    if (!options?.isTest && !options?.isFollowupMedia) {
      this._burstTimestamps.push(this._lastSendCompletedAt);
    }
  }

  /**
   * Proactive 45-second keep-alive heartbeat ping
   * Automatically rehydrates silent socket dropouts without requiring QR re-scan
   */
  startSessionHeartbeat() {
    this.stopSessionHeartbeat();
    this.heartbeatTimer = setInterval(async () => {
      if (this.status !== 'CONNECTED' || !this.sock) return;
      try {
        if (typeof this.sock.sendPresenceUpdate === 'function') {
          await this.sock.sendPresenceUpdate('available');
        }
      } catch (err) {
        console.warn('[BaileysAdapter] Heartbeat ping failed. Triggering silent session rehydration...', err.message);
        this.scheduleReconnect(1000);
      }
    }, 45000);
  }

  stopSessionHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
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

  initLidCache() {
    if (this._lidPhoneCache && this._lidPhoneCache.size > 0) return this._lidPhoneCache;
    this._lidPhoneCache = new Map();
    try {
      if (fs.existsSync(this.authDir)) {
        const files = fs.readdirSync(this.authDir);
        for (const f of files) {
          if (f.startsWith('lid-mapping-') && f.endsWith('_reverse.json')) {
            const lidUser = f.replace('lid-mapping-', '').replace('_reverse.json', '');
            try {
              const pn = JSON.parse(fs.readFileSync(path.join(this.authDir, f), 'utf8'));
              const digits = String(pn).replace(/\D/g, '');
              if (digits) this._lidPhoneCache.set(lidUser, digits);
            } catch (_) {}
          } else if (f.startsWith('lid-mapping-') && f.endsWith('.json')) {
            const pnUser = f.replace('lid-mapping-', '').replace('.json', '');
            try {
              const lid = JSON.parse(fs.readFileSync(path.join(this.authDir, f), 'utf8'));
              const lidDigits = String(lid).replace(/\D/g, '');
              const pnDigits = pnUser.replace(/\D/g, '');
              if (lidDigits && pnDigits) this._lidPhoneCache.set(lidDigits, pnDigits);
            } catch (_) {}
          }
        }
      }
    } catch (err) {
      console.warn('[BaileysAdapter] Error loading LID cache:', err.message);
    }
    return this._lidPhoneCache;
  }

  resolveParticipantPhone(p) {
    if (!p) return { mobileNo: '', fullPhone: '', isLid: false, isValidPhone: false };

    // 1. Check if p has phoneNumber (official Baileys contact property)
    if (p.phoneNumber) {
      const clean = String(p.phoneNumber).replace(/\D/g, '');
      const valid10 = clean.length >= 10 ? clean.slice(-10) : clean;
      if (valid10.length === 10 && /^[6-9]/.test(valid10)) {
        return { mobileNo: valid10, fullPhone: clean, isLid: false, isValidPhone: true };
      }
    }

    const jid = p.id || p.jid || '';
    const cleanDigits = jid.replace(/@.*$/, '').split(':')[0].replace(/\D/g, '');

    // 2. If JID is standard PN (@s.whatsapp.net or @c.us)
    if (jid.includes('@s.whatsapp.net') || jid.includes('@c.us')) {
      const valid10 = cleanDigits.slice(-10);
      const isValid = valid10.length === 10 && /^[6-9]/.test(valid10);
      return { mobileNo: valid10, fullPhone: cleanDigits, isLid: false, isValidPhone: isValid };
    }

    // 3. If JID is LID (@lid) or starts with LID domain
    if (jid.includes('@lid') || cleanDigits.length > 12) {
      if (!this._lidPhoneCache) this.initLidCache();
      let resolvedPn = this._lidPhoneCache.get(cleanDigits);

      // Check on disk if not in memory cache
      if (!resolvedPn) {
        const reverseFile = path.join(this.authDir, `lid-mapping-${cleanDigits}_reverse.json`);
        try {
          if (fs.existsSync(reverseFile)) {
            const val = JSON.parse(fs.readFileSync(reverseFile, 'utf8'));
            resolvedPn = String(val).replace(/\D/g, '');
            if (resolvedPn) this._lidPhoneCache.set(cleanDigits, resolvedPn);
          }
        } catch (_) {}
      }

      // Check Baileys internal signalRepository lidMapping cache if available
      if (!resolvedPn) {
        try {
          if (this.sock?.signalRepository?.lidMapping?.mappingCache) {
            const cached = this.sock.signalRepository.lidMapping.mappingCache.get(`lid:${cleanDigits}`);
            if (cached) {
              resolvedPn = String(cached).replace(/\D/g, '');
              if (resolvedPn) this._lidPhoneCache.set(cleanDigits, resolvedPn);
            }
          }
        } catch (_) {}
      }

      if (resolvedPn) {
        const valid10 = resolvedPn.slice(-10);
        const isValid = valid10.length === 10 && /^[6-9]/.test(valid10);
        return { mobileNo: valid10, fullPhone: resolvedPn, isLid: true, isResolved: true, isValidPhone: isValid };
      }

      // If unresolved LID: do NOT slice fake tail digits as phone
      return { mobileNo: '', fullPhone: jid, isLid: true, isResolved: false, isValidPhone: false, lidId: cleanDigits };
    }

    // Fallback standard digits
    const valid10 = cleanDigits.slice(-10);
    const isValid = valid10.length === 10 && /^[6-9]/.test(valid10);
    return { mobileNo: valid10, fullPhone: cleanDigits, isLid: false, isValidPhone: isValid };
  }

  async getGroupParticipants(groupId) {
    if (this.status !== 'CONNECTED' || !this.sock) {
      return { groupTitle: 'WhatsApp Group', participants: [] };
    }
    try {
      let metadata = null;
      if (typeof this.sock.groupMetadata === 'function') {
        try {
          metadata = await this.sock.groupMetadata(groupId);
        } catch (_) {}
      }

      if (!metadata && typeof this.sock.groupFetchAllParticipating === 'function') {
        try {
          const all = await this.sock.groupFetchAllParticipating();
          metadata = all ? all[groupId] : null;
        } catch (_) {}
      }

      if (!metadata) {
        return { groupTitle: 'WhatsApp Group', participants: [] };
      }

      const rawParts = Array.isArray(metadata.participants) ? metadata.participants : [];
      const parts = rawParts.map(p => {
        const jid = p.id || '';
        const phoneInfo = this.resolveParticipantPhone(p);
        const isAdmin = p.admin === 'admin';
        const isSuperAdmin = p.admin === 'superadmin';
        return {
          id: jid,
          user: phoneInfo.mobileNo || phoneInfo.fullPhone,
          mobileNo: phoneInfo.mobileNo,
          fullPhone: phoneInfo.fullPhone,
          isLid: phoneInfo.isLid,
          isValidPhone: phoneInfo.isValidPhone,
          name: p.notify || p.name || '',
          pushname: p.notify || p.name || '',
          isAdmin,
          isSuperAdmin,
          role: isSuperAdmin ? 'SuperAdmin' : (isAdmin ? 'Admin' : 'Member')
        };
      });

      return {
        groupTitle: metadata.subject || 'WhatsApp Group',
        participants: parts
      };
    } catch (err) {
      console.warn(`[BaileysAdapter] getGroupParticipants failed for ${groupId}:`, err.message);
      return { groupTitle: 'WhatsApp Group', participants: [] };
    }
  }

  async getMultiGroupParticipants(groupIds = []) {
    if (this.status !== 'CONNECTED' || !this.sock) {
      return {
        selectedGroupsCount: 0,
        totalMemberships: 0,
        uniqueReach: 0,
        duplicateCount: 0,
        groups: [],
        participants: []
      };
    }

    try {
      let allGroups = {};
      if (typeof this.sock.groupFetchAllParticipating === 'function') {
        allGroups = await this.sock.groupFetchAllParticipating();
      }

      const filterAll = !groupIds || groupIds.length === 0 || groupIds.includes('ALL');
      const targetGids = Object.keys(allGroups).filter(gid => filterAll || groupIds.includes(gid));

      const groupsSummary = [];
      const participantMap = new Map();
      let totalMemberships = 0;

      for (const gid of targetGids) {
        const g = allGroups[gid];
        if (!g) continue;
        const gTitle = g.subject || 'WhatsApp Group';
        const rawParts = Array.isArray(g.participants) ? g.participants : [];

        groupsSummary.push({
          id: gid,
          name: gTitle,
          count: rawParts.length
        });

        for (const p of rawParts) {
          totalMemberships++;
          const jid = p.id || '';
          const phoneInfo = this.resolveParticipantPhone(p);
          const key = phoneInfo.mobileNo || jid;

          const isAdmin = p.admin === 'admin';
          const isSuperAdmin = p.admin === 'superadmin';
          const role = isSuperAdmin ? 'SuperAdmin' : (isAdmin ? 'Admin' : 'Member');

          if (!participantMap.has(key)) {
            participantMap.set(key, {
              id: jid,
              mobileNo: phoneInfo.mobileNo,
              fullPhone: phoneInfo.fullPhone,
              isLid: phoneInfo.isLid,
              isValidPhone: phoneInfo.isValidPhone,
              user: phoneInfo.mobileNo || phoneInfo.fullPhone,
              name: p.notify || p.name || '',
              whatsappName: p.notify || p.name || '',
              pushname: p.notify || p.name || '',
              isAdmin,
              isSuperAdmin,
              role,
              groups: [{ id: gid, name: gTitle, role }],
              groupCount: 1
            });
          } else {
            const existing = participantMap.get(key);
            existing.groups.push({ id: gid, name: gTitle, role });
            existing.groupCount++;
            if (!existing.mobileNo && phoneInfo.mobileNo) {
              existing.mobileNo = phoneInfo.mobileNo;
              existing.fullPhone = phoneInfo.fullPhone;
              existing.isValidPhone = true;
            }
            if (isSuperAdmin || (isAdmin && existing.role !== 'SuperAdmin')) {
              existing.isAdmin = true;
              existing.isSuperAdmin = isSuperAdmin;
              existing.role = role;
            }
          }
        }
      }

      const participants = Array.from(participantMap.values());
      return {
        selectedGroupsCount: groupsSummary.length,
        totalMemberships,
        uniqueReach: participants.length,
        duplicateCount: Math.max(0, totalMemberships - participants.length),
        groups: groupsSummary,
        participants
      };
    } catch (err) {
      console.warn('[BaileysAdapter] getMultiGroupParticipants failed:', err.message);
      return {
        selectedGroupsCount: 0,
        totalMemberships: 0,
        uniqueReach: 0,
        duplicateCount: 0,
        groups: [],
        participants: []
      };
    }
  }

  async addToGroup(groupId, mobileNo) {
    if (this.status !== 'CONNECTED' || !this.sock) {
      throw new Error('WhatsApp client is not connected');
    }
    const cleanDigits = String(mobileNo).replace(/\D/g, '');
    const jid = cleanDigits.length === 10 ? `91${cleanDigits}@s.whatsapp.net` : `${cleanDigits}@s.whatsapp.net`;
    try {
      if (typeof this.sock.groupParticipantsUpdate !== 'function') {
        throw new Error('groupParticipantsUpdate is not available on this WhatsApp socket');
      }
      const response = await this.sock.groupParticipantsUpdate(groupId, [jid], 'add');
      if (Array.isArray(response) && response.length > 0) {
        const item = response[0];
        const status = String(item.status);
        if (status === '403') {
          throw new Error("This person's Privacy Settings prevent them from being added to groups by you.");
        } else if (status === '409') {
          throw new Error('This person is already a member of the group.');
        } else if (status === '404') {
          throw new Error('This person does not have a valid WhatsApp account.');
        } else if (status !== '200') {
          throw new Error(`WhatsApp rejected the addition (Code ${status}).`);
        }
      }
      return true;
    } catch (err) {
      throw err;
    }
  }

  async removeParticipantFromGroup(groupId, mobileNo) {
    if (this.status !== 'CONNECTED' || !this.sock) {
      throw new Error('WhatsApp client is not connected');
    }
    const cleanDigits = String(mobileNo).replace(/\D/g, '');
    const jid = cleanDigits.length === 10 ? `91${cleanDigits}@s.whatsapp.net` : `${cleanDigits}@s.whatsapp.net`;
    if (typeof this.sock.groupParticipantsUpdate !== 'function') {
      throw new Error('groupParticipantsUpdate is not available on this WhatsApp socket');
    }
    return await this.sock.groupParticipantsUpdate(groupId, [jid], 'remove');
  }

  async getGroupInviteLink(groupId) {
    if (this.status !== 'CONNECTED' || !this.sock) {
      return null;
    }
    try {
      if (typeof this.sock.groupInviteCode === 'function') {
        const code = await this.sock.groupInviteCode(groupId);
        return code ? `https://chat.whatsapp.com/${code}` : null;
      }
    } catch (err) {
      console.warn(`[BaileysAdapter] getGroupInviteLink failed for ${groupId}:`, err.message);
    }
    return null;
  }

  async getGroupMetadata(groupId) {
    if (this.status !== 'CONNECTED' || !this.sock) {
      return null;
    }
    try {
      if (typeof this.sock.groupMetadata === 'function') {
        return await this.sock.groupMetadata(groupId);
      }
    } catch (_) {}
    return null;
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
          this.stopSessionHeartbeat();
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
          this.startSessionHeartbeat();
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
    return this._withSendLock(async () => {
      if (this.status !== 'CONNECTED' || !this.sock) {
        throw new Error('Baileys WhatsApp gateway is not connected');
      }
      const jid = this.formatJid(recipientPhone);
      if (!jid) throw new Error('Invalid recipient phone number');

      await this._enforceSendPacing(jid, options);
      const result = await this.sock.sendMessage(jid, {
        text: String(messageText || '')
      });
      this._recordSendCompleted(options);
      return { success: true, id: result?.key?.id, jid };
    });
  }

  async sendMediaMessage(recipientPhone, mediaPath, caption = '', type = 'SYSTEM', options = {}) {
    return this._withSendLock(async () => {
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

      await this._enforceSendPacing(jid, options);
      const result = await this.sock.sendMessage(jid, messagePayload);
      this._recordSendCompleted(options);
      return { success: true, id: result?.key?.id, jid, fileName };
    });
  }

  async logout() {
    console.log('[BaileysAdapter] Logout requested.');
    this.stopSessionHeartbeat();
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
    this.stopSessionHeartbeat();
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

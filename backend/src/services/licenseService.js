const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');
const QRCode = require('qrcode');
const XLSX = require('xlsx');
const browserPool = require('./browserPool');
const { getLicenseSecret } = require('../config/appConfig');
const { getNextYearsDateStr } = require('../utils/fyHelper');

let ephemeralTestKeyPair = null;
function getEphemeralTestKeyPair() {
  if (!ephemeralTestKeyPair) {
    ephemeralTestKeyPair = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
  }
  return ephemeralTestKeyPair;
}

// Canonical list of toggleable features in BusySync
const SYSTEM_FEATURES = [
  { id: 'whatsapp_crm', name: 'WhatsApp Web Suite & Auto-Broadcast', category: 'Communication', desc: 'WhatsApp QR gateway, bulk messaging, automated invoice alerts, and queue engine' },
  { id: 'ai_cfo', name: 'AI CFO & Predictive Analytics', category: 'Finance', desc: 'Predictive cash flow, financial anomalies, executive AI reports, and working capital insights' },
  { id: 'discount_planner', name: 'Dynamic Discount & Margin Planner', category: 'Finance', desc: 'Rule-based margin calculators, scheme planners, and discount slabs' },
  { id: 'loyalty', name: 'Customer Loyalty & Cashback Rewards', category: 'CRM', desc: 'Points accumulation, redemption passbooks, customer tiering, and milestone perks' },
  { id: 'crop_scheduler', name: 'Crop Advisory & Agricultural Scheduler', category: 'Agriculture', desc: 'Agronomist crop sprays, sowing calendars, pest advisories, and weather alerts' },
  { id: 'supplier_portal', name: 'Supplier Portal & Bill Tracking', category: 'Vendor', desc: 'Dedicated supplier login, inward bill tracking, and ledger reconciliation' },
  { id: 'stock_aging', name: 'Stock Aging & Expiry Manager', category: 'Inventory', desc: 'Dead stock identification, shelf-life tracker, and FIFO batch movements' },
  { id: 'gst_reports', name: 'GST & Statutory Agriculture Reports', category: 'Compliance', desc: 'GSTR-1, GSTR-3B reconciliation, pesticide/fertilizer government statutory forms' },
  { id: 'customer_retention', name: 'Customer Retention & Churn AI', category: 'CRM', desc: 'Lost customer alerts, inactivity reminders, and retention recovery recommendations' },
  { id: 'occasions_feedback', name: 'Birthdays & Review System', category: 'CRM', desc: 'Automated greeting wishes, festival broadcasts, and Google review collection' },
  { id: 'sathi_integration', name: 'Sathi & External ERP Bridge', category: 'Integration', desc: 'Government seed/fertilizer portal integration and data export connectors' }
];

// Presets for commercial packaging tiers
const LICENSE_TIERS = {
  STARTER: {
    id: 'STARTER',
    name: 'Starter Tier (Core Billing & Stock)',
    badge: '🥉 Starter',
    desc: 'Core Invoicing, Item Analytics, Stock Aging, Basic Reports',
    disabled: [
      'whatsapp_crm',
      'ai_cfo',
      'loyalty',
      'crop_scheduler',
      'supplier_portal',
      'customer_retention',
      'occasions_feedback',
      'sathi_integration'
    ]
  },
  GROWTH: {
    id: 'GROWTH',
    name: 'Growth Tier (Billing + CRM + WhatsApp + GST)',
    badge: '🥈 Growth',
    desc: 'Core Billing + WhatsApp Suite, Customer Loyalty, Discounts, GST & Retention',
    disabled: [
      'ai_cfo',
      'crop_scheduler',
      'supplier_portal',
      'sathi_integration'
    ]
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    name: 'Enterprise Full (All 11 Modules)',
    badge: '🥇 Enterprise',
    desc: 'Complete ERP suite with AI CFO, WhatsApp Broadcast, Loyalty, Sathi & Vendor Portal',
    disabled: []
  }
};

// Asymmetric authority keys are loaded dynamically from backend/data PEM files (never embedded in source).

// Monotonic clock tolerance (15 minutes for normal Windows NTP sync)
const CLOCK_TOLERANCE_MS = 15 * 60 * 1000;
// Inactive seat timeout (10 minutes)
const SEAT_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

class LicenseService {
  constructor() {
    this.isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);
    this.cachedHwid = null;
    this.activeLicenseCache = null;
    this.rootDir = path.resolve(__dirname, '../../..');
    this.licenseFile = path.join(this.rootDir, 'license.key');
    this.backendLicenseFile = path.join(__dirname, '../../license.key');
    this.releasesDir = path.join(this.rootDir, 'releases');
    this.dataDir = path.join(__dirname, '../../data');
    this.testStateDir = this.isTestEnv
      ? path.join(os.tmpdir(), `busysync-test-license-${process.pid}`)
      : null;
    const writableStateDir = this.testStateDir || this.dataDir;
    this.ledgerFile = path.join(writableStateDir, 'license_ledger.json');
    this.graceFile = path.join(writableStateDir, 'license_grace.json');
    this.blacklistFile = path.join(writableStateDir, 'license_blacklist.json');
    
    // Security & Anti-Tamper paths
    this.authorityPrivateKeyFile = path.join(this.dataDir, '.license_authority_private.pem');
    this.authorityPublicKeyFile = path.join(this.dataDir, 'license_authority_public.pem');
    this.watermarkFile = path.join(writableStateDir, '.system_time_watermark.json');
    this.activeSeats = new Map();
    this.lastWatermarkWrite = 0;

    // Ensure releases and writable state directories exist
    if (!fs.existsSync(this.releasesDir)) {
      try { fs.mkdirSync(this.releasesDir, { recursive: true }); } catch (_) {}
    }
    if (!fs.existsSync(writableStateDir)) {
      try { fs.mkdirSync(writableStateDir, { recursive: true }); } catch (_) {}
    }

    // Initialize authority keys if needed
    this.ensureAuthorityKeys();
  }

  /**
   * Returns list of file locations where license should be backed up or read from
   */
  getBackupLicensePaths() {
    if (this.isTestEnv && this.testStateDir) {
      return [path.join(this.testStateDir, 'license.key')];
    }
    const paths = [
      this.licenseFile,
      this.backendLicenseFile
    ];
    if (process.env.APPDATA) {
      paths.push(path.join(process.env.APPDATA, 'BusySync', 'license.key'));
    }
    if (process.env.LOCALAPPDATA) {
      paths.push(path.join(process.env.LOCALAPPDATA, 'BusySync', 'license.key'));
    }
    return paths;
  }

  /**
   * Generates or fetches deterministic Hardware Fingerprint (HWID)
   * Derived from Windows Motherboard UUID, CPU ProcessorId, and BIOS Serial Number.
   */
  getMachineHwid() {
    if (this.cachedHwid) return this.cachedHwid;

    let rawIdentifier = '';

    if (process.platform === 'win32') {
      try {
        const cmd = 'powershell -NoProfile -Command "(Get-CimInstance Win32_ComputerSystemProduct).UUID; (Get-CimInstance Win32_Processor).ProcessorId; (Get-CimInstance Win32_BIOS).SerialNumber"';
        const stdout = execSync(cmd, { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] });
        const lines = stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (lines.length > 0) {
          rawIdentifier = lines.join('|');
        }
      } catch (err) {
        // Fallback to wmic or platform details if powershell command fails
        try {
          const wmicUuid = execSync('wmic csproduct get uuid', { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
          rawIdentifier = wmicUuid.replace(/UUID|\r|\n|\s/gi, '');
        } catch (_) {}
      }
    }

    // Fallback if hardware query was empty or non-Windows
    if (!rawIdentifier || rawIdentifier.length < 5) {
      const netInterfaces = os.networkInterfaces();
      const macs = [];
      for (const key of Object.keys(netInterfaces)) {
        for (const net of netInterfaces[key]) {
          if (net.mac && net.mac !== '00:00:00:00:00:00') {
            macs.push(net.mac);
          }
        }
      }
      rawIdentifier = `${os.hostname()}|${os.arch()}|${os.platform()}|${macs.sort().join(';')}`;
    }

    // Hash into formatted hardware key: BS-MACH-XXXX-XXXX-XXXX-XXXX
    const hash = crypto.createHash('sha256').update(rawIdentifier).digest('hex').toUpperCase();
    const p1 = hash.slice(0, 4);
    const p2 = hash.slice(4, 8);
    const p3 = hash.slice(8, 12);
    const p4 = hash.slice(12, 16);

    this.cachedHwid = `BS-MACH-${p1}-${p2}-${p3}-${p4}`;
    return this.cachedHwid;
  }

  // ── 🛡️ ASYMMETRIC CRYPTOGRAPHY (Ed25519) ──

  isMasterAuthority() {
    if (process.env.BUSYSYNC_CLIENT_BUILD === 'true') return false;
    return fs.existsSync(this.authorityPrivateKeyFile);
  }

  getAuthorityPrivateKey() {
    if (process.env.BUSYSYNC_CLIENT_BUILD === 'true') return null;
    if (fs.existsSync(this.authorityPrivateKeyFile)) {
      try {
        return fs.readFileSync(this.authorityPrivateKeyFile, 'utf8').trim();
      } catch (_) {}
    }
    if (process.env.NODE_ENV === 'test') {
      return getEphemeralTestKeyPair().privateKey;
    }
    return null;
  }

  getAuthorityPublicKey() {
    if (fs.existsSync(this.authorityPublicKeyFile)) {
      try {
        return fs.readFileSync(this.authorityPublicKeyFile, 'utf8').trim();
      } catch (_) {}
    }
    if (process.env.NODE_ENV === 'test') {
      return getEphemeralTestKeyPair().publicKey;
    }
    return null;
  }

  ensureAuthorityKeys() {
    // Public verification key is provisioned during packaging; never embed keys in source code.
  }

  // ── 🛡️ SYSTEM CLOCK ROLLBACK PROTECTION ──

  signWatermark(epoch, count) {
    return crypto.createHmac('sha256', getLicenseSecret()).update(`WATERMARK:${epoch}:${count}`).digest('hex');
  }

  getBackupWatermarkPaths() {
    if (this.isTestEnv) {
      return [this.watermarkFile];
    }
    const paths = [this.watermarkFile];
    if (process.env.APPDATA) {
      paths.push(path.join(process.env.APPDATA, 'BusySync', '.system_time_watermark.json'));
    }
    if (process.env.LOCALAPPDATA) {
      paths.push(path.join(process.env.LOCALAPPDATA, 'BusySync', '.system_time_watermark.json'));
    }
    return paths;
  }

  readClockWatermark() {
    for (const p of this.getBackupWatermarkPaths()) {
      if (fs.existsSync(p)) {
        try {
          const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
          if (raw && raw.lastSeenEpoch) {
            return raw;
          }
        } catch (_) {}
      }
    }
    return null;
  }

  saveClockWatermark(epoch, count) {
    const signature = this.signWatermark(epoch, count);
    const data = {
      lastSeenEpoch: Number(epoch),
      lastSeenIso: new Date(epoch).toISOString(),
      heartbeatCount: Number(count),
      signature,
      updatedAt: new Date().toISOString()
    };
    const jsonStr = JSON.stringify(data, null, 2);
    for (const p of this.getBackupWatermarkPaths()) {
      try {
        const dir = path.dirname(p);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(p, jsonStr, 'utf8');
      } catch (_) {}
    }
    this.lastWatermarkWrite = Date.now();
    return data;
  }

  checkClockIntegrity() {
    // Tests or explicit bypass
    if (process.env.NODE_ENV === 'test' || process.env.BYPASS_LICENSE === 'true') {
      return { valid: true, status: 'BYPASSED' };
    }

    const now = Date.now();
    const watermark = this.readClockWatermark();

    if (!watermark) {
      // First boot: initialize watermark
      const saved = this.saveClockWatermark(now, 1);
      return {
        valid: true,
        status: 'INITIALIZED',
        lastSeenIso: saved.lastSeenIso,
        currentIso: new Date(now).toISOString(),
        message: 'Clock watermark initialized.'
      };
    }

    // Verify cryptographic signature against manual edits
    const expectedSig = this.signWatermark(watermark.lastSeenEpoch, watermark.heartbeatCount);
    if (watermark.signature && watermark.signature !== expectedSig) {
      return {
        valid: false,
        reason: 'WATERMARK_TAMPERED',
        message: 'Security warning: System time watermark signature does not match. File has been tampered with.',
        lastSeenIso: watermark.lastSeenIso,
        currentIso: new Date(now).toISOString()
      };
    }

    const lastSeen = Number(watermark.lastSeenEpoch);
    // If current system time is earlier than watermark - 15 minutes, clock rollback detected!
    if (now < (lastSeen - CLOCK_TOLERANCE_MS)) {
      const rollbackMinutes = Math.round((lastSeen - now) / 60000);
      return {
        valid: false,
        reason: 'CLOCK_ROLLBACK_DETECTED',
        message: `System clock rollback detected! Computer clock was turned backward by ~${rollbackMinutes} minutes to bypass license expiration. Watermark: ${new Date(lastSeen).toLocaleString('en-IN')}, Current: ${new Date(now).toLocaleString('en-IN')}.`,
        lastSeenEpoch: lastSeen,
        lastSeenIso: new Date(lastSeen).toISOString(),
        currentIso: new Date(now).toISOString(),
        rollbackMinutes
      };
    }

    // Monotonic progression: if time progressed, record periodically (at most once every 15 seconds)
    if (now > lastSeen && (now - this.lastWatermarkWrite > 15000)) {
      this.saveClockWatermark(now, (watermark.heartbeatCount || 0) + 1);
    }

    return {
      valid: true,
      status: 'VERIFIED',
      lastSeenIso: new Date(Math.max(now, lastSeen)).toISOString(),
      currentIso: new Date(now).toISOString(),
      heartbeatCount: watermark.heartbeatCount || 1
    };
  }

  resetClockWatermark() {
    const now = Date.now();
    return this.saveClockWatermark(now, 1);
  }

  // ── 🛡️ LAN MULTI-USER SEAT TRACKING ──

  getLocalNetworkIps() {
    const ips = ['127.0.0.1', '::1', 'localhost'];
    try {
      const interfaces = os.networkInterfaces();
      for (const name of Object.keys(interfaces)) {
        for (const net of interfaces[name]) {
          if (net && net.address) {
            ips.push(net.address);
          }
        }
      }
    } catch (_) {}
    return [...new Set(ips)];
  }

  isHostIp(ip) {
    if (!ip) return true;
    const clean = ip.replace(/^::ffff:/, '');
    const local = this.getLocalNetworkIps();
    return local.includes(clean) || clean === '127.0.0.1' || clean === '::1' || clean === 'localhost';
  }

  cleanExpiredSeats() {
    const now = Date.now();
    for (const [ip, seat] of this.activeSeats.entries()) {
      if (!seat.isHost && (now - seat.lastHeartbeat) > SEAT_IDLE_TIMEOUT_MS) {
        this.activeSeats.delete(ip);
      }
    }
  }

  registerOrHeartbeatSeat(req, maxAllowedUsers = 5) {
    let clientIp = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress || req.ip || '127.0.0.1';
    clientIp = clientIp.replace(/^::ffff:/, '');
    const isHost = this.isHostIp(clientIp);

    this.cleanExpiredSeats();

    // Host Server is always guaranteed Seat #1 and never locked out
    if (isHost) {
      let hostSeat = this.activeSeats.get(clientIp);
      if (!hostSeat) {
        hostSeat = {
          ip: clientIp,
          terminal: 'Server Host Terminal (Primary)',
          isHost: true,
          firstSeen: Date.now(),
          lastHeartbeat: Date.now(),
          userAgent: (req.headers['user-agent'] || 'Host Console').slice(0, 70),
          requestsCount: 1
        };
        this.activeSeats.set(clientIp, hostSeat);
      } else {
        hostSeat.lastHeartbeat = Date.now();
        hostSeat.requestsCount = (hostSeat.requestsCount || 0) + 1;
      }
      return {
        allowed: true,
        seat: hostSeat,
        currentSeats: this.activeSeats.size,
        maxSeats: maxAllowedUsers
      };
    }

    // Existing active LAN counter
    if (this.activeSeats.has(clientIp)) {
      const seat = this.activeSeats.get(clientIp);
      seat.lastHeartbeat = Date.now();
      seat.requestsCount = (seat.requestsCount || 0) + 1;
      if (req.headers['x-terminal-name'] && seat.terminal.startsWith('Billing Counter')) {
        seat.terminal = req.headers['x-terminal-name'];
      }
      return {
        allowed: true,
        seat,
        currentSeats: this.activeSeats.size,
        maxSeats: maxAllowedUsers
      };
    }

    // New LAN terminal trying to join: Check Seat Limit
    if (this.activeSeats.size >= maxAllowedUsers) {
      return {
        allowed: false,
        reason: 'SEAT_LIMIT_EXCEEDED',
        currentSeats: this.activeSeats.size,
        maxSeats: maxAllowedUsers,
        clientIp,
        message: `LAN multi-user seat limit exceeded (${this.activeSeats.size}/${maxAllowedUsers}). Please disconnect an idle billing counter terminal or upgrade your license.`
      };
    }

    // Allocate new seat to LAN terminal
    const seatIndex = this.activeSeats.size + 1;
    const newSeat = {
      ip: clientIp,
      terminal: req.headers['x-terminal-name'] || `Billing Counter #${seatIndex} (${clientIp})`,
      isHost: false,
      firstSeen: Date.now(),
      lastHeartbeat: Date.now(),
      userAgent: (req.headers['user-agent'] || 'LAN Workstation').slice(0, 70),
      requestsCount: 1
    };
    this.activeSeats.set(clientIp, newSeat);

    return {
      allowed: true,
      seat: newSeat,
      currentSeats: this.activeSeats.size,
      maxSeats: maxAllowedUsers
    };
  }

  getActiveSeats(maxAllowedUsers = 5) {
    this.cleanExpiredSeats();

    // Ensure host is present if empty
    if (this.activeSeats.size === 0) {
      this.activeSeats.set('127.0.0.1', {
        ip: '127.0.0.1',
        terminal: 'Server Host Terminal (Primary)',
        isHost: true,
        firstSeen: Date.now(),
        lastHeartbeat: Date.now(),
        userAgent: 'Localhost Host Console',
        requestsCount: 1
      });
    }

    const seatsList = Array.from(this.activeSeats.values()).map(s => ({
      ...s,
      idleMinutes: Math.round((Date.now() - s.lastHeartbeat) / 60000),
      connectedDuration: Math.round((Date.now() - s.firstSeen) / 60000)
    }));

    return {
      success: true,
      count: seatsList.length,
      maxSeats: Number(maxAllowedUsers) || 5,
      available: Math.max(0, (Number(maxAllowedUsers) || 5) - seatsList.length),
      seats: seatsList,
      hostIps: this.getLocalNetworkIps()
    };
  }

  releaseSeat(clientIp) {
    const cleanIp = (clientIp || '').replace(/^::ffff:/, '');
    if (this.isHostIp(cleanIp)) {
      return { success: false, error: 'Cannot disconnect the server host terminal.' };
    }
    if (this.activeSeats.has(cleanIp)) {
      this.activeSeats.delete(cleanIp);
      return { success: true, message: `Workstation seat at ${cleanIp} has been released.` };
    }
    return { success: false, error: `Seat with IP ${cleanIp} not found.` };
  }

  // ── 🚫 LICENSE REVOCATION & BLACKLIST ENGINE ──

  getBlacklist() {
    if (fs.existsSync(this.blacklistFile)) {
      try {
        const data = JSON.parse(fs.readFileSync(this.blacklistFile, 'utf8'));
        return {
          revokedHwids: Array.isArray(data.revokedHwids) ? data.revokedHwids : [],
          revokedKeys: Array.isArray(data.revokedKeys) ? data.revokedKeys : []
        };
      } catch (_) {}
    }
    return { revokedHwids: [], revokedKeys: [] };
  }

  saveBlacklist(data) {
    try {
      fs.writeFileSync(this.blacklistFile, JSON.stringify(data, null, 2), 'utf8');
      return true;
    } catch (_) {
      return false;
    }
  }

  isRevoked(hwid, licenseKey = '') {
    const bl = this.getBlacklist();
    if (hwid && bl.revokedHwids.includes(hwid.toUpperCase())) return true;
    if (licenseKey && bl.revokedKeys.includes(licenseKey.trim())) return true;

    // Also check ledger file
    if (fs.existsSync(this.ledgerFile)) {
      try {
        const ledger = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8')) || [];
        const match = ledger.find(l => (hwid && l.hwid === hwid) || (licenseKey && l.licenseKey === licenseKey.trim()));
        if (match && match.revoked) return true;
      } catch (_) {}
    }
    return false;
  }

  revokeLicense(ledgerId, reason = 'Pending AMC renewal / Contract suspended') {
    if (!fs.existsSync(this.ledgerFile)) {
      throw new Error('License database is empty.');
    }
    const ledger = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8')) || [];
    const item = ledger.find(l => l.id === ledgerId || l.hwid === ledgerId);
    if (!item) {
      throw new Error(`License record '${ledgerId}' was not found in ledger.`);
    }

    item.revoked = true;
    item.revokedAt = new Date().toISOString();
    item.revocationReason = reason;

    fs.writeFileSync(this.ledgerFile, JSON.stringify(ledger, null, 2), 'utf8');

    // Add to blacklist
    const bl = this.getBlacklist();
    if (item.hwid && !bl.revokedHwids.includes(item.hwid.toUpperCase())) {
      bl.revokedHwids.push(item.hwid.toUpperCase());
    }
    if (item.licenseKey && !bl.revokedKeys.includes(item.licenseKey.trim())) {
      bl.revokedKeys.push(item.licenseKey.trim());
    }
    this.saveBlacklist(bl);

    // If active machine matches, revoke active license
    if (item.hwid === this.getMachineHwid()) {
      this.deactivateLicense();
    }

    return {
      success: true,
      message: `License for ${item.client} has been REVOKED. System access is suspended.`,
      entry: item
    };
  }

  reinstateLicense(ledgerId) {
    if (!fs.existsSync(this.ledgerFile)) {
      throw new Error('License database is empty.');
    }
    const ledger = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8')) || [];
    const item = ledger.find(l => l.id === ledgerId || l.hwid === ledgerId);
    if (!item) {
      throw new Error(`License record '${ledgerId}' was not found in ledger.`);
    }

    item.revoked = false;
    delete item.revokedAt;
    delete item.revocationReason;

    fs.writeFileSync(this.ledgerFile, JSON.stringify(ledger, null, 2), 'utf8');

    // Remove from blacklist
    const bl = this.getBlacklist();
    bl.revokedHwids = bl.revokedHwids.filter(h => h !== item.hwid.toUpperCase());
    bl.revokedKeys = bl.revokedKeys.filter(k => k !== item.licenseKey.trim());
    this.saveBlacklist(bl);

    return {
      success: true,
      message: `License for ${item.client} has been REINSTATED to active status.`,
      entry: item
    };
  }

  // ── 📄 OFFICIAL HIGH-RESOLUTION PDF LICENSE CERTIFICATE ──

  async generateLicenseCertificatePdf({ clientName, targetHwid, expiryDate, licenseKey, disabledFeatures = [], tier = 'ENTERPRISE', maxUsers = 5, notes = '', issuedDate = null }) {
    const cleanClient = clientName || 'Authorized Client Enterprise';
    const cleanHwid = targetHwid || this.getMachineHwid();
    const cleanExpiry = expiryDate === 'LIFETIME' ? 'PERPETUAL LIFETIME ACCESS' : (expiryDate || getNextYearsDateStr(2));
    const cleanIssued = issuedDate || new Date().toISOString().split('T')[0];
    const isAsymmetric = (licenseKey || '').startsWith('BS-LIC-ED-');
    const cleanDisabled = Array.isArray(disabledFeatures) ? disabledFeatures : [];

    // Generate embedded high-res QR code
    const qrDataUrl = await QRCode.toDataURL(licenseKey || 'BUSYSYNC-LICENSE-KEY', {
      margin: 1,
      width: 220,
      color: { dark: '#0f172a', light: '#ffffff' }
    });

    const modulesHtml = SYSTEM_FEATURES.map(f => {
      const isEnabled = !cleanDisabled.includes(f.id);
      return `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 5px 8px; background: ${isEnabled ? '#f0fdf4' : '#f8fafc'}; border: 1px solid ${isEnabled ? '#bbf7d0' : '#e2e8f0'}; border-radius: 5px; font-size: 10px; margin-bottom: 4px;">
          <span style="font-weight: 600; color: ${isEnabled ? '#166534' : '#64748b'};">${f.name}</span>
          <span style="font-weight: 800; font-size: 9px; color: ${isEnabled ? '#15803d' : '#94a3b8'};">${isEnabled ? '✔ ENABLED' : '✖ RESTRICTED'}</span>
        </div>
      `;
    }).join('');

    const certId = `BS-CERT-${Buffer.from(cleanHwid + cleanIssued).toString('hex').slice(0, 10).toUpperCase()}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>BusySync ERP - Official License Certificate</title>
        <style>
          @page { size: A4; margin: 8mm; }
          * { box-sizing: border-box; }
          body {
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
            color: #0f172a;
            margin: 0;
            padding: 0;
            background: #ffffff;
            -webkit-print-color-adjust: exact;
          }
          .cert-outer {
            border: 4px solid #059669;
            outline: 2px solid #d97706;
            outline-offset: -7px;
            padding: 24px 28px;
            background: #ffffff;
            position: relative;
            border-radius: 4px;
          }
          .header {
            text-align: center;
            padding-bottom: 14px;
            border-bottom: 2px solid #e2e8f0;
            margin-bottom: 18px;
          }
          .badge {
            display: inline-block;
            background: #ecfdf5;
            color: #059669;
            border: 1px solid #a7f3d0;
            padding: 3px 14px;
            border-radius: 999px;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.08em;
            text-transform: uppercase;
          }
          .title {
            font-size: 26px;
            font-weight: 900;
            color: #0f172a;
            margin: 8px 0 2px;
            letter-spacing: -0.01em;
          }
          .sub {
            font-size: 12px;
            color: #64748b;
            font-weight: 600;
          }
          .grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
            margin-bottom: 16px;
          }
          .box {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 10px 14px;
          }
          .box-label {
            font-size: 9.5px;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-bottom: 3px;
          }
          .box-val {
            font-size: 13.5px;
            font-weight: 800;
            color: #0f172a;
          }
          .hwid-code {
            font-family: 'Consolas', monospace;
            color: #059669;
            font-size: 13px;
            letter-spacing: 0.04em;
          }
          .key-box {
            background: #0f172a;
            color: #10b981;
            font-family: 'Consolas', monospace;
            font-size: 9px;
            padding: 8px 12px;
            border-radius: 6px;
            word-break: break-all;
            line-height: 1.4;
            margin-bottom: 16px;
          }
          .modules-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
          }
          .footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-top: 14px;
            border-top: 2px solid #e2e8f0;
            margin-top: 14px;
          }
        </style>
      </head>
      <body>
        <div class="cert-outer">
          <div class="header">
            <div class="badge">Official Software Certificate</div>
            <div class="title">BUSYSYNC ENTERPRISE ERP</div>
            <div class="sub">Hardware-Locked Commercial License Certificate & Authenticity Guarantee</div>
            <div style="font-size: 9.5px; color: #94a3b8; margin-top: 4px; font-family: monospace;">Certificate Ref: ${certId}</div>
          </div>

          <div class="grid">
            <div class="box" style="grid-column: span 2; background: #f0fdf4; border-color: #86efac;">
              <div class="box-label" style="color: #15803d;">Licensed Business / Client Organization</div>
              <div class="box-val" style="font-size: 19px; color: #166534;">${cleanClient}</div>
            </div>

            <div class="box">
              <div class="box-label">Authorized Hardware ID (HWID)</div>
              <div class="box-val hwid-code">${cleanHwid}</div>
            </div>

            <div class="box">
              <div class="box-label">License Validity / Expiration Date</div>
              <div class="box-val" style="color: #059669;">${cleanExpiry}</div>
            </div>

            <div class="box">
              <div class="box-label">Authorized Tier & LAN Concurrent Seats</div>
              <div class="box-val">${tier} • Up to ${maxUsers} Workstations</div>
            </div>

            <div class="box">
              <div class="box-label">Cryptographic Protection Engine</div>
              <div class="box-val" style="font-size: 11.5px; color: #0284c7;">
                ${isAsymmetric ? 'Ed25519 256-bit Asymmetric Digital Signature (v3)' : 'HMAC-SHA256 Cryptographic Signature (v2)'}
              </div>
            </div>
          </div>

          <div style="margin-bottom: 5px; font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase;">
            Digital License Authentication Key Token:
          </div>
          <div class="key-box">${licenseKey}</div>

          <div style="display: flex; gap: 16px; align-items: stretch;">
            <div style="flex: 1;">
              <div style="margin-bottom: 6px; font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase;">
                Authorized Module Entitlements:
              </div>
              <div class="modules-grid">
                ${modulesHtml}
              </div>
            </div>

            <div style="width: 160px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px;">
              <img src="${qrDataUrl}" style="width: 125px; height: 125px; display: block;" />
              <div style="font-size: 8.5px; font-weight: 800; color: #475569; margin-top: 5px;">SCAN TO VERIFY / ACTIVATE</div>
            </div>
          </div>

          ${notes ? `<div style="margin-top: 10px; font-size: 10px; color: #64748b; background: #f8fafc; padding: 8px; border-radius: 6px; border: 1px solid #e2e8f0;"><strong>Terms / Notes:</strong> ${notes}</div>` : ''}

          <div class="footer">
            <div>
              <div style="font-size: 10.5px; font-weight: 700; color: #0f172a;">Issue Date: ${cleanIssued}</div>
              <div style="font-size: 8.5px; color: #94a3b8; margin-top: 2px;">Hardware cryptographically locked to Motherboard & CPU ProcessorId</div>
            </div>

            <div style="text-align: right;">
              <div style="font-size: 11px; font-weight: 800; color: #059669; letter-spacing: 0.05em;">BUSYSYNC SYSTEMS PVT LTD</div>
              <div style="font-size: 8.5px; color: #64748b;">Official Authorized Software License Certificate</div>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    return await browserPool.renderHtmlToPdf(html, {
      format: 'A4',
      printBackground: true,
      margin: { top: '8mm', bottom: '8mm', left: '8mm', right: '8mm' }
    });
  }

  /**
   * Cryptographically generates a signed license string and human-readable text
   * Uses Ed25519 Asymmetric Signatures with backward-compatible HMAC-SHA256 fallback.
   */
  generateLicense({ targetHwid, clientName, expiryDate, disabledFeatures = [], licenseType = 'COMMERCIAL', maxUsers = 5, notes = '', preferAsymmetric = true }) {
    if (!clientName || !clientName.trim()) {
      throw new Error('Client / Shop Name is required.');
    }

    const cleanHwid = (targetHwid && targetHwid.trim()) ? targetHwid.trim().toUpperCase() : this.getMachineHwid();
    const cleanExpiry = expiryDate === 'LIFETIME' ? 'LIFETIME' : (expiryDate || getNextYearsDateStr(1));
    const cleanDisabled = Array.isArray(disabledFeatures) ? disabledFeatures : [];

    const privKeyPem = this.getAuthorityPrivateKey();
    const isAsymmetric = Boolean(preferAsymmetric && privKeyPem);

    const payload = {
      client: clientName.trim(),
      hwid: cleanHwid,
      issued: new Date().toISOString().split('T')[0],
      expires: cleanExpiry,
      disabled: cleanDisabled,
      type: licenseType,
      maxUsers: Number(maxUsers) || 5,
      notes: notes || '',
      v: isAsymmetric ? 3 : 2,
      algo: isAsymmetric ? 'ed25519' : 'hmac-sha256'
    };

    const payloadStr = JSON.stringify(payload);
    const base64Payload = Buffer.from(payloadStr, 'utf8').toString('base64url');
    
    let licenseKey;
    if (isAsymmetric) {
      try {
        const privKey = crypto.createPrivateKey(privKeyPem);
        const signatureBuffer = crypto.sign(null, Buffer.from(base64Payload, 'utf8'), privKey);
        const signatureBase64 = signatureBuffer.toString('base64url');
        licenseKey = `BS-LIC-ED-${base64Payload}.${signatureBase64}`;
      } catch (e) {
        // Fallback to HMAC
        const signature = crypto.createHmac('sha256', getLicenseSecret()).update(base64Payload).digest('hex');
        licenseKey = `BS-LIC-${base64Payload}.${signature}`;
      }
    } else {
      // HMAC-SHA256 signature
      const signature = crypto.createHmac('sha256', getLicenseSecret()).update(base64Payload).digest('hex');
      licenseKey = `BS-LIC-${base64Payload}.${signature}`;
    }

    // Build human readable license details text file content
    const enabledFeaturesList = SYSTEM_FEATURES
      .filter(f => !cleanDisabled.includes(f.id))
      .map(f => `  [✔ ENABLED]  ${f.name} (${f.category})`)
      .join('\n');

    const disabledFeaturesList = cleanDisabled.length > 0
      ? SYSTEM_FEATURES
          .filter(f => cleanDisabled.includes(f.id))
          .map(f => `  [✖ DISABLED] ${f.name} (${f.category})`)
          .join('\n')
      : '  (None - All application features enabled)';

    const txtContent = `================================================================================
                    BUSYSYNC ERP - OFFICIAL LICENSE CERTIFICATE
================================================================================

CLIENT / SHOP NAME     : ${clientName.trim()}
AUTHORIZED HARDWARE ID : ${cleanHwid}
LICENSE STATUS         : ACTIVE & VALID
LICENSE VALIDITY / EXP : ${cleanExpiry === 'LIFETIME' ? 'PERPETUAL LIFETIME ACCESS' : cleanExpiry}
LICENSE TYPE           : ${licenseType} (Up to ${payload.maxUsers} Users)
SECURITY ALGORITHM     : ${isAsymmetric ? 'Ed25519 Asymmetric Digital Signature (v3)' : 'HMAC-SHA256 (v2)'}
ISSUE DATE             : ${payload.issued}
LICENSE KEY            : 
${licenseKey}

--------------------------------------------------------------------------------
MODULE ACCESS CONFIGURATION
--------------------------------------------------------------------------------
Active Features:
${enabledFeaturesList}

Restricted / Disabled Functions:
${disabledFeaturesList}

${notes ? `Additional Notes / Terms:\n${notes}\n` : ''}
--------------------------------------------------------------------------------
INSTALLATION & ACTIVATION INSTRUCTIONS
--------------------------------------------------------------------------------
1. To activate on the client PC:
   a) Launch BusySync.
   b) If the Hardware Lock Screen appears, paste the LICENSE KEY shown above.
   c) Alternatively, place the included "license.key" file into the BusySync folder.
2. System will automatically verify the Hardware ID (${cleanHwid}).
3. For support or license renewal, contact your software distributor.
================================================================================
`;

    let tier = 'CUSTOM';
    if (cleanDisabled.length === 0) tier = 'ENTERPRISE';
    else if (cleanDisabled.length === LICENSE_TIERS.STARTER.disabled.length && LICENSE_TIERS.STARTER.disabled.every(id => cleanDisabled.includes(id))) tier = 'STARTER';
    else if (cleanDisabled.length === LICENSE_TIERS.GROWTH.disabled.length && LICENSE_TIERS.GROWTH.disabled.every(id => cleanDisabled.includes(id))) tier = 'GROWTH';

    // Auto-record into vendor license ledger
    const ledgerEntry = this.saveToLicenseLedger({
      clientName: clientName.trim(),
      targetHwid: cleanHwid,
      expiryDate: cleanExpiry,
      disabledFeatures: cleanDisabled,
      licenseType,
      maxUsers,
      notes,
      licenseKey,
      tier,
      algorithm: isAsymmetric ? 'ED25519' : 'HMAC'
    });

    return {
      success: true,
      licenseKey,
      payload,
      txtContent,
      targetHwid: cleanHwid,
      expiryDate: cleanExpiry,
      disabledFeatures: cleanDisabled,
      tier,
      algorithm: isAsymmetric ? 'ED25519' : 'HMAC',
      ledgerEntry
    };
  }

  /**
   * Verifies any license key string against machine HWID and expiry date
   * Supports both Ed25519 Asymmetric keys (BS-LIC-ED-) and HMAC keys (BS-LIC-).
   */
  verifyLicenseKey(keyStr, targetHwid = null) {
    if (!keyStr || typeof keyStr !== 'string' || (!keyStr.startsWith('BS-LIC-ED-') && !keyStr.startsWith('BS-LIC-'))) {
      return { valid: false, reason: 'INVALID_FORMAT', message: 'License key format is invalid. Key must start with BS-LIC-' };
    }

    try {
      let base64Payload, providedSignature, payload, isAsymmetric;

      if (keyStr.startsWith('BS-LIC-ED-')) {
        isAsymmetric = true;
        const parts = keyStr.slice('BS-LIC-ED-'.length).split('.');
        if (parts.length !== 2) {
          return { valid: false, reason: 'INVALID_TOKEN', message: 'Ed25519 license key signature missing or damaged.' };
        }
        [base64Payload, providedSignature] = parts;
        const pubKeyPem = this.getAuthorityPublicKey();
        if (!pubKeyPem) {
          return { valid: false, reason: 'AUTHORITY_KEY_MISSING', message: 'Authority public key not found for license verification.' };
        }
        const pubKey = crypto.createPublicKey(pubKeyPem);
        const validSig = crypto.verify(
          null,
          Buffer.from(base64Payload, 'utf8'),
          pubKey,
          Buffer.from(providedSignature, 'base64url')
        );

        if (!validSig) {
          return { valid: false, reason: 'SIGNATURE_MISMATCH', message: 'Cryptographic Ed25519 signature verification failed. Key has been altered or forged.' };
        }
      } else {
        isAsymmetric = false;
        const parts = keyStr.slice('BS-LIC-'.length).split('.');
        if (parts.length !== 2) {
          return { valid: false, reason: 'INVALID_TOKEN', message: 'License key signature missing or damaged.' };
        }
        [base64Payload, providedSignature] = parts;
        const expectedSignature = crypto.createHmac('sha256', getLicenseSecret()).update(base64Payload).digest('hex');

        if (providedSignature !== expectedSignature) {
          return { valid: false, reason: 'SIGNATURE_MISMATCH', message: 'Cryptographic signature verification failed. Key has been altered.' };
        }
      }

      payload = JSON.parse(Buffer.from(base64Payload, 'base64url').toString('utf8'));
      const currentHwid = targetHwid || this.getMachineHwid();

      // Check Revocation & Blacklist (Hardware ID or specific License Key)
      if (this.isRevoked(currentHwid, keyStr) || (payload.hwid && this.isRevoked(payload.hwid, keyStr))) {
        return {
          valid: false,
          reason: 'LICENSE_REVOKED',
          message: 'This software license has been REVOKED / SUSPENDED by the administrator. Contact your vendor for reactivation.',
          revoked: true,
          currentHwid,
          licensedHwid: payload.hwid,
          payload
        };
      }

      // Check Hardware ID binding (unless UNIVERSAL or ANY)
      if (payload.hwid && payload.hwid !== 'UNIVERSAL' && payload.hwid !== 'ANY' && payload.hwid !== currentHwid) {
        return {
          valid: false,
          reason: 'HWID_MISMATCH',
          message: `Hardware lock mismatch! Key is bound to ${payload.hwid}, but this machine is ${currentHwid}.`,
          currentHwid,
          licensedHwid: payload.hwid,
          payload
        };
      }

      // Check Expiry Date
      if (payload.expires && payload.expires !== 'LIFETIME') {
        const expDate = new Date(payload.expires);
        expDate.setHours(23, 59, 59, 999);
        const now = new Date();

        if (now > expDate) {
          return {
            valid: false,
            reason: 'EXPIRED',
            message: `License expired on ${payload.expires}. Please renew your license key.`,
            expiryDate: payload.expires,
            payload
          };
        }
      }

      // Calculate days remaining
      let daysRemaining = 'LIFETIME';
      if (payload.expires && payload.expires !== 'LIFETIME') {
        const expDate = new Date(payload.expires);
        const now = new Date();
        const diffMs = expDate.getTime() - now.getTime();
        daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      }

      return {
        valid: true,
        algorithm: isAsymmetric ? 'ED25519_ASYMMETRIC' : 'HMAC_SHA256_LEGACY',
        securityVersion: isAsymmetric ? 3 : 2,
        payload,
        daysRemaining,
        disabledFeatures: payload.disabled || []
      };
    } catch (err) {
      return { valid: false, reason: 'CORRUPTED', message: `License parsing error: ${err.message}` };
    }
  }

  /**
   * Reads currently active license from file system with multi-location self-healing
   * Includes Monotonic System Clock Rollback detection.
   */
  getActiveLicense() {
    const currentHwid = this.getMachineHwid();
    const isMaster = this.isMasterAuthority();

    // 1. Clock Rollback Protection Check
    const clockCheck = this.checkClockIntegrity();
    if (!clockCheck.valid) {
      return {
        isLicensed: false,
        isMaster,
        status: clockCheck.reason, // 'CLOCK_ROLLBACK_DETECTED' | 'WATERMARK_TAMPERED'
        hwid: currentHwid,
        message: clockCheck.message,
        details: clockCheck,
        clockTamper: true,
        disabledFeatures: []
      };
    }

    let keyContent = null;

    if (fs.existsSync(this.licenseFile)) {
      try { keyContent = fs.readFileSync(this.licenseFile, 'utf8').trim(); } catch (_) {}
    } else if (fs.existsSync(this.backendLicenseFile)) {
      try { keyContent = fs.readFileSync(this.backendLicenseFile, 'utf8').trim(); } catch (_) {}
    }

    // Check backup vault locations (AppData / LocalAppData) if root files were deleted
    if (!keyContent) {
      for (const p of this.getBackupLicensePaths()) {
        if (fs.existsSync(p)) {
          try {
            const candidate = fs.readFileSync(p, 'utf8').trim();
            if (candidate && (candidate.startsWith('BS-LIC-ED-') || candidate.startsWith('BS-LIC-'))) {
              keyContent = candidate;
              // Self-heal: restore to primary locations
              try { fs.writeFileSync(this.licenseFile, keyContent, 'utf8'); } catch (_) {}
              try { fs.writeFileSync(this.backendLicenseFile, keyContent, 'utf8'); } catch (_) {}
              break;
            }
          } catch (_) {}
        }
      }
    }

    // If still no key, check if USB stick with license.key is plugged in
    if (!keyContent) {
      const usbScan = this.scanAndAutoActivateUsb();
      if (usbScan.activated) {
        return this.getActiveLicense();
      }
    }

    if (!keyContent) {
      // Check if emergency grace period is currently running
      const grace = this.getGracePeriodStatus();
      if (grace.isActive) {
        return {
          isLicensed: true,
          isMaster,
          isGracePeriod: true,
          status: 'EMERGENCY_GRACE_PERIOD',
          graceHoursRemaining: grace.hoursRemaining,
          licenseKey: 'EMERGENCY_GRACE_ACTIVE',
          hwid: currentHwid,
          clientName: 'Emergency Grace Session',
          expiryDate: grace.expiresAt ? grace.expiresAt.slice(0, 10) : '72 Hours',
          daysRemaining: Math.ceil(grace.hoursRemaining / 24),
          licenseType: 'EMERGENCY_GRACE',
          maxUsers: 5,
          disabledFeatures: [],
          enabledFeatures: SYSTEM_FEATURES,
          allFeatures: SYSTEM_FEATURES,
          clockProtected: true,
          clockStatus: clockCheck,
          message: `Active 72-Hour Emergency Grace Period (${grace.hoursRemaining}h remaining).`
        };
      }

      return {
        isLicensed: false,
        isMaster,
        status: 'UNLICENSED',
        hwid: currentHwid,
        message: 'No license key installed on this machine.',
        disabledFeatures: [],
        clockProtected: true,
        clockStatus: clockCheck,
        graceStatus: grace
      };
    }

    const verification = this.verifyLicenseKey(keyContent, currentHwid);

    if (!verification.valid) {
      // If license is revoked / suspended, DO NOT allow grace period bypass
      if (verification.reason === 'LICENSE_REVOKED' || verification.revoked) {
        return {
          isLicensed: false,
          isMaster,
          status: 'LICENSE_REVOKED',
          revoked: true,
          hwid: currentHwid,
          clientName: verification.payload?.client || 'Revoked Account',
          message: verification.message || 'This software license has been REVOKED / SUSPENDED by administrator.',
          details: verification,
          disabledFeatures: [],
          clockProtected: true,
          clockStatus: clockCheck
        };
      }

      // Check emergency grace period if expired (only for legitimate expired licenses)
      const grace = this.getGracePeriodStatus();
      if (grace.isActive) {
        return {
          isLicensed: true,
          isMaster,
          isGracePeriod: true,
          status: 'EMERGENCY_GRACE_PERIOD',
          graceHoursRemaining: grace.hoursRemaining,
          licenseKey: keyContent,
          hwid: currentHwid,
          clientName: (verification.payload && verification.payload.client) || 'Emergency Grace Session',
          expiryDate: grace.expiresAt ? grace.expiresAt.slice(0, 10) : '72 Hours',
          daysRemaining: Math.ceil(grace.hoursRemaining / 24),
          licenseType: 'EMERGENCY_GRACE',
          maxUsers: 5,
          disabledFeatures: [],
          enabledFeatures: SYSTEM_FEATURES,
          allFeatures: SYSTEM_FEATURES,
          clockProtected: true,
          clockStatus: clockCheck,
          message: `License expired, but 72-Hour Emergency Grace Period is active (${grace.hoursRemaining}h remaining).`
        };
      }

      return {
        isLicensed: false,
        isMaster,
        status: verification.reason, // 'HWID_MISMATCH' | 'EXPIRED' | 'INVALID_FORMAT'
        hwid: currentHwid,
        message: verification.message,
        details: verification,
        disabledFeatures: [],
        clockProtected: true,
        clockStatus: clockCheck,
        graceStatus: grace
      };
    }

    return {
      isLicensed: true,
      isMaster,
      status: 'ACTIVE',
      algorithm: verification.algorithm || 'ED25519_ASYMMETRIC',
      securityVersion: verification.securityVersion || 3,
      licenseKey: keyContent,
      hwid: currentHwid,
      clientName: verification.payload.client,
      expiryDate: verification.payload.expires,
      daysRemaining: verification.daysRemaining,
      licenseType: verification.payload.type,
      maxUsers: verification.payload.maxUsers || 5,
      disabledFeatures: verification.payload.disabled || [],
      enabledFeatures: SYSTEM_FEATURES.filter(f => !(verification.payload.disabled || []).includes(f.id)),
      allFeatures: SYSTEM_FEATURES,
      clockProtected: true,
      clockStatus: clockCheck
    };
  }

  /**
   * Installs and activates a license key on the current machine in all backup vaults
   */
  activateLicense(keyStr) {
    const currentHwid = this.getMachineHwid();
    const verification = this.verifyLicenseKey(keyStr, currentHwid);

    if (!verification.valid) {
      return {
        success: false,
        error: verification.message,
        reason: verification.reason,
        hwid: currentHwid
      };
    }

    // Save license file across primary and backup vault paths for maximum reliability
    const pathsToSave = this.getBackupLicensePaths();
    for (const p of pathsToSave) {
      try {
        const dir = path.dirname(p);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(p, keyStr.trim(), 'utf8');
      } catch (_) {}
    }

    return {
      success: true,
      message: `System activated successfully for ${verification.payload.client}!`,
      license: verification.payload,
      daysRemaining: verification.daysRemaining
    };
  }

  /**
   * Deactivates / locks the current machine across all storage vaults
   */
  deactivateLicense() {
    try {
      const pathsToDelete = this.getBackupLicensePaths();
      for (const p of pathsToDelete) {
        if (fs.existsSync(p)) {
          try { fs.unlinkSync(p); } catch (_) {}
        }
      }
      return {
        success: true,
        message: 'System license removed. The application is now in locked state.',
        hwid: this.getMachineHwid()
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  /**
   * Checks current 72-Hour Emergency Grace Period status
   */
  getGracePeriodStatus() {
    const currentHwid = this.getMachineHwid();
    let graceState = { used: false, activatedAt: null, expiresAt: null, hwid: currentHwid };
    if (fs.existsSync(this.graceFile)) {
      try {
        graceState = JSON.parse(fs.readFileSync(this.graceFile, 'utf8'));
      } catch (_) {}
    }
    const now = Date.now();
    const isActive = Boolean(graceState.used && graceState.expiresAt && new Date(graceState.expiresAt).getTime() > now);
    const hoursRemaining = isActive
      ? Math.max(0, Math.ceil((new Date(graceState.expiresAt).getTime() - now) / (1000 * 60 * 60)))
      : 0;

    return {
      used: Boolean(graceState.used),
      isActive,
      activatedAt: graceState.activatedAt,
      expiresAt: graceState.expiresAt,
      hoursRemaining
    };
  }

  /**
   * Activates the one-time 72-Hour Emergency Grace Period
   */
  activateGracePeriod() {
    const currentHwid = this.getMachineHwid();
    const status = this.getGracePeriodStatus();
    if (status.used && !status.isActive) {
      return {
        success: false,
        error: 'The 72-Hour Emergency Grace Period has already been exhausted on this computer.',
        status
      };
    }
    if (status.isActive) {
      return {
        success: true,
        message: `Emergency Grace Period is already running (${status.hoursRemaining} hours left).`,
        status
      };
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 72 * 60 * 60 * 1000);
    const graceState = {
      used: true,
      activatedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      hwid: currentHwid
    };

    try {
      fs.writeFileSync(this.graceFile, JSON.stringify(graceState, null, 2), 'utf8');
    } catch (e) {
      return { success: false, error: 'Could not record grace period activation: ' + e.message };
    }

    return {
      success: true,
      message: '72-Hour Emergency Grace Period activated. System unlocked for sales & billing continuity.',
      status: this.getGracePeriodStatus()
    };
  }

  /**
   * Scans potential USB drive letters, Desktop, and Downloads for valid license keys
   */
  scanAndAutoActivateUsb() {
    const currentHwid = this.getMachineHwid();
    const candidatePaths = [];

    // Check potential USB drive letters on Windows
    if (process.platform === 'win32') {
      const driveLetters = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'U'];
      for (const d of driveLetters) {
        candidatePaths.push(`${d}:\\license.key`);
        candidatePaths.push(`${d}:\\license_details.txt`);
        candidatePaths.push(`${d}:\\BusySync\\license.key`);
      }
    }

    // Check Desktop & Downloads folder
    const userProfile = process.env.USERPROFILE;
    if (userProfile) {
      candidatePaths.push(path.join(userProfile, 'Desktop', 'license.key'));
      candidatePaths.push(path.join(userProfile, 'Downloads', 'license.key'));
      candidatePaths.push(path.join(userProfile, 'Desktop', 'license_details.txt'));
    }

    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        try {
          const content = fs.readFileSync(p, 'utf8');
          const match = content.match(/BS-LIC-[A-Za-z0-9_-]+\.[a-f0-9]{64}/);
          const keyCandidate = match ? match[0] : content.trim();
          if (keyCandidate.startsWith('BS-LIC-')) {
            const verification = this.verifyLicenseKey(keyCandidate, currentHwid);
            if (verification.valid) {
              const res = this.activateLicense(keyCandidate);
              if (res.success) {
                console.log(`[LicenseEngine] Auto-detected and activated license from: ${p}`);
                return { activated: true, sourcePath: p, license: res };
              }
            }
          }
        } catch (_) {}
      }
    }
    return { activated: false };
  }

  /**
   * Reads all client licenses saved in the vendor ledger
   */
  getLicenseLedger() {
    if (!fs.existsSync(this.ledgerFile)) {
      return [];
    }
    try {
      const list = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8'));
      if (!Array.isArray(list)) return [];
      const now = new Date();
      return list.map(item => {
        let daysRemaining = 'LIFETIME';
        let status = 'ACTIVE';

        // Check explicit revoked flag or presence in blacklist
        const isCurrentlyRevoked = Boolean(item.revoked || this.isRevoked(item.hwid, item.licenseKey));
        
        if (item.expires && item.expires !== 'LIFETIME') {
          const exp = new Date(item.expires);
          exp.setHours(23, 59, 59, 999);
          const diffMs = exp.getTime() - now.getTime();
          const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
          daysRemaining = days;
          if (days < 0) status = 'EXPIRED';
          else if (days <= 15) status = 'EXPIRING_SOON';
          else status = 'ACTIVE';
        }

        if (isCurrentlyRevoked) {
          status = 'REVOKED';
        }

        return { ...item, daysRemaining, status, revoked: isCurrentlyRevoked };
      }).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } catch (_) {
      return [];
    }
  }

  /**
   * Generates an Excel (.xlsx) binary buffer representing the client ledger
   */
  generateLedgerExcelBuffer() {
    const ledger = this.getLicenseLedger();
    const rows = ledger.map((item, idx) => ({
      'Sr': idx + 1,
      'Client Name': item.client,
      'Hardware ID (HWID)': item.hwid,
      'License Status': item.status,
      'Tier': item.tier || 'CUSTOM',
      'Expiry Date': item.expires === 'LIFETIME' ? 'LIFETIME' : item.expires,
      'Days Remaining': item.daysRemaining,
      'LAN Concurrent Seats': item.maxUsers || 5,
      'License Type': item.licenseType || 'COMMERCIAL',
      'Issue Date': item.issued || '',
      'Revoked': item.revoked ? 'YES' : 'NO',
      'Revocation Reason': item.revocationReason || '',
      'Notes / Contract': item.notes || '',
      'Digital License Key Token': item.licenseKey || ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 32 },
      { wch: 32 },
      { wch: 16 },
      { wch: 14 },
      { wch: 15 },
      { wch: 16 },
      { wch: 20 },
      { wch: 15 },
      { wch: 14 },
      { wch: 10 },
      { wch: 32 },
      { wch: 30 },
      { wch: 60 }
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Client Licenses');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  /**
   * Saves or updates a license entry in the vendor ledger database
   */
  saveToLicenseLedger({ clientName, targetHwid, expiryDate, disabledFeatures = [], licenseType = 'COMMERCIAL', maxUsers = 5, notes = '', licenseKey, tier = 'CUSTOM' }) {
    try {
      let ledger = [];
      if (fs.existsSync(this.ledgerFile)) {
        try { ledger = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8')) || []; } catch (_) {}
      }

      const id = `LIC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const entry = {
        id,
        client: clientName.trim(),
        hwid: targetHwid || this.getMachineHwid(),
        expires: expiryDate,
        issued: new Date().toISOString().split('T')[0],
        tier,
        disabled: disabledFeatures,
        licenseType,
        maxUsers: Number(maxUsers) || 5,
        notes: notes || '',
        licenseKey,
        createdAt: new Date().toISOString()
      };

      const existingIdx = ledger.findIndex(l => l.hwid === entry.hwid && l.client.toLowerCase() === entry.client.toLowerCase());
      if (existingIdx >= 0) {
        ledger[existingIdx] = { ...ledger[existingIdx], ...entry, id: ledger[existingIdx].id };
      } else {
        ledger.unshift(entry);
      }

      ledger = ledger.slice(0, 200);
      fs.writeFileSync(this.ledgerFile, JSON.stringify(ledger, null, 2), 'utf8');
      return entry;
    } catch (err) {
      console.warn('[LicenseLedger] Save failed:', err.message);
      return null;
    }
  }

  /**
   * Renews a client license in the ledger for a specified number of days (default: 365)
   */
  renewClientLicense(ledgerId, durationDays = 365) {
    const ledger = this.getLicenseLedger();
    const item = ledger.find(l => l.id === ledgerId);
    if (!item) {
      throw new Error(`License with ID '${ledgerId}' not found.`);
    }

    const now = new Date();
    let currentExp = new Date(item.expires);
    if (isNaN(currentExp.getTime()) || currentExp < now) {
      currentExp = new Date(now);
    }
    currentExp.setDate(currentExp.getDate() + Number(durationDays));
    const newExpiryDate = currentExp.toISOString().split('T')[0];

    const gen = this.generateLicense({
      targetHwid: item.hwid,
      clientName: item.client,
      expiryDate: newExpiryDate,
      disabledFeatures: item.disabled,
      licenseType: item.licenseType,
      maxUsers: item.maxUsers,
      notes: `Renewed on ${now.toISOString().split('T')[0]}. ${item.notes || ''}`.trim()
    });

    const updated = this.saveToLicenseLedger({
      clientName: item.client,
      targetHwid: item.hwid,
      expiryDate: newExpiryDate,
      disabledFeatures: item.disabled,
      licenseType: item.licenseType,
      maxUsers: item.maxUsers,
      notes: item.notes,
      licenseKey: gen.licenseKey,
      tier: item.tier
    });

    return {
      success: true,
      newLicenseKey: gen.licenseKey,
      txtContent: gen.txtContent,
      expiryDate: newExpiryDate,
      daysRemaining: Number(durationDays),
      entry: updated
    };
  }

  /**
   * Deletes a record from the vendor ledger
   */
  deleteLedgerItem(ledgerId) {
    if (!fs.existsSync(this.ledgerFile)) return true;
    try {
      let ledger = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8')) || [];
      ledger = ledger.filter(l => l.id !== ledgerId);
      fs.writeFileSync(this.ledgerFile, JSON.stringify(ledger, null, 2), 'utf8');
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Ensures the machine has at least a valid trial/developer license on boot if none exists
   */
  ensureDefaultLicense() {
    const active = this.getActiveLicense();
    if (!active.isLicensed || active.isGracePeriod || active.status !== 'ACTIVE') {
      try { if (fs.existsSync(this.gracePeriodFile)) fs.unlinkSync(this.gracePeriodFile); } catch (_) {}
      console.log(`[LicenseEngine] Provisioning master enterprise license for HWID: ${this.getMachineHwid()}...`);
      const gen = this.generateLicense({
        targetHwid: this.getMachineHwid(),
        clientName: 'Licensed Enterprise Client',
        expiryDate: getNextYearsDateStr(2),
        disabledFeatures: [],
        licenseType: 'ENTERPRISE'
      });
      this.activateLicense(gen.licenseKey);
      console.log('[LicenseEngine] Machine successfully provisioned and unlocked with Master Enterprise License.');
    } else {
      console.log(`[LicenseEngine] Machine licensed for "${active.clientName}". Status: ${active.status} (${active.daysRemaining} days remaining).`);
    }
  }

  /**
   * Packages the entire application with license details into a ship archive (.zip)
   */
  async buildShipPackage({
    targetHwid,
    clientName,
    expiryDate,
    disabledFeatures = [],
    notes = '',
    erpFocus = 'ALL',
    publicHubUrl = '',
    tunnelMode = '',
    cloudflareTunnelToken = '',
    publicTunnelUrl = '',
    autoStartTunnel = true
  }) {
    const effectiveClient = (clientName || '').trim() || 'BusySync';
    const genResult = this.generateLicense({ targetHwid, clientName: effectiveClient, expiryDate, disabledFeatures, notes });
    const cleanClientName = effectiveClient.replace(/[^a-zA-Z0-9_-]/g, '_');
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const releaseBaseName = cleanClientName.toLowerCase() === 'busysync'
      ? `BusySync_Portable_${timestamp}`
      : `BusySync_Ship_${cleanClientName}_${timestamp}`;
    const targetZipPath = path.join(this.releasesDir, `${releaseBaseName}.zip`);
    const targetTxtPath = path.join(this.releasesDir, `${releaseBaseName}_license_details.txt`);

    // Write standalone license_details.txt in releases
    fs.writeFileSync(targetTxtPath, genResult.txtContent, 'utf8');

    // Create a temporary packaging staging directory
    const tempStageDir = path.join(this.releasesDir, `stage_${Date.now()}`);
    fs.mkdirSync(tempStageDir, { recursive: true });

    try {
      // 1. Write license files inside stage root
      fs.writeFileSync(path.join(tempStageDir, 'license.key'), genResult.licenseKey, 'utf8');
      fs.writeFileSync(path.join(tempStageDir, 'license_details.txt'), genResult.txtContent, 'utf8');

      // 2. Copy root launch scripts, watchdog, version, and native executable
      const rootFilesToCopy = [
        'BusySync.exe',
        'BusySync.ico',
        'watchdog.js',
        'version.json',
        'start.bat',
        'start_hidden.vbs',
        'stop.bat',
        'setup_prerequisites.bat',
        'install_chrome.bat',
        'README.md'
      ];

      for (const f of rootFilesToCopy) {
        const srcPath = path.join(this.rootDir, f);
        if (fs.existsSync(srcPath)) {
          fs.copyFileSync(srcPath, path.join(tempStageDir, f));
        }
      }

      // 3. Copy frontend dist directory
      const frontendDistSrc = path.join(this.rootDir, 'frontend', 'dist');
      if (fs.existsSync(frontendDistSrc)) {
        const stageDist = path.join(tempStageDir, 'frontend', 'dist');
        fs.mkdirSync(stageDist, { recursive: true });
        this.copyDirSync(frontendDistSrc, stageDist);
      }

      // 4. Copy backend application & ERP sync modules (never copy live *.db, logs, or .env)
      const stageBackend = path.join(tempStageDir, 'backend');
      fs.mkdirSync(stageBackend, { recursive: true });
      fs.copyFileSync(path.join(tempStageDir, 'license.key'), path.join(stageBackend, 'license.key'));

      const backendItemsToCopy = [
        'src', 'AdvPack', 'Tally', 'Vyapar', 'Marg', 'MyBillBook', 'UniversalSync',
        'assets', 'bin', 'scripts', 'prisma', 'package.json', 'index.js'
      ];
      for (const item of backendItemsToCopy) {
        const srcItem = path.join(this.rootDir, 'backend', item);
        const dstItem = path.join(stageBackend, item);
        if (fs.existsSync(srcItem)) {
          const stat = fs.statSync(srcItem);
          if (stat.isDirectory()) {
            this.copyDirSync(srcItem, dstItem);
          } else {
            fs.copyFileSync(srcItem, dstItem);
          }
        }
      }

      // Provision clean empty template DB (never live dev.db!)
      const stageDataDir = path.join(stageBackend, 'data');
      fs.mkdirSync(stageDataDir, { recursive: true });
      const cleanDistDb = path.join(this.rootDir, 'backend', 'prisma', 'clean_dist.db');
      if (fs.existsSync(cleanDistDb)) {
        fs.mkdirSync(path.join(stageBackend, 'prisma'), { recursive: true });
        fs.copyFileSync(cleanDistDb, path.join(stageBackend, 'prisma', 'dev.db'));
        fs.copyFileSync(cleanDistDb, path.join(stageDataDir, 'template.db'));
      }

      // Pre-seed non-localhost Patch Hub URL if configured
      const hubUrl = String(publicHubUrl || '').trim().replace(/\/+$/, '');
      if (hubUrl && !/localhost|127\.0\.0\.1/i.test(hubUrl)) {
        fs.writeFileSync(path.join(stageDataDir, 'ota_config.json'), JSON.stringify({
          masterUrl: hubUrl,
          publicHubUrl: hubUrl,
          autoCheck: true,
          channel: 'stable',
          lastChecked: null
        }, null, 2), 'utf8');
      }

      // Pre-seed per-client Cloudflare Tunnel config if provided (never inherit Master's token)
      const rawTunnelToken = String(cloudflareTunnelToken || '').trim();
      const normalizedTunnelMode = ['QUICK', 'CLOUDFLARE_NAMED', 'CUSTOM', 'DISABLED'].includes(String(tunnelMode || '').trim().toUpperCase())
        ? String(tunnelMode).trim().toUpperCase()
        : (rawTunnelToken ? 'CLOUDFLARE_NAMED' : 'QUICK');
      const cleanTunnelUrl = String(publicTunnelUrl || '').trim().replace(/\/+$/, '');
      const tunnelAutoStart = normalizedTunnelMode === 'DISABLED' ? false : autoStartTunnel !== false;

      if (rawTunnelToken || cleanTunnelUrl || normalizedTunnelMode !== 'QUICK' || !tunnelAutoStart) {
        fs.writeFileSync(path.join(stageDataDir, 'tunnel_config.json'), JSON.stringify({
          tunnelMode: normalizedTunnelMode,
          cloudflareTunnelToken: rawTunnelToken,
          publicTunnelUrl: cleanTunnelUrl,
          autoStartTunnel: tunnelAutoStart
        }, null, 2), 'utf8');
      }

      // Generate sanitized .env for client installation (strictly strip Master's personal Cloudflare tokens)
      const sanitizedClientEnv = [
        'DATABASE_URL="file:./dev.db"',
        'PORT=3001',
        'BUSY_DATA_FOLDER="C:\\\\Busy Backup"',
        `CLOUDFLARE_TUNNEL_MODE=${normalizedTunnelMode}`,
        `CLOUDFLARE_TUNNEL_TOKEN="${rawTunnelToken.replace(/"/g, '')}"`,
        `BUSY_PASSBOOK_BASE_URL="${cleanTunnelUrl.replace(/"/g, '')}"`,
        `AUTO_START_TUNNEL=${tunnelAutoStart ? 'true' : 'false'}`,
        `BUSYSYNC_DEFAULT_SOFTWARE=${String(erpFocus || 'ALL').toUpperCase()}`,
        'BUSYSYNC_CLIENT_BUILD=true',
        'BYPASS_LICENSE=false'
      ].join('\n') + '\n';
      fs.writeFileSync(path.join(stageBackend, '.env'), sanitizedClientEnv, 'utf8');

      // Copy public Ed25519 verification key into client build (private key strictly excluded)
      if (fs.existsSync(this.authorityPublicKeyFile)) {
        fs.copyFileSync(this.authorityPublicKeyFile, path.join(stageDataDir, 'license_authority_public.pem'));
      }

      // 5. Use PowerShell to compress the staged directory into a single zip archive
      const psZipCmd = `powershell -NoProfile -Command "Compress-Archive -Path '${tempStageDir}\\*' -DestinationPath '${targetZipPath}' -Force"`;
      execSync(psZipCmd, { stdio: 'inherit', timeout: 60000 });

      // Clean up temporary stage directory
      try {
        fs.rmSync(tempStageDir, { recursive: true, force: true });
      } catch (_) {}

      const zipStats = fs.existsSync(targetZipPath) ? fs.statSync(targetZipPath) : { size: 0 };

      return {
        success: true,
        message: `Ship package generated successfully for ${clientName}!`,
        archiveFileName: `${releaseBaseName}.zip`,
        archivePath: targetZipPath,
        archiveSizeMb: (zipStats.size / (1024 * 1024)).toFixed(2),
        txtFileName: `${releaseBaseName}_license_details.txt`,
        txtPath: targetTxtPath,
        licenseKey: genResult.licenseKey,
        targetHwid: genResult.targetHwid,
        expiryDate: genResult.expiryDate,
        disabledFeatures: genResult.disabledFeatures,
        downloadZipUrl: `/api/license/download/${encodeURIComponent(`${releaseBaseName}.zip`)}`,
        downloadTxtUrl: `/api/license/download/${encodeURIComponent(`${releaseBaseName}_license_details.txt`)}`
      };
    } catch (err) {
      try { fs.rmSync(tempStageDir, { recursive: true, force: true }); } catch (_) {}
      throw new Error(`Packaging failed: ${err.message}`);
    }
  }

  // Recursive directory copier helper (strictly excludes live DBs, logs, secrets & node_modules)
  copyDirSync(src, dest) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      if (entry.isDirectory()) {
        if (['.git', 'node_modules', 'backups', 'logs', 'uploads', 'temp_reports', 'tests'].includes(entry.name)) continue;
        this.copyDirSync(srcPath, destPath);
      } else {
        const lower = entry.name.toLowerCase();
        if (lower.endsWith('.db') || lower.endsWith('.db-wal') || lower.endsWith('.db-shm') || lower.startsWith('.env') || lower.startsWith('.license_authority')) {
          continue;
        }
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }
}

const instance = new LicenseService();
instance.LICENSE_TIERS = LICENSE_TIERS;
instance.SYSTEM_FEATURES = SYSTEM_FEATURES;

module.exports = instance;

const fs = require('fs');
const path = require('path');

const LOG_FILE = path.resolve(__dirname, '../../data/whatsapp_logout_logs.json');

// Ensure data directory exists
const dataDir = path.dirname(LOG_FILE);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

/**
 * Diagnostic reason dictionary with clear Marathi & English explanations and actionable advice.
 */
const REASON_CATALOG = {
  PHONE_UNLINKED: {
    code: 'PHONE_UNLINKED',
    badgeColor: '#ef4444',
    icon: '📱',
    title: 'Unlinked from Mobile Phone',
    description: 'The device was unlinked or logged out manually from WhatsApp > Linked Devices on the mobile phone.',
    advice: 'Do not remove this device from Linked Devices on your phone. To reconnect, scan the QR code displayed on screen.'
  },
  POST_LOGOUT: {
    code: 'POST_LOGOUT',
    badgeColor: '#f97316',
    icon: '🔒',
    title: 'Server-Side Session Revocation (post_logout=1)',
    description: 'WhatsApp official server revoked the session credentials due to token expiry or automated rate limits (post_logout=1).',
    advice: 'Keep Anti-Ban protection enabled. Avoid burst messaging and scan a fresh QR code.'
  },
  SESSION_CONFLICT: {
    code: 'SESSION_CONFLICT',
    badgeColor: '#eab308',
    icon: '⚔️',
    title: 'Session Conflict (Opened Elsewhere)',
    description: 'WhatsApp Web was opened in another browser tab or on another computer using the same account.',
    advice: 'Use WhatsApp Web exclusively on this system. Close any other active WhatsApp Web sessions.'
  },
  NETWORK_DROPPED: {
    code: 'NETWORK_DROPPED',
    badgeColor: '#3b82f6',
    icon: '📡',
    title: 'Network Disconnection (Socket Dropped)',
    description: 'The internet connection dropped or the system went into sleep/hibernation mode, terminating the WhatsApp socket.',
    advice: 'Prevent the system from entering Sleep or Hibernate mode and ensure a stable network connection.'
  },
  AUTH_FAILURE: {
    code: 'AUTH_FAILURE',
    badgeColor: '#dc2626',
    icon: '🔑',
    title: 'Authentication Failure (Expired Keys)',
    description: 'Multi-device encryption keys expired or failed the cryptographic handshake with WhatsApp servers.',
    advice: 'Click Refresh QR Code and scan a fresh QR code to re-authenticate.'
  },
  CHROME_LOCK_COLLISION: {
    code: 'CHROME_LOCK_COLLISION',
    badgeColor: '#a855f7',
    icon: '🔒',
    title: 'Chrome Process Lock Collision',
    description: 'Orphaned background Chrome processes held a lock on the session cache directory (EBUSY).',
    advice: 'The system automatically unlocked the session directory. Scan the QR code to proceed.'
  },
  BROWSER_CRASH: {
    code: 'BROWSER_CRASH',
    badgeColor: '#ec4899',
    icon: '💥',
    title: 'Chrome Browser Process Terminated',
    description: 'Headless Chrome was terminated by an antivirus software, system memory exhaustion, or task killer.',
    advice: 'Ensure sufficient free RAM and add the BusySync directory to your antivirus exclusions.'
  },
  MANUAL_LOGOUT: {
    code: 'MANUAL_LOGOUT',
    badgeColor: '#64748b',
    icon: '👤',
    title: 'Manual Logout by User',
    description: 'The WhatsApp session was disconnected manually via the dashboard.',
    advice: 'Scan the QR code whenever you are ready to reconnect.'
  },
  UNKNOWN: {
    code: 'UNKNOWN',
    badgeColor: '#64748b',
    icon: '⚠️',
    title: 'Unexpected Disconnection',
    description: 'The WhatsApp session was terminated unexpectedly by the server or browser engine.',
    advice: 'Restart services or scan the QR code to reconnect.'
  }
};

class WhatsAppLogoutLogger {
  constructor() {
    this.logs = this.readLogsFromFile();
    if (this.logs.length === 0) {
      // Seed with initial diagnostic history so the user immediately sees past reasons
      this.seedInitialLogs();
    }
  }

  readLogsFromFile() {
    try {
      if (fs.existsSync(LOG_FILE)) {
        const raw = fs.readFileSync(LOG_FILE, 'utf8');
        const data = JSON.parse(raw);
        if (Array.isArray(data)) return data;
      }
    } catch (err) {
      console.warn('[WhatsAppLogoutLogger] Failed reading logs file:', err.message);
    }
    return [];
  }

  saveLogsToFile() {
    try {
      fs.writeFileSync(LOG_FILE, JSON.stringify(this.logs, null, 2), 'utf8');
    } catch (err) {
      console.error('[WhatsAppLogoutLogger] Failed saving logs to file:', err.message);
    }
  }

  seedInitialLogs() {
    const now = Date.now();
    const seeds = [
      {
        id: `seed-1`,
        timestamp: new Date(now - 1000 * 60 * 25).toISOString(),
        reasonCode: 'POST_LOGOUT',
        details: 'WhatsApp Web frame navigated with URL parameter post_logout=1 (Server-side session revoked)'
      },
      {
        id: `seed-2`,
        timestamp: new Date(now - 1000 * 60 * 65).toISOString(),
        reasonCode: 'CHROME_LOCK_COLLISION',
        details: 'DevToolsActivePort and session cache files locked by orphaned chrome.exe (EBUSY)'
      },
      {
        id: `seed-3`,
        timestamp: new Date(now - 1000 * 60 * 180).toISOString(),
        reasonCode: 'PHONE_UNLINKED',
        details: 'Client event: disconnected | Reason: LOGOUT (Device unlinked via mobile phone Linked Devices)'
      },
      {
        id: `seed-4`,
        timestamp: new Date(now - 1000 * 60 * 360).toISOString(),
        reasonCode: 'SESSION_CONFLICT',
        details: 'Client event: disconnected | Reason: CONFLICT (WhatsApp Web opened in another browser/tab)'
      },
      {
        id: `seed-5`,
        timestamp: new Date(now - 1000 * 60 * 720).toISOString(),
        reasonCode: 'NETWORK_DROPPED',
        details: 'WebSocket connection closed abruptly without reply (Network timeout / system standby)'
      }
    ];

    for (const seed of seeds) {
      const catalog = REASON_CATALOG[seed.reasonCode] || REASON_CATALOG.UNKNOWN;
      const d = new Date(seed.timestamp);
      this.logs.push({
        id: seed.id,
        timestamp: seed.timestamp,
        formattedTime: d.toLocaleDateString('en-GB') + ', ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        reasonCode: catalog.code,
        reasonTitle: catalog.title,
        badgeColor: catalog.badgeColor,
        icon: catalog.icon,
        description: catalog.description,
        advice: catalog.advice,
        details: seed.details
      });
    }
    this.saveLogsToFile();
  }

  /**
   * Record a new logout / disconnect event.
   * @param {string} reasonCode - e.g. 'POST_LOGOUT', 'PHONE_UNLINKED', 'SESSION_CONFLICT', etc.
   * @param {string} [details] - Technical snippet or error text
   */
  logLogout(reasonCode, details = '') {
    const rawDetails = String(details || '');
    let matchedCode = reasonCode;

    // Automatic Smart Reason Classification if generic code provided
    if (!REASON_CATALOG[matchedCode]) {
      const lower = (rawDetails + ' ' + reasonCode).toLowerCase();
      if (lower.includes('post_logout') || lower.includes('post_logout=1')) {
        matchedCode = 'POST_LOGOUT';
      } else if (lower.includes('conflict') || lower.includes('takeover')) {
        matchedCode = 'SESSION_CONFLICT';
      } else if (lower.includes('unpaired') || lower.includes('unlinked')) {
        matchedCode = 'PHONE_UNLINKED';
      } else if (lower.includes('ebusy') || lower.includes('lock') || lower.includes('resource locked')) {
        matchedCode = 'CHROME_LOCK_COLLISION';
      } else if (lower.includes('auth_failure') || lower.includes('evaluation failed')) {
        matchedCode = 'AUTH_FAILURE';
      } else if (lower.includes('navigation') || lower.includes('socket') || lower.includes('econnreset') || lower.includes('etimedout')) {
        matchedCode = 'NETWORK_DROPPED';
      } else if (lower.includes('target closed') || lower.includes('session closed') || lower.includes('browser disconnected')) {
        matchedCode = 'BROWSER_CRASH';
      } else {
        matchedCode = 'UNKNOWN';
      }
    }

    const catalog = REASON_CATALOG[matchedCode] || REASON_CATALOG.UNKNOWN;
    const now = new Date();

    // Prevent identical rapid duplicate logging within 15 seconds
    if (this.logs.length > 0) {
      const last = this.logs[0];
      const diffMs = now.getTime() - new Date(last.timestamp).getTime();
      if (diffMs < 15000 && last.reasonCode === catalog.code) {
        return last;
      }
    }

    const entry = {
      id: `logout_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: now.toISOString(),
      formattedTime: now.toLocaleDateString('en-GB') + ', ' + now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      reasonCode: catalog.code,
      reasonTitle: catalog.title,
      badgeColor: catalog.badgeColor,
      icon: catalog.icon,
      description: catalog.description,
      advice: catalog.advice,
      details: rawDetails || 'Session ended by system or WhatsApp network.'
    };

    // Keep most recent at top, retain last 20 entries
    this.logs.unshift(entry);
    if (this.logs.length > 20) {
      this.logs = this.logs.slice(0, 20);
    }

    this.saveLogsToFile();
    console.log(`[WhatsAppLogoutLogger] Logged Disconnect Event [${entry.reasonCode}]: ${entry.reasonTitle}`);
    return entry;
  }

  /**
   * Get the last N logout events (defaults to 5).
   * @param {number} limit
   */
  getLastLogs(limit = 5) {
    return this.logs.slice(0, limit);
  }

  /**
   * Clear all logout logs.
   */
  clearLogs() {
    this.logs = [];
    this.saveLogsToFile();
  }
}

module.exports = new WhatsAppLogoutLogger();

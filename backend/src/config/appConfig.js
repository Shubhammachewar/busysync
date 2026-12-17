const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, '../../data');
const SECRETS_FILE = path.join(DATA_DIR, '.app_secrets.json');

let cachedSecrets = null;

function loadOrCreateSecrets() {
  if (cachedSecrets) return cachedSecrets;

  let secrets = {};
  try {
    if (fs.existsSync(SECRETS_FILE)) {
      secrets = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8')) || {};
    }
  } catch (_) {
    secrets = {};
  }

  let dirty = false;
  if (!secrets.jwtSecret) {
    secrets.jwtSecret = crypto.randomBytes(48).toString('hex');
    dirty = true;
  }
  if (!secrets.licenseSecret) {
    secrets.licenseSecret = crypto.randomBytes(32).toString('hex');
    dirty = true;
  }
  if (!secrets.legacyPasswordSalt) {
    secrets.legacyPasswordSalt = crypto.randomBytes(24).toString('hex');
    dirty = true;
  }

  if (dirty) {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(SECRETS_FILE, JSON.stringify(secrets, null, 2), 'utf8');
    } catch (_) {}
  }

  cachedSecrets = secrets;
  return cachedSecrets;
}

function getJwtSecret() {
  return process.env.JWT_SECRET || loadOrCreateSecrets().jwtSecret;
}

function getLicenseSecret() {
  return process.env.LICENSE_SECRET || loadOrCreateSecrets().licenseSecret;
}

function getLegacyPasswordSalt() {
  return process.env.LEGACY_PASSWORD_SALT || loadOrCreateSecrets().legacyPasswordSalt;
}

function getDefaultAdminPassword() {
  return process.env.DEFAULT_ADMIN_PASSWORD || '';
}

function getSupportPhone() {
  return String(process.env.SUPPORT_WHATSAPP || process.env.DEVELOPER_PHONE || '').trim();
}

function getDefaultBusyPassword() {
  return process.env.BUSY_MDB_PASSWORD || 'ILoveMyINDIA';
}

function getConfiguredUpdateManifestUrl() {
  return String(process.env.UPDATE_MANIFEST_URL || '').trim();
}

function detectFirstExistingPath(candidates = []) {
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) return p;
    } catch (_) {}
  }
  return null;
}

function getDefaultBusyDataFolder() {
  if (process.env.BUSY_DATA_FOLDER && process.env.BUSY_DATA_FOLDER.trim()) {
    return process.env.BUSY_DATA_FOLDER.trim();
  }
  const drives = ['C', 'D', 'E', 'F'];
  const subdirs = ['Busy Data', 'BusyData', 'BUSY\\DATA', 'BusyWin\\Data', 'Busy Backup'];
  const candidates = [];
  for (const d of drives) {
    for (const s of subdirs) {
      candidates.push(`${d}:\\${s}`);
    }
  }
  return detectFirstExistingPath(candidates) || 'C:\\Busy Data';
}

function getDefaultPfaFolder() {
  if (process.env.PFA_FOLDER_PATH && process.env.PFA_FOLDER_PATH.trim()) {
    return process.env.PFA_FOLDER_PATH.trim();
  }
  const candidates = ['C:\\pfa91', 'D:\\pfa91', 'E:\\pfa91', 'C:\\Advpack', 'D:\\Advpack'];
  return detectFirstExistingPath(candidates) || '';
}

function getDefaultBusyFormatFolder() {
  if (process.env.BUSY_FORMAT_FOLDER && process.env.BUSY_FORMAT_FOLDER.trim()) {
    return process.env.BUSY_FORMAT_FOLDER.trim();
  }
  const candidates = [
    'C:\\BusyWin\\Format',
    'C:\\BusyWin\\Templates',
    'D:\\BusyWin\\Format',
    'D:\\BusyWin\\Templates'
  ];
  return detectFirstExistingPath(candidates) || '';
}

module.exports = {
  getJwtSecret,
  getLicenseSecret,
  getLegacyPasswordSalt,
  getDefaultAdminPassword,
  getSupportPhone,
  getDefaultBusyPassword,
  getConfiguredUpdateManifestUrl,
  getDefaultBusyDataFolder,
  getDefaultPfaFolder,
  getDefaultBusyFormatFolder
};

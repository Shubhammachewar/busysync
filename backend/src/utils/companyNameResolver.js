'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DATA_DIR = path.resolve(__dirname, '../../data');
const CUSTOM_NAMES_FILE = path.join(ROOT_DATA_DIR, 'company_custom_names.json');

/**
 * Returns true if the name is an auto-generated placeholder (e.g. "PFA Company 001",
 * "PFA_26001", "COMP0001") rather than a real firm name.
 */
function isGenericCompanyName(name) {
  const clean = String(name || '').trim();
  if (!clean) return true;
  return /^(?:PFA\s+Company\s+\d+|PFA_\d+|COMP\d+|TALLY_\d+|ADV_\d+)(?:\s*\(PFA\s*9\.1\))*$/i.test(clean);
}

/**
 * Collapses accidental repeated "(PFA 9.1)" suffixes so at most one appears.
 */
function dedupePfaSuffix(name) {
  return String(name || '')
    .replace(/(?:\s*\(PFA\s*9\.1\)){2,}/gi, ' (PFA 9.1)')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Reads persisted user-customized company names keyed by uppercase companyCode.
 */
function readCustomCompanyNames() {
  try {
    if (fs.existsSync(CUSTOM_NAMES_FILE)) {
      const raw = JSON.parse(fs.readFileSync(CUSTOM_NAMES_FILE, 'utf8'));
      return raw && typeof raw === 'object' ? raw : {};
    }
  } catch (_) {}
  return {};
}

/**
 * Returns the persisted custom company name override for a companyCode, if any.
 */
function getCustomCompanyName(companyCode) {
  if (!companyCode) return null;
  const code = String(companyCode).trim().toUpperCase();
  const map = readCustomCompanyNames();
  const val = map[code];
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

/**
 * Persists a user-chosen custom company name so background syncs and restarts never overwrite it.
 */
function setCustomCompanyName(companyCode, name) {
  if (!companyCode || !name || !String(name).trim()) return null;
  const code = String(companyCode).trim().toUpperCase();
  const cleanName = dedupePfaSuffix(String(name).trim());
  const map = readCustomCompanyNames();
  map[code] = cleanName;
  try {
    if (!fs.existsSync(ROOT_DATA_DIR)) fs.mkdirSync(ROOT_DATA_DIR, { recursive: true });
    fs.writeFileSync(CUSTOM_NAMES_FILE, JSON.stringify(map, null, 2), 'utf8');
  } catch (err) {
    console.warn('[companyNameResolver] Failed saving custom company name:', err.message);
  }
  return cleanName;
}

/**
 * Updates Name/PrintName inside backend/data/<companyCode>/company.json if present.
 */
function syncCompanyJsonName(companyCode, cleanName) {
  if (!companyCode || !cleanName) return;
  const code = String(companyCode).trim().toUpperCase();
  const jsonPath = path.join(ROOT_DATA_DIR, code, 'company.json');
  try {
    if (fs.existsSync(jsonPath)) {
      const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) || {};
      if (data.Name !== cleanName || data.PrintName !== cleanName) {
        data.Name = cleanName;
        data.PrintName = cleanName;
        fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');
      }
    }
  } catch (_) {}
}

/**
 * Resolves which company name to store across scans and syncs without clobbering
 * user-customized names or existing PFA company names with generic placeholders.
 */
function resolvePreservedCompanyName({ companyCode, existingName, discoveredName, isPfa = false }) {
  const custom = getCustomCompanyName(companyCode);
  if (custom) return custom;

  const existingClean = existingName ? dedupePfaSuffix(existingName) : '';
  const discoveredClean = discoveredName ? dedupePfaSuffix(discoveredName) : '';
  const codeUpper = String(companyCode || '').trim().toUpperCase();
  const pfaCompany = isPfa || codeUpper.startsWith('PFA_') || codeUpper.startsWith('ADV_');

  if (existingClean) {
    if (pfaCompany && (!isGenericCompanyName(existingClean) || isGenericCompanyName(discoveredClean))) {
      return existingClean;
    }
    if (!isGenericCompanyName(existingClean) && isGenericCompanyName(discoveredClean)) {
      return existingClean;
    }
  }

  return discoveredClean || existingClean || codeUpper;
}

module.exports = {
  isGenericCompanyName,
  dedupePfaSuffix,
  getCustomCompanyName,
  setCustomCompanyName,
  syncCompanyJsonName,
  resolvePreservedCompanyName
};

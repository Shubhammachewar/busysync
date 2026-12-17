/**
 * Utility functions for clean, reliable address handling across BusySync.
 * Prevents shop/store address contamination and provides automatic village extraction
 * from account names.
 */

const KNOWN_SHOP_PATTERNS = [];

/**
 * Checks whether an address string matches known shop/store addresses
 * or the active company's address.
 *
 * @param {string|null} addr 
 * @param {string|null} [companyAddress]
 * @returns {boolean}
 */
function isShopAddress(addr, companyAddress = null) {
  if (!addr || typeof addr !== 'string') return false;
  const clean = addr.trim().toLowerCase();
  if (!clean) return false;

  for (const pattern of KNOWN_SHOP_PATTERNS) {
    if (clean === pattern || clean.includes(pattern) || pattern.includes(clean)) {
      return true;
    }
  }

  if (companyAddress && typeof companyAddress === 'string') {
    const compClean = companyAddress.trim().toLowerCase();
    if (compClean && (clean === compClean || clean.includes(compClean) || compClean.includes(clean))) {
      return true;
    }
  }

  return false;
}

/**
 * Validates whether a candidate string looks like a legitimate village or town name.
 * Excludes corporate words, business types, accounting terms, etc.
 *
 * @param {string} v 
 * @returns {boolean}
 */
function isValidVillageCandidate(v) {
  if (!v || typeof v !== 'string') return false;
  const clean = v.trim();
  if (clean.length < 2 || clean.length > 40) return false;
  const lower = clean.toLowerCase();

  const blacklisted = [
    'ltd', 'pvt', 'pvt ltd', 'limited', 'agency', 'agencies', 'kendra', 'kendr',
    'enterprises', 'traders', 'trading', 'company', 'co', 'brothers', 'bro',
    'account', 'a/c', 'ac', 'dr', 'cr', 'firm', 'shop', 'store', 'stores',
    'sales', 'purchase', 'cash', 'bank', 'gst', 'bill', 'receipt', 'payment'
  ];

  if (blacklisted.some(b => lower === b || lower.endsWith(` ${b}`) || lower.startsWith(`${b} `))) {
    return false;
  }
  return true;
}

/**
 * Extracts a village/town name from an account/party name if present.
 * Supports patterns:
 *  - "Customer Name , CityA" -> "CityA"
 *  - "Party Name (TownB)" -> "TownB"
 *  - "Client Name [VillageC]" -> "VillageC"
 *  - "Trader Name - DistrictD" -> "DistrictD"
 *
 * @param {string|null} name
 * @returns {string|null}
 */
function extractVillageFromName(name) {
  if (!name || typeof name !== 'string') return null;
  const clean = name.trim();

  // Pattern: "Name , Village" or "Name, Village"
  if (clean.includes(',')) {
    const parts = clean.split(',');
    const v = parts[parts.length - 1].replace(/\[.*?\]|\(.*?\)/g, '').trim();
    if (isValidVillageCandidate(v)) {
      return v;
    }
  }

  // Pattern: "Name (Village)"
  if (clean.includes('(') && clean.includes(')')) {
    const match = clean.match(/\(([^)]+)\)/);
    if (match && match[1] && isValidVillageCandidate(match[1])) {
      return match[1].trim();
    }
  }

  // Pattern: "Name [Village]"
  if (clean.includes('[') && clean.includes(']')) {
    const match = clean.match(/\[([^\]]+)\]/);
    if (match && match[1] && isValidVillageCandidate(match[1])) {
      return match[1].trim();
    }
  }

  // Pattern: "Name - Village"
  if (clean.includes(' - ')) {
    const parts = clean.split(' - ');
    const v = parts[parts.length - 1].trim();
    if (isValidVillageCandidate(v)) {
      return v;
    }
  }

  return null;
}

/**
 * Combines multiple address parts (e.g. Address1, Address2, Address3, Address4 from BUSY)
 * into a single clean string, eliminating nulls and duplicates.
 *
 * @param {...(string|null|undefined)} parts
 * @returns {string}
 */
function combineAddressParts(...parts) {
  const seen = new Set();
  const cleaned = [];

  for (const p of parts) {
    if (!p || typeof p !== 'string') continue;
    const trimmed = p.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      cleaned.push(trimmed);
    }
  }

  return cleaned.join(', ');
}

/**
 * Resolves the true physical address of an account or customer.
 * Discards shop address contamination and falls back to village extracted from party name.
 *
 * @param {object} params
 * @param {string} [params.accountAddress]
 * @param {string} [params.voucherAddress]
 * @param {string} [params.partyName]
 * @param {string} [params.companyAddress]
 * @returns {string}
 */
function resolveCleanAddress({ accountAddress, voucherAddress, partyName, companyAddress } = {}) {
  if (accountAddress && !isShopAddress(accountAddress, companyAddress)) {
    return accountAddress.trim();
  }
  if (voucherAddress && !isShopAddress(voucherAddress, companyAddress)) {
    return voucherAddress.trim();
  }
  const extracted = extractVillageFromName(partyName);
  if (extracted) {
    return extracted;
  }
  return '';
}

module.exports = {
  isShopAddress,
  isValidVillageCandidate,
  extractVillageFromName,
  combineAddressParts,
  resolveCleanAddress
};

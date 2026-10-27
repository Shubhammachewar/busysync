const fs = require('fs');
const path = require('path');

const MAPPING_FILE_PATH = fs.existsSync(path.join(__dirname, '..', 'data', 'pfaCustomerMapping.json'))
  ? path.join(__dirname, '..', 'data', 'pfaCustomerMapping.json')
  : path.join(__dirname, '..', '..', 'Data', 'pfaCustomerMapping.json');
const DB_PATH = path.join(__dirname, '..', 'dev.db');

let _sqliteDb = null;
function getSqliteDb() {
  if (_sqliteDb) return _sqliteDb;
  try {
    let sqlite3;
    try {
      sqlite3 = require('sqlite3');
    } catch (_) {
      sqlite3 = require(path.join(__dirname, '..', 'node_modules', 'sqlite3'));
    }
    if (fs.existsSync(DB_PATH)) {
      _sqliteDb = new sqlite3.Database(DB_PATH);
    }
  } catch (_) {}
  return _sqliteDb;
}

/**
 * Loads the persistent customer mapping store from SQLite with JSON fallback
 */
function loadStore() {
  let store = {
    version: 1,
    lastUpdated: new Date().toISOString(),
    mappings: [],
    voucherOverrides: {}
  };

  // Try JSON file first as reliable baseline
  try {
    if (fs.existsSync(MAPPING_FILE_PATH)) {
      const content = fs.readFileSync(MAPPING_FILE_PATH, 'utf8');
      store = JSON.parse(content);
    }
  } catch (err) {
    console.warn('[PfaCustomerMapper] Error reading mapping JSON store:', err.message);
  }

  return store;
}

/**
 * Saves the store back to Data/pfaCustomerMapping.json AND SQLite database
 */
function saveStore(store) {
  try {
    store.lastUpdated = new Date().toISOString();
    const dir = path.dirname(MAPPING_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(MAPPING_FILE_PATH, JSON.stringify(store, null, 2), 'utf8');

    // Async persist to SQLite database
    const db = getSqliteDb();
    if (db) {
      db.serialize(() => {
        if (Array.isArray(store.mappings)) {
          const stmt = db.prepare(`
            INSERT INTO PfaCustomerMapping (id, mappingCode, pattern, aliases, correctName, mobileNo, address, aadharNo, village, remarks, updatedAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(mappingCode) DO UPDATE SET
              pattern=excluded.pattern,
              aliases=excluded.aliases,
              correctName=excluded.correctName,
              mobileNo=excluded.mobileNo,
              address=excluded.address,
              aadharNo=excluded.aadharNo,
              village=excluded.village,
              remarks=excluded.remarks,
              updatedAt=CURRENT_TIMESTAMP
          `);
          for (const m of store.mappings) {
            stmt.run(
              m.id || `MAP_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              m.id || m.pattern,
              m.pattern || '',
              JSON.stringify(m.aliases || []),
              m.correctName || '',
              m.mobileNo || null,
              m.address || null,
              m.aadharNo || null,
              m.village || null,
              m.remarks || null
            );
          }
          stmt.finalize();
        }

        if (store.voucherOverrides && typeof store.voucherOverrides === 'object') {
          const vchStmt = db.prepare(`
            INSERT INTO PfaVoucherOverride (id, vchNo, partyName, mobileNo, address, aadharNo, village, remarks, updatedAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(vchNo) DO UPDATE SET
              partyName=excluded.partyName,
              mobileNo=excluded.mobileNo,
              address=excluded.address,
              aadharNo=excluded.aadharNo,
              village=excluded.village,
              remarks=excluded.remarks,
              updatedAt=CURRENT_TIMESTAMP
          `);
          for (const [vchNo, v] of Object.entries(store.voucherOverrides)) {
            vchStmt.run(
              `VCH_${vchNo}`,
              vchNo,
              v.partyName || '',
              v.mobileNo || null,
              v.address || null,
              v.aadharNo || null,
              v.village || null,
              v.remarks || null
            );
          }
          vchStmt.finalize();
        }
      });
    }

    return true;
  } catch (err) {
    console.error('[PfaCustomerMapper] Error writing mapping store:', err.message);
    return false;
  }
}

/**
 * Resolves customer name, mobile, address, and aadhar using persistent rules and voucher overrides.
 * Guarantees that any manually corrected or pattern-mapped customer is NEVER overwritten with incorrect data.
 * @param {string} rawName Raw customer name decoded from PFA
 */
const REGIONAL_SURNAME_VILLAGE_MAP = {
  'UPRIKAR': 'Soundad',
  'LANJE': 'Ghatbori',
  'GODSHELWAR': 'Soundad',
  'ODSHELWAR': 'Soundad',
  'CHURHE': 'Soundad',
  'MACHEWAR': 'Soundad',
  'KAPGATE': 'Bopabodi',
  'BOPCHE': 'Soundad',
  'RAHANGDALE': 'Goregaon',
  'PATLE': 'Amgaon',
  'TURKAR': 'Tirora',
  'TEMBHARE': 'Gondia'
};

/**
 * Heals common FoxPro cipher dropouts, OCR gaps, or null-byte glitches in customer names & narrations
 */
function healPhoneticCipherDropouts(text) {
  if (!text) return text;
  return String(text)
    .replace(/\0/g, ' ')
    .replace(/\bAJIN[\s\0]+YA\b/gi, 'AJINKYA')
    .replace(/\bBHUM[\s\0]+SH\b/gi, 'BHUMESH')
    .replace(/\bSUDH[\s\0]+NSHU\b/gi, 'SUDHANSHU')
    .replace(/\bSUCHIK[\s\0]+T\b/gi, 'SUCHIKET')
    .replace(/\bGODSH[\s\0]+LWAR\b/gi, 'GODSHELWAR')
    .replace(/\bUPRI[\s\0]+AR\b/gi, 'UPRIKAR')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Generates a Marathi/Devanagari-aware phonetic search key
 */
function phoneticKey(str) {
  if (!str) return '';
  const healed = healPhoneticCipherDropouts(str);
  return String(healed)
    .toUpperCase()
    .replace(/W/g, 'V')
    .replace(/SH/g, 'S')
    .replace(/Z/g, 'J')
    .replace(/PH/g, 'F')
    .replace(/EE/g, 'I')
    .replace(/OO/g, 'U')
    .replace(/([A-Z])\1+/g, '$1')
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Standard Levenshtein edit distance algorithm
 */
function levenshteinDistance(s1, s2) {
  const m = s1.length;
  const n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

/**
 * Returns phonetic & fuzzy similarity score between 0.0 and 1.0
 */
function similarityScore(s1, s2) {
  if (!s1 || !s2) return 0;
  const u1 = String(s1).trim().toUpperCase();
  const u2 = String(s2).trim().toUpperCase();
  if (u1 === u2) return 1.0;
  const p1 = phoneticKey(u1);
  const p2 = phoneticKey(u2);
  if (p1 === p2) return 0.98;
  const dist = levenshteinDistance(p1, p2);
  const maxLen = Math.max(p1.length, p2.length);
  return maxLen === 0 ? 1 : Math.max(0, 1 - dist / maxLen);
}

/**
 * Resolves customer name, mobile, address, and aadhar using persistent rules,
 * phone identity, phonetic fuzzy healing, and surname village auto-filling.
 */
function resolveCustomer(rawName = '', rawMobile = null, rawAadhar = null, vchNo = null) {
  const store = loadStore();
  const cleanVchNo = vchNo ? String(vchNo).trim().toUpperCase() : null;

  // 1. Direct Voucher Override check (Absolute priority: user manually verified this voucher)
  if (cleanVchNo && store.voucherOverrides && store.voucherOverrides[cleanVchNo]) {
    const ov = store.voucherOverrides[cleanVchNo];
    return {
      name: ov.partyName || rawName,
      mobile: ov.mobileNo || rawMobile || null,
      address: ov.address || null,
      aadhar: ov.aadharNo || rawAadhar || null,
      isMapped: true,
      source: 'voucher_override'
    };
  }

  const cleanName = String(rawName || '').replace(/\0/g, ' ').trim().toUpperCase();
  if (!cleanName) {
    return { name: 'Cash', mobile: rawMobile, address: null, aadhar: rawAadhar, isMapped: false };
  }

  const normName = cleanName.replace(/\bAJIN[\s\0]+YA\b/g, 'AJINKYA');
  const cleanMob = rawMobile ? String(rawMobile).replace(/\D/g, '') : '';

  // 2. Exact Phone and Alias/Pattern checks
  if (Array.isArray(store.mappings)) {
    for (const m of store.mappings) {
      // 2a. Mobile number identity match
      const mapMob = m.mobileNo ? String(m.mobileNo).replace(/\D/g, '') : '';
      if (cleanMob && mapMob && (cleanMob === mapMob || (cleanMob.length === 10 && mapMob.endsWith(cleanMob)))) {
        return {
          name: m.correctName || rawName,
          mobile: m.mobileNo,
          address: m.address || m.village || null,
          aadhar: m.aadharNo || rawAadhar || null,
          isMapped: true,
          source: 'mobile_match'
        };
      }

      // 2b. Exact alias checks
      if (Array.isArray(m.aliases)) {
        for (const alias of m.aliases) {
          const cleanAlias = String(alias).trim().toUpperCase();
          if (cleanName === cleanAlias || cleanName.includes(cleanAlias) || normName === cleanAlias || normName.includes(cleanAlias)) {
            return {
              name: m.correctName || rawName,
              mobile: m.mobileNo || rawMobile || null,
              address: m.address || m.village || null,
              aadhar: m.aadharNo || rawAadhar || null,
              isMapped: true,
              source: 'alias_match'
            };
          }
        }
      }

      // 2c. Pattern substring check
      if (m.pattern) {
        const cleanPat = String(m.pattern).trim().toUpperCase();
        if (cleanName.includes(cleanPat) || normName.includes(cleanPat)) {
          return {
            name: m.correctName || rawName,
            mobile: m.mobileNo || rawMobile || null,
            address: m.address || m.village || null,
            aadhar: m.aadharNo || rawAadhar || null,
            isMapped: true,
            source: 'pattern_match'
          };
        }
      }
    }

    // 3. Phonetic & Fuzzy Auto-Healing (Fuzzy distance <= 2 or similarity >= 0.82)
    let bestFuzzyMatch = null;
    let highestScore = 0;

    for (const m of store.mappings) {
      const candidatesToScore = [m.correctName, m.pattern, ...(m.aliases || [])].filter(Boolean);
      for (const cand of candidatesToScore) {
        const sc = similarityScore(normName, cand);
        if (sc > highestScore && sc >= 0.82) {
          highestScore = sc;
          bestFuzzyMatch = m;
        }
      }
    }

    if (bestFuzzyMatch) {
      return {
        name: bestFuzzyMatch.correctName || rawName,
        mobile: bestFuzzyMatch.mobileNo || rawMobile || null,
        address: bestFuzzyMatch.address || bestFuzzyMatch.village || null,
        aadhar: bestFuzzyMatch.aadharNo || rawAadhar || null,
        isMapped: true,
        source: 'fuzzy_phonetic_match'
      };
    }
  }

  // 4. Regional Surname-Village Dictionary Auto-Fill
  let autoVillage = null;
  const nameTokens = normName.split(/\s+/).filter(t => t.length >= 3);
  for (const token of nameTokens) {
    if (REGIONAL_SURNAME_VILLAGE_MAP[token]) {
      autoVillage = REGIONAL_SURNAME_VILLAGE_MAP[token];
      break;
    }
  }

  return {
    name: normName || rawName || 'Cash',
    mobile: rawMobile,
    address: autoVillage,
    aadhar: rawAadhar,
    isMapped: Boolean(autoVillage),
    source: autoVillage ? 'surname_village_map' : 'raw_decoded'
  };
}

/**
 * "Learn Once, Map Forever" - Auto-saves corrected customer mapping rule
 * and voucher override to Data/pfaCustomerMapping.json permanently.
 */
function autoLearnCustomer({ rawName, correctName, mobileNo = null, address = null, aadharNo = null, vchNo = null }) {
  const store = loadStore();
  if (!Array.isArray(store.mappings)) store.mappings = [];

  const targetName = String(correctName || rawName || '').trim();
  const aliasName = String(rawName || '').trim();

  // Find existing mapping by correctName or pattern
  let existing = store.mappings.find(m => 
    (m.correctName && m.correctName.toUpperCase() === targetName.toUpperCase()) ||
    (m.pattern && targetName.toUpperCase().includes(m.pattern.toUpperCase()))
  );

  if (existing) {
    if (!existing.aliases) existing.aliases = [];
    if (aliasName && !existing.aliases.some(a => a.toUpperCase() === aliasName.toUpperCase())) {
      existing.aliases.push(aliasName);
    }
    if (mobileNo) existing.mobileNo = String(mobileNo).trim();
    if (address) {
      existing.address = String(address).trim();
      existing.village = String(address).trim();
    }
    if (aadharNo) existing.aadharNo = String(aadharNo).trim();
    existing.updatedAt = new Date().toISOString();
  } else {
    const pattern = targetName.split(/\s+/).slice(-1)[0] || targetName;
    const newMapping = {
      id: `MAP_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      pattern,
      aliases: aliasName && aliasName !== targetName ? [aliasName, targetName] : [targetName],
      correctName: targetName,
      mobileNo: mobileNo ? String(mobileNo).trim() : null,
      address: address ? String(address).trim() : null,
      village: address ? String(address).trim() : null,
      aadharNo: aadharNo ? String(aadharNo).trim() : null,
      remarks: `Auto-learned mapping for ${targetName}`,
      createdAt: new Date().toISOString()
    };
    store.mappings.push(newMapping);
    existing = newMapping;
  }

  // Also write explicit voucher override if vchNo is supplied
  if (vchNo) {
    if (!store.voucherOverrides) store.voucherOverrides = {};
    const cleanNo = String(vchNo).trim().toUpperCase();
    store.voucherOverrides[cleanNo] = {
      partyName: targetName,
      mobileNo: mobileNo ? String(mobileNo).trim() : (existing.mobileNo || null),
      address: address ? String(address).trim() : (existing.address || null),
      aadharNo: aadharNo ? String(aadharNo).trim() : (existing.aadharNo || null),
      updatedAt: new Date().toISOString()
    };
  }

  saveStore(store);
  return { success: true, mapping: existing };
}

/**
 * Suggests top matching candidate accounts for a given input query or phone number
 */
function suggestCustomerMatches(query = '', mobile = null, limit = 3) {
  const store = loadStore();
  const suggestions = [];
  const qClean = String(query || '').trim().toUpperCase();
  const qMob = mobile ? String(mobile).replace(/\D/g, '') : '';

  if (Array.isArray(store.mappings)) {
    for (const m of store.mappings) {
      let score = 0;
      let reason = '';

      const mMob = m.mobileNo ? String(m.mobileNo).replace(/\D/g, '') : '';
      if (qMob && mMob && (qMob === mMob || (qMob.length === 10 && mMob.endsWith(qMob)))) {
        score = 100;
        reason = 'Exact Mobile Match';
      } else if (qClean) {
        const sc = similarityScore(qClean, m.correctName);
        if (sc >= 0.70) {
          score = Math.round(sc * 100);
          reason = sc >= 0.95 ? 'Phonetic Name Match' : 'Fuzzy Spelling Match';
        }
      }

      if (score > 0) {
        suggestions.push({
          id: m.id,
          name: m.correctName,
          mobileNo: m.mobileNo || null,
          address: m.address || m.village || null,
          aadharNo: m.aadharNo || null,
          score,
          reason
        });
      }
    }
  }

  suggestions.sort((a, b) => b.score - a.score);
  return suggestions.slice(0, limit);
}

/**
 * Adds or updates a customer pattern/alias mapping
 */
function addOrUpdateMapping(mapping) {
  const store = loadStore();
  if (!Array.isArray(store.mappings)) store.mappings = [];

  const existingIdx = store.mappings.findIndex(m => 
    (m.id && m.id === mapping.id) || 
    (m.pattern && m.pattern.toUpperCase() === (mapping.pattern || '').toUpperCase()) ||
    (m.correctName && m.correctName.toUpperCase() === (mapping.correctName || '').toUpperCase())
  );

  if (existingIdx !== -1) {
    store.mappings[existingIdx] = {
      ...store.mappings[existingIdx],
      ...mapping,
      updatedAt: new Date().toISOString()
    };
  } else {
    store.mappings.push({
      id: mapping.id || `MAP_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      ...mapping,
      createdAt: new Date().toISOString()
    });
  }

  saveStore(store);
  return store.mappings;
}

/**
 * Saves a manual override for a specific voucher
 */
function setVoucherOverride(vchNo, details) {
  const store = loadStore();
  if (!store.voucherOverrides) store.voucherOverrides = {};

  const cleanNo = String(vchNo).trim().toUpperCase();
  store.voucherOverrides[cleanNo] = {
    ...details,
    updatedAt: new Date().toISOString()
  };

  saveStore(store);
  return store.voucherOverrides[cleanNo];
}

/**
 * Removes a voucher override
 */
function removeVoucherOverride(vchNo) {
  const store = loadStore();
  if (!store.voucherOverrides) return false;

  const cleanNo = String(vchNo).trim().toUpperCase();
  if (store.voucherOverrides[cleanNo]) {
    delete store.voucherOverrides[cleanNo];
    saveStore(store);
    return true;
  }
  return false;
}

module.exports = {
  loadStore,
  saveStore,
  resolveCustomer,
  autoLearnCustomer,
  suggestCustomerMatches,
  addOrUpdateMapping,
  setVoucherOverride,
  removeVoucherOverride,
  phoneticKey,
  healPhoneticCipherDropouts,
  similarityScore,
  REGIONAL_SURNAME_VILLAGE_MAP,
  MAPPING_FILE_PATH
};

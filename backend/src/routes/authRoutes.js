const express = require('express');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const router = express.Router();
const whatsappService = require('../services/whatsappService');
const fs = require('fs');
const path = require('path');
const {
  signToken,
  verifyToken,
  hashPasswordSecure,
  verifyPassword,
  SUPPLIER_EXPIRES_IN_SECONDS
} = require('../utils/tokenManager');
const { getSupportPhone, getDefaultAdminPassword } = require('../config/appConfig');
const { setCustomCompanyName, syncCompanyJsonName } = require('../utils/companyNameResolver');

const SUPPLIER_SETTINGS_FILE = path.join(__dirname, '../../data/supplierPortalSettings.json');
const USER_PROFILE_PREFS_FILE = path.join(__dirname, '../../data/user_profile_prefs.json');

function readAppVersion() {
  try {
    const fePkg = path.join(__dirname, '../../../frontend/package.json');
    if (fs.existsSync(fePkg)) return JSON.parse(fs.readFileSync(fePkg, 'utf8')).version || '1.3.1';
    const bePkg = path.join(__dirname, '../../package.json');
    if (fs.existsSync(bePkg)) return JSON.parse(fs.readFileSync(bePkg, 'utf8')).version || '1.0.0';
  } catch (_) {}
  return '1.3.1';
}

function readUserProfilePrefs() {
  try {
    if (fs.existsSync(USER_PROFILE_PREFS_FILE)) {
      return JSON.parse(fs.readFileSync(USER_PROFILE_PREFS_FILE, 'utf8')) || {};
    }
  } catch (_) {}
  return {};
}

function writeUserProfilePref(userId, patch) {
  if (!userId) return {};
  try {
    const all = readUserProfilePrefs();
    all[userId] = { ...(all[userId] || {}), ...patch };
    fs.writeFileSync(USER_PROFILE_PREFS_FILE, JSON.stringify(all, null, 2), 'utf8');
    return all[userId];
  } catch (_) {
    return {};
  }
}

// Ensure data folder and settings file exist
const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

if (!fs.existsSync(SUPPLIER_SETTINGS_FILE)) {
  fs.writeFileSync(SUPPLIER_SETTINGS_FILE, JSON.stringify({
    enablePortal: true,
    loginMethod: 'whatsapp_otp',
    otpLength: '6',
    welcomeMessage: 'Welcome to our Supplier Portal! Please enter the OTP to access your dashboard.'
  }, null, 2));
}

// In-memory OTP store for supplier login (phone -> { otp, expiresAt })
const supplierOtps = new Map();

// Database retry helper for resilience under lock contention (e.g. SQLite BDS sync writes)
async function withDbRetry(fn, retries = 3, delayMs = 150) {
  let lastErr = null;
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const isBusy = (err.message && (err.message.includes('locked') || err.message.includes('busy') || err.message.includes('SQLITE_BUSY'))) || err.code === 'P2034';
      if (isBusy && i < retries - 1) {
        await new Promise(r => setTimeout(r, delayMs * (i + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

// Ensure at least one default admin account exists and tables are self-healed
async function ensureDefaultUser() {
  try {
    // 1. Ensure essential auth and company tables exist (self-healing for fresh/dist installations)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "User" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "username" TEXT NOT NULL UNIQUE,
        "password" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "role" TEXT NOT NULL DEFAULT 'ADMIN',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Company" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyCode" TEXT NOT NULL UNIQUE,
        "name" TEXT NOT NULL,
        "address" TEXT,
        "gstin" TEXT,
        "industryType" TEXT DEFAULT 'GENERAL',
        "industryLicenses" TEXT DEFAULT '{}',
        "itemMfgSourceMapping" TEXT,
        "itemCategorySourceMapping" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "FinancialYear" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyId" TEXT NOT NULL,
        "startDate" DATETIME NOT NULL,
        "endDate" DATETIME NOT NULL,
        "folderName" TEXT NOT NULL,
        "path" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `);

    const existingAdmin = await prisma.user.findUnique({ where: { username: 'admin' } });
    if (!existingAdmin) {
      const initialPassword = getDefaultAdminPassword() || 'admin123';
      const defaultPasswordHash = hashPasswordSecure(initialPassword);
      await prisma.user.create({
        data: {
          username: 'admin',
          password: defaultPasswordHash,
          name: 'System Administrator',
          role: 'ADMIN'
        }
      });
      console.log('AUTH: Created initial admin account (username: admin). Please change the default password after signing in.');
    }
  } catch (err) {
    console.error('AUTH: Error ensuring default user/tables:', err.message);
  }
}

// Initialize on module load
ensureDefaultUser();

function enrichCompanySoftware(comp) {
  if (!comp) return comp;
  const rawSoftware = String(comp.software || '').toUpperCase().trim();
  const upperCode = String(comp.companyCode || '').toUpperCase().trim();
  const checkStr = `${comp.name || ''} ${comp.companyCode || ''}`.toUpperCase();

  const VALID_INDUSTRIES = ['AGRI'];
  const industryType = 'AGRI';

  let software = 'BUSY';
  let softwareLabel = 'BUSY ERP';
  let softwareLetter = 'B';
  if (rawSoftware === 'TALLY' || rawSoftware === 'TALLYPRIME' || upperCode.startsWith('TALLY_') || upperCode.startsWith('TALLY')) {
    software = 'TALLY';
    softwareLabel = 'TALLY PRIME';
    softwareLetter = 'T';
  } else if (rawSoftware === 'ADV' || rawSoftware === 'ADVPACK' || rawSoftware === 'PFA' || rawSoftware === 'PFA91' || upperCode.startsWith('PFA_') || upperCode.startsWith('ADV_')) {
    software = 'ADV';
    softwareLabel = 'ADV / PFA 9.1';
    softwareLetter = 'A';
  }
  return {
    ...comp,
    industryType,
    software,
    softwareLabel,
    softwareLetter
  };
}

/**
 * POST /api/auth/login
 * Body: { username, password, companyId }
 */
router.post('/login', async (req, res) => {
  try {
    await ensureDefaultUser().catch(e => console.warn('[AUTH] ensureDefaultUser notice:', e.message));

    const body = (req && req.body) ? req.body : {};
    const rawUsername = body.username !== undefined ? body.username : '';
    const rawPassword = body.password !== undefined ? body.password : '';
    const companyId = body.companyId ? String(body.companyId).trim() : null;

    const username = (typeof rawUsername === 'string' ? rawUsername : String(rawUsername)).trim().toLowerCase();
    const password = typeof rawPassword === 'string' ? rawPassword : String(rawPassword);

    if (!username || !password) {
      return res.status(400).json({ success: false, error: 'Username and password are required.' });
    }

    const user = await withDbRetry(() => prisma.user.findUnique({
      where: { username }
    }));

    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid username or password.' });
    }

    const verification = verifyPassword(password, user.password);
    if (!verification.valid) {
      return res.status(401).json({ success: false, error: 'Invalid username or password.' });
    }

    // Transparently upgrade legacy hash to scrypt
    if (verification.needsRehash) {
      try {
        await prisma.user.update({
          where: { id: user.id },
          data: { password: hashPasswordSecure(password) }
        });
        console.log(`[AUTH] Successfully migrated password hash to scrypt for user: ${user.username}`);
      } catch (upgradeErr) {
        console.warn('[AUTH] Could not upgrade password hash:', upgradeErr.message);
      }
    }

    // Fetch all companies from DB with retry
    const companies = await withDbRetry(() => prisma.company.findMany({
      include: {
        financialYears: {
          orderBy: { startDate: 'desc' },
          take: 1
        }
      },
      orderBy: { name: 'asc' }
    })).catch(compErr => {
      console.warn('[AUTH] Warning fetching companies in login:', compErr.message);
      return [];
    });

    const isDemoUser = user.role === 'DEMO' || user.username === 'demo';
    if (isDemoUser) {
      return res.status(403).json({ success: false, error: 'Demo mode has been disabled. Please sign in with a licensed account.' });
    }
    let filteredCompanies = Array.isArray(companies) ? companies : [];
    let selectedCompany = null;

    filteredCompanies = filteredCompanies.filter(c => c && c.companyCode !== 'DEMO_CORP');
    if (companyId) {
      selectedCompany = filteredCompanies.find(c => c && (c.id === companyId || c.companyCode === companyId));
    }
    if (!selectedCompany) {
      const syncSettings = await prisma.syncSettings.findFirst().catch(() => null);
      if (syncSettings?.targetCompanyCode) {
        selectedCompany = filteredCompanies.find(c => c && c.companyCode === syncSettings.targetCompanyCode);
      }
    }
    if (!selectedCompany && filteredCompanies.length > 0) {
      selectedCompany = filteredCompanies[0];
    }

    // Issue signed stateless JWT
    const tokenPayload = {
      userId: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      selectedCompanyId: selectedCompany ? selectedCompany.id : null,
      isDemo: isDemoUser
    };
    const token = signToken(tokenPayload);
    const prefs = writeUserProfilePref(user.id, { lastLoginAt: new Date().toISOString() });

    return res.json({
      success: true,
      token,
      appVersion: readAppVersion(),
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        isDemo: isDemoUser,
        mobile: prefs.mobile || '',
        preferredLang: prefs.preferredLang || 'EN',
        lastLoginAt: prefs.lastLoginAt || null,
        appVersion: readAppVersion()
      },
      company: selectedCompany ? enrichCompanySoftware(selectedCompany) : null,
      companies: filteredCompanies.map(enrichCompanySoftware)
    });
  } catch (err) {
    console.error('Login error:', err);
    const isBusy = err.message && (err.message.includes('locked') || err.message.includes('busy') || err.message.includes('SQLITE_BUSY'));
    if (isBusy) {
      return res.status(503).json({
        success: false,
        error: 'Database is currently busy with sync. Please retry logging in momentarily.'
      });
    }
    return res.status(500).json({
      success: false,
      error: `Login failed: ${err.message || 'Internal server error during login.'}`
    });
  }
});

/**
 * POST /api/auth/register
 * Body: { username, password, name, role }
 */
router.post('/register', async (req, res) => {
  try {
    const { username, password, name, role } = req.body;
    if (!username || !password || !name) {
      return res.status(400).json({ success: false, error: 'Username, password, and name are required.' });
    }

    const normalizedUsername = username.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { username: normalizedUsername } });
    if (existing) {
      return res.status(400).json({ success: false, error: 'Username already exists.' });
    }

    const newUser = await prisma.user.create({
      data: {
        username: normalizedUsername,
        password: hashPasswordSecure(password),
        name: name.trim(),
        role: role || 'USER'
      }
    });

    return res.json({
      success: true,
      user: {
        id: newUser.id,
        username: newUser.username,
        name: newUser.name,
        role: newUser.role
      }
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create user.' });
  }
});

/**
 * GET /api/auth/me
 * Header: Authorization: Bearer <token>
 */
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    // Fetch all companies with retry & graceful fallback
    const companies = await withDbRetry(() => prisma.company.findMany({
      include: {
        financialYears: {
          orderBy: { startDate: 'desc' }
        }
      },
      orderBy: { name: 'asc' }
    })).catch(err => {
      console.warn('[AUTH] Notice fetching companies in /me:', err.message);
      return [];
    });

    if (token) {
      const decoded = verifyToken(token);
      if (decoded && decoded.userId) {
        const reqCompId = req.headers['x-company-id'] || req.query.companyId || decoded.selectedCompanyId;
        let selectedCompany = companies.find(c => c.id === reqCompId || c.companyCode === reqCompId);
        if (!selectedCompany && decoded.selectedCompanyId) {
          selectedCompany = companies.find(c => c.id === decoded.selectedCompanyId || c.companyCode === decoded.selectedCompanyId);
        }
        if (!selectedCompany) {
          const syncSettings = await prisma.syncSettings.findFirst().catch(() => null);
          if (syncSettings?.targetCompanyCode) {
            selectedCompany = companies.find(c => c.companyCode === syncSettings.targetCompanyCode);
          }
        }
        if (!selectedCompany && companies.length > 0) {
          selectedCompany = companies[0];
        }

        // Fetch raw industry info from SQLite
        let indMap = {};
        try {
          const indRows = await prisma.$queryRawUnsafe('SELECT id, companyCode, name, industryType, industryLicenses FROM Company');
          for (const row of indRows) {
            if (row.id) indMap[row.id] = row;
            if (row.companyCode) indMap[row.companyCode] = row;
          }
        } catch (e) {
          console.warn('Could not query raw Company industryType:', e.message);
        }

        const attachIndustry = (comp) => {
          if (!comp) return comp;
          const raw = indMap[comp.id] || indMap[comp.companyCode] || {};
          return enrichCompanySoftware({
            ...comp,
            industryType: raw.industryType || comp.industryType,
            industryLicenses: raw.industryLicenses || '{}'
          });
        };

        const userRow = await prisma.user.findUnique({ where: { id: decoded.userId } }).catch(() => null);
        const prefs = readUserProfilePrefs()[decoded.userId] || {};
        const appVersion = readAppVersion();

        return res.json({
          authenticated: true,
          appVersion,
          user: {
            id: decoded.userId,
            username: userRow?.username || decoded.username,
            name: userRow?.name || decoded.name,
            role: userRow?.role || decoded.role,
            mobile: prefs.mobile || '',
            preferredLang: prefs.preferredLang || 'EN',
            lastLoginAt: prefs.lastLoginAt || null,
            appVersion
          },
          company: selectedCompany ? attachIndustry(selectedCompany) : null,
          companies: companies.map(attachIndustry)
        });
      }
    }

    // If no valid token provided
    let indMap = {};
    try {
      const indRows = await prisma.$queryRawUnsafe('SELECT id, companyCode, name, industryType, industryLicenses FROM Company');
      for (const row of indRows) {
        if (row.id) indMap[row.id] = row;
        if (row.companyCode) indMap[row.companyCode] = row;
      }
    } catch (e) {}

    const attachIndustry = (comp) => {
      if (!comp) return comp;
      const raw = indMap[comp.id] || indMap[comp.companyCode] || {};
      return enrichCompanySoftware({
        ...comp,
        industryType: raw.industryType || comp.industryType,
        industryLicenses: raw.industryLicenses || '{}'
      });
    };

    return res.status(401).json({
      authenticated: false,
      user: null,
      company: companies[0] ? attachIndustry(companies[0]) : null,
      companies: companies.map(attachIndustry)
    });
  } catch (err) {
    console.error('Auth check error:', err);
    return res.status(500).json({ authenticated: false, error: 'Failed to check session.' });
  }
});

/**
 * GET /api/auth/companies
 * List all companies in the system with their Financial Years and Voucher counts
 */
let cachedCompaniesPayload = null;
let cachedCompaniesTime = 0;
const COMPANIES_CACHE_TTL = 15000; // 15 seconds fast in-memory cache to eliminate repetitive DB voucher count scans

function invalidateCompaniesCache() {
  cachedCompaniesTime = 0;
  cachedCompaniesPayload = null;
}

router.get('/companies', async (req, res) => {
  try {
    const now = Date.now();
    if (cachedCompaniesPayload && (now - cachedCompaniesTime < COMPANIES_CACHE_TTL)) {
      return res.json(cachedCompaniesPayload);
    }

    const companies = await withDbRetry(() => prisma.company.findMany({
      include: {
        financialYears: {
          include: {
            _count: {
              select: { vouchers: true }
            }
          },
          orderBy: { startDate: 'desc' }
        }
      },
      orderBy: { name: 'asc' }
    })).catch(err => {
      console.warn('[AUTH] Notice fetching companies list:', err.message);
      return [];
    });

    const syncSettings = await prisma.syncSettings.findFirst().catch(() => null);
    const activeTargetCode = syncSettings?.targetCompanyCode;

    // Fetch raw industry info from SQLite
    let indMap = {};
    try {
      const indRows = await prisma.$queryRawUnsafe('SELECT id, companyCode, name, industryType, industryLicenses FROM Company');
      for (const row of indRows) {
        if (row.id) indMap[row.id] = row;
        if (row.companyCode) indMap[row.companyCode] = row;
      }
    } catch (e) {
      console.warn('Could not query raw Company industryType:', e.message);
    }

    const formatted = (companies || []).map(c => {
      const totalVouchers = (c.financialYears || []).reduce((sum, fy) => sum + (fy._count?.vouchers || 0), 0);
      let resolvedName = c.name || c.companyCode || 'Company';

      const rawInd = indMap[c.id] || indMap[c.companyCode] || {};
      const enriched = enrichCompanySoftware({
        ...c,
        name: resolvedName,
        industryType: rawInd.industryType || c.industryType
      });

      return {
        id: c.id,
        companyCode: c.companyCode,
        name: resolvedName,
        industryType: enriched.industryType,
        industryLicenses: rawInd.industryLicenses || '{}',
        software: enriched.software,
        softwareLabel: enriched.softwareLabel,
        softwareLetter: enriched.softwareLetter,
        address: c.address,
        gstin: c.gstin,
        totalFinancialYears: (c.financialYears || []).length,
        totalVouchers,
        financialYears: (c.financialYears || []).map(fy => ({
          id: fy.id,
          folderName: fy.folderName,
          startDate: fy.startDate,
          endDate: fy.endDate,
          voucherCount: fy._count?.vouchers || 0
        }))
      };
    });

    // Prioritize active sync target company, followed by companies with highest voucher counts
    formatted.sort((a, b) => {
      if (activeTargetCode && a.companyCode === activeTargetCode) return -1;
      if (activeTargetCode && b.companyCode === activeTargetCode) return 1;
      return (b.totalVouchers || 0) - (a.totalVouchers || 0);
    });

    // Exclude synthetic DEMO_CORP sandbox from normal production company discovery
    const productionCompanies = formatted.filter(c => c && c.companyCode !== 'DEMO_CORP');

    const payload = { success: true, companies: productionCompanies };
    cachedCompaniesPayload = payload;
    cachedCompaniesTime = Date.now();
    return res.json(payload);
  } catch (err) {
    console.error('Fetch companies error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch companies list.' });
  }
});

/**
 * POST /api/auth/select-company
 * Body: { companyId }
 */
router.post('/select-company', async (req, res) => {
  try {
    const { companyId } = req.body;
    if (!companyId) {
      return res.status(400).json({ success: false, error: 'companyId is required.' });
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: {
        financialYears: {
          orderBy: { startDate: 'desc' }
        }
      }
    });

    if (!company) {
      return res.status(404).json({ success: false, error: 'Company not found.' });
    }

    // Auto-update BDS Watcher to the newly selected company immediately
    try {
      const bdsWatcherService = require('../services/bdsWatcherService');
      bdsWatcherService.switchCompany(company.companyCode).catch(e => {
        console.warn('[AuthRoute] BDS watcher company switch notice:', e.message);
      });
    } catch (wErr) {
      console.warn('[AuthRoute] BDS watcher require notice:', wErr.message);
    }

    // Persist active target company in SyncSettings
    await prisma.syncSettings.upsert({
      where: { id: 'default' },
      update: { targetCompanyCode: company.companyCode, companyName: company.name },
      create: { id: 'default', targetCompanyCode: company.companyCode, companyName: company.name }
    }).catch(() => {});

    // Clear backend caches immediately to avoid stale cross-company data leakage
    try {
      const { clearCompanyResolutionCache } = require('../utils/companyHelper');
      clearCompanyResolutionCache();
    } catch (_) {}
    invalidateCompaniesCache();
    try {
      const { clearOutstandingCache } = require('../utils/outstandingHelper');
      if (typeof clearOutstandingCache === 'function') clearOutstandingCache();
    } catch (_) {}

    // Issue updated token with new selectedCompanyId
    const authHeader = req.headers.authorization;
    let userPayload = { userId: 'admin', username: 'admin', role: 'ADMIN', name: 'Administrator' };
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const decoded = verifyToken(authHeader.slice(7).trim());
      if (decoded) userPayload = { ...decoded };
    }
    const newToken = signToken({
      ...userPayload,
      selectedCompanyId: company.id,
      companyId: company.id,
      companyCode: company.companyCode
    });

    // Fetch raw industry info for selected company
    let rawInd = {};
    try {
      const indRows = await prisma.$queryRawUnsafe('SELECT id, companyCode, name, industryType, industryLicenses FROM Company WHERE id = ? OR companyCode = ?', company.id, company.companyCode);
      if (indRows && indRows[0]) rawInd = indRows[0];
    } catch (e) {}

    const enriched = enrichCompanySoftware({
      ...company,
      industryType: rawInd.industryType || company.industryType
    });

    return res.json({
      success: true,
      token: newToken,
      company: {
        id: company.id,
        companyCode: company.companyCode,
        name: company.name,
        address: company.address,
        gstin: company.gstin,
        industryType: enriched.industryType,
        industryLicenses: rawInd.industryLicenses || '{}',
        software: enriched.software,
        softwareLabel: enriched.softwareLabel,
        softwareLetter: enriched.softwareLetter,
        financialYears: company.financialYears
      }
    });
  } catch (err) {
    console.error('Select company error:', err);
    return res.status(500).json({ success: false, error: 'Failed to select company.' });
  }
});

/**
 * POST /api/auth/update-company-name
 * Body: { companyId, name }
 */
router.post('/update-company-name', async (req, res) => {
  try {
    const { companyId, name } = req.body;
    if (!companyId || !name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'companyId is required.' });
    }

    const cleanName = name.trim();
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: { name: cleanName },
      include: { financialYears: true }
    });

    if (updated?.companyCode) {
      setCustomCompanyName(updated.companyCode, cleanName);
      syncCompanyJsonName(updated.companyCode, cleanName);
      await prisma.syncSettings.updateMany({
        where: { id: 'default', targetCompanyCode: updated.companyCode },
        data: { companyName: cleanName }
      }).catch(() => {});
    }
    invalidateCompaniesCache();

    return res.json({ success: true, company: updated });
  } catch (err) {
    console.error('Update company name error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update company name.' });
  }
});

/**
 * POST /api/auth/company/industry
 * Body: { companyId, industryType }
 */
router.post('/company/industry', async (req, res) => {
  try {
    const { companyId, industryType } = req.body;
    if (!companyId || !industryType) {
      return res.status(400).json({ success: false, error: 'companyId and industryType are required.' });
    }

    let company = await prisma.company.findFirst({
      where: { OR: [{ id: String(companyId) }, { companyCode: String(companyId) }] }
    });

    if (!company) {
      return res.status(404).json({ success: false, error: `Company "${companyId}" not found.` });
    }

    // Auto-update BDS Watcher to the newly selected company immediately
    try {
      const bdsWatcherService = require('../services/bdsWatcherService');
      bdsWatcherService.switchCompany(company.companyCode).catch(e => {
        console.warn('[AuthRoute] BDS watcher company switch notice:', e.message);
      });
    } catch (wErr) {
      console.warn('[AuthRoute] BDS watcher require notice:', wErr.message);
    }

    const normInd = String(industryType).toUpperCase().trim();
    const VALID_INDUSTRIES = ['AGRI'];
    if (!VALID_INDUSTRIES.includes(normInd)) {
      return res.status(400).json({ success: false, error: `Invalid industryType: ${normInd}` });
    }

    try {
      await prisma.company.update({
        where: { id: company.id },
        data: { industryType: normInd }
      }).catch(err => console.warn('[Company Industry] Prisma update notice:', err.message));

      await prisma.$executeRawUnsafe(
        'UPDATE Company SET industryType = ? WHERE id = ? OR companyCode = ?',
        normInd,
        company.id,
        company.companyCode
      );
    } catch (dbErr) {
      console.warn('[Company Industry] SQLite update notice:', dbErr.message);
    }

    // Invalidate company cache immediately so subsequent calls return fresh industryType
    invalidateCompaniesCache();

    const updated = await prisma.company.findUnique({
      where: { id: company.id },
      include: { financialYears: true }
    });

    const enriched = enrichCompanySoftware({
      ...updated,
      industryType: normInd
    });

    return res.json({
      success: true,
      message: `Industry updated to ${normInd}`,
      company: enriched,
      industryType: normInd
    });
  } catch (err) {
    console.error('Update company industry error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update company industry: ' + err.message });
  }
});

let cachedSupplierSettings = null;
let cachedSupplierSettingsTime = 0;

/**
 * GET /api/auth/supplier/settings
 */
router.get('/supplier/settings', (req, res) => {
  try {
    const now = Date.now();
    if (cachedSupplierSettings && (now - cachedSupplierSettingsTime < 60000)) {
      return res.json(cachedSupplierSettings);
    }
    const data = fs.readFileSync(SUPPLIER_SETTINGS_FILE, 'utf-8');
    cachedSupplierSettings = JSON.parse(data);
    cachedSupplierSettingsTime = now;
    return res.json(cachedSupplierSettings);
  } catch {
    return res.status(500).json({ error: 'Failed to read settings.' });
  }
});

/**
 * POST /api/auth/supplier/settings
 */
router.post('/supplier/settings', (req, res) => {
  try {
    const newSettings = req.body;
    cachedSupplierSettings = newSettings;
    cachedSupplierSettingsTime = Date.now();
    fs.writeFileSync(SUPPLIER_SETTINGS_FILE, JSON.stringify(newSettings, null, 2));
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Failed to save settings.' });
  }
});

/**
 * POST /api/auth/supplier/send-otp
 * Body: { phone }
 */
router.post('/supplier/send-otp', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ error: 'Phone number is required.' });
    }

    const cleanPhone = String(phone).replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      return res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
    }

    // Generate 6 digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Store OTP with 5 min expiration
    supplierOtps.set(cleanPhone, {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000
    });

    const message = `*Supplier Portal Login*\n\nYour One-Time Password (OTP) is: *${otp}*\n\nThis code will expire in 5 minutes. Do not share this code with anyone.`;
    await whatsappService.sendMessage(cleanPhone, message);

    return res.json({ success: true, message: 'OTP sent successfully via WhatsApp' });
  } catch (err) {
    console.error('Send OTP error:', err);
    return res.status(500).json({ error: 'Failed to send OTP via WhatsApp.' });
  }
});

/**
 * POST /api/auth/supplier/verify-otp
 * Body: { phone, otp }
 */
router.post('/supplier/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    if (!phone || !otp) {
      return res.status(400).json({ error: 'Phone and OTP are required.' });
    }

    const cleanPhone = String(phone).replace(/\D/g, '');
    const record = supplierOtps.get(cleanPhone);
    if (!record) {
      return res.status(400).json({ error: 'No OTP requested for this number or it has expired.' });
    }

    if (Date.now() > record.expiresAt) {
      supplierOtps.delete(cleanPhone);
      return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
    }

    if (record.otp !== String(otp).trim()) {
      return res.status(400).json({ error: 'Invalid OTP.' });
    }

    // Valid OTP - Remove OTP record
    supplierOtps.delete(cleanPhone);

    // Look up associated Account
    const tenDigits = cleanPhone.slice(-10);
    const account = await prisma.account.findFirst({
      where: { mobileNo: { contains: tenDigits } }
    });

    // Issue signed supplier JWT
    const token = signToken({
      role: 'SUPPLIER',
      phone: cleanPhone,
      accountCode: account?.masterCode || null,
      accountName: account?.name || 'Partner'
    }, SUPPLIER_EXPIRES_IN_SECONDS);

    return res.json({
      success: true,
      token,
      supplier: {
        phone: cleanPhone,
        accountName: account?.name || 'Partner',
        accountCode: account?.masterCode || null
      },
      message: 'OTP verified successfully'
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    return res.status(500).json({ error: 'Failed to verify OTP.' });
  }
});

router.use('/demo', (req, res) => {
  return res.status(410).json({ success: false, error: 'Demo mode has been permanently removed.' });
});

/**
 * POST /api/auth/supplier/login-pin
 * Body: { username, pin }
 */
router.post('/supplier/login-pin', async (req, res) => {
  try {
    const { username, pin } = req.body;
    if (!username || !pin) {
      return res.status(400).json({ error: 'Username and PIN are required.' });
    }

    let settings = {};
    try {
      settings = JSON.parse(fs.readFileSync(SUPPLIER_SETTINGS_FILE, 'utf-8'));
    } catch {}

    if (settings.globalPin && pin !== settings.globalPin) {
      return res.status(401).json({ error: 'Invalid PIN. Please try again.' });
    }

    const cleanUser = String(username).trim();
    const account = await prisma.account.findFirst({
      where: {
        OR: [
          { mobileNo: { contains: cleanUser } },
          { masterCode: { equals: cleanUser } },
          { name: { contains: cleanUser } }
        ]
      }
    });

    if (!account) {
      return res.status(404).json({ error: 'Account not found. Please verify your ID or registered Mobile Number.' });
    }

    const token = signToken({
      role: 'SUPPLIER',
      phone: account.mobileNo || cleanUser,
      accountCode: account.masterCode,
      accountName: account.name
    }, SUPPLIER_EXPIRES_IN_SECONDS);

    return res.json({
      success: true,
      token,
      supplier: {
        phone: account.mobileNo,
        accountName: account.name,
        accountCode: account.masterCode
      }
    });
  } catch (err) {
    console.error('Supplier PIN login error:', err);
    return res.status(500).json({ error: 'Failed to process login.' });
  }
});

/**
 * PUT /api/auth/profile
 * Update current user's display name, optional username, mobile number & language preference
 */
router.put('/profile', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const tokenStr = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const decoded = tokenStr ? verifyToken(tokenStr) : null;
    if (!decoded || !decoded.userId) {
      return res.status(401).json({ success: false, error: 'Please sign in with your account to update your profile.' });
    }

    const body = req.body || {};
    const cleanName = String(body.name || '').trim();
    const cleanUsername = String(body.username || decoded.username || '').trim().toLowerCase();
    const cleanMobile = String(body.mobile || '').replace(/\D/g, '').slice(-10);
    const preferredLang = ['EN', 'MR', 'HI'].includes(String(body.preferredLang || '').toUpperCase())
      ? String(body.preferredLang).toUpperCase()
      : 'EN';

    if (!cleanName) {
      return res.status(400).json({ success: false, error: 'Display name cannot be empty.' });
    }
    if (!cleanUsername || cleanUsername.length < 2) {
      return res.status(400).json({ success: false, error: 'Username must be at least 2 characters.' });
    }
    if (body.mobile && cleanMobile.length > 0 && cleanMobile.length !== 10) {
      return res.status(400).json({ success: false, error: 'Mobile number must be 10 digits.' });
    }

    const dbUser = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!dbUser) {
      return res.status(404).json({ success: false, error: 'User account not found.' });
    }

    if (cleanUsername !== dbUser.username) {
      const taken = await prisma.user.findUnique({ where: { username: cleanUsername } });
      if (taken && taken.id !== dbUser.id) {
        return res.status(400).json({ success: false, error: `Username "${cleanUsername}" is already in use.` });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: dbUser.id },
      data: { name: cleanName, username: cleanUsername }
    });

    const prefs = writeUserProfilePref(updatedUser.id, {
      mobile: cleanMobile,
      preferredLang
    });

    const newToken = signToken({
      userId: updatedUser.id,
      username: updatedUser.username,
      name: updatedUser.name,
      role: updatedUser.role,
      selectedCompanyId: decoded.selectedCompanyId || null,
      isDemo: false
    });
    const appVersion = readAppVersion();

    return res.json({
      success: true,
      token: newToken,
      appVersion,
      user: {
        id: updatedUser.id,
        username: updatedUser.username,
        name: updatedUser.name,
        role: updatedUser.role,
        mobile: prefs.mobile || '',
        preferredLang: prefs.preferredLang || 'EN',
        lastLoginAt: prefs.lastLoginAt || null,
        appVersion
      },
      message: 'Profile updated successfully!'
    });
  } catch (err) {
    console.error('[Auth Profile PUT Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to update user profile.' });
  }
});

/**
 * PUT /api/auth/change-password
 * Verify current password and set a new password
 */
router.put('/change-password', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const tokenStr = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const decoded = tokenStr ? verifyToken(tokenStr) : null;
    if (!decoded || !decoded.userId) {
      return res.status(401).json({ success: false, error: 'Please sign in with your account to change password.' });
    }

    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: 'Current password and new password are required.' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ success: false, error: 'New password must be at least 6 characters.' });
    }

    const dbUser = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!dbUser) {
      return res.status(404).json({ success: false, error: 'User account not found.' });
    }

    const verification = verifyPassword(String(currentPassword), dbUser.password);
    if (!verification.valid) {
      return res.status(401).json({ success: false, error: 'Current password is incorrect.' });
    }

    if (String(currentPassword) === String(newPassword)) {
      return res.status(400).json({ success: false, error: 'New password must be different from current password.' });
    }

    await prisma.user.update({
      where: { id: dbUser.id },
      data: { password: hashPasswordSecure(String(newPassword)) }
    });

    return res.json({ success: true, message: 'Password updated successfully!' });
  } catch (err) {
    console.error('[Auth Change Password Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to update password.' });
  }
});

router.invalidateCompaniesCache = invalidateCompaniesCache;

module.exports = router;

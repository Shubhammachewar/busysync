const express = require('express');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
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

const SUPPLIER_SETTINGS_FILE = path.join(__dirname, '../../data/supplierPortalSettings.json');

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

// In-memory OTP store for demo presentation verification (phone -> { name, phone, otp, expiresAt })
const demoOtps = new Map();
const DEMO_LEADS_FILE = path.join(__dirname, '../../data/demo_leads.json');

function saveDemoLead(lead) {
  try {
    let leads = [];
    if (fs.existsSync(DEMO_LEADS_FILE)) {
      leads = JSON.parse(fs.readFileSync(DEMO_LEADS_FILE, 'utf-8'));
    }
    const cleanTen = String(lead.phone || '').slice(-10);
    const existingIdx = leads.findIndex(l => String(l.phone || '').slice(-10) === cleanTen);
    if (existingIdx >= 0) {
      leads[existingIdx] = { ...leads[existingIdx], ...lead, updatedAt: new Date().toISOString() };
    } else {
      leads.unshift({ ...lead, createdAt: new Date().toISOString() });
    }
    fs.writeFileSync(DEMO_LEADS_FILE, JSON.stringify(leads, null, 2));
  } catch (err) {
    console.warn('[DemoLead] Could not save demo lead:', err.message);
  }
}

// Ensure at least one default admin account exists
async function ensureDefaultUser() {
  try {
    const userCount = await prisma.user.count();
    if (userCount === 0) {
      const defaultPasswordHash = hashPasswordSecure('admin123');
      await prisma.user.create({
        data: {
          username: 'admin',
          password: defaultPasswordHash,
          name: 'System Administrator',
          role: 'ADMIN'
        }
      });
      console.log('AUTH: Created default admin account (username: admin, pass: admin123)');
    }
  } catch (err) {
    console.error('AUTH: Error ensuring default user:', err.message);
  }
}

// Initialize on module load
ensureDefaultUser();

function enrichCompanySoftware(comp) {
  if (!comp) return comp;
  const rawSoftware = String(comp.software || '').toUpperCase().trim();
  const upperCode = String(comp.companyCode || '').toUpperCase().trim();
  const checkStr = `${comp.name || ''} ${comp.companyCode || ''}`.toUpperCase();

  const isLiquorPattern = /LIQUOR|LIQUAR|WINE|BEER|BAR|SPIRITS/i.test(checkStr) || upperCode === 'COMP0002' || upperCode === 'COMP0003';
  let industryType = comp.industryType;
  if (isLiquorPattern) {
    industryType = 'LIQUOR';
  } else if (/JEWEL|GOLD|SILVER|ORNAMENT|BULLION/i.test(checkStr)) {
    industryType = 'JEWELLERY';
  } else if (/HARDW|STEEL|PAINT|PLYWOOD|CEMENT/i.test(checkStr)) {
    industryType = 'HARDWARE';
  } else if (/PHARMA|CHEMIST|DRUG|MEDIC/i.test(checkStr)) {
    industryType = 'PHARMA';
  } else if (!industryType) {
    industryType = /KRUSHI|AGRI|KENDRA|SEED/i.test(checkStr) ? 'AGRI' : 'GENERAL';
  }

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
    industryType: isLiquorPattern ? 'LIQUOR' : (comp.industryType || industryType || 'GENERAL'),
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
    await ensureDefaultUser();
    const { username, password, companyId } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, error: 'Username and password are required.' });
    }

    const user = await prisma.user.findUnique({
      where: { username: username.trim().toLowerCase() }
    });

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

    // Fetch all companies from DB
    const companies = await prisma.company.findMany({
      include: {
        financialYears: {
          orderBy: { startDate: 'desc' },
          take: 1
        }
      },
      orderBy: { name: 'asc' }
    });

    const isDemoUser = user.role === 'DEMO' || user.username === 'demo';
    let filteredCompanies = companies;
    let selectedCompany = null;

    if (isDemoUser) {
      let demoComp = companies.find(c => c.companyCode === 'DEMO_CORP');
      if (!demoComp) {
        const { ensureDemoSandboxData } = require('../utils/demoSandboxSeed');
        demoComp = await ensureDemoSandboxData();
      }
      selectedCompany = demoComp;
      filteredCompanies = [demoComp];
    } else {
      filteredCompanies = companies.filter(c => c.companyCode !== 'DEMO_CORP');
      if (companyId) {
        selectedCompany = filteredCompanies.find(c => c.id === companyId || c.companyCode === companyId);
      }
      if (!selectedCompany) {
        const syncSettings = await prisma.syncSettings.findFirst().catch(() => null);
        if (syncSettings?.targetCompanyCode) {
          selectedCompany = filteredCompanies.find(c => c.companyCode === syncSettings.targetCompanyCode);
        }
      }
      if (!selectedCompany && filteredCompanies.length > 0) {
        selectedCompany = filteredCompanies[0];
      }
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

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        isDemo: isDemoUser
      },
      company: selectedCompany ? enrichCompanySoftware(selectedCompany) : null,
      companies: filteredCompanies.map(enrichCompanySoftware)
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, error: 'Internal server error during login.' });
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

    // Fetch all companies
    const companies = await prisma.company.findMany({
      include: {
        financialYears: {
          orderBy: { startDate: 'desc' }
        }
      },
      orderBy: { name: 'asc' }
    });

    if (token) {
      const decoded = verifyToken(token);
      if (decoded && decoded.userId) {
        let selectedCompany = companies.find(c => c.id === decoded.selectedCompanyId);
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

        return res.json({
          authenticated: true,
          user: {
            id: decoded.userId,
            username: decoded.username,
            name: decoded.name,
            role: decoded.role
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
router.get('/companies', async (req, res) => {
  try {
    const companies = await prisma.company.findMany({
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

    const formatted = companies.map(c => {
      const totalVouchers = c.financialYears.reduce((sum, fy) => sum + (fy._count?.vouchers || 0), 0);
      let resolvedName = c.name;
      if (c.companyCode === 'COMP0001' && (!c.name || c.name === 'Company COMP0001')) {
        resolvedName = 'Shubham Krushi Kendra';
      } else if (c.companyCode === 'COMP0002' && (!c.name || c.name === 'Company COMP0002')) {
        resolvedName = 'G AND COUNTRY LIQUAR';
      } else if (c.companyCode === 'COMP0003' && (!c.name || c.name === 'Company COMP0003')) {
        resolvedName = 'G AND COUNTRY LIQUAR -NEW';
      }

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
        totalFinancialYears: c.financialYears.length,
        totalVouchers,
        financialYears: c.financialYears.map(fy => ({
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
    const productionCompanies = formatted.filter(c => c.companyCode !== 'DEMO_CORP');

    return res.json({ success: true, companies: productionCompanies });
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

    // Issue updated token with new selectedCompanyId if request was authenticated
    const authHeader = req.headers.authorization;
    let newToken = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const decoded = verifyToken(authHeader.slice(7).trim());
      if (decoded) {
        newToken = signToken({
          ...decoded,
          selectedCompanyId: company.id
        });
      }
    }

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

    const updated = await prisma.company.update({
      where: { id: companyId },
      data: { name: name.trim() },
      include: { financialYears: true }
    });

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
      company = await prisma.company.findFirst();
    }

    if (!company) {
      return res.status(404).json({ success: false, error: 'Company not found.' });
    }

    try {
      await prisma.$executeRawUnsafe(
        'UPDATE Company SET industryType = ? WHERE id = ? OR companyCode = ?',
        String(industryType),
        company.id,
        company.companyCode
      );
      // Synchronize cloned liquor instances if COMP0002 or COMP0003
      if (company.companyCode === 'COMP0002' || company.companyCode === 'COMP0003') {
        await prisma.$executeRawUnsafe(
          'UPDATE Company SET industryType = ? WHERE companyCode IN ("COMP0002", "COMP0003")',
          String(industryType)
        );
      }
    } catch (dbErr) {
      console.warn('[Company Industry] SQLite update notice:', dbErr.message);
    }

    const updated = await prisma.company.findUnique({
      where: { id: company.id },
      include: { financialYears: true }
    });

    return res.json({
      success: true,
      message: `Industry updated to ${industryType}`,
      company: {
        ...updated,
        industryType
      },
      industryType
    });
  } catch (err) {
    console.error('Update company industry error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update company industry: ' + err.message });
  }
});

/**
 * GET /api/auth/supplier/settings
 */
router.get('/supplier/settings', (req, res) => {
  try {
    const data = fs.readFileSync(SUPPLIER_SETTINGS_FILE, 'utf-8');
    return res.json(JSON.parse(data));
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

/**
 * POST /api/auth/demo/send-otp
 * Body: { name, phone }
 */
router.post('/demo/send-otp', async (req, res) => {
  try {
    const { name, phone } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Please enter your full name.' });
    }
    if (!phone) {
      return res.status(400).json({ success: false, error: 'WhatsApp mobile number is required.' });
    }

    const cleanDigits = String(phone).replace(/\D/g, '');
    const tenDigits = cleanDigits.slice(-10);
    if (tenDigits.length !== 10) {
      return res.status(400).json({ success: false, error: 'Please enter a valid 10-digit Indian WhatsApp mobile number.' });
    }

    const fullPhone = `91${tenDigits}`;

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Store in-memory with 5 min expiration
    demoOtps.set(tenDigits, {
      name: name.trim(),
      phone: fullPhone,
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000
    });

    // Save lead in backend/data/demo_leads.json
    saveDemoLead({
      name: name.trim(),
      phone: fullPhone,
      tenDigits,
      otp,
      verified: false,
      lastOtpSentAt: new Date().toISOString()
    });

    const message = `*BusySync Live Product Tour*\n\nHello *${name.trim()}*,\nYour verification code to access the interactive demo is: *${otp}*\n\nValid for 5 minutes. Do not share this OTP with anyone.\n\n_BusySync Enterprise Suite_`;

    console.log(`[DEMO VERIFICATION OTP] Code for ${name.trim()} (+91 ${tenDigits}) is: ${otp}`);

    try {
      await whatsappService.sendMessage(fullPhone, message);
    } catch (waErr) {
      console.warn('[Demo OTP] WhatsApp send failed:', waErr.message);
      if (whatsappService.status !== 'CONNECTED') {
        return res.status(503).json({
          success: false,
          error: 'WhatsApp service is currently offline or pairing. Please ensure WhatsApp is linked or try again shortly.'
        });
      }
      return res.status(500).json({
        success: false,
        error: 'Failed to deliver OTP to WhatsApp: ' + waErr.message
      });
    }

    return res.json({
      success: true,
      message: `OTP sent successfully to +91 ${tenDigits} via WhatsApp`,
      phone: tenDigits
    });
  } catch (err) {
    console.error('Demo send-otp error:', err);
    return res.status(500).json({ success: false, error: 'Internal server error sending demo OTP.' });
  }
});

/**
 * POST /api/auth/demo/verify-otp
 * Body: { phone, otp }
 */
router.post('/demo/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    if (!phone || !otp) {
      return res.status(400).json({ success: false, error: 'Mobile number and verification OTP are required.' });
    }

    const cleanDigits = String(phone).replace(/\D/g, '');
    const tenDigits = cleanDigits.slice(-10);

    const record = demoOtps.get(tenDigits);
    if (!record) {
      return res.status(400).json({ success: false, error: 'No verification code requested for this number or it has expired.' });
    }

    if (Date.now() > record.expiresAt) {
      demoOtps.delete(tenDigits);
      return res.status(400).json({ success: false, error: 'Verification code has expired. Please request a new code.' });
    }

    if (record.otp !== String(otp).trim()) {
      return res.status(400).json({ success: false, error: 'Invalid verification code. Please check and try again.' });
    }

    // OTP Verified! Remove from active store
    demoOtps.delete(tenDigits);

    // Update lead record
    saveDemoLead({
      name: record.name,
      phone: record.phone,
      tenDigits,
      verified: true,
      verifiedAt: new Date().toISOString()
    });

    // Schedule automated WhatsApp follow-up (10 minutes after verification)
    setTimeout(async () => {
      try {
        if (whatsappService && whatsappService.status === 'CONNECTED') {
          const followUpMsg = `*BusySync Enterprise Suite*\n\nHello *${record.name}*,\nThank you for exploring our 1-Year Live Demo Tour!\n\nWould you like a quick 10-minute remote setup on your Busy / Tally PC to see your own data with zero cloud risks?\n\nReply *YES* to connect directly with our technical team.\n\n_BusySync Support Team_\n📞 +91 9423789445`;
          await whatsappService.sendMessage(record.phone, followUpMsg);
          console.log(`[DEMO AUTO FOLLOW-UP] Dispatched to ${record.phone}`);
        }
      } catch (err) {
        console.warn('[DEMO AUTO FOLLOW-UP] Could not send follow-up:', err.message);
      }
    }, 10 * 60 * 1000);

    // Ensure demo account exists
    let demoUser = await prisma.user.findUnique({
      where: { username: 'demo' }
    });

    if (!demoUser) {
      demoUser = await prisma.user.create({
        data: {
          username: 'demo',
          password: hashPasswordSecure('demo'),
          name: record.name || 'Product Demo Guest',
          role: 'DEMO'
        }
      });
    } else if (record.name && demoUser.name !== record.name) {
      await prisma.user.update({
        where: { id: demoUser.id },
        data: { name: record.name }
      }).catch(() => {});
      demoUser.name = record.name;
    }

    // Fetch or create DEMO_CORP sandbox company exclusively
    const { ensureDemoSandboxData } = require('../utils/demoSandboxSeed');
    let demoComp = await prisma.company.findUnique({
      where: { companyCode: 'DEMO_CORP' },
      include: {
        financialYears: {
          orderBy: { startDate: 'desc' },
          take: 1
        }
      }
    });

    if (!demoComp) {
      demoComp = await ensureDemoSandboxData();
    }

    const enrichedDemo = enrichCompanySoftware(demoComp);

    // Issue signed JWT token strictly bound to DEMO_CORP
    const token = signToken({
      userId: demoUser.id,
      username: demoUser.username,
      name: record.name || demoUser.name,
      role: 'DEMO',
      selectedCompanyId: demoComp.id,
      isDemo: true
    });

    return res.json({
      success: true,
      token,
      user: {
        id: demoUser.id,
        username: demoUser.username,
        name: record.name || demoUser.name,
        role: 'DEMO',
        isDemo: true
      },
      company: enrichedDemo,
      companies: [enrichedDemo],
      message: 'Demo verification successful'
    });
  } catch (err) {
    console.error('Demo verify-otp error:', err);
    return res.status(500).json({ success: false, error: 'Internal server error verifying demo OTP.' });
  }
});

/**
 * POST /api/auth/demo/switch-industry
 * Body: { industryType: 'AGRI' | 'LIQUOR' | 'GENERAL' }
 */
router.post('/demo/switch-industry', async (req, res) => {
  try {
    const { industryType } = req.body;
    const allowed = ['AGRI', 'LIQUOR', 'GENERAL'];
    const chosen = allowed.includes(String(industryType).toUpperCase()) ? String(industryType).toUpperCase() : 'GENERAL';

    await prisma.$executeRawUnsafe(
      'UPDATE Company SET industryType = ? WHERE companyCode = "DEMO_CORP"',
      chosen
    );

    const demoComp = await prisma.company.findUnique({
      where: { companyCode: 'DEMO_CORP' },
      include: { financialYears: true }
    });

    return res.json({
      success: true,
      message: `Demo industry switched to ${chosen}`,
      company: enrichCompanySoftware({
        ...demoComp,
        industryType: chosen
      })
    });
  } catch (err) {
    console.error('Demo switch industry error:', err);
    return res.status(500).json({ success: false, error: 'Failed to switch demo industry' });
  }
});

/**
 * GET /api/auth/demo/leads
 * Returns all prospective leads captured via demo tour verification
 * Strictly restricted to verified administrator/master users.
 */
router.get('/demo/leads', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || req.headers['x-access-token'];
    let token = null;
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (authHeader) {
      token = String(authHeader).trim();
    }
    const decoded = token ? verifyToken(token) : null;
    if (!decoded || decoded.role === 'DEMO' || decoded.isDemo || decoded.username === 'demo') {
      return res.status(403).json({
        success: false,
        error: 'AccessDenied',
        message: 'Demo leads register is confidential and restricted to system administrators.'
      });
    }

    let leads = [];
    if (fs.existsSync(DEMO_LEADS_FILE)) {
      leads = JSON.parse(fs.readFileSync(DEMO_LEADS_FILE, 'utf-8'));
    }
    // Sort by latest createdAt desc
    leads.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return res.json({ success: true, count: leads.length, leads });
  } catch (err) {
    console.error('Fetch demo leads error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch demo leads' });
  }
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

module.exports = router;

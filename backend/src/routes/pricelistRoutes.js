/**
 * Pricelist & Discount Maker Routes
 * /api/pricelist/*
 */

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { resolveCompanyAndFy } = require('../utils/companyHelper');

const prisma = new PrismaClient();
const SAVED_FILE = path.join(__dirname, '../../data/saved_pricelists.json');

// Ensure data folder exists
const dataDir = path.dirname(SAVED_FILE);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

function readSavedLists() {
  try {
    if (fs.existsSync(SAVED_FILE)) {
      const raw = fs.readFileSync(SAVED_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('[Pricelist] Failed to read saved file:', err.message);
  }
  return [];
}

function writeSavedLists(data) {
  try {
    fs.writeFileSync(SAVED_FILE, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[Pricelist] Failed to write saved file:', err.message);
    return false;
  }
}

// Helper: parse package / unit from item name
function parsePkgUnit(name = '') {
  const match = name.match(/(\d+(?:\.\d+)?\s*(?:GM|G|KG|KGS|ML|LTR|L|PCS|NOS|PKT|BAG|CASE|BOTTLE|BOX))/i);
  return match ? match[1].toUpperCase() : '1 UNIT';
}

// Helper: parse GST % from taxCategory string
function parseTaxRate(taxCat = '') {
  if (!taxCat) return 0;
  const match = taxCat.match(/(\d+(?:\.\d+)?)\s*%/);
  return match ? parseFloat(match[1]) : 0;
}

/**
 * GET /api/pricelist/filters
 * Returns distinct Categories, Manufacturers, and Company Header info
 */
router.get('/filters', async (req, res) => {
  try {
    const { company, companyId, itemWhere } = await resolveCompanyAndFy(prisma, req.query);

    const [catItems, mfgItems, syncSettings] = await Promise.all([
      prisma.item.findMany({
        where: { ...itemWhere, NOT: { parentGrp: null } },
        select: { parentGrp: true },
        distinct: ['parentGrp']
      }),
      prisma.item.findMany({
        where: { ...itemWhere, NOT: { mfgData: null } },
        select: { mfgData: true },
        distinct: ['mfgData']
      }),
      prisma.syncSettings.findFirst().catch(() => null)
    ]);

    const categories = catItems
      .map(i => (i.parentGrp || '').trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));

    const manufacturers = mfgItems
      .map(i => (i.mfgData || '').trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));

    // Shop Header details
    const shopHeader = {
      name: syncSettings?.reportHeaderTitle || syncSettings?.shopName || company?.name || syncSettings?.companyName || 'OUR STORE',
      tagline: syncSettings?.reportHeaderTagline || 'Authorized Wholesale & Retail Distributors',
      address: syncSettings?.shopAddress || company?.address || syncSettings?.address || '',
      gstin: syncSettings?.shopGstin || company?.gstin || syncSettings?.gstin || '',
      phone: syncSettings?.shopPhone || syncSettings?.phone || '',
      email: syncSettings?.shopEmail || syncSettings?.email || '',
      showLogo: syncSettings?.reportHeaderShowLogo ?? true,
      customNote: syncSettings?.reportHeaderCustomNote || 'Rates are subject to stock availability and prompt payment terms.'
    };

    return res.json({
      success: true,
      companyId,
      categories,
      manufacturers,
      shopHeader
    });
  } catch (err) {
    console.error('[Pricelist] /filters error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/pricelist/items
 * Returns items filtered by category, manufacturer, and/or search query,
 * enriched with latest sales rates, suggested MRP, package unit, and tax category.
 */
router.get('/items', async (req, res) => {
  try {
    const { itemWhere, voucherWhere } = await resolveCompanyAndFy(prisma, req.query);
    const { category, manufacturer, search, limit = 500 } = req.query;

    const where = { ...itemWhere };
    if (category && category !== 'ALL') {
      where.parentGrp = category;
    }
    if (manufacturer && manufacturer !== 'ALL') {
      where.mfgData = manufacturer;
    }
    if (search && search.trim()) {
      where.name = { contains: search.trim() };
    }

    const items = await prisma.item.findMany({
      where,
      select: {
        id: true,
        itemCode: true,
        name: true,
        parentGrp: true,
        mfgData: true,
        hsnCode: true,
        taxCategory: true,
        openingStock: true
      },
      orderBy: { name: 'asc' },
      take: parseInt(limit, 10) || 500
    });

    if (items.length === 0) {
      return res.json({ success: true, count: 0, items: [] });
    }

    const itemCodes = items.map(i => i.itemCode);

    // Fetch latest SALES rates for these items
    const recentSales = await prisma.voucherItem.findMany({
      where: {
        itemCode: { in: itemCodes },
        qty: { gt: 0 },
        voucher: {
          type: 'SALES',
          ...voucherWhere
        }
      },
      select: {
        itemCode: true,
        qty: true,
        amount: true,
        voucher: { select: { date: true, vchNo: true } }
      },
      orderBy: { voucher: { date: 'desc' } },
      take: items.length * 5
    });

    // Map latest rate per item
    const rateMap = new Map();
    for (const sale of recentSales) {
      if (sale.itemCode && !rateMap.has(sale.itemCode) && sale.qty > 0) {
        const unitRate = parseFloat((sale.amount / sale.qty).toFixed(2));
        rateMap.set(sale.itemCode, {
          rate: unitRate,
          date: sale.voucher?.date
        });
      }
    }

    // Enrich items
    const enriched = items.map(it => {
      const saleInfo = rateMap.get(it.itemCode);
      const baseRate = saleInfo ? saleInfo.rate : 0;
      const taxRate = parseTaxRate(it.taxCategory);
      const unit = parsePkgUnit(it.name);

      // Estimate MRP: if baseRate > 0, standard markup is ~12-20%
      const suggestedMrp = baseRate > 0 ? Math.ceil(baseRate * 1.15) : 0;

      return {
        itemCode: it.itemCode,
        name: it.name,
        category: it.parentGrp || 'General',
        manufacturer: it.mfgData || 'General',
        hsnCode: it.hsnCode || '',
        taxCategory: it.taxCategory || 'GST 18%',
        taxRate,
        unit,
        baseRate,
        mrp: suggestedMrp,
        lastSaleDate: saleInfo?.date || null,
        openingStock: it.openingStock || 0
      };
    });

    return res.json({
      success: true,
      count: enriched.length,
      items: enriched
    });
  } catch (err) {
    console.error('[Pricelist] /items error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/pricelist/save
 * Persists a generated or edited pricelist
 */
router.post('/save', async (req, res) => {
  try {
    const { title, category, manufacturer, items, discountStructure, shopHeader, templateTheme, notes } = req.body;
    if (!title || !items || !Array.isArray(items)) {
      return res.status(400).json({ success: false, error: 'Pricelist title and items are required.' });
    }

    const saved = readSavedLists();
    const newEntry = {
      id: `PL_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim(),
      category: category || 'All',
      manufacturer: manufacturer || 'All',
      totalItems: items.length,
      items,
      discountStructure: discountStructure || {},
      shopHeader: shopHeader || {},
      templateTheme: templateTheme || 'emerald',
      notes: notes || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    saved.unshift(newEntry);
    writeSavedLists(saved.slice(0, 100)); // retain latest 100 lists

    return res.json({ success: true, pricelist: newEntry });
  } catch (err) {
    console.error('[Pricelist] /save error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/pricelist/saved
 * Retrieve all previously saved pricelists
 */
router.get('/saved', (req, res) => {
  try {
    const list = readSavedLists();
    return res.json({ success: true, pricelists: list });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/pricelist/saved/:id
 */
router.delete('/saved/:id', (req, res) => {
  try {
    const { id } = req.params;
    let list = readSavedLists();
    const initialLen = list.length;
    list = list.filter(item => item.id !== id);
    if (list.length === initialLen) {
      return res.status(404).json({ success: false, error: 'Pricelist not found' });
    }
    writeSavedLists(list);
    return res.json({ success: true, message: 'Pricelist deleted' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

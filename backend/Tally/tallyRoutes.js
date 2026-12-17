'use strict';

const path = require('path');
let express;
try {
  express = require('express');
} catch {
  express = require(path.join(__dirname, '..', 'backend', 'node_modules', 'express'));
}
const router = express.Router();
const TallyClient = require('./tallyClient');
const { TallyXmlBuilder } = require('./tallyXmlBuilder');
const TallyParser = require('./tallyParser');
const TallySyncEngine = require('./tallySyncEngine');
const { getSharedPrisma } = require('../src/utils/prismaClient');
const { resolvePrimaryCompanyCode } = require('../src/utils/companyHelper');

// 1. Connection Status & Ping
router.get('/status', async (req, res) => {
  try {
    const host = req.query.host || process.env.TALLY_HOST || '127.0.0.1';
    const port = parseInt(req.query.port || process.env.TALLY_PORT || 9000, 10);

    const client = new TallyClient({ host, port });
    const result = await client.testConnection();

    return res.json(result);
  } catch (err) {
    return res.status(500).json({
      online: false,
      message: err.message,
      error: err.toString()
    });
  }
});

// 2. Discover Companies Open in TallyPrime
router.get('/companies', async (req, res) => {
  try {
    const host = req.query.host || process.env.TALLY_HOST || '127.0.0.1';
    const port = parseInt(req.query.port || process.env.TALLY_PORT || 9000, 10);

    const client = new TallyClient({ host, port });
    const queryXml = TallyXmlBuilder.buildCompanyListQuery();
    const responseXml = await client.sendXml(queryXml);
    const companies = TallyParser.parseCompanies(responseXml);

    return res.json({
      success: true,
      count: companies.length,
      companies
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err.message,
      help: 'Make sure TallyPrime is running and configured as a Server on port 9000 (F1 -> Settings -> Connectivity).'
    });
  }
});

// 3. Trigger Tally Synchronization
router.post('/sync', async (req, res) => {
  try {
    const { companyName, host, port } = req.body || {};

    const syncEngine = new TallySyncEngine({
      companyName,
      host: host || process.env.TALLY_HOST || '127.0.0.1',
      port: port || process.env.TALLY_PORT || 9000
    });

    // Run sync in background or immediately
    syncEngine.runSync({ companyName })
      .then(result => {
        console.log(`[TallyRoute] Sync completed successfully for ${companyName || 'default company'}`);
      })
      .catch(err => {
        console.error(`[TallyRoute] Sync failed:`, err);
      });

    return res.json({
      success: true,
      message: `TallyPrime synchronization started for "${companyName || 'Active Company'}". Follow progress in the dashboard.`,
      companyName
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

// 4. Retrieve Last Sync Stats
router.get('/stats', async (req, res) => {
  try {
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });

    return res.json({
      lastSyncMode: settings?.lastSyncMode,
      lastSyncStatus: settings?.lastSyncStatus,
      lastSyncTime: settings?.lastSyncTime,
      lastSyncAccounts: settings?.lastSyncAccounts || 0,
      lastSyncItems: settings?.lastSyncItems || 0,
      lastSyncVouchers: settings?.lastSyncVouchers || 0,
      lastSyncDurationMs: settings?.lastSyncDurationMs || 0
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════
// 5. DATA CONVERTER ENDPOINTS (BUSY <-> TALLY)
// ═══════════════════════════════════════════════════════════════════════
const TallyConverter = require('./TallyConverter');

// 5a. List Available Busy Companies for Conversion
router.get('/convert/busy-companies', (req, res) => {
  try {
    const companies = TallyConverter.listAvailableBusyCompanies();
    return res.json({ success: true, companies });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 5a-2. Get Busy Company Rich Summary & Preview
router.get('/convert/busy-company-detail/:companyCode', async (req, res) => {
  try {
    const { companyCode } = req.params;
    const code = await resolvePrimaryCompanyCode(getSharedPrisma(), companyCode);
    const summary = TallyConverter.getBusyCompanySummary(code);
    return res.json({ success: true, summary });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});


// 5b. Convert Busy Data -> Tally XML
router.post('/convert/busy-to-tally', async (req, res) => {
  try {
    const { companyCode, autoFixContra, mapOdAsLiability, maxVouchers } = req.body || {};
    const code = await resolvePrimaryCompanyCode(getSharedPrisma(), companyCode);

    const result = TallyConverter.convertBusyToTally(code, {
      autoFixContra: autoFixContra !== false,
      mapOdAsLiability: mapOdAsLiability !== false,
      maxVouchers: maxVouchers ? parseInt(maxVouchers, 10) : 50000
    });

    return res.json({
      success: true,
      message: `Successfully converted "${result.stats.companyName}" to Tally XML!`,
      stats: result.stats,
      downloadUrls: {
        masters: `/api/tally/convert/download/${code}/masters`,
        vouchers: `/api/tally/convert/download/${code}/vouchers`,
        complete: `/api/tally/convert/download/${code}/complete`
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 5c. Download Converted Tally XML File
router.get('/convert/download/:companyCode/:fileType', (req, res) => {
  try {
    const { companyCode, fileType } = req.params;
    const fs = require('fs');
    const compDir = path.join(TallyConverter.OUTPUT_DIR, companyCode);

    let fileName = 'Tally_Complete.xml';
    if (fileType === 'masters') fileName = 'Tally_Masters.xml';
    else if (fileType === 'vouchers') fileName = 'Tally_Vouchers.xml';

    const filePath = path.join(compDir, fileName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: `File not found: ${fileName}. Please convert first.` });
    }

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${companyCode}_${fileName}"`);
    return res.sendFile(filePath);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 5d. Convert Tally XML -> Busy Format
router.post('/convert/tally-to-busy', (req, res) => {
  try {
    const { xmlString, companyCode } = req.body || {};
    if (!xmlString) {
      return res.status(400).json({ success: false, error: 'xmlString is required for Tally to Busy conversion' });
    }

    const result = TallyConverter.convertTallyToBusy(xmlString, companyCode);
    return res.json({
      success: true,
      message: `Successfully converted Tally XML to Busy format for "${result.companyName}"!`,
      stats: result.stats,
      companyCode: result.companyCode
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 5e. Push Generated XML Directly to TallyPrime via Port 9000
router.post('/convert/push-to-tally', async (req, res) => {
  try {
    const { companyCode, fileType, host, port } = req.body || {};
    const fs = require('fs');
    const code = await resolvePrimaryCompanyCode(getSharedPrisma(), companyCode);
    const compDir = path.join(TallyConverter.OUTPUT_DIR, code);

    let fileName = 'Tally_Complete.xml';
    if (fileType === 'masters') fileName = 'Tally_Masters.xml';
    else if (fileType === 'vouchers') fileName = 'Tally_Vouchers.xml';

    const filePath = path.join(compDir, fileName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: `File not found: ${fileName}. Please convert first.` });
    }

    const xml = fs.readFileSync(filePath, 'utf8');
    const pushResult = await TallyConverter.pushXmlToTally(xml, host || '127.0.0.1', port || 9000);

    return res.json({
      success: true,
      message: `Pushed ${fileName} directly into TallyPrime!`,
      preview: pushResult.responsePreview
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;


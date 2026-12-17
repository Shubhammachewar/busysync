const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const licenseService = require('../services/licenseService');

const { verifyToken } = require('../utils/tokenManager');

// Guard against demo sessions mutating licenses or accessing developer license ledger
const blockLicenseMutationInDemo = (req, res, next) => {
  const authHeader = req.headers['authorization'] || req.headers['x-access-token'];
  if (authHeader) {
    const token = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : String(authHeader).trim();
    const decoded = verifyToken(token);
    if (decoded && (decoded.role === 'DEMO' || decoded.isDemo || decoded.username === 'demo')) {
      return res.status(403).json({
        error: 'Access denied: License state cannot be modified in Demo Mode.',
        code: 'DemoFeatureRestricted'
      });
    }
  }
  if (req.headers['x-demo-mode'] === 'true' || req.query.demo === 'true') {
    return res.status(403).json({
      error: 'Access denied: License state cannot be modified in Demo Mode.',
      code: 'DemoFeatureRestricted'
    });
  }
  next();
};

// Middleware to restrict vendor distribution actions to Master Authority installations
const requireMasterAuthority = (req, res, next) => {
  if (process.env.NODE_ENV === 'test') return next();

  const authHeader = req.headers['authorization'] || req.headers['x-access-token'];
  if (authHeader) {
    const token = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : String(authHeader).trim();
    const decoded = verifyToken(token);
    if (decoded && (decoded.role === 'DEMO' || decoded.isDemo || decoded.username === 'demo')) {
      return res.status(403).json({
        error: 'Access denied: Master vendor authority and installation suite are disabled in Demo Mode.',
        code: 'DemoFeatureRestricted'
      });
    }
  }
  if (req.headers['x-demo-mode'] === 'true' || req.query.demo === 'true') {
    return res.status(403).json({
      error: 'Access denied: Master vendor authority and installation suite are disabled in Demo Mode.',
      code: 'DemoFeatureRestricted'
    });
  }

  if (!licenseService.isMasterAuthority()) {
    return res.status(403).json({
      error: 'Access denied: Master vendor authority required to access distribution ledger and key generation.',
      isMasterRequired: true
    });
  }
  next();
};

// 1. Get current Machine HWID and active license status
router.get('/status', (req, res) => {
  try {
    const status = licenseService.getActiveLicense();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get hardware fingerprint only
router.get('/hwid', (req, res) => {
  try {
    const hwid = licenseService.getMachineHwid();
    res.json({ hwid });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Get catalog of all toggleable system features
router.get('/features', (req, res) => {
  try {
    const { getMachineHwid } = licenseService;
    // Features list from licenseService
    const features = [
      { id: 'whatsapp_crm', name: 'WhatsApp Web Suite & Auto-Broadcast', category: 'Communication', desc: 'WhatsApp QR gateway, bulk messaging, and automated invoice delivery' },
      { id: 'ai_cfo', name: 'AI CFO & Predictive Analytics', category: 'Finance', desc: 'Cash flow forecasting, profit health, and executive business intelligence' },
      { id: 'discount_planner', name: 'Dynamic Discount & Scheme Planner', category: 'Finance', desc: 'Margin calculators, promotional scheme builders, and slab discounts' },
      { id: 'loyalty', name: 'Customer Loyalty & Cashback Rewards', category: 'CRM', desc: 'Reward points, passbooks, and customer retention milestones' },
      { id: 'crop_scheduler', name: 'Crop Advisory & Agricultural Scheduler', category: 'Agriculture', desc: 'Crop spraying calendars, pest alerts, and agronomist advisories' },
      { id: 'supplier_portal', name: 'Supplier Portal & Bill Tracking', category: 'Vendor', desc: 'Dedicated supplier login, inward delivery slips, and payment passbook' },
      { id: 'stock_aging', name: 'Stock Aging & Expiry Manager', category: 'Inventory', desc: 'Slow-moving items, shelf-life tracker, and batch movements' },
      { id: 'gst_reports', name: 'GST & Statutory Agriculture Reports', category: 'Compliance', desc: 'GSTR-1/3B reconciliation, pesticide/fertilizer statutory registers' },
      { id: 'customer_retention', name: 'Customer Retention & Churn AI', category: 'CRM', desc: 'Lost customer alerts, dormancy tracking, and recovery actions' },
      { id: 'occasions_feedback', name: 'Birthdays & Review System', category: 'CRM', desc: 'Automated greeting wishes, festival broadcasts, and Google review collection' },
      { id: 'sathi_integration', name: 'Sathi & External ERP Bridge', category: 'Integration', desc: 'Government seed/fertilizer portal integration and export tools' }
    ];
    res.json({ features, currentHwid: licenseService.getMachineHwid() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Activate current machine with license key
router.post('/activate', blockLicenseMutationInDemo, (req, res) => {
  try {
    const { licenseKey } = req.body;
    if (!licenseKey) {
      return res.status(400).json({ error: 'licenseKey parameter is required.' });
    }

    const result = licenseService.activateLicense(licenseKey);
    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4b. Deactivate / Lock current machine (for lock test)
router.post('/lock', blockLicenseMutationInDemo, (req, res) => {
  try {
    const result = licenseService.deactivateLicense();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4c. Restore default master license
router.post('/restore-default', blockLicenseMutationInDemo, (req, res) => {
  try {
    licenseService.ensureDefaultLicense();
    res.json(licenseService.getActiveLicense());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Generate signed license key & text certificate
router.post('/generate', requireMasterAuthority, (req, res) => {
  try {
    const { targetHwid, clientName, expiryDate, disabledFeatures, licenseType, maxUsers, notes } = req.body;
    const result = licenseService.generateLicense({
      targetHwid,
      clientName,
      expiryDate,
      disabledFeatures,
      licenseType,
      maxUsers,
      notes
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 6. Build one-click ship package (.zip) with license details text file
router.post('/ship-package', requireMasterAuthority, async (req, res) => {
  try {
    const {
      targetHwid,
      clientName,
      expiryDate,
      disabledFeatures,
      notes,
      erpFocus,
      publicHubUrl,
      tunnelMode,
      cloudflareTunnelToken,
      publicTunnelUrl,
      autoStartTunnel
    } = req.body;
    const result = await licenseService.buildShipPackage({
      targetHwid,
      clientName: clientName || 'BusySync',
      expiryDate,
      disabledFeatures,
      notes,
      erpFocus,
      publicHubUrl,
      tunnelMode,
      cloudflareTunnelToken,
      publicTunnelUrl,
      autoStartTunnel
    });

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6b. Build Standalone Inno Setup Executable (.exe)
router.post('/build-installer', requireMasterAuthority, async (req, res) => {
  try {
    const {
      clientName,
      licenseKey,
      targetHwid,
      expiryDate,
      disabledFeatures,
      notes,
      erpFocus,
      publicHubUrl,
      rebuildFrontend,
      tunnelMode,
      cloudflareTunnelToken,
      publicTunnelUrl,
      autoStartTunnel
    } = req.body;
    let effectiveKey = licenseKey;

    if (clientName && !effectiveKey) {
      const gen = licenseService.generateLicense({
        clientName,
        targetHwid,
        expiryDate,
        disabledFeatures,
        notes
      });
      effectiveKey = gen.licenseKey;
    }

    const { buildInstallerExe } = require('../services/installerBuilder');
    const result = await buildInstallerExe({
      clientName,
      licenseKey: effectiveKey,
      targetHwid,
      erpFocus,
      publicHubUrl,
      rebuildFrontend: Boolean(rebuildFrontend),
      tunnelMode,
      cloudflareTunnelToken,
      publicTunnelUrl,
      autoStartTunnel
    });

    res.json({
      ...result,
      licenseKey: effectiveKey || null,
      targetHwid: targetHwid || null
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6c. Inspect Offline Installer Suite pre-build toolchain readiness
router.get('/installer-readiness', requireMasterAuthority, (req, res) => {
  try {
    const { inspectInstallerReadiness } = require('../services/installerBuilder');
    res.json(inspectInstallerReadiness());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6d. Rebuild clean schema-current empty template DB (never copies live customer DB)
router.post('/rebuild-clean-db', requireMasterAuthority, (req, res) => {
  try {
    const { rebuildCleanTemplateDb } = require('../services/installerBuilder');
    res.json(rebuildCleanTemplateDb());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6e. List compiled installer .EXE & portable .ZIP artifacts
router.get('/builds', requireMasterAuthority, (req, res) => {
  try {
    const { listBuiltInstallers } = require('../services/installerBuilder');
    res.json({ success: true, builds: listBuiltInstallers() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6f. Delete compiled installer artifact
router.delete('/builds/:filename', requireMasterAuthority, (req, res) => {
  try {
    const { deleteBuiltInstaller } = require('../services/installerBuilder');
    res.json(deleteBuiltInstaller(req.params.filename));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// 3b. Get packaging tiers catalog
router.get('/tiers', (req, res) => {
  try {
    res.json({
      tiers: licenseService.LICENSE_TIERS || {}
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3c. Get 72-Hour Emergency Grace Period status
router.get('/grace-status', (req, res) => {
  try {
    const status = licenseService.getGracePeriodStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3d. Activate 72-Hour Emergency Grace Period
router.post('/grace-period', blockLicenseMutationInDemo, (req, res) => {
  try {
    const result = licenseService.activateGracePeriod();
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3e. Auto-scan USB drives & folder drop for license key
router.post('/auto-detect-usb', (req, res) => {
  try {
    const result = licenseService.scanAndAutoActivateUsb();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3f. Get all saved client licenses (Vendor Ledger) with Analytics Summary
router.get('/ledger', requireMasterAuthority, (req, res) => {
  try {
    const ledger = licenseService.getLicenseLedger();
    const analytics = {
      total: ledger.length,
      active: ledger.filter(l => l.status === 'ACTIVE').length,
      expiringSoon: ledger.filter(l => l.status === 'EXPIRING_SOON').length,
      expired: ledger.filter(l => l.status === 'EXPIRED').length,
      revoked: ledger.filter(l => l.status === 'REVOKED' || l.revoked).length
    };
    res.json({ success: true, count: ledger.length, analytics, ledger });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3g. 1-Click Renew a client license from the ledger
router.post('/ledger/renew', requireMasterAuthority, (req, res) => {
  try {
    const { ledgerId, durationDays = 365 } = req.body;
    if (!ledgerId) {
      return res.status(400).json({ error: 'ledgerId parameter is required.' });
    }
    const result = licenseService.renewClientLicense(ledgerId, durationDays);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 3h. Delete a record from the vendor ledger
router.delete('/ledger/:id', requireMasterAuthority, (req, res) => {
  try {
    const success = licenseService.deleteLedgerItem(req.params.id);
    res.json({ success });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3i. Revoke / Suspend a client license
router.post('/ledger/revoke', requireMasterAuthority, (req, res) => {
  try {
    const { ledgerId, reason } = req.body;
    if (!ledgerId) {
      return res.status(400).json({ error: 'ledgerId parameter is required.' });
    }
    const result = licenseService.revokeLicense(ledgerId, reason);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 3j. Reinstate / Un-revoke a client license
router.post('/ledger/reinstate', requireMasterAuthority, (req, res) => {
  try {
    const { ledgerId } = req.body;
    if (!ledgerId) {
      return res.status(400).json({ error: 'ledgerId parameter is required.' });
    }
    const result = licenseService.reinstateLicense(ledgerId);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 3k. Export Client Ledger to Excel (.xlsx)
router.get('/ledger/export/excel', requireMasterAuthority, (req, res) => {
  try {
    const buffer = licenseService.generateLedgerExcelBuffer();
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `BusySync_Client_License_Ledger_${timestamp}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3l. Direct 1-Click license.key file download
router.all('/download-key', (req, res) => {
  try {
    let keyContent = req.query.key || req.body?.licenseKey;

    if (!keyContent && req.query.ledgerId) {
      const ledger = licenseService.getLicenseLedger();
      const item = ledger.find(l => l.id === req.query.ledgerId);
      if (item) keyContent = item.licenseKey;
    }

    if (!keyContent) {
      const active = licenseService.getActiveLicense();
      keyContent = active?.licenseKey;
    }

    if (!keyContent || keyContent === 'EMERGENCY_GRACE_ACTIVE') {
      return res.status(404).send('No license key token found.');
    }

    res.setHeader('Content-Disposition', 'attachment; filename="license.key"');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(keyContent.trim());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3m. Download direct license.key for specific ledger entry
router.get('/ledger/:id/key', (req, res) => {
  try {
    const ledger = licenseService.getLicenseLedger();
    const item = ledger.find(l => l.id === req.params.id);
    if (!item || !item.licenseKey) {
      return res.status(404).send('License key not found for this ledger entry.');
    }

    const cleanClient = (item.client || 'Client').replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="license.key"`);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(item.licenseKey.trim());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3n. Official PDF License Certificate Generation (Download / Stream)
router.post('/certificate/pdf', async (req, res) => {
  try {
    const { clientName, targetHwid, expiryDate, licenseKey, disabledFeatures, tier, maxUsers, notes, issuedDate } = req.body;
    if (!clientName || !licenseKey) {
      return res.status(400).json({ error: 'clientName and licenseKey are required for certificate generation.' });
    }

    const pdfBuffer = await licenseService.generateLicenseCertificatePdf({
      clientName,
      targetHwid,
      expiryDate,
      licenseKey,
      disabledFeatures,
      tier,
      maxUsers,
      notes,
      issuedDate
    });

    const cleanName = (clientName || 'Client').replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="BusySync_License_Certificate_${cleanName}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error('[CertificatePDF] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 3o. PDF License Certificate for specific ledger entry
router.get('/ledger/:id/certificate/pdf', async (req, res) => {
  try {
    const ledger = licenseService.getLicenseLedger();
    const item = ledger.find(l => l.id === req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Ledger record not found.' });
    }

    const pdfBuffer = await licenseService.generateLicenseCertificatePdf({
      clientName: item.client,
      targetHwid: item.hwid,
      expiryDate: item.expires,
      licenseKey: item.licenseKey,
      disabledFeatures: item.disabled || [],
      tier: item.tier || 'ENTERPRISE',
      maxUsers: item.maxUsers || 5,
      notes: item.notes || '',
      issuedDate: item.issued
    });

    const cleanName = (item.client || 'Client').replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="BusySync_Certificate_${cleanName}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error('[LedgerCertificatePDF] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 3p. PDF License Certificate for currently active machine license
router.get('/certificate/active/pdf', async (req, res) => {
  try {
    const active = licenseService.getActiveLicense();
    if (!active?.isLicensed) {
      return res.status(400).json({ error: 'System is currently not licensed.' });
    }

    const pdfBuffer = await licenseService.generateLicenseCertificatePdf({
      clientName: active.clientName || 'Authorized Business',
      targetHwid: active.hwid,
      expiryDate: active.expiryDate,
      licenseKey: active.licenseKey,
      disabledFeatures: active.disabledFeatures || [],
      tier: active.licenseType || 'ENTERPRISE',
      maxUsers: active.maxUsers || 5,
      notes: 'Active Terminal Commercial License'
    });

    const cleanName = (active.clientName || 'Machine').replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="BusySync_Certificate_${cleanName}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error('[ActiveCertificatePDF] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 3q. Automated WhatsApp Renewal Reminder
router.post('/send-renewal-whatsapp', async (req, res) => {
  try {
    const { clientPhone, clientName, daysRemaining, expiryDate, hwid } = req.body;
    const cleanPhone = (clientPhone || '').replace(/[^0-9]/g, '');

    const message = `🔔 *BusySync ERP - License Renewal Notice*

Dear *${clientName || 'Valued Client'}*,

Your BusySync ERP software license expires in *${daysRemaining || 'a few'} days* on *${expiryDate || 'soon'}*.

*Hardware ID:* \`${hwid || 'Registered Machine'}\`

To prevent any disruption to your billing, GST invoicing, and accounting counter operations, please contact us today to renew your Annual Maintenance & License Contract (AMC).

📞 *Vendor Support / Renewal Helpline:*
BusySync Systems Support & Engineering Team`;

    const encodedText = encodeURIComponent(message);
    const waLink = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodedText}` : `https://wa.me/?text=${encodedText}`;

    let gatewaySent = false;
    let gatewayError = null;
    try {
      const whatsappService = require('../services/whatsappService');
      if (cleanPhone && whatsappService?.client && whatsappService?.isReady) {
        await whatsappService.sendMessage(`${cleanPhone}@c.us`, message);
        gatewaySent = true;
      }
    } catch (wErr) {
      gatewayError = wErr.message;
    }

    res.json({
      success: true,
      whatsappDirectUrl: waLink,
      message,
      gatewaySent,
      gatewayError
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3r. Format and generate direct WhatsApp delivery link / message
router.post('/send-whatsapp', async (req, res) => {
  try {
    const { clientPhone, clientName, licenseKey, hwid, expiryDate, tier = 'Commercial' } = req.body;
    const cleanPhone = (clientPhone || '').replace(/[^0-9]/g, '');

    const message = `*🔐 BusySync ERP - Machine License Certificate*

Dear *${clientName || 'Valued Client'}*,
Your BusySync ERP software license has been cryptographically generated and authorized for your machine.

*📋 License Details:*
• *Authorized HWID:* \`${hwid}\`
• *Validity / Expiry:* ${expiryDate}
• *Edition / Tier:* ${tier}
• *Status:* ACTIVE & VERIFIED

*🔑 Your License Key:*
\`\`\`${licenseKey}\`\`\`

*⚡ Activation Steps:*
1. Open BusySync on your authorized computer.
2. If prompted on the Hardware Lock screen, paste the license key above.
3. Click *Activate & Unlock System* to start billing.

_For support & renewal assistance, contact your authorized software provider._`;

    const encodedText = encodeURIComponent(message);
    const waLink = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodedText}` : `https://wa.me/?text=${encodedText}`;

    // Also attempt sending via whatsappService if available and logged in
    let gatewaySent = false;
    let gatewayError = null;
    try {
      const whatsappService = require('../services/whatsappService');
      if (cleanPhone && whatsappService?.client && whatsappService?.isReady) {
        await whatsappService.sendMessage(`${cleanPhone}@c.us`, message);
        gatewaySent = true;
      }
    } catch (wErr) {
      gatewayError = wErr.message;
    }

    res.json({
      success: true,
      whatsappDirectUrl: waLink,
      message,
      gatewaySent,
      gatewayError
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Download ship package (.zip), setup (.exe), or license_details.txt
router.get('/download/:filename', (req, res) => {
  try {
    const filename = path.basename(req.params.filename); // sanitize
    const candidates = [
      path.join(licenseService.releasesDir, filename),
      path.join(licenseService.rootDir, 'dist_installer', filename)
    ];
    const filePath = candidates.find(p => fs.existsSync(p));

    if (!filePath) {
      return res.status(404).json({ error: `File '${filename}' not found in releases or dist_installer directory.` });
    }

    res.download(filePath, filename);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. LAN Multi-User Seats Monitoring
router.get('/seats', (req, res) => {
  try {
    const active = licenseService.getActiveLicense();
    const maxUsers = active?.isLicensed ? (active.maxUsers || 5) : 5;
    const seatData = licenseService.getActiveSeats(maxUsers);
    res.json(seatData);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9. Release / Disconnect a LAN Workstation Seat
router.post('/seats/release', (req, res) => {
  try {
    const { clientIp } = req.body;
    if (!clientIp) {
      return res.status(400).json({ error: 'clientIp parameter is required.' });
    }
    const result = licenseService.releaseSeat(clientIp);
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. System Clock Integrity & Watermark Status
router.get('/clock-status', (req, res) => {
  try {
    const status = licenseService.checkClockIntegrity();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Resync Monotonic Watermark (Admin / Vendor)
router.post('/clock-resync', requireMasterAuthority, (req, res) => {
  try {
    const result = licenseService.resetClockWatermark();
    res.json({ success: true, message: 'Clock watermark resynchronized.', watermark: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 12. Security Overview & Public Key Exporter
router.get('/security-info', (req, res) => {
  try {
    const active = licenseService.getActiveLicense();
    const clockStatus = licenseService.checkClockIntegrity();
    const pubKeyPem = licenseService.getAuthorityPublicKey();
    const hasPrivateKey = fs.existsSync(licenseService.authorityPrivateKeyFile);
    const maxUsers = active?.isLicensed ? (active.maxUsers || 5) : 5;
    const seats = licenseService.getActiveSeats(maxUsers);

    res.json({
      asymmetricCryptography: {
        active: true,
        algorithm: 'Ed25519 (256-bit elliptic curve signature)',
        mode: hasPrivateKey ? 'VENDOR_MASTER_SIGNER' : 'CLIENT_VERIFY_ONLY',
        publicKeyPem: pubKeyPem,
        hasPrivateKey
      },
      clockProtection: {
        active: true,
        status: clockStatus.valid ? 'SYNCHRONIZED' : clockStatus.reason,
        lastSeenIso: clockStatus.lastSeenIso,
        toleranceMinutes: 15,
        details: clockStatus
      },
      lanSeats: {
        activeSeats: seats.count,
        maxSeats: seats.maxSeats,
        availableSeats: seats.available,
        hostIps: seats.hostIps
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

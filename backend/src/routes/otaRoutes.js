const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const otaService = require('../services/otaService');

/**
 * GET /api/ota/status
 * Returns current local version, network IP, manifest summary and config
 */
router.get('/status', (req, res) => {
  try {
    const currentVersion = otaService.getCurrentVersion();
    const localIp = otaService.getLocalIpAddress();
    const config = otaService.getConfig();
    const manifest = otaService.getLatestManifest();

    res.json({
      success: true,
      currentVersion,
      localIp,
      masterBroadcastUrl: `http://${localIp}:3001`,
      config,
      latestPublishedRelease: manifest
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ota/manifest
 * Public endpoint queried by clients to discover the latest published version
 */
router.get('/manifest', (req, res) => {
  try {
    const manifest = otaService.getLatestManifest();
    if (!manifest) {
      return res.status(404).json({
        success: false,
        message: 'No published OTA releases available on this master server yet.'
      });
    }
    res.json(manifest);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ota/download
 * Public endpoint for clients to download the latest published OTA update zip
 */
router.get('/download', (req, res) => {
  try {
    const manifest = otaService.getLatestManifest();
    if (!manifest || !manifest.fileName) {
      return res.status(404).json({ error: 'No active release package found to download.' });
    }

    const filePath = path.join(otaService.releasesDir, manifest.fileName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Release archive file missing on disk.' });
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${manifest.fileName}"`);
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ota/publish
 * Master Action: Compiles and publishes a new version package
 */
router.post('/publish', async (req, res) => {
  try {
    const { version, releaseNotes, buildFrontend } = req.body;
    if (!version) {
      return res.status(400).json({ success: false, error: 'Target version number is required (e.g. 1.3.2)' });
    }

    const result = await otaService.publishRelease({
      version,
      releaseNotes,
      buildFrontend: !!buildFrontend
    });

    res.json(result);
  } catch (err) {
    console.error('[OtaRoute] Publish error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ota/history
 * Returns history of published versions
 */
router.get('/history', (req, res) => {
  try {
    res.json({
      success: true,
      history: otaService.getHistory()
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/check
 * Client Action: Checks master server for update
 */
router.post('/check', async (req, res) => {
  try {
    const { masterUrl } = req.body;
    const result = await otaService.checkForUpdate(masterUrl);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(502).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/apply
 * Client Action: Downloads and applies the update package
 */
router.post('/apply', async (req, res) => {
  try {
    const { masterUrl, downloadUrl } = req.body;
    const result = await otaService.applyUpdate({ masterUrl, downloadUrl });
    res.json(result);
  } catch (err) {
    console.error('[OtaRoute] Apply error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/config
 * Client Action: Save master server IP/URL settings
 */
router.post('/config', (req, res) => {
  try {
    const updated = otaService.saveConfig(req.body);
    res.json({ success: true, config: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/allow-firewall
 * Master Helper: 1-click Windows Firewall rule to allow port 3001 for LAN clients
 */
router.post('/allow-firewall', (req, res) => {
  if (process.platform !== 'win32') {
    return res.json({ success: true, message: 'Non-Windows system, firewall rule skipped.' });
  }
  try {
    execSync('netsh advfirewall firewall add rule name="BusySync Master OTA Port 3001" dir=in action=allow protocol=TCP localport=3001', {
      stdio: 'pipe',
      timeout: 10000
    });
    res.json({ success: true, message: 'Windows Firewall Rule Added: Port 3001 is now open for LAN client machines.' });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Administrator permission required to add firewall rule: ' + err.message });
  }
});

module.exports = router;

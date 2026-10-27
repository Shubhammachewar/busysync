const express = require('express');
const router = express.Router();
const autoUpdateService = require('../services/autoUpdateService');

// Get current system version and update status
router.get('/status', async (req, res) => {
  try {
    const current = autoUpdateService.getCurrentVersion();
    res.json({
      success: true,
      currentVersion: current.version,
      appName: current.appName,
      releaseDate: current.releaseDate,
      buildChannel: current.buildChannel,
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Force check for updates against remote repository / update server
router.post('/check', async (req, res) => {
  try {
    const { updateUrl } = req.body || {};
    const result = await autoUpdateService.checkForUpdates(updateUrl);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Download and install update patch
router.post('/apply', async (req, res) => {
  try {
    const { patchUrl, targetVersion, sha256 } = req.body || {};
    const result = await autoUpdateService.applyUpdate({ patchUrl, targetVersion, sha256 });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

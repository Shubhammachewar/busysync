'use strict';

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const otaService = require('../services/otaService');
const licenseService = require('../services/licenseService');
const { requireAuth } = require('../middleware/authMiddleware');
const { getClientIp } = require('../middleware/tunnelGuard');

// Restrict developer publishing, config mutation, rollback, & fleet telemetry to Master Authority hosts
function requireMasterAuthority(req, res, next) {
  if (!licenseService.isMasterAuthority()) {
    return res.status(403).json({
      success: false,
      error: 'Access denied: Master Authority required. Client installations can only check and install official updates.',
      isMasterRequired: true
    });
  }
  next();
}

function resolveDownloadPath(requestedName) {
  const safeName = path.basename(String(requestedName || ''));
  if (!safeName || !safeName.toLowerCase().endsWith('.zip')) return null;
  const resolvedRoot = path.resolve(otaService.releasesDir);
  const candidate = path.resolve(resolvedRoot, safeName);
  if (!candidate.startsWith(resolvedRoot + path.sep)) return null;
  return candidate;
}

/**
 * GET /api/ota/status
 * Returns Hub summary, active version, tunnel URL, config, and rollback availability
 */
router.get('/status', requireAuth, async (req, res) => {
  try {
    const summary = await otaService.getHubSummary();
    if (!summary.isMaster) {
      return res.json({
        success: true,
        currentVersion: summary.currentVersion,
        versionDetails: summary.versionDetails,
        isMaster: false,
        clientOnlyMode: true,
        lastChecked: summary.config?.lastChecked || null,
        availableRollbacks: []
      });
    }
    res.json(summary);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ota/manifest
 * Public Hub Endpoint: returns the eligible signed patch manifest for a client
 */
router.get('/manifest', (req, res) => {
  try {
    const { currentVersion, channel, hwid, clientName, software } = req.query || {};
    const manifest = (currentVersion || channel || hwid || clientName || software)
      ? otaService.selectEligibleManifest({ currentVersion, channel, hwid, clientName, software })
      : otaService.getLatestManifest();

    if (!manifest) {
      return res.status(404).json({
        success: false,
        message: 'No matching published OTA release available on this Patch Hub.'
      });
    }
    res.json(manifest);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ota/download
 * GET /api/ota/download/:fileName
 * Public Hub Endpoint: streams release or delta ZIP archive cleanly
 */
function handleDownloadArchive(req, res) {
  try {
    const manifest = otaService.getLatestManifest();
    const targetName = req.params.fileName || manifest?.fileName;
    if (!targetName) {
      return res.status(404).json({ error: 'No active release package found to download.' });
    }

    const filePath = resolveDownloadPath(targetName);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Release archive file missing on disk.' });
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

router.get('/download', handleDownloadArchive);
router.get('/download/:fileName', handleDownloadArchive);

/**
 * POST /api/ota/fleet/checkin
 * Public Hub Endpoint: records client check-in / patch adoption status
 */
router.post('/fleet/checkin', (req, res) => {
  try {
    const ip = getClientIp(req);
    const record = otaService.recordFleetCheckin(req.body || {}, ip);
    res.json({ success: true, record });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ota/fleet
 * Master Action: returns connected client fleet version breakdown and patch status
 */
router.get('/fleet', requireAuth, requireMasterAuthority, (req, res) => {
  try {
    res.json({ success: true, ...otaService.getFleetSummary() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ota/changes-preview
 * Master Action: previews modified/added/deleted files since last snapshot
 */
router.get('/changes-preview', requireAuth, requireMasterAuthority, (req, res) => {
  try {
    const preview = otaService.previewChanges({ baseVersion: req.query.baseVersion || null });
    res.json({ success: true, ...preview });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/publish
 * Master Action: Compiles & signs a Full or Delta patch release package
 */
router.post('/publish', requireAuth, requireMasterAuthority, async (req, res) => {
  try {
    const {
      version,
      releaseNotes,
      buildFrontend,
      channel,
      patchMode,
      baseVersion,
      mandatory,
      minVersion,
      targetSoftware,
      targetClients,
      restartMode,
      publicHubUrl
    } = req.body || {};

    if (!version) {
      return res.status(400).json({ success: false, error: 'Target version number is required (e.g. 1.3.5)' });
    }

    const result = await otaService.publishRelease({
      version,
      releaseNotes,
      buildFrontend: Boolean(buildFrontend),
      channel: channel || 'stable',
      patchMode: patchMode || 'AUTO',
      baseVersion: baseVersion || null,
      mandatory: Boolean(mandatory),
      minVersion: minVersion || null,
      targetSoftware: targetSoftware || 'ALL',
      targetClients: Array.isArray(targetClients) ? targetClients : [],
      restartMode: restartMode || 'RESTART_ALL',
      publicHubUrl: typeof publicHubUrl === 'string' ? publicHubUrl : null
    });

    res.json(result);
  } catch (err) {
    console.error('[OtaRoute] Publish error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/publish-github
 * Master Action: Uploads a signed OTA patch + manifest.json to GitHub Releases
 */
router.post('/publish-github', requireAuth, requireMasterAuthority, async (req, res) => {
  try {
    const { version, githubRepo, githubToken, releaseNotes, includeExe } = req.body || {};
    const result = await otaService.publishReleaseToGithub({
      version,
      githubRepo,
      githubToken,
      releaseNotes,
      includeExe: Boolean(includeExe)
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/ota/release/:version
 * Master Action: removes an old release archive and snapshot
 */
router.delete('/release/:version', requireAuth, requireMasterAuthority, (req, res) => {
  try {
    const result = otaService.deleteRelease(req.params.version);
    res.json(result);
  } catch (err) {
    res.status(404).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ota/history
 * Returns history of published versions
 */
router.get('/history', requireAuth, requireMasterAuthority, (req, res) => {
  try {
    res.json({
      success: true,
      history: otaService.getHistory(),
      snapshots: otaService.getAvailableSnapshotVersions()
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/check
 * Master: checks optional override Hub URL/channel; Client: strictly checks pre-configured Hub URL only
 */
router.post('/check', requireAuth, async (req, res) => {
  try {
    const isMaster = Boolean(licenseService.isMasterAuthority());
    const { masterUrl, channel, software } = req.body || {};
    const result = isMaster
      ? await otaService.checkForUpdate(masterUrl, { channel, software })
      : await otaService.checkForUpdate(null, { software });
    res.json({ success: true, ...result, isMaster, clientOnlyMode: !isMaster });
  } catch (err) {
    res.status(502).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/apply
 * Master: applies specified package; Client: strictly fetches & applies verified patch from official Hub only
 */
router.post('/apply', requireAuth, async (req, res) => {
  try {
    const isMaster = Boolean(licenseService.isMasterAuthority());
    if (!isMaster) {
      const check = await otaService.checkForUpdate(null);
      if (!check?.updateAvailable || !check?.downloadUrl) {
        return res.json({
          success: true,
          skipped: true,
          newVersion: check?.currentVersion || otaService.getCurrentVersion(),
          message: 'No official update available to install.'
        });
      }
      const result = await otaService.applyUpdate({
        downloadUrl: check.downloadUrl,
        targetVersion: check.latestVersion,
        sha256: check.sha256,
        signatureEd25519: check.signatureEd25519,
        manifest: check
      });
      return res.json(result);
    }

    const { masterUrl, downloadUrl, patchUrl, targetVersion, sha256, signatureEd25519 } = req.body || {};
    const result = await otaService.applyUpdate({
      masterUrl,
      downloadUrl,
      patchUrl,
      targetVersion,
      sha256,
      signatureEd25519
    });
    res.json(result);
  } catch (err) {
    console.error('[OtaRoute] Apply error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/rollback
 * Master Action: Restores pre-patch files and SQLite database snapshot
 */
router.post('/rollback', requireAuth, requireMasterAuthority, (req, res) => {
  try {
    const { backupId } = req.body || {};
    const result = otaService.rollbackLastPatch(backupId || null);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/config
 * Master Action: Save Patch Hub URL, channel, and auto-check policy
 */
router.post('/config', requireAuth, requireMasterAuthority, (req, res) => {
  try {
    const payload = { ...(req.body || {}) };
    if (payload.githubToken && String(payload.githubToken).trim()) {
      otaService.saveGithubToken(payload.githubToken);
    }
    delete payload.githubToken;
    const updated = otaService.saveConfig(payload);
    res.json({ success: true, config: updated, hasGithubToken: Boolean(otaService.getGithubToken()) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ota/allow-firewall
 * Master Helper: opens port 3001 in Windows Firewall for LAN client patching
 */
router.post('/allow-firewall', requireAuth, requireMasterAuthority, (req, res) => {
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

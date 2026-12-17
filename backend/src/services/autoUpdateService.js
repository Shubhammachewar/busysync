'use strict';

/**
 * Legacy compatibility facade delegating to the unified Patch Hub engine in OtaService
 * so both /api/system/update and /api/ota share signed verification, SQLite backup,
 * full/delta file coverage, and Watchdog restart alignment.
 */
const otaService = require('./otaService');

let lastCheckCache = null;

function getCurrentVersion() {
  return otaService.getVersionDetails();
}

function compareVersions(v1, v2) {
  return otaService.compareVersions(v1, v2);
}

async function checkForUpdates(overrideUrl = null) {
  const current = otaService.getVersionDetails();
  try {
    const result = await otaService.checkForUpdate(overrideUrl);
    lastCheckCache = result;
    return result;
  } catch (err) {
    const fallbackResult = {
      success: false,
      currentVersion: current.version,
      latestVersion: current.version,
      updateAvailable: false,
      error: err.message,
      lastChecked: new Date().toISOString()
    };
    lastCheckCache = fallbackResult;
    return fallbackResult;
  }
}

async function applyUpdate(options = {}) {
  const patchUrl = options.patchUrl || (lastCheckCache && lastCheckCache.patchUrl);
  const targetVersion = options.targetVersion || (lastCheckCache && lastCheckCache.latestVersion);
  const sha256 = options.sha256 || (lastCheckCache && lastCheckCache.sha256);
  const signatureEd25519 = options.signatureEd25519 || (lastCheckCache && lastCheckCache.signatureEd25519);

  if (!patchUrl) {
    throw new Error('No valid patch URL provided for software update.');
  }

  return otaService.applyUpdate({
    downloadUrl: patchUrl,
    patchUrl,
    targetVersion,
    sha256,
    signatureEd25519,
    manifest: lastCheckCache
  });
}

module.exports = {
  getCurrentVersion,
  compareVersions,
  checkForUpdates,
  applyUpdate
};

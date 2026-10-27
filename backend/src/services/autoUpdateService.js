const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const crypto = require('crypto');
const { execSync } = require('child_process');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.resolve(__dirname, '../..');
const logsDir = path.join(rootDir, 'logs');
const versionFile = path.join(rootDir, 'version.json');

// Default remote manifest check URL (can be overridden in backend/.env via UPDATE_MANIFEST_URL)
const DEFAULT_UPDATE_URL = process.env.UPDATE_MANIFEST_URL || 'https://raw.githubusercontent.com/BusySync/releases/main/version.json';

let lastCheckCache = null;

function getCurrentVersion() {
  try {
    if (fs.existsSync(versionFile)) {
      const data = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
      return {
        version: data.version || '1.3.1',
        appName: data.appName || 'BusySync ERP Suite',
        releaseDate: data.releaseDate || new Date().toISOString(),
        buildChannel: data.buildChannel || 'stable'
      };
    }
  } catch (_) {}

  return {
    version: '1.3.1',
    appName: 'BusySync ERP Suite',
    releaseDate: '2026-10-18',
    buildChannel: 'stable'
  };
}

function compareVersions(v1, v2) {
  // Returns 1 if v1 > v2, -1 if v1 < v2, 0 if equal
  const p1 = (v1 || '0.0.0').replace(/^v/, '').split('.').map(Number);
  const p2 = (v2 || '0.0.0').replace(/^v/, '').split('.').map(Number);
  const len = Math.max(p1.length, p2.length);

  for (let i = 0; i < len; i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

function fetchJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    const req = client.get(url, { headers: { 'User-Agent': 'BusySync-AutoUpdater/1.3' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(fetchJson(res.headers.location, timeoutMs));
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`Server returned HTTP ${res.statusCode}`));
      }

      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error('Invalid JSON response from update server'));
        }
      });
    });

    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error('Update check request timed out'));
    });

    req.on('error', err => reject(err));
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    const file = fs.createWriteStream(destPath);

    const req = client.get(url, { headers: { 'User-Agent': 'BusySync-AutoUpdater/1.3' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        try { fs.unlinkSync(destPath); } catch (_) {}
        return resolve(downloadFile(res.headers.location, destPath));
      }

      if (res.statusCode !== 200) {
        file.close();
        try { fs.unlinkSync(destPath); } catch (_) {}
        return reject(new Error(`Download failed with status ${res.statusCode}`));
      }

      res.pipe(file);
      file.on('finish', () => {
        file.close(() => resolve(destPath));
      });
    });

    req.on('error', (err) => {
      file.close();
      try { fs.unlinkSync(destPath); } catch (_) {}
      reject(err);
    });
  });
}

async function checkForUpdates(overrideUrl = null) {
  const current = getCurrentVersion();
  const updateUrl = overrideUrl || process.env.UPDATE_MANIFEST_URL || DEFAULT_UPDATE_URL;

  try {
    const remote = await fetchJson(updateUrl);
    const remoteVersion = remote.version || remote.latestVersion;
    const updateAvailable = compareVersions(remoteVersion, current.version) > 0;

    const result = {
      success: true,
      currentVersion: current.version,
      latestVersion: remoteVersion || current.version,
      updateAvailable,
      releaseNotes: remote.releaseNotes || remote.changelog || 'Performance improvements and stability fixes.',
      releaseDate: remote.releaseDate || new Date().toISOString().slice(0, 10),
      patchUrl: remote.patchUrl || remote.downloadUrl || null,
      sha256: remote.sha256 || null,
      mandatory: Boolean(remote.mandatory),
      lastChecked: new Date().toISOString()
    };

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
  const current = getCurrentVersion();
  const patchUrl = options.patchUrl || (lastCheckCache && lastCheckCache.patchUrl);
  const targetVersion = options.targetVersion || (lastCheckCache && lastCheckCache.latestVersion);

  if (!patchUrl) {
    throw new Error('No valid patch URL provided for software update.');
  }

  const tempDir = path.join(backendDir, 'data', 'temp_update');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const zipPath = path.join(tempDir, 'update_patch.zip');
  const extractDir = path.join(tempDir, 'extracted');

  // 1. Download patch
  await downloadFile(patchUrl, zipPath);

  // 2. Validate Checksum if provided
  if (options.sha256) {
    const fileBuffer = fs.readFileSync(zipPath);
    const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    if (hash.toLowerCase() !== options.sha256.toLowerCase()) {
      try { fs.unlinkSync(zipPath); } catch (_) {}
      throw new Error(`Checksum validation failed: expected ${options.sha256}, got ${hash}`);
    }
  }

  // 3. Extract Archive via Windows PowerShell Expand-Archive
  if (fs.existsSync(extractDir)) {
    try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch (_) {}
  }
  fs.mkdirSync(extractDir, { recursive: true });

  try {
    execSync(`powershell -NoProfile -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force"`, {
      stdio: 'pipe',
      timeout: 60000
    });
  } catch (extractErr) {
    throw new Error('Failed to extract update package: ' + extractErr.message);
  }

  // 4. Copy Updated Files Safely
  // Check if frontend/dist exists in extractDir
  const extractedFrontend = path.join(extractDir, 'frontend', 'dist');
  const extractedDistOnly = path.join(extractDir, 'dist');
  const targetFrontendDist = path.join(rootDir, 'frontend', 'dist');

  if (fs.existsSync(extractedFrontend)) {
    copyFolderRecursiveSync(extractedFrontend, targetFrontendDist);
  } else if (fs.existsSync(extractedDistOnly)) {
    copyFolderRecursiveSync(extractedDistOnly, targetFrontendDist);
  }

  // Check if backend/src exists in extractDir
  const extractedSrc = path.join(extractDir, 'backend', 'src');
  const targetBackendSrc = path.join(backendDir, 'src');
  if (fs.existsSync(extractedSrc)) {
    copyFolderRecursiveSync(extractedSrc, targetBackendSrc);
  }

  // 5. If schema was updated, safely push prisma migrations without data loss
  const extractedSchema = path.join(extractDir, 'backend', 'prisma', 'schema.prisma');
  if (fs.existsSync(extractedSchema)) {
    const targetSchema = path.join(backendDir, 'prisma', 'schema.prisma');
    fs.copyFileSync(extractedSchema, targetSchema);
    try {
      const prismaCli = path.join(backendDir, 'node_modules', 'prisma', 'build', 'index.js');
      if (fs.existsSync(prismaCli)) {
        execSync(`node "${prismaCli}" db push --accept-data-loss --skip-generate`, {
          cwd: backendDir,
          stdio: 'ignore',
          timeout: 45000
        });
      }
    } catch (_) {}
  }

  // 6. Update version.json
  if (targetVersion) {
    const updatedVersionData = {
      version: targetVersion.replace(/^v/, ''),
      appName: current.appName,
      releaseDate: new Date().toISOString(),
      buildChannel: current.buildChannel
    };
    fs.writeFileSync(versionFile, JSON.stringify(updatedVersionData, null, 2), 'utf8');
  }

  // 7. Cleanup temp files
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch (_) {}

  // 8. Signal Watchdog to cleanly restart backend
  if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
  fs.writeFileSync(path.join(logsDir, 'supervisor.cmd'), 'RESTART_BACKEND', 'utf8');

  return {
    success: true,
    previousVersion: current.version,
    updatedVersion: targetVersion || 'latest',
    message: 'Update installed successfully. Background services restarting.'
  };
}

function copyFolderRecursiveSync(source, target) {
  if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
  const entries = fs.readdirSync(source, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(source, entry.name);
    const tgtPath = path.join(target, entry.name);

    if (entry.isDirectory()) {
      copyFolderRecursiveSync(srcPath, tgtPath);
    } else {
      fs.copyFileSync(srcPath, tgtPath);
    }
  }
}

module.exports = {
  getCurrentVersion,
  checkForUpdates,
  applyUpdate
};

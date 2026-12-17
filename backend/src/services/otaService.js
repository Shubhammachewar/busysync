'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { execSync, spawn } = require('child_process');
const archiver = require('archiver');
const yauzl = require('yauzl');
const licenseService = require('./licenseService');

// Authoritative runtime directories and root files eligible for client patch delivery
const PATCH_RUNTIME_DIRS = [
  'frontend/dist',
  'backend/src',
  'backend/AdvPack',
  'backend/Tally',
  'backend/Vyapar',
  'backend/Marg',
  'backend/MyBillBook',
  'backend/UniversalSync',
  'backend/scripts',
  'backend/bin',
  'backend/assets'
];

const PATCH_RUNTIME_FILES = [
  'backend/prisma/schema.prisma',
  'backend/package.json',
  'backend/index.js',
  'watchdog.js',
  'start.bat',
  'stop.bat',
  'start_hidden.vbs'
];

const PROTECTED_SEGMENTS = new Set([
  '.git',
  'node_modules',
  'backups',
  'data',
  'logs',
  'uploads',
  'releases',
  'dist_installer',
  'auto_backups',
  'baileys_auth',
  'temp_reports',
  'tests'
]);

const MAX_RELEASE_HISTORY = 30;
const MAX_FLEET_MACHINES = 500;

function toPosix(relPath) {
  return String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

/**
 * Blocks any path targeting user databases, secrets, private authority keys,
 * logs, or runtime uploads from ever being packaged into or overwritten by a patch.
 */
function isProtectedRelPath(relPath) {
  const posix = toPosix(relPath);
  if (!posix || posix.includes('..') || /^[a-zA-Z]:/.test(posix)) return true;
  const parts = posix.split('/');
  const baseName = parts[parts.length - 1].toLowerCase();

  for (let i = 0; i < parts.length - 1; i++) {
    if (PROTECTED_SEGMENTS.has(parts[i])) return true;
  }
  if (PROTECTED_SEGMENTS.has(baseName)) return true;

  if (
    baseName === '.env' ||
    baseName.startsWith('.env.') ||
    baseName.startsWith('.license_authority') ||
    baseName.endsWith('.db') ||
    baseName.endsWith('.db-wal') ||
    baseName.endsWith('.db-shm') ||
    baseName.endsWith('.key') ||
    baseName.endsWith('.pem') ||
    baseName === 'license.key' ||
    baseName === 'ota_config.json' ||
    baseName === 'ota_fleet_telemetry.json' ||
    baseName === 'pending_patch_verify.json' ||
    baseName === '.ota_github_secret.json'
  ) {
    return true;
  }
  return false;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function copyFileEnsuringDir(src, dest) {
  const parent = path.dirname(dest);
  if (!fs.existsSync(parent)) fs.mkdirSync(parent, { recursive: true });
  fs.copyFileSync(src, dest);
}

function resolveInsideRoot(rootDir, relPath) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, toPosix(relPath));
  const prefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(prefix)) {
    throw new Error(`Unsafe path outside BusySync root rejected: ${relPath}`);
  }
  return resolvedTarget;
}

function buildManifestSignaturePayload(manifest) {
  const targets = Array.isArray(manifest.targetClients) ? [...manifest.targetClients].sort().join(',') : '';
  return [
    String(manifest.version || ''),
    String(manifest.channel || 'stable'),
    String(manifest.patchMode || 'FULL'),
    String(manifest.baseVersion || ''),
    String(manifest.sha256 || ''),
    String(manifest.sizeBytes || 0),
    String(manifest.targetSoftware || 'ALL'),
    targets,
    String(manifest.fileName || ''),
    String(manifest.releaseDate || '')
  ].join('|');
}

class OtaService {
  constructor(options = {}) {
    this.rootDir = options.rootDir
      ? path.resolve(options.rootDir)
      : path.resolve(__dirname, '..', '..', '..');
    this.backendDir = path.join(this.rootDir, 'backend');
    this.frontendDir = path.join(this.rootDir, 'frontend');
    this.releasesDir = path.join(this.rootDir, 'releases', 'ota');
    this.snapshotsDir = path.join(this.releasesDir, 'snapshots');
    this.dataDir = path.join(this.backendDir, 'data');
    this.backupsDir = path.join(this.rootDir, 'backups');
    this.versionFile = path.join(this.rootDir, 'version.json');
    this.configFile = path.join(this.dataDir, 'ota_config.json');
    this.githubSecretFile = path.join(this.dataDir, '.ota_github_secret.json');
    this.fleetFile = path.join(this.dataDir, 'ota_fleet_telemetry.json');
    this.pendingVerifyFile = path.join(this.dataDir, 'pending_patch_verify.json');

    this.ensureDirectories();
    this.ensureVersionFile();
  }

  ensureDirectories() {
    for (const dir of [this.releasesDir, this.snapshotsDir, this.dataDir, this.backupsDir]) {
      if (!fs.existsSync(dir)) {
        try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
      }
    }
  }

  ensureVersionFile() {
    if (!fs.existsSync(this.versionFile)) {
      let initialVersion = '1.3.1';
      try {
        const pkg = JSON.parse(fs.readFileSync(path.join(this.frontendDir, 'package.json'), 'utf8'));
        if (pkg.version) initialVersion = pkg.version;
      } catch (_) {}
      const defaultData = {
        version: initialVersion,
        appName: 'BusySync ERP & Agricultural Suite',
        releaseDate: new Date().toISOString(),
        buildChannel: 'stable'
      };
      fs.writeFileSync(this.versionFile, JSON.stringify(defaultData, null, 2), 'utf8');
    }
  }

  getVersionDetails() {
    try {
      if (fs.existsSync(this.versionFile)) {
        const data = JSON.parse(fs.readFileSync(this.versionFile, 'utf8'));
        return {
          version: data.version || '1.3.1',
          appName: data.appName || 'BusySync ERP & Agricultural Suite',
          releaseDate: data.releaseDate || new Date().toISOString(),
          buildChannel: data.buildChannel || 'stable'
        };
      }
    } catch (_) {}
    return {
      version: '1.3.1',
      appName: 'BusySync ERP & Agricultural Suite',
      releaseDate: new Date().toISOString(),
      buildChannel: 'stable'
    };
  }

  getCurrentVersion() {
    return this.getVersionDetails().version;
  }

  getLocalIpAddress() {
    try {
      const interfaces = os.networkInterfaces();
      for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
          if (iface.family === 'IPv4' && !iface.internal) {
            return iface.address;
          }
        }
      }
    } catch (_) {}
    return '127.0.0.1';
  }

  getConfig() {
    const defaultHost = `http://${this.getLocalIpAddress()}:3001`;
    const defaults = {
      masterUrl: process.env.UPDATE_MANIFEST_URL || defaultHost,
      publicHubUrl: process.env.BUSYSYNC_PATCH_HUB_URL || '',
      hostingMode: 'LOCAL_LAN', // LOCAL_LAN | CLOUDFLARE_TUNNEL | CUSTOM_HTTPS | GITHUB_RELEASES
      githubRepo: '',
      autoCheck: true,
      autoDownload: false,
      lastChecked: null,
      channel: 'stable',
      requireSignedPatch: false
    };
    try {
      if (fs.existsSync(this.configFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
        return { ...defaults, ...parsed };
      }
    } catch (_) {}
    return defaults;
  }

  saveConfig(newConfig = {}) {
    const current = this.getConfig();
    const cleaned = { ...newConfig };
    delete cleaned.githubToken;
    if (typeof cleaned.masterUrl === 'string') cleaned.masterUrl = cleaned.masterUrl.trim();
    if (typeof cleaned.publicHubUrl === 'string') cleaned.publicHubUrl = cleaned.publicHubUrl.trim().replace(/\/+$/, '');
    if (typeof cleaned.githubRepo === 'string') cleaned.githubRepo = this.normalizeGithubRepo(cleaned.githubRepo);
    const updated = { ...current, ...cleaned };
    fs.writeFileSync(this.configFile, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  }

  normalizeGithubRepo(rawRepo = '') {
    const trimmed = String(rawRepo || '')
      .trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    if (!trimmed) return '';
    if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
      throw new Error('GitHub repository must be in "owner/repo" format (e.g. acme/busysync-releases).');
    }
    return trimmed;
  }

  getGithubToken() {
    try {
      if (process.env.GITHUB_RELEASE_TOKEN) {
        return String(process.env.GITHUB_RELEASE_TOKEN).trim();
      }
      if (fs.existsSync(this.githubSecretFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.githubSecretFile, 'utf8'));
        return String(parsed?.githubToken || '').trim();
      }
    } catch (_) {}
    return '';
  }

  saveGithubToken(token) {
    const clean = String(token || '').trim();
    if (!clean) return false;
    fs.writeFileSync(this.githubSecretFile, JSON.stringify({
      githubToken: clean,
      updatedAt: new Date().toISOString()
    }, null, 2), 'utf8');
    return true;
  }

  getLatestManifest() {
    const manifestPath = path.join(this.releasesDir, 'latest_manifest.json');
    if (!fs.existsSync(manifestPath)) return null;
    try {
      return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (err) {
      console.error('[OtaService] Failed reading manifest:', err.message);
      return null;
    }
  }

  getHistory() {
    const historyPath = path.join(this.releasesDir, 'history.json');
    if (!fs.existsSync(historyPath)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  compareVersions(v1, v2) {
    const p1 = String(v1 || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    const p2 = String(v2 || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    const len = Math.max(p1.length, p2.length);
    for (let i = 0; i < len; i++) {
      if ((p1[i] || 0) > (p2[i] || 0)) return 1;
      if ((p1[i] || 0) < (p2[i] || 0)) return -1;
    }
    return 0;
  }

  isNewerVersion(candidate, current) {
    if (!candidate || !current) return false;
    return this.compareVersions(candidate, current) > 0;
  }

  isMasterAuthority() {
    try {
      return Boolean(licenseService.isMasterAuthority());
    } catch (_) {
      return false;
    }
  }

  signManifest(manifest) {
    try {
      if (!licenseService.hasMasterKeys || !licenseService.hasMasterKeys()) return null;
      const privPem = licenseService.getAuthorityPrivateKey();
      if (!privPem) return null;
      const payload = buildManifestSignaturePayload(manifest);
      const privKey = crypto.createPrivateKey(privPem);
      return crypto.sign(null, Buffer.from(payload, 'utf8'), privKey).toString('base64url');
    } catch (err) {
      console.warn('[OtaService] Manifest signing skipped:', err.message);
      return null;
    }
  }

  verifyManifestSignature(manifest) {
    if (!manifest || !manifest.signatureEd25519) {
      return { verified: false, signed: false, reason: 'No cryptographic signature present on manifest' };
    }
    try {
      const pubPem = licenseService.getAuthorityPublicKey();
      if (!pubPem) {
        return { verified: false, signed: true, reason: 'Authority public key unavailable for verification' };
      }
      const payload = buildManifestSignaturePayload(manifest);
      const pubKey = crypto.createPublicKey(pubPem);
      const sigBuf = Buffer.from(String(manifest.signatureEd25519), 'base64url');
      const ok = crypto.verify(null, Buffer.from(payload, 'utf8'), pubKey, sigBuf);
      return {
        verified: ok,
        signed: true,
        reason: ok ? 'Verified with BusySync Ed25519 Authority Key' : 'Signature mismatch — patch may be tampered'
      };
    } catch (err) {
      return { verified: false, signed: true, reason: `Signature check failed: ${err.message}` };
    }
  }

  /**
   * Collects all eligible runtime files across frontend/dist, backend/*, and root launch scripts.
   * Returns Map<relPosixPath, { absPath, sha256, size }>
   */
  collectPatchFileMap() {
    const fileMap = new Map();

    const walk = (absDir) => {
      if (!fs.existsSync(absDir)) return;
      const entries = fs.readdirSync(absDir, { withFileTypes: true });
      for (const entry of entries) {
        const absPath = path.join(absDir, entry.name);
        const relPosix = toPosix(path.relative(this.rootDir, absPath));
        if (isProtectedRelPath(relPosix)) continue;
        if (entry.isDirectory()) {
          walk(absPath);
        } else if (entry.isFile()) {
          const stat = fs.statSync(absPath);
          fileMap.set(relPosix, {
            absPath,
            size: stat.size,
            sha256: sha256File(absPath)
          });
        }
      }
    };

    for (const relDir of PATCH_RUNTIME_DIRS) {
      walk(path.join(this.rootDir, relDir));
    }

    for (const relFile of PATCH_RUNTIME_FILES) {
      const absPath = path.join(this.rootDir, relFile);
      const relPosix = toPosix(relFile);
      if (fs.existsSync(absPath) && !isProtectedRelPath(relPosix)) {
        const stat = fs.statSync(absPath);
        if (stat.isFile()) {
          fileMap.set(relPosix, {
            absPath,
            size: stat.size,
            sha256: sha256File(absPath)
          });
        }
      }
    }

    return fileMap;
  }

  getSnapshotPath(version) {
    const clean = String(version || '').replace(/^v/i, '').trim().replace(/[^a-zA-Z0-9._-]/g, '');
    return path.join(this.snapshotsDir, `v${clean}.json`);
  }

  readSnapshot(version) {
    if (!version) return null;
    const p = this.getSnapshotPath(version);
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch (_) {
      return null;
    }
  }

  saveSnapshot(version, fileMap) {
    const files = {};
    for (const [relPath, info] of fileMap.entries()) {
      files[relPath] = { sha256: info.sha256, size: info.size };
    }
    const payload = {
      version: String(version).replace(/^v/i, '').trim(),
      createdAt: new Date().toISOString(),
      totalFiles: fileMap.size,
      files
    };
    fs.writeFileSync(this.getSnapshotPath(version), JSON.stringify(payload), 'utf8');
  }

  getAvailableSnapshotVersions() {
    if (!fs.existsSync(this.snapshotsDir)) return [];
    return fs.readdirSync(this.snapshotsDir)
      .filter(f => /^v.+\.json$/i.test(f))
      .map(f => f.replace(/^v/i, '').replace(/\.json$/i, ''))
      .sort((a, b) => this.compareVersions(b, a));
  }

  /**
   * Previews changed, added, and deleted runtime files against a base snapshot version.
   */
  previewChanges({ baseVersion = null } = {}) {
    const currentFiles = this.collectPatchFileMap();
    const resolvedBase = baseVersion
      ? String(baseVersion).replace(/^v/i, '').trim()
      : (this.getAvailableSnapshotVersions()[0] || null);
    const snapshot = resolvedBase ? this.readSnapshot(resolvedBase) : null;

    const addedFiles = [];
    const modifiedFiles = [];
    const deletedFiles = [];
    let fullBytes = 0;
    let deltaBytes = 0;

    for (const [relPath, info] of currentFiles.entries()) {
      fullBytes += info.size;
      if (!snapshot || !snapshot.files[relPath]) {
        addedFiles.push(relPath);
        deltaBytes += info.size;
      } else if (snapshot.files[relPath].sha256 !== info.sha256) {
        modifiedFiles.push(relPath);
        deltaBytes += info.size;
      }
    }

    if (snapshot && snapshot.files) {
      for (const prevPath of Object.keys(snapshot.files)) {
        if (!currentFiles.has(prevPath) && !isProtectedRelPath(prevPath)) {
          deletedFiles.push(prevPath);
        }
      }
    }

    return {
      hasSnapshot: Boolean(snapshot),
      baseVersion: snapshot ? resolvedBase : null,
      totalTrackedFiles: currentFiles.size,
      addedFiles,
      modifiedFiles,
      deletedFiles,
      changedCount: addedFiles.length + modifiedFiles.length + deletedFiles.length,
      estimatedFullMb: (fullBytes / (1024 * 1024)).toFixed(2),
      estimatedDeltaMb: (deltaBytes / (1024 * 1024)).toFixed(2)
    };
  }

  /**
   * Master PC: Builds a signed Full or Delta OTA patch archive and updates manifest/history/snapshot.
   */
  async publishRelease({
    version,
    releaseNotes = '',
    buildFrontend = false,
    channel = 'stable',
    patchMode = 'AUTO', // AUTO | FULL | DELTA
    baseVersion = null,
    mandatory = false,
    minVersion = null,
    targetSoftware = 'ALL', // ALL | BUSY | ADV | TALLY
    targetClients = [],
    restartMode = 'RESTART_ALL',
    publicHubUrl = null
  }) {
    if (!version || typeof version !== 'string') {
      throw new Error('Valid release version number is required (e.g. 1.3.5)');
    }

    const cleanVer = version.replace(/^v/i, '').trim();
    if (!/^\d+\.\d+\.\d+([.-][a-zA-Z0-9]+)?$/.test(cleanVer)) {
      throw new Error('Version must follow semantic versioning (e.g. 1.3.5)');
    }

    if (buildFrontend) {
      console.log('[OtaService] Compiling frontend bundle before packaging patch...');
      execSync('npm.cmd run build', { cwd: this.frontendDir, stdio: 'pipe', timeout: 120000 });
    }

    const frontendDistSrc = path.join(this.frontendDir, 'dist', 'index.html');
    if (!fs.existsSync(frontendDistSrc)) {
      throw new Error('Frontend dist/index.html not found. Enable "Rebuild frontend" or run vite build first.');
    }

    const currentMap = this.collectPatchFileMap();
    if (currentMap.size === 0) {
      throw new Error('No runtime files discovered to package into release archive.');
    }

    const requestedMode = String(patchMode || 'AUTO').toUpperCase();
    const diff = this.previewChanges({ baseVersion });
    const canDelta = diff.hasSnapshot && diff.baseVersion && diff.baseVersion !== cleanVer;
    const effectiveMode = (requestedMode === 'FULL' || !canDelta) ? 'FULL' : 'DELTA';

    const selectedEntries = [];
    for (const [relPath, info] of currentMap.entries()) {
      if (effectiveMode === 'FULL' || diff.addedFiles.includes(relPath) || diff.modifiedFiles.includes(relPath)) {
        selectedEntries.push({ relPath, absPath: info.absPath });
      }
    }

    if (effectiveMode === 'DELTA' && selectedEntries.length === 0 && diff.deletedFiles.length === 0) {
      throw new Error(`No runtime changes detected since base v${diff.baseVersion}. Bump build artifacts or publish a FULL package.`);
    }

    const timestamp = new Date().toISOString();
    const zipFileName = effectiveMode === 'DELTA'
      ? `BusySync_Patch_v${cleanVer}_from_v${diff.baseVersion}.zip`
      : `BusySync_OTA_v${cleanVer}.zip`;
    const targetZipPath = path.join(this.releasesDir, zipFileName);

    const normalizedTargets = Array.isArray(targetClients)
      ? targetClients.map(c => String(c || '').trim()).filter(Boolean)
      : [];

    const requiresSchemaPush = selectedEntries.some(e => e.relPath === 'backend/prisma/schema.prisma');
    const newVersionPayload = {
      version: cleanVer,
      appName: 'BusySync ERP & Agricultural Suite',
      releaseDate: timestamp,
      buildChannel: channel
    };

    const patchMetadata = {
      version: cleanVer,
      patchMode: effectiveMode,
      baseVersion: effectiveMode === 'DELTA' ? diff.baseVersion : null,
      deletedFiles: effectiveMode === 'DELTA' ? diff.deletedFiles : [],
      changedFilesCount: selectedEntries.length,
      requiresSchemaPush,
      restartMode: restartMode || 'RESTART_ALL',
      channel,
      mandatory: Boolean(mandatory),
      minVersion: minVersion ? String(minVersion).replace(/^v/i, '').trim() : null,
      targetSoftware: String(targetSoftware || 'ALL').toUpperCase(),
      targetClients: normalizedTargets,
      releaseDate: timestamp,
      releaseNotes: releaseNotes || `BusySync ${effectiveMode.toLowerCase()} update v${cleanVer}`
    };

    await this.writeArchiveZip(targetZipPath, selectedEntries, {
      'version.json': JSON.stringify(newVersionPayload, null, 2),
      'patch_metadata.json': JSON.stringify(patchMetadata, null, 2)
    });

    const stat = fs.statSync(targetZipPath);
    const sizeBytes = stat.size;
    const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
    const sha256 = sha256File(targetZipPath);

    const manifest = {
      version: cleanVer,
      releaseDate: timestamp,
      releaseNotes: patchMetadata.releaseNotes,
      channel,
      patchMode: effectiveMode,
      baseVersion: patchMetadata.baseVersion,
      minVersion: patchMetadata.minVersion,
      mandatory: Boolean(mandatory),
      targetSoftware: patchMetadata.targetSoftware,
      targetClients: normalizedTargets,
      requiresSchemaPush,
      restartMode: patchMetadata.restartMode,
      changedFilesCount: selectedEntries.length,
      deletedFilesCount: patchMetadata.deletedFiles.length,
      sha256,
      sizeBytes,
      sizeMb,
      fileName: zipFileName,
      downloadUrl: `/api/ota/download/${encodeURIComponent(zipFileName)}`
    };

    const sig = this.signManifest(manifest);
    if (sig) {
      manifest.signatureEd25519 = sig;
      manifest.signedBy = 'BusySync Ed25519 Authority';
    }

    // Save snapshot for future delta builds
    this.saveSnapshot(cleanVer, currentMap);

    // Update latest_manifest.json when publishing general release or first release
    const existingLatest = this.getLatestManifest();
    if (
      !existingLatest ||
      channel === 'stable' ||
      channel === 'hotfix' ||
      normalizedTargets.length === 0
    ) {
      fs.writeFileSync(path.join(this.releasesDir, 'latest_manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
    }

    const history = this.getHistory();
    const updatedHistory = [manifest, ...history.filter(h => h.version !== cleanVer || h.fileName !== zipFileName)].slice(0, MAX_RELEASE_HISTORY);
    fs.writeFileSync(path.join(this.releasesDir, 'history.json'), JSON.stringify(updatedHistory, null, 2), 'utf8');
    fs.writeFileSync(this.versionFile, JSON.stringify(newVersionPayload, null, 2), 'utf8');

    if (publicHubUrl !== null && typeof publicHubUrl === 'string') {
      this.saveConfig({ publicHubUrl });
    }

    return {
      success: true,
      message: `${effectiveMode === 'DELTA' ? 'Delta Patch' : 'Full Release'} v${cleanVer} (${sizeMb} MB, ${selectedEntries.length} files) published!`,
      manifest
    };
  }

  writeArchiveZip(destZipPath, fileEntries, virtualJsonFiles = {}) {
    return new Promise((resolve, reject) => {
      const output = fs.createWriteStream(destZipPath);
      const failAndClose = (err) => {
        try { output.destroy(); } catch (_) {}
        reject(err);
      };

      let archive;
      try {
        const opts = { zlib: { level: 6 } };
        if (typeof archiver === 'function') archive = archiver('zip', opts);
        else if (archiver.ZipArchive) archive = new archiver.ZipArchive(opts);
        else if (archiver.create) archive = archiver.create('zip', opts);
        else throw new Error('No zip archiver constructor found');
      } catch (err) {
        return failAndClose(err);
      }

      output.on('close', () => resolve(destZipPath));
      output.on('error', reject);
      archive.on('warning', err => {
        if (err.code !== 'ENOENT') failAndClose(err);
      });
      archive.on('error', failAndClose);

      archive.pipe(output);
      for (const entry of fileEntries) {
        archive.file(entry.absPath, { name: entry.relPath });
      }
      for (const [virtName, content] of Object.entries(virtualJsonFiles)) {
        archive.append(Buffer.from(content, 'utf8'), { name: virtName });
      }
      archive.finalize();
    });
  }

  deleteRelease(version) {
    const clean = String(version || '').replace(/^v/i, '').trim();
    const history = this.getHistory();
    const match = history.find(h => h.version === clean);
    if (!match) {
      throw new Error(`Release v${clean} was not found in history.`);
    }

    if (match.fileName) {
      const filePath = path.join(this.releasesDir, path.basename(match.fileName));
      try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch (_) {}
    }

    const snapPath = this.getSnapshotPath(clean);
    try { if (fs.existsSync(snapPath)) fs.unlinkSync(snapPath); } catch (_) {}

    const updatedHistory = history.filter(h => h.version !== clean);
    fs.writeFileSync(path.join(this.releasesDir, 'history.json'), JSON.stringify(updatedHistory, null, 2), 'utf8');

    const latest = this.getLatestManifest();
    if (latest && latest.version === clean) {
      const latestPath = path.join(this.releasesDir, 'latest_manifest.json');
      if (updatedHistory.length > 0) {
        fs.writeFileSync(latestPath, JSON.stringify(updatedHistory[0], null, 2), 'utf8');
      } else {
        try { if (fs.existsSync(latestPath)) fs.unlinkSync(latestPath); } catch (_) {}
      }
    }

    return { success: true, message: `Release v${clean} deleted.` };
  }

  /**
   * Matches client machine context against published releases (channel, targeting, minVersion, delta compatibility).
   */
  selectEligibleManifest(context = {}) {
    const {
      currentVersion = null,
      channel = 'stable',
      hwid = '',
      clientName = '',
      software = 'ALL'
    } = context;

    const history = this.getHistory();
    const latest = this.getLatestManifest();
    const candidates = history.length > 0 ? history : (latest ? [latest] : []);
    if (candidates.length === 0) return null;

    const normChan = String(channel || 'stable').toLowerCase();
    const normSw = String(software || 'ALL').toUpperCase();
    const normHwid = String(hwid || '').trim().toUpperCase();
    const normClient = String(clientName || '').trim().toLowerCase();

    const eligible = candidates.filter(m => {
      if (!m || !m.version) return false;

      // Channel matching: hotfix applies to all; beta clients see stable+beta+hotfix; stable sees stable+hotfix
      const rChan = String(m.channel || 'stable').toLowerCase();
      if (rChan !== 'hotfix') {
        if (normChan === 'stable' && rChan !== 'stable') return false;
        if (normChan === 'beta' && !['stable', 'beta'].includes(rChan)) return false;
      }

      // Software target filter
      const rSw = String(m.targetSoftware || 'ALL').toUpperCase();
      if (rSw !== 'ALL' && normSw !== 'ALL' && rSw !== normSw) return false;

      // Target specific HWIDs or Client Names
      if (Array.isArray(m.targetClients) && m.targetClients.length > 0) {
        const matchedTarget = m.targetClients.some(t => {
          const cleanT = String(t || '').trim();
          return (normHwid && cleanT.toUpperCase() === normHwid) ||
            (normClient && cleanT.toLowerCase() === normClient);
        });
        if (!matchedTarget) return false;
      }

      // Minimum base version requirement
      if (m.minVersion && currentVersion && this.compareVersions(currentVersion, m.minVersion) < 0) {
        return false;
      }

      // Delta patches require the client to be on the exact baseVersion
      if (m.patchMode === 'DELTA' && m.baseVersion && currentVersion) {
        if (this.compareVersions(currentVersion, m.baseVersion) !== 0) {
          return false;
        }
      }

      return true;
    });

    if (eligible.length === 0) return null;
    eligible.sort((a, b) => this.compareVersions(b.version, a.version));
    return eligible[0];
  }

  resolveEffectiveHubUrl(overrideUrl = null) {
    if (overrideUrl && typeof overrideUrl === 'string' && overrideUrl.trim()) {
      return overrideUrl.trim().replace(/\/+$/, '');
    }
    const config = this.getConfig();
    if (config.hostingMode === 'GITHUB_RELEASES' && config.githubRepo) {
      return `https://github.com/${config.githubRepo}/releases/latest/download/manifest.json`;
    }
    if (config.publicHubUrl && /^https?:\/\//i.test(config.publicHubUrl)) {
      return config.publicHubUrl.replace(/\/+$/, '');
    }
    if (config.masterUrl && /^https?:\/\//i.test(config.masterUrl)) {
      return config.masterUrl.replace(/\/+$/, '');
    }
    if (process.env.UPDATE_MANIFEST_URL) {
      return process.env.UPDATE_MANIFEST_URL.trim().replace(/\/+$/, '');
    }
    return `http://localhost:${process.env.PORT || 3001}`;
  }

  getClientIdentity() {
    let hwid = '';
    let clientName = os.hostname();
    try {
      hwid = licenseService.getMachineHwid();
      const lic = licenseService.getActiveLicense();
      if (lic?.clientName) clientName = lic.clientName;
    } catch (_) {}
    return { hwid, clientName };
  }

  /**
   * Client PC: Check configured Hub URL for eligible updates and send non-blocking telemetry beacon.
   */
  async checkForUpdate(overrideMasterUrl = null, options = {}) {
    const config = this.getConfig();
    const rawTarget = (overrideMasterUrl || '').trim();
    const currentVersion = this.getCurrentVersion();
    const channel = options.channel || config.channel || 'stable';
    const software = options.software || 'ALL';
    const { hwid, clientName } = this.getClientIdentity();

    let hubBase = this.resolveEffectiveHubUrl(rawTarget);
    const isDirectManifestJson = /\.json(\?|$)/i.test(hubBase);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 7000);

    try {
      let manifestUrl = hubBase;
      if (!isDirectManifestJson) {
        const params = new URLSearchParams({
          currentVersion,
          channel,
          software,
          hwid,
          clientName
        });
        manifestUrl = `${hubBase}/api/ota/manifest?${params.toString()}`;
      } else {
        hubBase = hubBase.replace(/\/[^/]+$/, '');
      }

      const res = await fetch(manifestUrl, {
        headers: { 'User-Agent': `BusySync-PatchAgent/${currentVersion}` },
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (res.status === 404) {
        return {
          success: true,
          checkedAt: new Date().toISOString(),
          lastChecked: new Date().toISOString(),
          updateAvailable: false,
          currentVersion,
          latestVersion: currentVersion,
          channel,
          masterUrl: rawTarget || hubBase,
          message: 'No matching release available on the Patch Hub yet.'
        };
      }
      if (!res.ok) {
        throw new Error(`Hub responded with HTTP ${res.status}`);
      }

      const manifest = await res.json();
      const latestVersion = manifest?.version || manifest?.latestVersion;
      if (!latestVersion) {
        return {
          success: true,
          checkedAt: new Date().toISOString(),
          lastChecked: new Date().toISOString(),
          updateAvailable: false,
          currentVersion,
          latestVersion: currentVersion,
          masterUrl: rawTarget || hubBase,
          message: 'No active release manifest published.'
        };
      }

      const updateAvailable = this.isNewerVersion(latestVersion, currentVersion);
      const sigStatus = this.verifyManifestSignature(manifest);

      const relDownload = manifest.downloadUrl || manifest.patchUrl || '/api/ota/download';
      const fullDownloadUrl = /^https?:\/\//i.test(relDownload)
        ? relDownload
        : `${hubBase}${relDownload.startsWith('/') ? '' : '/'}${relDownload}`;

      this.saveConfig({
        lastChecked: new Date().toISOString(),
        ...(rawTarget ? { masterUrl: rawTarget } : {})
      });

      // Fire-and-forget telemetry check-in to Hub
      this.sendTelemetryToHub(hubBase, {
        hwid,
        clientName,
        currentVersion,
        targetVersion: latestVersion,
        channel,
        software,
        status: updateAvailable ? 'UPDATE_AVAILABLE' : 'UP_TO_DATE'
      }).catch(() => {});

      return {
        success: true,
        checkedAt: new Date().toISOString(),
        lastChecked: new Date().toISOString(),
        updateAvailable,
        currentVersion,
        latestVersion,
        releaseDate: manifest.releaseDate,
        releaseNotes: manifest.releaseNotes || manifest.changelog || 'Performance & stability improvements.',
        channel: manifest.channel || channel,
        patchMode: manifest.patchMode || 'FULL',
        baseVersion: manifest.baseVersion || null,
        mandatory: Boolean(manifest.mandatory),
        changedFilesCount: manifest.changedFilesCount || null,
        deletedFilesCount: manifest.deletedFilesCount || 0,
        sizeMb: manifest.sizeMb || null,
        sha256: manifest.sha256 || null,
        signatureEd25519: manifest.signatureEd25519 || null,
        signatureVerified: sigStatus.verified,
        signatureStatus: sigStatus.reason,
        downloadUrl: fullDownloadUrl,
        patchUrl: fullDownloadUrl,
        masterUrl: rawTarget || hubBase
      };
    } catch (err) {
      clearTimeout(timeout);
      throw new Error(`Unable to connect to Patch Hub (${rawTarget || hubBase}): ${err.message}`);
    }
  }

  /**
   * Extracts a ZIP archive into stagingDir while rejecting path traversal & protected files.
   */
  extractZipSafely(zipPath, stagingDir) {
    return new Promise((resolve, reject) => {
      if (fs.existsSync(stagingDir)) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      }
      fs.mkdirSync(stagingDir, { recursive: true });

      const extractedPaths = [];

      yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
        if (err) return reject(new Error(`Invalid patch ZIP archive: ${err.message}`));

        zipfile.on('error', reject);
        zipfile.on('end', () => resolve(extractedPaths));

        zipfile.on('entry', (entry) => {
          const entryName = toPosix(entry.fileName);

          // Directory entry
          if (/\/$/.test(entryName)) {
            zipfile.readEntry();
            return;
          }

          // Reject traversal & protected files except metadata descriptors
          const isMeta = entryName === 'version.json' || entryName === 'patch_metadata.json';
          if (!isMeta && isProtectedRelPath(entryName)) {
            zipfile.close();
            return reject(new Error(`Security block: patch attempted to modify protected path "${entryName}"`));
          }

          let destPath;
          try {
            destPath = resolveInsideRoot(stagingDir, entryName);
          } catch (pathErr) {
            zipfile.close();
            return reject(pathErr);
          }

          fs.mkdirSync(path.dirname(destPath), { recursive: true });
          zipfile.openReadStream(entry, (streamErr, readStream) => {
            if (streamErr) {
              zipfile.close();
              return reject(streamErr);
            }
            const writeStream = fs.createWriteStream(destPath);
            readStream.on('error', (e) => { zipfile.close(); reject(e); });
            writeStream.on('error', (e) => { zipfile.close(); reject(e); });
            writeStream.on('close', () => {
              extractedPaths.push(entryName);
              zipfile.readEntry();
            });
            readStream.pipe(writeStream);
          });
        });

        zipfile.readEntry();
      });
    });
  }

  /**
   * Creates a pre-patch snapshot of SQLite DB + overwritten/deleted target files for instant rollback.
   */
  createPrePatchBackup(currVersion, filesToOverwrite = [], filesToDelete = []) {
    const backupDir = path.join(this.backupsDir, `pre_patch_v${currVersion}_${Date.now()}`);
    const dbBackupDir = path.join(backupDir, 'db');
    const filesBackupDir = path.join(backupDir, 'files');
    fs.mkdirSync(dbBackupDir, { recursive: true });
    fs.mkdirSync(filesBackupDir, { recursive: true });

    // Backup SQLite databases if present
    const dbCandidates = [
      path.join(this.backendDir, 'prisma', 'dev.db'),
      path.join(this.backendDir, 'prisma', 'dev.db-wal'),
      path.join(this.backendDir, 'dev.db')
    ];
    for (const src of dbCandidates) {
      if (fs.existsSync(src)) {
        const label = path.relative(this.backendDir, src).replace(/[\\/]/g, '__');
        fs.copyFileSync(src, path.join(dbBackupDir, label));
      }
    }

    const rollbackManifest = {
      previousVersion: currVersion,
      createdAt: new Date().toISOString(),
      overwrittenFiles: [],
      newlyCreatedFiles: [],
      deletedFilesRestored: []
    };

    const backupTargetFile = (relPath, bucket) => {
      const targetAbs = resolveInsideRoot(this.rootDir, relPath);
      if (fs.existsSync(targetAbs)) {
        const backupAbs = resolveInsideRoot(filesBackupDir, relPath);
        copyFileEnsuringDir(targetAbs, backupAbs);
        bucket.push(toPosix(relPath));
        return true;
      }
      return false;
    };

    for (const relPath of filesToOverwrite) {
      if (!backupTargetFile(relPath, rollbackManifest.overwrittenFiles)) {
        rollbackManifest.newlyCreatedFiles.push(toPosix(relPath));
      }
    }
    for (const relPath of filesToDelete) {
      backupTargetFile(relPath, rollbackManifest.deletedFilesRestored);
    }

    fs.writeFileSync(path.join(backupDir, 'rollback_manifest.json'), JSON.stringify(rollbackManifest, null, 2), 'utf8');
    return backupDir;
  }

  getAvailableRollbacks() {
    if (!fs.existsSync(this.backupsDir)) return [];
    return fs.readdirSync(this.backupsDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && d.name.startsWith('pre_patch_'))
      .map(d => {
        const dirPath = path.join(this.backupsDir, d.name);
        const mfPath = path.join(dirPath, 'rollback_manifest.json');
        let meta = null;
        try { if (fs.existsSync(mfPath)) meta = JSON.parse(fs.readFileSync(mfPath, 'utf8')); } catch (_) {}
        return {
          id: d.name,
          backupDir: dirPath,
          previousVersion: meta?.previousVersion || d.name.replace(/^pre_patch_v([^_]+)_.*/, '$1'),
          createdAt: meta?.createdAt || null,
          overwrittenCount: meta?.overwrittenFiles?.length || 0
        };
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  /**
   * Client PC: Verified download -> stage -> backup -> apply -> schema sync -> Watchdog restart.
   */
  async applyUpdate({
    masterUrl = null,
    downloadUrl = null,
    patchUrl = null,
    targetVersion = null,
    sha256 = null,
    signatureEd25519 = null,
    manifest: providedManifest = null,
    skipSelfGuard = false,
    skipRestart = false
  } = {}) {
    const config = this.getConfig();
    const effectiveMaster = this.resolveEffectiveHubUrl(masterUrl);
    const { hwid, clientName } = this.getClientIdentity();
    const currentVersion = this.getCurrentVersion();

    let effectiveDownloadUrl = downloadUrl || patchUrl;
    if (!effectiveDownloadUrl) {
      if (config.hostingMode === 'GITHUB_RELEASES' && config.githubRepo && providedManifest?.fileName) {
        const verTag = `v${String(providedManifest.version || targetVersion || '').replace(/^v/i, '')}`;
        effectiveDownloadUrl = `https://github.com/${config.githubRepo}/releases/download/${verTag}/${encodeURIComponent(providedManifest.fileName)}`;
      } else {
        effectiveDownloadUrl = `${effectiveMaster}/api/ota/download`;
      }
    } else if (!/^https?:\/\//i.test(effectiveDownloadUrl)) {
      const ghMatch = effectiveMaster.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases/i);
      if (ghMatch && providedManifest?.fileName) {
        const verTag = `v${String(providedManifest.version || targetVersion || '').replace(/^v/i, '')}`;
        effectiveDownloadUrl = `https://github.com/${ghMatch[1]}/releases/download/${verTag}/${encodeURIComponent(providedManifest.fileName)}`;
      } else {
        effectiveDownloadUrl = `${effectiveMaster}${effectiveDownloadUrl.startsWith('/') ? '' : '/'}${effectiveDownloadUrl}`;
      }
    }

    // Fetch latest manifest metadata from Hub if caller didn't pass full hash/signature
    let remoteManifest = providedManifest;
    if (!remoteManifest && (!sha256 || !signatureEd25519)) {
      try {
        const checkData = await this.checkForUpdate(effectiveMaster);
        remoteManifest = checkData;
      } catch (_) {}
    }

    const expectedSha = sha256 || remoteManifest?.sha256 || null;
    const expectedSig = signatureEd25519 || remoteManifest?.signatureEd25519 || null;
    const resolvedTargetVer = (targetVersion || remoteManifest?.latestVersion || remoteManifest?.version || '').replace(/^v/i, '');

    if (!skipSelfGuard) {
      const localIp = this.getLocalIpAddress();
      const isSelf = effectiveMaster.includes('localhost') || effectiveMaster.includes('127.0.0.1') || effectiveMaster.includes(localIp);
      if (isSelf) {
        const manifest = this.getLatestManifest();
        if (!manifest || !manifest.version || !this.isNewerVersion(manifest.version, currentVersion)) {
          return {
            success: true,
            message: `Local server is already running the latest version (v${currentVersion}). Self-update skipped to protect master files.`,
            newVersion: currentVersion,
            updatedVersion: currentVersion,
            previousVersion: currentVersion,
            skipped: true
          };
        }
      }
    }

    if (config.requireSignedPatch && !expectedSig) {
      throw new Error('Unsigned patches are blocked by security policy (requireSignedPatch = true).');
    }

    const tempDir = path.join(this.dataDir, `temp_update_${Date.now()}`);
    const zipPath = path.join(tempDir, 'patch.zip');
    const stagingDir = path.join(tempDir, 'extracted');
    fs.mkdirSync(tempDir, { recursive: true });

    try {
      // 1. Download archive
      console.log(`[OtaService] Downloading patch from: ${effectiveDownloadUrl}`);
      const res = await fetch(effectiveDownloadUrl, {
        headers: { 'User-Agent': `BusySync-PatchAgent/${currentVersion}` }
      });
      if (!res.ok) {
        throw new Error(`Patch download failed with HTTP ${res.status}`);
      }
      const buffer = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(zipPath, buffer);

      // 2. Verify SHA-256 checksum
      const actualSha = crypto.createHash('sha256').update(buffer).digest('hex');
      if (expectedSha && actualSha.toLowerCase() !== String(expectedSha).toLowerCase()) {
        throw new Error(`SHA-256 integrity verification failed (expected ${expectedSha.slice(0, 12)}..., got ${actualSha.slice(0, 12)}...)`);
      }

      // 3. Verify Ed25519 signature when present
      if (expectedSig && remoteManifest) {
        const sigManifest = {
          ...remoteManifest,
          version: resolvedTargetVer || remoteManifest.version || remoteManifest.latestVersion,
          sha256: expectedSha || actualSha,
          sizeBytes: remoteManifest.sizeBytes || buffer.length,
          signatureEd25519: expectedSig
        };
        const sigCheck = this.verifyManifestSignature(sigManifest);
        if (sigCheck.signed && !sigCheck.verified && expectedSig === remoteManifest.signatureEd25519) {
          // Only enforce hard failure if canonical fields (fileName, releaseDate, channel, patchMode) were included
          if (remoteManifest.fileName && remoteManifest.releaseDate) {
            throw new Error(sigCheck.reason);
          }
        }
      }

      // 4. Safely extract ZIP into staging folder (rejects ZipSlip & protected paths)
      const extractedFiles = await this.extractZipSafely(zipPath, stagingDir);

      let metadata = { deletedFiles: [], restartMode: 'RESTART_ALL', requiresSchemaPush: false };
      const metaPath = path.join(stagingDir, 'patch_metadata.json');
      if (fs.existsSync(metaPath)) {
        try {
          metadata = { ...metadata, ...JSON.parse(fs.readFileSync(metaPath, 'utf8')) };
        } catch (_) {}
      }

      const filesToApply = extractedFiles.filter(f => f !== 'patch_metadata.json');
      const safeDeletes = (Array.isArray(metadata.deletedFiles) ? metadata.deletedFiles : [])
        .map(toPosix)
        .filter(rel => !isProtectedRelPath(rel));

      // 5. Create pre-patch SQLite + file backup BEFORE mutating live installation
      const backupDir = this.createPrePatchBackup(currentVersion, filesToApply, safeDeletes);

      // 6. Apply staged files over live installation
      for (const relPath of filesToApply) {
        const src = resolveInsideRoot(stagingDir, relPath);
        const dest = resolveInsideRoot(this.rootDir, relPath);
        copyFileEnsuringDir(src, dest);
      }

      // 7. Apply safe deletions from delta manifest
      for (const relPath of safeDeletes) {
        const targetAbs = resolveInsideRoot(this.rootDir, relPath);
        try { if (fs.existsSync(targetAbs)) fs.unlinkSync(targetAbs); } catch (_) {}
      }

      // 8. Ensure version.json reflects targetVersion if archive didn't include one
      if (!filesToApply.includes('version.json') && resolvedTargetVer) {
        fs.writeFileSync(this.versionFile, JSON.stringify({
          version: resolvedTargetVer,
          appName: this.getVersionDetails().appName,
          releaseDate: new Date().toISOString(),
          buildChannel: metadata.channel || config.channel || 'stable'
        }, null, 2), 'utf8');
      }

      const newVersion = this.getCurrentVersion();

      // 9. Non-destructive schema push if schema.prisma changed
      if (metadata.requiresSchemaPush || filesToApply.includes('backend/prisma/schema.prisma')) {
        const prismaCli = path.join(this.backendDir, 'node_modules', 'prisma', 'build', 'index.js');
        if (fs.existsSync(prismaCli)) {
          try {
            execSync(`"${this.getNodeBinary()}" "${prismaCli}" db push --skip-generate`, {
              cwd: this.backendDir,
              stdio: 'pipe',
              timeout: 45000
            });
          } catch (schemaErr) {
            console.warn('[OtaService] Non-fatal schema push notice (check backup if needed):', schemaErr.message);
          }
        }
      }

      // 10. Persist pending boot verification so restarted worker reports APPLIED telemetry
      fs.writeFileSync(this.pendingVerifyFile, JSON.stringify({
        previousVersion: currentVersion,
        targetVersion: newVersion,
        backupDir,
        hubUrl: effectiveMaster,
        hwid,
        clientName,
        appliedAt: new Date().toISOString()
      }, null, 2), 'utf8');

      // Best-effort telemetry beacon before restart
      this.sendTelemetryToHub(effectiveMaster, {
        hwid,
        clientName,
        currentVersion,
        targetVersion: newVersion,
        channel: config.channel || 'stable',
        status: 'APPLYING'
      }).catch(() => {});

      if (!skipRestart) {
        this.triggerWatchdogRestart(metadata.restartMode || 'RESTART_ALL');
      }

      return {
        success: true,
        previousVersion: currentVersion,
        newVersion,
        updatedVersion: newVersion,
        backupDir,
        appliedFilesCount: filesToApply.length,
        deletedFilesCount: safeDeletes.length,
        message: `BusySync patched successfully from v${currentVersion} to v${newVersion}! Services are reloading cleanly.`
      };
    } catch (err) {
      // Report failure back to Hub telemetry
      this.sendTelemetryToHub(effectiveMaster, {
        hwid,
        clientName,
        currentVersion,
        targetVersion: resolvedTargetVer || currentVersion,
        channel: config.channel || 'stable',
        status: 'FAILED',
        lastError: err.message
      }).catch(() => {});
      throw new Error(`Failed applying patch: ${err.message}`);
    } finally {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (_) {}
    }
  }

  /**
   * Restores the most recent (or specified) pre-patch backup of files & SQLite DB.
   */
  rollbackLastPatch(backupId = null, { skipRestart = false } = {}) {
    const backups = this.getAvailableRollbacks();
    const target = backupId
      ? backups.find(b => b.id === backupId)
      : backups[0];

    if (!target) {
      throw new Error('No pre-patch backup found to roll back to.');
    }

    const manifestPath = path.join(target.backupDir, 'rollback_manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Rollback manifest missing in ${target.backupDir}`);
    }

    const mf = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const filesBackupDir = path.join(target.backupDir, 'files');

    // Remove newly created files added by the failed patch
    for (const relPath of (mf.newlyCreatedFiles || [])) {
      if (isProtectedRelPath(relPath)) continue;
      const targetAbs = resolveInsideRoot(this.rootDir, relPath);
      try { if (fs.existsSync(targetAbs)) fs.unlinkSync(targetAbs); } catch (_) {}
    }

    // Restore overwritten + deleted files
    for (const relPath of [...(mf.overwrittenFiles || []), ...(mf.deletedFilesRestored || [])]) {
      const backupAbs = resolveInsideRoot(filesBackupDir, relPath);
      const targetAbs = resolveInsideRoot(this.rootDir, relPath);
      if (fs.existsSync(backupAbs) && !isProtectedRelPath(relPath)) {
        copyFileEnsuringDir(backupAbs, targetAbs);
      }
    }

    // Restore pre-patch SQLite DB if present
    const dbBackupDir = path.join(target.backupDir, 'db');
    const prismaDbBackup = path.join(dbBackupDir, 'prisma__dev.db');
    if (fs.existsSync(prismaDbBackup)) {
      const liveDb = path.join(this.backendDir, 'prisma', 'dev.db');
      try { copyFileEnsuringDir(prismaDbBackup, liveDb); } catch (_) {}
    }

    if (fs.existsSync(this.pendingVerifyFile)) {
      try { fs.unlinkSync(this.pendingVerifyFile); } catch (_) {}
    }

    const { hwid, clientName } = this.getClientIdentity();
    const hubBase = this.resolveEffectiveHubUrl();
    this.sendTelemetryToHub(hubBase, {
      hwid,
      clientName,
      currentVersion: this.getCurrentVersion(),
      status: 'ROLLED_BACK',
      lastError: `Rolled back to backup ${target.id}`
    }).catch(() => {});

    if (!skipRestart) {
      this.triggerWatchdogRestart('RESTART_ALL');
    }

    return {
      success: true,
      restoredVersion: mf.previousVersion,
      backupId: target.id,
      message: `Rolled back cleanly to pre-patch state (v${mf.previousVersion}). Restarting services.`
    };
  }

  getNodeBinary() {
    const bundledNode = path.join(this.backendDir, 'runtime', 'node.exe');
    if (fs.existsSync(bundledNode)) return bundledNode;
    return process.execPath || 'node';
  }

  /**
   * Aligns strictly with watchdog.js supervisorCommandTimer:
   * watchdog.js reads <backend/logs/supervisor.cmd> when backend/logs exists, otherwise <root/logs/supervisor.cmd>.
   */
  triggerWatchdogRestart(command = 'RESTART_ALL') {
    const cleanCmd = command === 'RESTART_BACKEND' ? 'RESTART_BACKEND' : 'RESTART_ALL';
    const backendLogsDir = path.join(this.backendDir, 'logs');
    const rootLogsDir = path.join(this.rootDir, 'logs');
    const targetLogsDir = fs.existsSync(backendLogsDir) ? backendLogsDir : rootLogsDir;

    setTimeout(() => {
      try {
        if (!fs.existsSync(targetLogsDir)) fs.mkdirSync(targetLogsDir, { recursive: true });
        fs.writeFileSync(path.join(targetLogsDir, 'supervisor.cmd'), cleanCmd, 'utf8');
        console.log(`[OtaService] 🕹️ Dispatched Watchdog restart (${cleanCmd}) via ${targetLogsDir}`);
      } catch (err) {
        console.warn('[OtaService] Watchdog command fallback triggered:', err.message);
        try {
          const nodeBin = this.getNodeBinary();
          const restartBat = path.join(targetLogsDir, 'restart_ota.bat');
          const batContent = `@echo off\r\ntimeout /t 2 /nobreak >nul\r\nstart "" "${nodeBin}" "${path.join(this.backendDir, 'index.js')}"\r\nexit\r\n`;
          fs.writeFileSync(restartBat, batContent, 'utf8');
          spawn('cmd.exe', ['/c', restartBat], { detached: true, stdio: 'ignore' }).unref();
          process.exit(0);
        } catch (_) {}
      }
    }, 800);
  }

  /**
   * Called after backend startup to verify patched boot & report APPLIED telemetry to the Hub.
   */
  async verifyPendingPatchOnBoot(prismaClient = null) {
    if (!fs.existsSync(this.pendingVerifyFile)) return null;
    try {
      const pending = JSON.parse(fs.readFileSync(this.pendingVerifyFile, 'utf8'));
      if (prismaClient && typeof prismaClient.$queryRawUnsafe === 'function') {
        await prismaClient.$queryRawUnsafe('SELECT 1');
      }

      if (pending.hubUrl) {
        await this.sendTelemetryToHub(pending.hubUrl, {
          hwid: pending.hwid || this.getClientIdentity().hwid,
          clientName: pending.clientName || this.getClientIdentity().clientName,
          currentVersion: this.getCurrentVersion(),
          targetVersion: pending.targetVersion,
          status: 'APPLIED'
        }).catch(() => {});
      }

      try { fs.unlinkSync(this.pendingVerifyFile); } catch (_) {}
      console.log(`[OtaService] ✅ Post-patch boot verification succeeded (v${this.getCurrentVersion()})`);
      return { verified: true, version: this.getCurrentVersion(), previousVersion: pending.previousVersion };
    } catch (err) {
      console.error('[OtaService] Post-patch boot verification warning:', err.message);
      return { verified: false, error: err.message };
    }
  }

  async sendTelemetryToHub(hubBaseUrl, payload) {
    if (!hubBaseUrl || !/^https?:\/\//i.test(hubBaseUrl)) return;
    const cleanHub = hubBaseUrl.replace(/\/+$/, '');
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3500);
      await fetch(`${cleanHub}/api/ota/fleet/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      }).catch(() => {});
      clearTimeout(t);
    } catch (_) {}
  }

  readFleetRecords() {
    if (!fs.existsSync(this.fleetFile)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(this.fleetFile, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  recordFleetCheckin(payload = {}, clientIp = null) {
    const records = this.readFleetRecords();
    const machineKey = String(payload.hwid || payload.machineId || clientIp || 'unknown').trim();
    if (!machineKey) return null;

    const now = new Date().toISOString();
    const idx = records.findIndex(r => r.machineKey === machineKey);
    const entry = {
      machineKey,
      hwid: payload.hwid || null,
      clientName: payload.clientName || (idx >= 0 ? records[idx].clientName : 'Client PC'),
      currentVersion: payload.currentVersion || '1.3.1',
      targetVersion: payload.targetVersion || null,
      channel: payload.channel || 'stable',
      software: payload.software || 'ALL',
      status: payload.status || 'ONLINE',
      lastError: payload.lastError || null,
      ip: clientIp || (idx >= 0 ? records[idx].ip : null),
      firstSeenAt: idx >= 0 ? records[idx].firstSeenAt : now,
      lastSeenAt: now
    };

    if (idx >= 0) {
      records[idx] = entry;
    } else {
      records.unshift(entry);
    }

    const bounded = records
      .sort((a, b) => String(b.lastSeenAt).localeCompare(String(a.lastSeenAt)))
      .slice(0, MAX_FLEET_MACHINES);
    fs.writeFileSync(this.fleetFile, JSON.stringify(bounded, null, 2), 'utf8');
    return entry;
  }

  getFleetSummary() {
    const clients = this.readFleetRecords();
    const latest = this.getLatestManifest();
    const latestVer = latest?.version || this.getCurrentVersion();
    const versionBreakdown = {};

    let upToDateCount = 0;
    let outdatedCount = 0;
    let failedCount = 0;

    for (const c of clients) {
      const v = c.currentVersion || 'unknown';
      versionBreakdown[v] = (versionBreakdown[v] || 0) + 1;
      if (c.status === 'FAILED' || c.status === 'ROLLED_BACK') {
        failedCount++;
      } else if (latestVer && this.compareVersions(v, latestVer) >= 0) {
        upToDateCount++;
      } else {
        outdatedCount++;
      }
    }

    return {
      totalClients: clients.length,
      upToDateCount,
      outdatedCount,
      failedCount,
      latestVersion: latestVer,
      versionBreakdown,
      clients
    };
  }

  /**
   * Master Action: Publishes a signed local OTA release (+ manifest.json) to GitHub Releases.
   */
  async publishReleaseToGithub({
    version = null,
    githubRepo = null,
    githubToken = null,
    releaseNotes = null,
    includeExe = false
  } = {}) {
    if (!this.isMasterAuthority()) {
      throw new Error('Unauthorized: Only Master Authority can publish releases to GitHub.');
    }
    const config = this.getConfig();
    const repo = this.normalizeGithubRepo(githubRepo || config.githubRepo);
    if (!repo) {
      throw new Error('GitHub repository (owner/repo) is required.');
    }
    if (githubToken && String(githubToken).trim()) {
      this.saveGithubToken(githubToken);
    }
    const token = String(githubToken || this.getGithubToken() || '').trim();
    if (!token) {
      throw new Error('GitHub Personal Access Token (contents:write / repo) is required.');
    }

    const history = this.getHistory();
    const targetVer = version ? String(version).replace(/^v/i, '') : null;
    const manifest = targetVer
      ? (history.find(h => String(h.version).replace(/^v/i, '') === targetVer) || (this.getLatestManifest()?.version === targetVer ? this.getLatestManifest() : null))
      : this.getLatestManifest();

    if (!manifest || !manifest.fileName) {
      throw new Error(`No published OTA release found${targetVer ? ` for v${targetVer}` : ''}. Build the patch first.`);
    }

    const zipPath = path.join(this.releasesDir, manifest.fileName);
    if (!fs.existsSync(zipPath)) {
      throw new Error(`Patch archive missing on disk: ${manifest.fileName}`);
    }

    const cleanVer = String(manifest.version).replace(/^v/i, '');
    const tagName = `v${cleanVer}`;
    const apiBase = `https://api.github.com/repos/${repo}`;
    const ghHeaders = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': `BusySync-ReleasePublisher/${cleanVer}`,
      'X-GitHub-Api-Version': '2022-11-28'
    };

    // 1. Find existing release by tag or create a new GitHub Release
    let releaseObj = null;
    const tagRes = await fetch(`${apiBase}/releases/tags/${encodeURIComponent(tagName)}`, { headers: ghHeaders });
    if (tagRes.ok) {
      releaseObj = await tagRes.json();
    } else if (tagRes.status === 404) {
      const createRes = await fetch(`${apiBase}/releases`, {
        method: 'POST',
        headers: { ...ghHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tag_name: tagName,
          name: `BusySync ${tagName}`,
          body: String(releaseNotes || manifest.releaseNotes || `BusySync official signed patch ${tagName}`).trim(),
          draft: false,
          prerelease: manifest.channel === 'beta'
        })
      });
      const createBody = await createRes.json().catch(() => ({}));
      if (!createRes.ok) {
        throw new Error(createBody?.message || `GitHub Release creation failed (HTTP ${createRes.status})`);
      }
      releaseObj = createBody;
    } else {
      const errBody = await tagRes.json().catch(() => ({}));
      throw new Error(errBody?.message || `GitHub API error (HTTP ${tagRes.status})`);
    }

    const uploadBase = String(releaseObj.upload_url || '').replace(/\{.*$/, '');
    if (!uploadBase) {
      throw new Error('GitHub Release response did not include an upload_url.');
    }

    const uploadAsset = async (assetName, buffer, contentType) => {
      const existing = Array.isArray(releaseObj.assets)
        ? releaseObj.assets.find(a => a.name === assetName)
        : null;
      if (existing?.id) {
        await fetch(`${apiBase}/releases/assets/${existing.id}`, {
          method: 'DELETE',
          headers: ghHeaders
        }).catch(() => {});
      }
      const upRes = await fetch(`${uploadBase}?name=${encodeURIComponent(assetName)}`, {
        method: 'POST',
        headers: { ...ghHeaders, 'Content-Type': contentType },
        body: buffer
      });
      const upBody = await upRes.json().catch(() => ({}));
      if (!upRes.ok) {
        throw new Error(upBody?.message || `Failed uploading ${assetName} to GitHub (HTTP ${upRes.status})`);
      }
      return upBody;
    };

    // 2. Upload signed patch ZIP
    const zipBuffer = fs.readFileSync(zipPath);
    const uploadedZip = await uploadAsset(manifest.fileName, zipBuffer, 'application/zip');

    // 3. Build & upload GitHub-hosted manifest.json (with direct GitHub asset downloadUrl)
    const githubManifest = {
      ...manifest,
      hostingMode: 'GITHUB_RELEASES',
      githubRepo: repo,
      downloadUrl: `https://github.com/${repo}/releases/download/${tagName}/${encodeURIComponent(manifest.fileName)}`
    };
    await uploadAsset('manifest.json', Buffer.from(JSON.stringify(githubManifest, null, 2), 'utf8'), 'application/json');

    // 4. Optionally upload matching .exe installer if present
    let uploadedExe = null;
    if (includeExe) {
      const exeName = `BusySync_Setup_v${cleanVer}.exe`;
      const exeCandidates = [
        path.join(this.rootDir, 'releases', exeName),
        path.join(this.rootDir, 'dist_installer', exeName)
      ];
      const foundExe = exeCandidates.find(p => fs.existsSync(p));
      if (foundExe) {
        uploadedExe = await uploadAsset(exeName, fs.readFileSync(foundExe), 'application/octet-stream');
      }
    }

    const publicManifestUrl = `https://github.com/${repo}/releases/latest/download/manifest.json`;
    this.saveConfig({
      hostingMode: 'GITHUB_RELEASES',
      githubRepo: repo,
      publicHubUrl: publicManifestUrl
    });

    return {
      success: true,
      message: `Published ${tagName} to GitHub Releases (${repo})!`,
      tagName,
      githubRepo: repo,
      releaseUrl: releaseObj.html_url || `https://github.com/${repo}/releases/tag/${tagName}`,
      manifestUrl: publicManifestUrl,
      assetDownloadUrl: uploadedZip?.browser_download_url || githubManifest.downloadUrl,
      exeUploaded: Boolean(uploadedExe)
    };
  }

  async getHubSummary() {
    const currentVersion = this.getCurrentVersion();
    const config = this.getConfig();
    const localIp = this.getLocalIpAddress();
    const manifest = this.getLatestManifest();
    let liveTunnelUrl = null;

    try {
      const tunnelService = require('./tunnelService');
      const st = await tunnelService.getStatus().catch(() => null);
      if (st?.liveTunnelUrl && /^https?:\/\//i.test(st.liveTunnelUrl)) {
        liveTunnelUrl = st.liveTunnelUrl.replace(/\/+$/, '');
      }
    } catch (_) {}

    return {
      success: true,
      currentVersion,
      versionDetails: this.getVersionDetails(),
      localIp,
      masterBroadcastUrl: `http://${localIp}:3001`,
      publicHubUrl: config.publicHubUrl || liveTunnelUrl || '',
      liveTunnelUrl: liveTunnelUrl || '',
      isMaster: this.isMasterAuthority(),
      hasPrivateSigningKey: Boolean(licenseService.hasMasterKeys && licenseService.hasMasterKeys()),
      hasGithubToken: Boolean(this.getGithubToken()),
      config,
      latestPublishedRelease: manifest,
      availableRollbacks: this.getAvailableRollbacks()
    };
  }
}

const singleton = new OtaService();
singleton.OtaService = OtaService;
singleton.isProtectedRelPath = isProtectedRelPath;
singleton.buildManifestSignaturePayload = buildManifestSignaturePayload;

module.exports = singleton;

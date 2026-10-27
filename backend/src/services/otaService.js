const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { execSync, spawn } = require('child_process');

class OtaService {
  constructor() {
    this.rootDir = path.resolve(__dirname, '..', '..', '..');
    this.backendDir = path.join(this.rootDir, 'backend');
    this.frontendDir = path.join(this.rootDir, 'frontend');
    this.releasesDir = path.join(this.rootDir, 'releases', 'ota');
    this.dataDir = path.join(this.backendDir, 'data');
    this.versionFile = path.join(this.rootDir, 'version.json');
    this.configFile = path.join(this.dataDir, 'ota_config.json');

    this.ensureDirectories();
    this.ensureVersionFile();
  }

  ensureDirectories() {
    if (!fs.existsSync(this.releasesDir)) {
      try { fs.mkdirSync(this.releasesDir, { recursive: true }); } catch (_) {}
    }
    if (!fs.existsSync(this.dataDir)) {
      try { fs.mkdirSync(this.dataDir, { recursive: true }); } catch (_) {}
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

  getCurrentVersion() {
    try {
      if (fs.existsSync(this.versionFile)) {
        const data = JSON.parse(fs.readFileSync(this.versionFile, 'utf8'));
        return data.version || '1.3.1';
      }
    } catch (_) {}
    return '1.3.1';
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
    try {
      if (fs.existsSync(this.configFile)) {
        return JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
      }
    } catch (_) {}
    return {
      masterUrl: defaultHost,
      autoCheck: true,
      lastChecked: null,
      channel: 'stable'
    };
  }

  saveConfig(newConfig = {}) {
    const current = this.getConfig();
    const updated = { ...current, ...newConfig };
    fs.writeFileSync(this.configFile, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  }

  getLatestManifest() {
    const manifestPath = path.join(this.releasesDir, 'latest_manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return null;
    }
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
      return JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    } catch (_) {
      return [];
    }
  }

  // Version comparator (semver simplified)
  isNewerVersion(candidate, current) {
    if (!candidate || !current) return false;
    const cleanCand = candidate.replace(/^v/, '').split('.').map(Number);
    const cleanCurr = current.replace(/^v/, '').split('.').map(Number);

    for (let i = 0; i < Math.max(cleanCand.length, cleanCurr.length); i++) {
      const c = cleanCand[i] || 0;
      const cur = cleanCurr[i] || 0;
      if (c > cur) return true;
      if (c < cur) return false;
    }
    return false;
  }

  /**
   * Master PC: Compile and publish a new OTA release package
   */
  async publishRelease({ version, releaseNotes = '', buildFrontend = false, channel = 'stable' }) {
    if (!version || typeof version !== 'string') {
      throw new Error('Valid release version number is required (e.g. 1.3.2)');
    }

    const cleanVer = version.replace(/^v/, '').trim();
    const timestamp = new Date().toISOString();
    const zipFileName = `BusySync_OTA_v${cleanVer}.zip`;
    const targetZipPath = path.join(this.releasesDir, zipFileName);
    const stageDir = path.join(this.releasesDir, `stage_ota_${Date.now()}`);

    // Optionally compile frontend if requested
    if (buildFrontend) {
      try {
        console.log('[OtaService] Recompiling frontend build for release...');
        execSync('npm.cmd run build', { cwd: this.frontendDir, stdio: 'inherit', timeout: 60000 });
      } catch (err) {
        console.warn('[OtaService] Frontend build notice:', err.message);
      }
    }

    fs.mkdirSync(stageDir, { recursive: true });

    try {
      // 1. Stage frontend dist
      const frontendDistSrc = path.join(this.frontendDir, 'dist');
      if (fs.existsSync(frontendDistSrc)) {
        const stageDist = path.join(stageDir, 'frontend', 'dist');
        fs.mkdirSync(stageDist, { recursive: true });
        this.copyDirSync(frontendDistSrc, stageDist);
      } else {
        throw new Error('Frontend dist directory not found. Please build frontend first.');
      }

      // 2. Stage backend src, index.js, package.json
      const stageBackend = path.join(stageDir, 'backend');
      fs.mkdirSync(stageBackend, { recursive: true });

      const backendItems = ['src', 'prisma', 'package.json', 'index.js'];
      for (const item of backendItems) {
        const srcItem = path.join(this.backendDir, item);
        const dstItem = path.join(stageBackend, item);
        if (fs.existsSync(srcItem)) {
          const stat = fs.statSync(srcItem);
          if (stat.isDirectory()) {
            this.copyDirSync(srcItem, dstItem);
          } else {
            fs.copyFileSync(srcItem, dstItem);
          }
        }
      }

      // 3. Stage root scripts and version descriptor
      const newVersionPayload = {
        version: cleanVer,
        appName: 'BusySync ERP & Agricultural Suite',
        releaseDate: timestamp,
        buildChannel: channel
      };
      fs.writeFileSync(path.join(stageDir, 'version.json'), JSON.stringify(newVersionPayload, null, 2), 'utf8');

      // 4. Compress staged folder to zip via PowerShell
      const psZipCmd = `powershell -NoProfile -Command "Compress-Archive -Path '${stageDir}\\*' -DestinationPath '${targetZipPath}' -Force"`;
      execSync(psZipCmd, { stdio: 'pipe', timeout: 90000 });

      // Clean up stage dir
      try { fs.rmSync(stageDir, { recursive: true, force: true }); } catch (_) {}

      // Calculate SHA256 checksum and file size
      const fileBuffer = fs.readFileSync(targetZipPath);
      const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');
      const sizeBytes = fileBuffer.length;
      const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);

      const manifest = {
        version: cleanVer,
        releaseDate: timestamp,
        releaseNotes: releaseNotes || `BusySync update release v${cleanVer}`,
        channel,
        sha256,
        sizeBytes,
        sizeMb,
        fileName: zipFileName,
        downloadUrl: `/api/ota/download`
      };

      // Write latest manifest
      fs.writeFileSync(path.join(this.releasesDir, 'latest_manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

      // Update history
      const history = this.getHistory();
      const updatedHistory = [manifest, ...history.filter(h => h.version !== cleanVer)].slice(0, 20);
      fs.writeFileSync(path.join(this.releasesDir, 'history.json'), JSON.stringify(updatedHistory, null, 2), 'utf8');

      // Update local version file so master reflects new version too
      fs.writeFileSync(this.versionFile, JSON.stringify(newVersionPayload, null, 2), 'utf8');

      return {
        success: true,
        message: `OTA Release v${cleanVer} published successfully!`,
        manifest
      };
    } catch (err) {
      try { fs.rmSync(stageDir, { recursive: true, force: true }); } catch (_) {}
      throw new Error(`Failed to publish OTA release: ${err.message}`);
    }
  }

  /**
   * Client PC: Check master server for available updates
   */
  async checkForUpdate(overrideMasterUrl = null) {
    const config = this.getConfig();
    let masterUrl = overrideMasterUrl || config.masterUrl || `http://localhost:3001`;
    masterUrl = masterUrl.replace(/\/+$/, '');

    const currentVersion = this.getCurrentVersion();

    // Query master manifest endpoint
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const manifestUrl = `${masterUrl}/api/ota/manifest`;
      const res = await fetch(manifestUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) {
        throw new Error(`Master responded with status ${res.status}`);
      }

      const manifest = await res.json();
      if (!manifest || !manifest.version) {
        return {
          checkedAt: new Date().toISOString(),
          updateAvailable: false,
          currentVersion,
          message: 'No active release manifest found on master server.'
        };
      }

      const updateAvailable = this.isNewerVersion(manifest.version, currentVersion);

      // Save last checked timestamp
      this.saveConfig({ lastChecked: new Date().toISOString(), masterUrl });

      return {
        checkedAt: new Date().toISOString(),
        updateAvailable,
        currentVersion,
        latestVersion: manifest.version,
        releaseDate: manifest.releaseDate,
        releaseNotes: manifest.releaseNotes,
        sizeMb: manifest.sizeMb,
        sha256: manifest.sha256,
        downloadUrl: `${masterUrl}${manifest.downloadUrl || '/api/ota/download'}`,
        masterUrl
      };
    } catch (err) {
      clearTimeout(timeout);
      throw new Error(`Unable to connect to Master OTA server at ${masterUrl} (${err.message}). Verify master is online and port 3001 is open.`);
    }
  }

  /**
   * Client PC: Download from Master and apply update
   */
  async applyUpdate({ masterUrl = null, downloadUrl = null }) {
    const config = this.getConfig();
    let effectiveMaster = masterUrl || config.masterUrl || 'http://localhost:3001';
    effectiveMaster = effectiveMaster.replace(/\/+$/, '');

    let effectiveDownloadUrl = downloadUrl;
    if (!effectiveDownloadUrl) {
      effectiveDownloadUrl = `${effectiveMaster}/api/ota/download`;
    } else if (!effectiveDownloadUrl.startsWith('http')) {
      effectiveDownloadUrl = `${effectiveMaster}${effectiveDownloadUrl}`;
    }

    // Safety Guard: If applying against local/self master server, prevent overwriting current codebase if not strictly newer
    const localIp = this.getLocalIpAddress();
    const isSelf = effectiveMaster.includes('localhost') || effectiveMaster.includes('127.0.0.1') || effectiveMaster.includes(localIp);
    if (isSelf) {
      const manifest = this.getLatestManifest();
      const currentVersion = this.getCurrentVersion();
      if (!manifest || !manifest.version || !this.isNewerVersion(manifest.version, currentVersion)) {
        return {
          success: true,
          message: `Local server is already running the latest version (${currentVersion}). Self-update skipped to protect master source files.`,
          newVersion: currentVersion,
          skipped: true
        };
      }
    }

    console.log(`[OtaService] Downloading update package from: ${effectiveDownloadUrl}`);

    const tempZip = path.join(this.releasesDir, `update_${Date.now()}.zip`);

    try {
      // 1. Download the zip package
      const res = await fetch(effectiveDownloadUrl);
      if (!res.ok) {
        throw new Error(`Failed to download update package: HTTP ${res.status}`);
      }

      const buffer = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(tempZip, buffer);

      console.log(`[OtaService] Update package downloaded (${(buffer.length / (1024 * 1024)).toFixed(2)} MB). Extracting...`);

      // 2. Extract update over root directory using PowerShell
      const psExtractCmd = `powershell -NoProfile -Command "Expand-Archive -Path '${tempZip}' -DestinationPath '${this.rootDir}' -Force"`;
      execSync(psExtractCmd, { stdio: 'pipe', timeout: 90000 });

      // Clean up temp zip
      try { fs.unlinkSync(tempZip); } catch (_) {}

      const newVersion = this.getCurrentVersion();
      console.log(`[OtaService] OTA Update successfully extracted! New active version: ${newVersion}`);

      // 3. Trigger background auto-restart of server after 2.5 seconds
      this.scheduleServerRestart();

      return {
        success: true,
        message: `BusySync updated successfully to v${newVersion}! Services will reload automatically in 3 seconds.`,
        newVersion
      };
    } catch (err) {
      try { if (fs.existsSync(tempZip)) fs.unlinkSync(tempZip); } catch (_) {}
      throw new Error(`Failed applying OTA update: ${err.message}`);
    }
  }

  /**
   * Graceful self-restart trigger on Windows
   */
  scheduleServerRestart() {
    setTimeout(() => {
      console.log('[OtaService] 🔄 Hot-restarting BusySync server to complete OTA installation...');
      try {
        const restartBat = path.join(this.rootDir, 'logs', 'restart_ota.bat');
        const batContent = `@echo off
timeout /t 2 /nobreak >nul
start "" "node" "${path.join(this.backendDir, 'index.js')}"
exit
`;
        fs.writeFileSync(restartBat, batContent, 'utf8');
        spawn('cmd.exe', ['/c', restartBat], { detached: true, stdio: 'ignore' }).unref();
      } catch (e) {
        console.warn('[OtaService] Restart script trigger notice:', e.message);
      }
      process.exit(0);
    }, 2500);
  }

  copyDirSync(src, dest) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      if (entry.isDirectory()) {
        if (['.git', 'node_modules', 'backups', 'data', 'logs'].includes(entry.name)) continue;
        this.copyDirSync(srcPath, destPath);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }
}

module.exports = new OtaService();

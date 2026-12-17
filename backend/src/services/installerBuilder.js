'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const ALLOWED_ERP_MODES = new Set(['ALL', 'BUSY', 'ADV', 'TALLY']);
const ALLOWED_TUNNEL_MODES = new Set(['QUICK', 'CLOUDFLARE_NAMED', 'CUSTOM', 'DISABLED']);

function findIsccCompiler() {
  const possiblePaths = [
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Inno Setup 6', 'ISCC.exe') : null,
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Inno Setup 6', 'ISCC.exe') : null,
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Inno Setup 6', 'ISCC.exe') : null,
    'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
    'C:\\Program Files\\Inno Setup 6\\ISCC.exe'
  ].filter(Boolean);

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) return p;
  }

  try {
    const stdout = execSync('where iscc', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (stdout && fs.existsSync(stdout.split(/\r?\n/)[0])) {
      return stdout.split(/\r?\n/)[0];
    }
  } catch (_) {}

  return null;
}

function getLatestMtimeMs(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let maxMtime = 0;
  const walk = (d) => {
    const entries = fs.readdirSync(d, { withFileTypes: true });
    for (const e of entries) {
      if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.git') continue;
      const full = path.join(d, e.name);
      try {
        const st = fs.statSync(full);
        if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
        if (e.isDirectory()) walk(full);
      } catch (_) {}
    }
  };
  walk(dirPath);
  return maxMtime;
}

function getBundledNodePath(rootDir) {
  const runtimeNode = path.join(rootDir, 'backend', 'runtime', 'node.exe');
  if (fs.existsSync(runtimeNode)) return runtimeNode;
  return process.execPath;
}

/**
 * Inspects toolchain & artifact readiness before compiling a client .EXE or .ZIP.
 */
function inspectInstallerReadiness(customRootDir = null) {
  const rootDir = customRootDir ? path.resolve(customRootDir) : path.resolve(__dirname, '../../..');
  const isccPath = findIsccCompiler();
  const exePath = path.join(rootDir, 'BusySync.exe');
  const runtimeNodePath = path.join(rootDir, 'backend', 'runtime', 'node.exe');
  const distIndex = path.join(rootDir, 'frontend', 'dist', 'index.html');
  const srcDir = path.join(rootDir, 'frontend', 'src');
  const publicPem = path.join(rootDir, 'backend', 'data', 'license_authority_public.pem');
  const cloudflaredPath = path.join(rootDir, 'backend', 'bin', 'cloudflared.exe');
  const cleanDistDb = path.join(rootDir, 'backend', 'prisma', 'clean_dist.db');
  const schemaPath = path.join(rootDir, 'backend', 'prisma', 'schema.prisma');
  const versionPath = path.join(rootDir, 'version.json');

  const distStat = fs.existsSync(distIndex) ? fs.statSync(distIndex) : null;
  const cleanDbStat = fs.existsSync(cleanDistDb) ? fs.statSync(cleanDistDb) : null;
  const schemaStat = fs.existsSync(schemaPath) ? fs.statSync(schemaPath) : null;
  const latestSrcMtime = fs.existsSync(srcDir) ? getLatestMtimeMs(srcDir) : 0;

  let currentVersion = '1.3.4';
  try {
    if (fs.existsSync(versionPath)) {
      currentVersion = JSON.parse(fs.readFileSync(versionPath, 'utf8')).version || currentVersion;
    }
  } catch (_) {}

  const schemaNewerThanCleanDb = Boolean(
    schemaStat && cleanDbStat && schemaStat.mtimeMs > cleanDbStat.mtimeMs + 1000
  );
  const srcNewerThanDist = Boolean(distStat && latestSrcMtime > distStat.mtimeMs + 2000);

  return {
    success: true,
    currentVersion,
    readyForExe: Boolean(isccPath),
    checks: {
      innoSetup: { ok: Boolean(isccPath), path: isccPath || null },
      launcherExe: { ok: fs.existsSync(exePath), path: exePath },
      bundledNode: { ok: fs.existsSync(runtimeNodePath), path: runtimeNodePath },
      frontendDist: {
        ok: Boolean(distStat),
        builtAt: distStat ? distStat.mtime.toISOString() : null,
        stale: srcNewerThanDist
      },
      authorityPublicKey: { ok: fs.existsSync(publicPem), path: publicPem },
      cloudflaredExe: { ok: fs.existsSync(cloudflaredPath), path: cloudflaredPath },
      cleanTemplateDb: {
        ok: Boolean(cleanDbStat),
        sizeMb: cleanDbStat ? (cleanDbStat.size / (1024 * 1024)).toFixed(2) : null,
        updatedAt: cleanDbStat ? cleanDbStat.mtime.toISOString() : null,
        stale: schemaNewerThanCleanDb
      }
    }
  };
}

/**
 * Generates a fresh schema-synced empty SQLite template DB (zero live shop data)
 * in backend/prisma/clean_dist.db and backend/data/template.db.
 */
function rebuildCleanTemplateDb(customRootDir = null) {
  const rootDir = customRootDir ? path.resolve(customRootDir) : path.resolve(__dirname, '../../..');
  const backendDir = path.join(rootDir, 'backend');
  const prismaDir = path.join(backendDir, 'prisma');
  const dataDir = path.join(backendDir, 'data');
  const schemaPath = path.join(prismaDir, 'schema.prisma');
  const prismaCli = path.join(backendDir, 'node_modules', 'prisma', 'build', 'index.js');

  if (!fs.existsSync(schemaPath)) {
    throw new Error('schema.prisma not found; cannot build clean template database.');
  }
  if (!fs.existsSync(prismaCli)) {
    throw new Error('Prisma CLI not found in backend/node_modules; run npm install first.');
  }

  fs.mkdirSync(prismaDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });

  const tempDbPath = path.join(prismaDir, `_build_clean_${Date.now()}.db`);
  const cleanDistDb = path.join(prismaDir, 'clean_dist.db');
  const devDistDb = path.join(prismaDir, 'dev_dist.db');
  const templateDb = path.join(dataDir, 'template.db');
  const nodeBin = getBundledNodePath(rootDir);

  try {
    const dbUrl = `file:${tempDbPath.replace(/\\/g, '/')}`;
    execSync(`"${nodeBin}" "${prismaCli}" db push --schema="${schemaPath}" --skip-generate --accept-data-loss`, {
      cwd: backendDir,
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: 'pipe',
      timeout: 60000
    });

    if (!fs.existsSync(tempDbPath)) {
      throw new Error('Prisma db push completed without creating clean SQLite database file.');
    }

    fs.copyFileSync(tempDbPath, cleanDistDb);
    fs.copyFileSync(tempDbPath, devDistDb);
    fs.copyFileSync(tempDbPath, templateDb);

    const stat = fs.statSync(cleanDistDb);
    return {
      success: true,
      message: 'Clean empty template database rebuilt from current schema.prisma (zero live shop data).',
      path: cleanDistDb,
      sizeMb: (stat.size / (1024 * 1024)).toFixed(2),
      updatedAt: stat.mtime.toISOString()
    };
  } finally {
    for (const f of [tempDbPath, `${tempDbPath}-wal`, `${tempDbPath}-shm`]) {
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {}
    }
  }
}

/**
 * Lists built client .EXE installers and portable .ZIP ship packages in dist_installer/ & releases/.
 */
function listBuiltInstallers(customRootDir = null) {
  const rootDir = customRootDir ? path.resolve(customRootDir) : path.resolve(__dirname, '../../..');
  const distDir = path.join(rootDir, 'dist_installer');
  const releasesDir = path.join(rootDir, 'releases');
  const seen = new Map();

  const readManifestFor = (baseDir, fileName) => {
    const baseNoExt = fileName.replace(/\.(exe|zip)$/i, '');
    const mfPath = path.join(baseDir, `${baseNoExt}_manifest.json`);
    if (fs.existsSync(mfPath)) {
      try {
        return JSON.parse(fs.readFileSync(mfPath, 'utf8'));
      } catch (_) {}
    }
    return null;
  };

  const scanDir = (dirPath, sourceFolder) => {
    if (!fs.existsSync(dirPath)) return;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (ext !== '.exe' && ext !== '.zip') continue;

      const fullPath = path.join(dirPath, entry.name);
      const stat = fs.statSync(fullPath);
      const mf = readManifestFor(dirPath, entry.name) || readManifestFor(distDir, entry.name);
      const type = ext === '.exe' ? 'EXE' : 'ZIP';
      const clientMatch = entry.name.match(/^BusySync_(?:Setup|Ship)_(.+?)_(\d{8})\./i);

      const item = {
        fileName: entry.name,
        type,
        sourceFolder,
        sizeBytes: stat.size,
        sizeMb: (stat.size / (1024 * 1024)).toFixed(2),
        modifiedAt: stat.mtime.toISOString(),
        version: mf?.version || null,
        clientName: mf?.clientName || (clientMatch ? clientMatch[1].replace(/_/g, ' ') : 'Standard'),
        erpFocus: mf?.erpFocus || 'ALL',
        tunnelMode: mf?.tunnelMode || 'QUICK',
        publicTunnelUrl: mf?.publicTunnelUrl || null,
        targetHwid: mf?.targetHwid || null,
        sha256: mf?.sha256 || null,
        downloadUrl: `/api/license/download/${encodeURIComponent(entry.name)}`
      };

      const existing = seen.get(entry.name);
      if (!existing || new Date(item.modifiedAt) > new Date(existing.modifiedAt)) {
        seen.set(entry.name, item);
      }
    }
  };

  scanDir(releasesDir, 'releases');
  scanDir(distDir, 'dist_installer');

  return Array.from(seen.values()).sort(
    (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
  );
}

/**
 * Safely deletes a compiled .EXE / .ZIP build artifact and companion metadata files.
 */
function deleteBuiltInstaller(fileName, customRootDir = null) {
  const rawName = String(fileName || '').trim();
  if (!rawName || rawName.includes('..') || rawName.includes('/') || rawName.includes('\\')) {
    throw new Error('Invalid artifact filename.');
  }
  const safeName = path.basename(rawName);
  if (!safeName || !/\.(exe|zip)$/i.test(safeName)) {
    throw new Error('Valid .exe or .zip filename is required.');
  }

  const rootDir = customRootDir ? path.resolve(customRootDir) : path.resolve(__dirname, '../../..');
  const distDir = path.join(rootDir, 'dist_installer');
  const releasesDir = path.join(rootDir, 'releases');
  const baseNoExt = safeName.replace(/\.(exe|zip)$/i, '');

  const companions = [
    safeName,
    `${baseNoExt}.iss`,
    `${baseNoExt}_manifest.json`,
    `${baseNoExt}_license.key`,
    `${baseNoExt}_license_details.txt`,
    `${baseNoExt}_ota_config.json`,
    `${baseNoExt}_tunnel_config.json`
  ];

  let removedCount = 0;
  for (const dir of [distDir, releasesDir]) {
    const resolvedDir = path.resolve(dir);
    for (const comp of companions) {
      const target = path.resolve(resolvedDir, comp);
      if (!target.startsWith(resolvedDir + path.sep)) continue;
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
        removedCount++;
      }
    }
  }

  if (removedCount === 0) {
    throw new Error(`Artifact '${safeName}' not found.`);
  }

  return { success: true, message: `Deleted installer artifact '${safeName}' cleanly.` };
}

async function buildInstallerExe(options = {}) {
  const rootDir = options.rootDir
    ? path.resolve(options.rootDir)
    : path.resolve(__dirname, '../../..');
  const outputDir = path.join(rootDir, 'dist_installer');
  const releasesDir = path.join(rootDir, 'releases');

  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  if (!fs.existsSync(releasesDir)) fs.mkdirSync(releasesDir, { recursive: true });

  const clientName = options.clientName ? String(options.clientName).trim() : null;
  const cleanClient = clientName ? clientName.replace(/[^a-zA-Z0-9_-]/g, '_') : 'General';
  const erpFocus = ALLOWED_ERP_MODES.has(String(options.erpFocus || '').toUpperCase())
    ? String(options.erpFocus).toUpperCase()
    : 'ALL';
  const rawTunnelToken = String(options.cloudflareTunnelToken || '').trim();
  const requestedTunnelMode = String(options.tunnelMode || '').trim().toUpperCase();
  const tunnelMode = ALLOWED_TUNNEL_MODES.has(requestedTunnelMode)
    ? requestedTunnelMode
    : (rawTunnelToken ? 'CLOUDFLARE_NAMED' : 'QUICK');
  const publicTunnelUrl = String(options.publicTunnelUrl || '').trim().replace(/\/+$/, '');
  const autoStartTunnel = tunnelMode === 'DISABLED' ? false : options.autoStartTunnel !== false;

  const otaService = require('./otaService');
  const scopedOta = options.rootDir && typeof otaService.OtaService === 'function'
    ? new otaService.OtaService({ rootDir })
    : otaService;
  const activeVersion = scopedOta.getCurrentVersion() || '1.3.4';
  const otaConfig = scopedOta.getConfig() || {};
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const baseFileName = clientName
    ? `BusySync_Setup_${cleanClient}_${timestamp}`
    : `BusySync_Setup_v${activeVersion}`;

  const outputExePath = path.join(outputDir, `${baseFileName}.exe`);
  const releaseExePath = path.join(releasesDir, `${baseFileName}.exe`);
  const issScriptPath = path.join(outputDir, `${baseFileName}.iss`);
  const manifestFile = path.join(outputDir, `${baseFileName}_manifest.json`);

  const isccPath = findIsccCompiler();
  if (!options.dryRunIssOnly && !isccPath) {
    throw new Error('Inno Setup compiler (ISCC.exe) was not found on this system. Please verify Inno Setup 6 is installed.');
  }

  // Ensure bundled Node.js runtime exists
  const runtimeDir = path.join(rootDir, 'backend', 'runtime');
  const bundledNodeExe = path.join(runtimeDir, 'node.exe');
  if (!fs.existsSync(bundledNodeExe)) {
    if (!fs.existsSync(runtimeDir)) fs.mkdirSync(runtimeDir, { recursive: true });
    const systemNode = process.execPath;
    if (fs.existsSync(systemNode)) {
      try { fs.copyFileSync(systemNode, bundledNodeExe); } catch (_) {}
    }
  }

  // Strictly use clean empty template DB (never leak live shop dev.db!)
  const templateDb = path.join(rootDir, 'backend', 'data', 'template.db');
  const cleanDistDb = path.join(rootDir, 'backend', 'prisma', 'clean_dist.db');
  const distDb = path.join(rootDir, 'backend', 'prisma', 'dev_dist.db');
  if (!fs.existsSync(cleanDistDb) && !fs.existsSync(distDb)) {
    rebuildCleanTemplateDb(rootDir);
  }
  const sourceDb = fs.existsSync(cleanDistDb) ? cleanDistDb : distDb;
  if (!fs.existsSync(sourceDb)) {
    throw new Error('Clean empty template DB (clean_dist.db) is missing. Rebuild clean template DB before compiling installer.');
  }
  fs.mkdirSync(path.join(rootDir, 'backend', 'data'), { recursive: true });
  fs.copyFileSync(sourceDb, templateDb);

  // Ensure native BusySync.exe launcher exists
  const rootExe = path.join(rootDir, 'BusySync.exe');
  const launcherCs = path.join(rootDir, 'launcher.cs');
  if (!fs.existsSync(rootExe) && fs.existsSync(launcherCs)) {
    const cscPath = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
    if (fs.existsSync(cscPath)) {
      try {
        execSync(`"${cscPath}" /target:winexe /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:"${rootExe}" "${launcherCs}"`, { stdio: 'pipe' });
      } catch (_) {}
    }
  }

  // Compile frontend distribution if missing or explicitly requested
  const distDir = path.join(rootDir, 'frontend', 'dist');
  if (options.rebuildFrontend || !fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
    execSync('npm.cmd run build', { cwd: path.join(rootDir, 'frontend'), stdio: 'pipe', timeout: 90000 });
  }

  // Stage license key if provided
  let customLicenseDirective = '';
  if (options.licenseKey) {
    const stageLicensePath = path.join(outputDir, `${baseFileName}_license.key`);
    fs.writeFileSync(stageLicensePath, String(options.licenseKey).trim(), 'utf8');
    customLicenseDirective = `Source: "${stageLicensePath}"; DestDir: "{app}"; DestName: "license.key"; Flags: ignoreversion`;
  }

  // Stage sanitized client Patch Hub config if a non-localhost Hub URL or GitHub Releases repo is configured
  let otaConfigDirective = '';
  const sanitizedOtaCfgPath = path.join(outputDir, `${baseFileName}_ota_config.json`);
  const effectiveHostingMode = String(options.hostingMode || otaConfig.hostingMode || 'LOCAL_LAN').trim().toUpperCase();
  const effectiveGithubRepo = String(options.githubRepo || otaConfig.githubRepo || '').trim();
  const configuredHubUrl = String(
    options.publicHubUrl ||
    otaConfig.publicHubUrl ||
    (effectiveHostingMode === 'GITHUB_RELEASES' && effectiveGithubRepo
      ? `https://github.com/${effectiveGithubRepo}/releases/latest/download/manifest.json`
      : '') ||
    otaConfig.masterUrl ||
    ''
  ).trim();
  if ((configuredHubUrl && !/localhost|127\.0\.0\.1/i.test(configuredHubUrl)) || (effectiveHostingMode === 'GITHUB_RELEASES' && effectiveGithubRepo)) {
    fs.writeFileSync(sanitizedOtaCfgPath, JSON.stringify({
      masterUrl: configuredHubUrl.replace(/\/+$/, ''),
      publicHubUrl: configuredHubUrl.replace(/\/+$/, ''),
      hostingMode: effectiveHostingMode === 'GITHUB_RELEASES' && effectiveGithubRepo ? 'GITHUB_RELEASES' : 'CUSTOM_HTTPS',
      githubRepo: effectiveGithubRepo,
      autoCheck: true,
      channel: 'stable',
      lastChecked: null
    }, null, 2), 'utf8');
    otaConfigDirective = `Source: "${sanitizedOtaCfgPath}"; DestDir: "{app}\\backend\\data"; DestName: "ota_config.json"; Flags: ignoreversion onlyifdoesntexist`;
  }

  // Stage per-client Cloudflare Tunnel configuration if configured
  let tunnelConfigDirective = '';
  const stagedTunnelCfgPath = path.join(outputDir, `${baseFileName}_tunnel_config.json`);
  if (rawTunnelToken || publicTunnelUrl || tunnelMode !== 'QUICK' || !autoStartTunnel) {
    fs.writeFileSync(stagedTunnelCfgPath, JSON.stringify({
      tunnelMode,
      cloudflareTunnelToken: rawTunnelToken,
      publicTunnelUrl,
      autoStartTunnel
    }, null, 2), 'utf8');
    tunnelConfigDirective = `Source: "${stagedTunnelCfgPath}"; DestDir: "{app}\\backend\\data"; DestName: "tunnel_config.json"; Flags: ignoreversion onlyifdoesntexist`;
  }

  const issContent = `; ========================================================
;  BusySync ERP Suite - Automated Single-File Inno Setup Wizard
;  Auto-Generated: ${new Date().toISOString()}
;  Client: ${clientName || 'Standard Commercial Distribution'}
; ========================================================

#define MyAppName "BusySync ERP Suite"
#define MyAppVersion "${activeVersion}"
#define MyAppPublisher "BusySync Systems Pvt Ltd"
#define MyAppURL "https://passbook.busysync.in"
#define MyAppExeName "BusySync.exe"

[Setup]
AppId={{8B3F279A-4E11-4A59-86BC-9E862621C942}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\\BusySync
DisableDirPage=no
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
OutputDir=${outputDir}
OutputBaseFilename=${baseFileName}
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
UninstallDisplayIcon={app}\\BusySync.ico
SetupIconFile=${path.join(rootDir, 'BusySync.ico')}

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Dirs]
Name: "{app}"; Permissions: users-full
Name: "{app}\\backend\\prisma"; Permissions: users-full
Name: "{app}\\backend\\data"; Permissions: users-full
Name: "{app}\\backend\\data\\baileys_auth"; Permissions: users-full
Name: "{app}\\backend\\logs"; Permissions: users-full
Name: "{app}\\backend\\uploads"; Permissions: users-full

[Files]
; 1. Core Native Launcher & Runtime
Source: "${path.join(rootDir, 'BusySync.exe')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'BusySync.ico')}"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'assets', 'BusySync.ico')}"; DestDir: "{app}\\backend\\assets"; Flags: ignoreversion skipifsourcedoesntexist
Source: "${bundledNodeExe}"; DestDir: "{app}\\backend\\runtime"; Flags: ignoreversion
Source: "${path.join(rootDir, 'start.bat')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'start_hidden.vbs')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'stop.bat')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'watchdog.js')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'install_windows_service.bat')}"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "${path.join(rootDir, 'setup_prerequisites.bat')}"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "${path.join(rootDir, 'README.md')}"; DestDir: "{app}"; Flags: ignoreversion
${customLicenseDirective}

; 2. Frontend Production Build
Source: "${distDir}\\*"; DestDir: "{app}\\frontend\\dist"; Flags: ignoreversion recursesubdirs createallsubdirs

; 3. Backend Application Source & Production Modules
Source: "${path.join(rootDir, 'backend', 'src')}\\*"; DestDir: "{app}\\backend\\src"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "${path.join(rootDir, 'backend', 'AdvPack')}\\*"; DestDir: "{app}\\backend\\AdvPack"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "${path.join(rootDir, 'backend', 'Tally')}\\*"; DestDir: "{app}\\backend\\Tally"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "${path.join(rootDir, 'backend', 'Vyapar')}\\*"; DestDir: "{app}\\backend\\Vyapar"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'Marg')}\\*"; DestDir: "{app}\\backend\\Marg"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'MyBillBook')}\\*"; DestDir: "{app}\\backend\\MyBillBook"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'UniversalSync')}\\*"; DestDir: "{app}\\backend\\UniversalSync"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'assets')}\\*"; DestDir: "{app}\\backend\\assets"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'bin')}\\*"; DestDir: "{app}\\backend\\bin"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'scripts')}\\*"; DestDir: "{app}\\backend\\scripts"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'node_modules')}\\*"; DestDir: "{app}\\backend\\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp*,*.tmp,*.log,*.map,*.ts,*.md,test,tests,example,examples,.cache,*.cache*,.local-chromium,*local-chromium*,*chrome-win*"
Source: "${path.join(rootDir, 'backend', 'prisma', 'schema.prisma')}"; DestDir: "{app}\\backend\\prisma"; Flags: ignoreversion
Source: "${path.join(rootDir, 'backend', 'package.json')}"; DestDir: "{app}\\backend"; Flags: ignoreversion
Source: "${path.join(rootDir, 'backend', 'index.js')}"; DestDir: "{app}\\backend"; Flags: ignoreversion
Source: "${path.join(rootDir, 'backend', 'data', 'license_authority_public.pem')}"; DestDir: "{app}\\backend\\data"; Flags: ignoreversion skipifsourcedoesntexist
Source: "${templateDb}"; DestDir: "{app}\\backend\\data"; Flags: ignoreversion skipifsourcedoesntexist
Source: "${sourceDb}"; DestDir: "{app}\\backend\\prisma"; Flags: ignoreversion skipifsourcedoesntexist
Source: "${templateDb}"; DestDir: "{app}\\backend\\prisma"; DestName: "dev.db"; Flags: onlyifdoesntexist
Source: "${templateDb}"; DestDir: "{app}\\backend"; DestName: "dev.db"; Flags: onlyifdoesntexist

; 4. Pre-configure Client Patch Hub Endpoint, Tunnel & Version
${otaConfigDirective}
${tunnelConfigDirective}
Source: "${path.join(rootDir, 'version.json')}"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist

[Icons]
Name: "{group}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"; IconFilename: "{app}\\BusySync.ico"
Name: "{group}\\Stop BusySync Services"; Filename: "{app}\\stop.bat"; IconFilename: "{app}\\BusySync.ico"
Name: "{group}\\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"; IconFilename: "{app}\\BusySync.ico"; Tasks: desktopicon

[Run]
; 1. Generate clean default client configuration if missing
Filename: "cmd.exe"; Parameters: "/c if not exist ""{app}\\backend\\.env"" (echo DATABASE_URL=""file:./dev.db""> ""{app}\\backend\\.env"" && echo PORT=3001>> ""{app}\\backend\\.env"" && echo BUSYSYNC_CLIENT_BUILD=true>> ""{app}\\backend\\.env"" && echo BUSYSYNC_DEFAULT_SOFTWARE=${erpFocus}>> ""{app}\\backend\\.env"" && echo CLOUDFLARE_TUNNEL_MODE=${tunnelMode}>> ""{app}\\backend\\.env"" && echo AUTO_START_TUNNEL=${autoStartTunnel ? 'true' : 'false'}>> ""{app}\\backend\\.env"" && echo BYPASS_LICENSE=false>> ""{app}\\backend\\.env"")"; Flags: runhidden; StatusMsg: "Configuring Application Settings..."

; 2. Grant read/write permissions to prevent EPERM and SQLite lock errors
Filename: "icacls.exe"; Parameters: """{app}"" /grant *S-1-5-32-545:(OI)(CI)F /T /C /Q"; Flags: runhidden; StatusMsg: "Configuring Application Permissions..."

; 3. Configure Windows Firewall to allow Multi-User LAN access on Port 3001
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=""BusySync ERP LAN Service"" dir=in action=allow protocol=TCP localport=3001 profile=any"; Flags: runhidden; StatusMsg: "Configuring Windows Firewall for Multi-User LAN Access (Port 3001)..."

; 4. Auto-Launch application after installation
Filename: "{app}\\BusySync.exe"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\\stop.bat"; Flags: runhidden; RunOnceId: "StopBusySyncServices"
Filename: "netsh"; Parameters: "advfirewall firewall delete rule name=""BusySync ERP LAN Service"""; Flags: runhidden; RunOnceId: "DeleteBusySyncFirewallRule"

[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  SafeDir, AppDir, DbFile, WalFile, ShmFile: String;
begin
  if CurUninstallStep = usUninstall then
  begin
    AppDir := ExpandConstant('{app}');
    SafeDir := 'C:\\BusySync_Preserved_Data';
    ForceDirectories(SafeDir);
    ForceDirectories(SafeDir + '\\backups');

    DbFile := AppDir + '\\backend\\prisma\\dev.db';
    if FileExists(DbFile) then
      CopyFile(DbFile, SafeDir + '\\dev.db', False)
    else
    begin
      DbFile := AppDir + '\\backend\\dev.db';
      if FileExists(DbFile) then
        CopyFile(DbFile, SafeDir + '\\dev.db', False);
    end;

    WalFile := AppDir + '\\backend\\prisma\\dev.db-wal';
    if FileExists(WalFile) then
      CopyFile(WalFile, SafeDir + '\\dev.db-wal', False);

    ShmFile := AppDir + '\\backend\\prisma\\dev.db-shm';
    if FileExists(ShmFile) then
      CopyFile(ShmFile, SafeDir + '\\dev.db-shm', False);

    if FileExists(AppDir + '\\license.key') then
      CopyFile(AppDir + '\\license.key', SafeDir + '\\license.key', False);

    if FileExists(AppDir + '\\backend\\.env') then
      CopyFile(AppDir + '\\backend\\.env', SafeDir + '\\.env', False);
  end;

  if CurUninstallStep = usPostUninstall then
  begin
    MsgBox(
      'BusySync uninstalled successfully.'#13#10#13#10 +
      'Your accounting databases and backups remain safely preserved in:'#13#10 +
      '  • C:\\BusySync_Preserved_Data',
      mbInformation, MB_OK
    );
  end;
end;
`;

  fs.writeFileSync(issScriptPath, issContent, 'utf8');

  if (!options.dryRunIssOnly) {
    const compileCmd = `"${isccPath}" "${issScriptPath}"`;
    execSync(compileCmd, { stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 50 * 1024 * 1024, timeout: 180000 });

    if (!fs.existsSync(outputExePath)) {
      throw new Error('ISCC compilation finished but installer executable was not created.');
    }

    try { fs.copyFileSync(outputExePath, releaseExePath); } catch (_) {}
  }

  const targetBinary = fs.existsSync(outputExePath) ? outputExePath : null;
  const exeStats = targetBinary ? fs.statSync(targetBinary) : { size: 0 };
  const sizeMb = (exeStats.size / (1024 * 1024)).toFixed(2);
  const sha256 = targetBinary ? crypto.createHash('sha256').update(fs.readFileSync(targetBinary)).digest('hex') : null;

  const manifest = {
    appName: 'BusySync ERP Suite',
    version: activeVersion,
    buildDate: new Date().toISOString(),
    clientName: clientName || 'Standard',
    targetHwid: options.targetHwid || null,
    erpFocus,
    tunnelMode,
    publicTunnelUrl: publicTunnelUrl || null,
    autoStartTunnel,
    hubUrl: configuredHubUrl && !/localhost|127\.0\.0\.1/i.test(configuredHubUrl) ? configuredHubUrl : null,
    setupExecutable: `${baseFileName}.exe`,
    issPath: issScriptPath,
    targetDirectory: '{autopf}\\BusySync',
    fileSizeBytes: exeStats.size,
    fileSizeMb: `${sizeMb} MB`,
    sha256,
    downloadUrl: `/api/license/download/${encodeURIComponent(`${baseFileName}.exe`)}`
  };

  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), 'utf8');
  if (fs.existsSync(releasesDir)) {
    try { fs.writeFileSync(path.join(releasesDir, `${baseFileName}_manifest.json`), JSON.stringify(manifest, null, 2), 'utf8'); } catch (_) {}
  }

  return {
    success: true,
    message: `Standalone Windows Installer (.exe) compiled successfully!`,
    fileName: `${baseFileName}.exe`,
    filePath: outputExePath,
    fileSizeMb: sizeMb,
    sha256,
    version: activeVersion,
    erpFocus,
    tunnelMode,
    publicTunnelUrl: publicTunnelUrl || null,
    licenseKey: options.licenseKey || null,
    targetHwid: options.targetHwid || null,
    downloadUrl: `/api/license/download/${encodeURIComponent(`${baseFileName}.exe`)}`,
    manifest
  };
}

module.exports = {
  buildInstallerExe,
  findIsccCompiler,
  inspectInstallerReadiness,
  rebuildCleanTemplateDb,
  listBuiltInstallers,
  deleteBuiltInstaller
};

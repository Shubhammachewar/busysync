const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

function findIsccCompiler() {
  const possiblePaths = [
    'C:\\Users\\Shubham_pc\\AppData\\Local\\Programs\\Inno Setup 6\\ISCC.exe',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Inno Setup 6', 'ISCC.exe') : null,
    'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
    'C:\\Program Files\\Inno Setup 6\\ISCC.exe'
  ].filter(Boolean);

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) return p;
  }

  // Fallback to checking PATH
  try {
    const stdout = execSync('where iscc', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (stdout && fs.existsSync(stdout.split(/\r?\n/)[0])) {
      return stdout.split(/\r?\n/)[0];
    }
  } catch (_) {}

  return null;
}

async function buildInstallerExe(options = {}) {
  const rootDir = path.resolve(__dirname, '../../..');
  const outputDir = path.join(rootDir, 'dist_installer');
  const releasesDir = path.join(rootDir, 'releases');

  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  if (!fs.existsSync(releasesDir)) fs.mkdirSync(releasesDir, { recursive: true });

  const clientName = options.clientName ? options.clientName.trim() : null;
  const cleanClient = clientName ? clientName.replace(/[^a-zA-Z0-9_-]/g, '_') : 'General';
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const baseFileName = clientName 
    ? `BusySync_Setup_${cleanClient}_${timestamp}` 
    : `BusySync_Setup_v1.3.1`;
  
  const outputExePath = path.join(outputDir, `${baseFileName}.exe`);
  const releaseExePath = path.join(releasesDir, `${baseFileName}.exe`);
  const issScriptPath = path.join(outputDir, `${baseFileName}.iss`);
  const manifestFile = path.join(outputDir, `${baseFileName}_manifest.json`);

  const isccPath = findIsccCompiler();
  if (!isccPath) {
    throw new Error('Inno Setup compiler (ISCC.exe) was not found on this system. Please verify Inno Setup 6 is installed.');
  }

  // Ensure runtime node.exe exists
  const runtimeDir = path.join(rootDir, 'backend', 'runtime');
  const bundledNodeExe = path.join(runtimeDir, 'node.exe');
  if (!fs.existsSync(bundledNodeExe)) {
    if (!fs.existsSync(runtimeDir)) fs.mkdirSync(runtimeDir, { recursive: true });
    const systemNode = process.execPath;
    if (fs.existsSync(systemNode)) {
      try { fs.copyFileSync(systemNode, bundledNodeExe); } catch (_) {}
    }
  }

  // Ensure database template exists for first-time installations
  const templateDb = path.join(rootDir, 'backend', 'data', 'template.db');
  const currentDb = path.join(rootDir, 'backend', 'dev.db');
  if (fs.existsSync(currentDb)) {
    try {
      if (!fs.existsSync(path.join(rootDir, 'backend', 'data'))) {
        fs.mkdirSync(path.join(rootDir, 'backend', 'data'), { recursive: true });
      }
      fs.copyFileSync(currentDb, templateDb);
    } catch (_) {}
  }

  // Ensure launcher BusySync.exe exists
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

  // Ensure frontend distribution exists
  const distDir = path.join(rootDir, 'frontend', 'dist');
  if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
    try {
      execSync('npm.cmd run build', { cwd: path.join(rootDir, 'frontend'), stdio: 'pipe', timeout: 60000 });
    } catch (_) {}
  }

  // If a specific client license key was provided, stage it
  let customLicenseDirective = '';
  if (options.licenseKey) {
    const stageLicensePath = path.join(outputDir, `${baseFileName}_license.key`);
    fs.writeFileSync(stageLicensePath, options.licenseKey.trim(), 'utf8');
    customLicenseDirective = `Source: "${stageLicensePath}"; DestDir: "{app}"; DestName: "license.key"; Flags: ignoreversion`;
  } else if (fs.existsSync(path.join(rootDir, 'license.key'))) {
    customLicenseDirective = `Source: "${path.join(rootDir, 'license.key')}"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist`;
  }

  // Generate Inno Setup Script (.iss)
  const issContent = `; ========================================================
;  BusySync ERP Suite - Automated Single-File Inno Setup Wizard
;  Auto-Generated: ${new Date().toISOString()}
;  Client: ${clientName || 'Standard Commercial Distribution'}
; ========================================================

#define MyAppName "BusySync ERP Suite"
#define MyAppVersion "1.3.1"
#define MyAppPublisher "BusySync Systems Pvt Ltd"
#define MyAppURL "https://krushakpassbook.loca.lt"
#define MyAppExeName "BusySync.exe"

[Setup]
AppId={{8B3F279A-4E11-4A59-86BC-9E862621C942}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName=C:\\BusySync
DisableDirPage=no
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
OutputDir=${outputDir}
OutputBaseFilename=${baseFileName}
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
; 1. Core Native Launcher & Runtime
Source: "${path.join(rootDir, 'BusySync.exe')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${bundledNodeExe}"; DestDir: "{app}\\backend\\runtime"; Flags: ignoreversion
Source: "${path.join(rootDir, 'start.bat')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'start_hidden.vbs')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'stop.bat')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'watchdog.js')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(rootDir, 'README.md')}"; DestDir: "{app}"; Flags: ignoreversion
${customLicenseDirective}

; 2. Frontend Production Build (Pre-compiled React Bundle)
Source: "${distDir}\\*"; DestDir: "{app}\\frontend\\dist"; Flags: ignoreversion recursesubdirs createallsubdirs

; 3. Backend Application Source & Production Modules
Source: "${path.join(rootDir, 'backend', 'src')}\\*"; DestDir: "{app}\\backend\\src"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "${path.join(rootDir, 'backend', 'AdvPack')}\\*"; DestDir: "{app}\\backend\\AdvPack"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "${path.join(rootDir, 'backend', 'Tally')}\\*"; DestDir: "{app}\\backend\\Tally"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "${path.join(rootDir, 'backend', 'assets')}\\*"; DestDir: "{app}\\backend\\assets"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'bin')}\\*"; DestDir: "{app}\\backend\\bin"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'scripts')}\\*"; DestDir: "{app}\\backend\\scripts"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "${path.join(rootDir, 'backend', 'node_modules')}\\*"; DestDir: "{app}\\backend\\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp*,*.tmp,*.log,*.map,*.ts,*.md,test,tests,example,examples,.cache,*\\.local-chromium\\*"
Source: "${path.join(rootDir, 'backend', 'prisma', 'schema.prisma')}"; DestDir: "{app}\\backend\\prisma"; Flags: ignoreversion
Source: "${path.join(rootDir, 'backend', 'package.json')}"; DestDir: "{app}\\backend"; Flags: ignoreversion
Source: "${path.join(rootDir, 'backend', 'index.js')}"; DestDir: "{app}\\backend"; Flags: ignoreversion
Source: "${path.join(rootDir, 'backend', 'data', 'license_authority_public.pem')}"; DestDir: "{app}\\backend\\data"; Flags: ignoreversion skipifsourcedoesntexist
${fs.existsSync(templateDb) ? `Source: "${templateDb}"; DestDir: "{app}\\backend"; DestName: "dev.db"; Flags: onlyifdoesntexist` : ''}

[Icons]
Name: "{group}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"
Name: "{group}\\Stop BusySync Services"; Filename: "{app}\\stop.bat"
Name: "{group}\\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"; Tasks: desktopicon

[Run]
; 1. Generate default client configuration if missing
Filename: "cmd.exe"; Parameters: "/c if not exist ""{app}\\backend\\.env"" (echo DATABASE_URL=""file:./dev.db""> ""{app}\\backend\\.env"" && echo PORT=3001>> ""{app}\\backend\\.env"" && echo BUSY_DATA_FOLDER=""C:\\Busy Backup"">> ""{app}\\backend\\.env"" && echo BUSYSYNC_CLIENT_BUILD=true>> ""{app}\\backend\\.env"" && echo BYPASS_LICENSE=false>> ""{app}\\backend\\.env"")"; Flags: runhidden; StatusMsg: "Configuring Application Settings..."

; 2. Configure Windows Firewall to allow Multi-User LAN access on Port 3001
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=""BusySync ERP LAN Service"" dir=in action=allow protocol=TCP localport=3001 profile=any"; Flags: runhidden; StatusMsg: "Configuring Windows Firewall for Multi-User LAN Access (Port 3001)..."

; 3. Auto-Launch application after installation
Filename: "{app}\\BusySync.exe"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
; Stop all running services before uninstallation
Filename: "{app}\\stop.bat"; Flags: runhidden
; Remove Firewall rule
Filename: "netsh"; Parameters: "advfirewall firewall delete rule name=""BusySync ERP LAN Service"""; Flags: runhidden
`;

  fs.writeFileSync(issScriptPath, issContent, 'utf8');

  // Compile using Inno Setup ISCC.exe
  const compileCmd = `"${isccPath}" "${issScriptPath}"`;
  execSync(compileCmd, { stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 50 * 1024 * 1024, timeout: 180000 });

  if (!fs.existsSync(outputExePath)) {
    throw new Error('ISCC compilation finished but installer executable was not created.');
  }

  // Copy to releases directory for history / OTA distribution
  try {
    fs.copyFileSync(outputExePath, releaseExePath);
  } catch (_) {}

  const exeStats = fs.statSync(outputExePath);
  const sizeMb = (exeStats.size / (1024 * 1024)).toFixed(2);

  // Compute SHA-256 Checksum
  const fileBuffer = fs.readFileSync(outputExePath);
  const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  const manifest = {
    appName: 'BusySync ERP Suite',
    version: '1.3.1',
    buildDate: new Date().toISOString(),
    clientName: clientName || 'Standard',
    setupExecutable: `${baseFileName}.exe`,
    targetDirectory: 'C:\\BusySync',
    fileSizeBytes: exeStats.size,
    fileSizeMb: `${sizeMb} MB`,
    sha256,
    downloadUrl: `/dist_installer/${baseFileName}.exe`,
    releasesDownloadUrl: `/api/license/download/${encodeURIComponent(`${baseFileName}.exe`)}`
  };

  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), 'utf8');

  return {
    success: true,
    message: `Standalone Windows Installer (.exe) compiled successfully!`,
    fileName: `${baseFileName}.exe`,
    filePath: outputExePath,
    fileSizeMb: sizeMb,
    sha256,
    downloadUrl: `/dist_installer/${baseFileName}.exe`,
    manifest
  };
}

module.exports = { buildInstallerExe, findIsccCompiler };

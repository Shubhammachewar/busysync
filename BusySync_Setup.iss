; ========================================================
;  BusySync ERP Suite - Professional Windows Inno Setup Script
;  Version: 1.3.1
;  Installs to: C:\BusySync
;  Configures: Firewall Port 3001, Desktop & Start Menu Shortcuts
; ========================================================

#define MyAppName "BusySync ERP Suite"
#define MyAppVersion "1.3.1"
#define MyAppPublisher "BusySync Systems Pvt Ltd"
#define MyAppURL "https://krushakpassbook.loca.lt"
#define MyAppExeName "BusySync.exe"

[Setup]
; Unique GUID for BusySync ERP Suite
AppId={{8B3F279A-4E11-4A59-86BC-9E862621C942}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName=C:\BusySync
DisableDirPage=no
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
OutputDir=c:\Software\BusySync\dist_installer
OutputBaseFilename=BusySync_Setup_v1.3.1
SetupIconFile=c:\Software\BusySync\backend\assets\BusySync.ico
UninstallDisplayIcon={app}\BusySync.ico
WizardSmallImageFile=c:\Software\BusySync\backend\assets\wizard_small.bmp
WizardImageFile=c:\Software\BusySync\backend\assets\wizard_large.bmp
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
; Core Root Application & Supervisors
Source: "c:\Software\BusySync\BusySync.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "c:\Software\BusySync\backend\assets\BusySync.ico"; DestDir: "{app}\backend\assets"; Flags: ignoreversion
Source: "c:\Software\BusySync\backend\assets\BusySync_logo.png"; DestDir: "{app}\backend\assets"; Flags: ignoreversion skipifsourcedoesntexist
Source: "c:\Software\BusySync\start.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "c:\Software\BusySync\start_hidden.vbs"; DestDir: "{app}"; Flags: ignoreversion
Source: "c:\Software\BusySync\stop.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "c:\Software\BusySync\watchdog.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "c:\Software\BusySync\setup_prerequisites.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "c:\Software\BusySync\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "c:\Software\BusySync\license.key"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "c:\Software\BusySync\backend\bin\*"; DestDir: "{app}\backend\bin"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist

; Frontend Production Build (Pre-compiled React Bundle)
Source: "c:\Software\BusySync\frontend\dist\*"; DestDir: "{app}\frontend\dist"; Flags: ignoreversion recursesubdirs createallsubdirs

; Backend Application Source
Source: "c:\Software\BusySync\backend\src\*"; DestDir: "{app}\backend\src"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "c:\Software\BusySync\backend\AdvPack\*"; DestDir: "{app}\backend\AdvPack"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "c:\Software\BusySync\backend\Tally\*"; DestDir: "{app}\backend\Tally"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "c:\Software\BusySync\backend\prisma\schema.prisma"; DestDir: "{app}\backend\prisma"; Flags: ignoreversion
Source: "c:\Software\BusySync\backend\prisma\schema.sql"; DestDir: "{app}\backend\prisma"; Flags: ignoreversion skipifsourcedoesntexist
Source: "c:\Software\BusySync\backend\package.json"; DestDir: "{app}\backend"; Flags: ignoreversion
Source: "c:\Software\BusySync\backend\index.js"; DestDir: "{app}\backend"; Flags: ignoreversion
Source: "c:\Software\BusySync\backend\runtime\*"; DestDir: "{app}\backend\runtime"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "c:\Software\BusySync\backend\scripts\*"; DestDir: "{app}\backend\scripts"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "c:\Software\BusySync\backend\assets\*"; DestDir: "{app}\backend\assets"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "c:\Software\BusySync\backend\data\license_authority_public.pem"; DestDir: "{app}\backend\data"; Flags: ignoreversion skipifsourcedoesntexist

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\BusySync.ico"
Name: "{group}\Stop BusySync Services"; Filename: "{app}\stop.bat"; IconFilename: "{app}\BusySync.ico"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\BusySync.ico"; Tasks: desktopicon

[Run]
; 1. Generate default client configuration if missing
Filename: "cmd.exe"; Parameters: "/c if not exist ""{app}\backend\.env"" (echo DATABASE_URL=""file:./dev.db""> ""{app}\backend\.env"" && echo PORT=3001>> ""{app}\backend\.env"" && echo BUSY_DATA_FOLDER=""C:\Busy Backup"">> ""{app}\backend\.env"" && echo BUSYSYNC_CLIENT_BUILD=true>> ""{app}\backend\.env"" && echo BYPASS_LICENSE=false>> ""{app}\backend\.env"")"; Flags: runhidden; StatusMsg: "Configuring Application Settings..."

; 2. Configure Windows Firewall to allow Multi-User LAN access on Port 3001
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=""BusySync ERP LAN Service"" dir=in action=allow protocol=TCP localport=3001"; Flags: runhidden; StatusMsg: "Configuring Windows Firewall for Multi-User LAN Access (Port 3001)..."

; 3. Setup backend dependencies and initialize database
Filename: "cmd.exe"; Parameters: "/c cd /d ""{app}\backend"" && if not exist ""node_modules"" (call npm.cmd install --no-audit --omit=dev && call npx.cmd prisma generate) & if exist ""node_modules\prisma\build\index.js"" (call node.exe node_modules\prisma\build\index.js db push --accept-data-loss --skip-generate) else (call npx.cmd prisma db push --accept-data-loss --skip-generate)"; Flags: runhidden; StatusMsg: "Configuring Local Database & Runtime Engines (first-time setup)..."

; 4. Auto-Launch application after installation
Filename: "{app}\BusySync.exe"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
; Stop all running services before uninstallation
Filename: "{app}\stop.bat"; Flags: runhidden; RunOnceId: "StopBusySyncServices"
; Remove Firewall rule
Filename: "netsh"; Parameters: "advfirewall firewall delete rule name=""BusySync ERP LAN Service"""; Flags: runhidden; RunOnceId: "DeleteBusySyncFirewallRule"

[Code]
// Protect and preserve database, backups, and licensing during uninstallation
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  SafeDir, AppDir, DbFile, WalFile, ShmFile: String;
begin
  if CurUninstallStep = usUninstall then
  begin
    AppDir := ExpandConstant('{app}');
    SafeDir := 'C:\BusySync_Preserved_Data';
    ForceDirectories(SafeDir);
    ForceDirectories(SafeDir + '\backups');
    
    // 1. Safeguard primary SQLite database file
    DbFile := AppDir + '\backend\dev.db';
    if FileExists(DbFile) then
      FileCopy(DbFile, SafeDir + '\dev.db', False);

    // Safeguard SQLite WAL journal files if present
    WalFile := AppDir + '\backend\dev.db-wal';
    if FileExists(WalFile) then
      FileCopy(WalFile, SafeDir + '\dev.db-wal', False);

    ShmFile := AppDir + '\backend\dev.db-shm';
    if FileExists(ShmFile) then
      FileCopy(ShmFile, SafeDir + '\dev.db-shm', False);

    // 2. Safeguard Cryptographic Commercial License key
    if FileExists(AppDir + '\license.key') then
      FileCopy(AppDir + '\license.key', SafeDir + '\license.key', False);

    // 3. Safeguard environment settings
    if FileExists(AppDir + '\backend\.env') then
      FileCopy(AppDir + '\backend\.env', SafeDir + '\.env', False);
  end;

  if CurUninstallStep = usPostUninstall then
  begin
    MsgBox(
      'BusySync uninstalled successfully.'#13#10#13#10 +
      'DATABASE & BACKUP SAFETY GUARANTEE:'#13#10 +
      'Your databases, accounting transaction records, and backups have NOT been deleted.'#13#10 +
      'All business data is safely preserved in:'#13#10 +
      '  • C:\BusySync\backend\dev.db'#13#10 +
      '  • C:\BusySync_Preserved_Data\'#13#10 +
      '  • C:\Busy Backup\'#13#10#13#10 +
      'You can safely reinstall or restore your data at any time.',
      mbInformation, MB_OK
    );
  end;
end;

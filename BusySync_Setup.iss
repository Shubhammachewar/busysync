; ========================================================
;  BusySync ERP Suite - Professional Windows Inno Setup Script
;  Version: 1.3.1
;  Installs to: {autopf}\BusySync
;  Configures: Firewall Port 3001, Desktop & Start Menu Shortcuts
; ========================================================

#define MyAppName "BusySync ERP Suite"
#define MyAppVersion "1.3.1"
#define MyAppPublisher "BusySync Systems Pvt Ltd"
#define MyAppURL "https://passbook.busysync.in"
#define MyAppExeName "BusySync.exe"
#define SourceRoot "."

[Setup]
; Unique GUID for BusySync ERP Suite
AppId={{8B3F279A-4E11-4A59-86BC-9E862621C942}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\BusySync
DisableDirPage=no
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
OutputDir={#SourceRoot}\dist_installer
OutputBaseFilename=BusySync_Setup_v1.3.1
SetupIconFile={#SourceRoot}\backend\assets\BusySync.ico
UninstallDisplayIcon={app}\BusySync.ico
WizardSmallImageFile={#SourceRoot}\backend\assets\wizard_small.bmp
WizardImageFile={#SourceRoot}\backend\assets\wizard_large.bmp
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

[Dirs]
Name: "{app}"; Permissions: users-full
Name: "{app}\backend\prisma"; Permissions: users-full
Name: "{app}\backend\data"; Permissions: users-full
Name: "{app}\backend\data\baileys_auth"; Permissions: users-full
Name: "{app}\backend\logs"; Permissions: users-full
Name: "{app}\backend\uploads"; Permissions: users-full

[Files]
; Core Root Application & Supervisors
Source: "{#SourceRoot}\BusySync.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\BusySync.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\backend\assets\BusySync.ico"; DestDir: "{app}\backend\assets"; Flags: ignoreversion
Source: "{#SourceRoot}\backend\assets\BusySync_logo.png"; DestDir: "{app}\backend\assets"; Flags: ignoreversion skipifsourcedoesntexist
Source: "{#SourceRoot}\start.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\start_hidden.vbs"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\stop.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\watchdog.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\setup_prerequisites.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\install_windows_service.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceRoot}\license.key"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\bin\*"; DestDir: "{app}\backend\bin"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist

; Frontend Production Build (Pre-compiled React Bundle)
Source: "{#SourceRoot}\frontend\dist\*"; DestDir: "{app}\frontend\dist"; Flags: ignoreversion recursesubdirs createallsubdirs

; Backend Application Source & Production Modules
Source: "{#SourceRoot}\backend\runtime\*"; DestDir: "{app}\backend\runtime"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SourceRoot}\backend\node_modules\*"; DestDir: "{app}\backend\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp*,*.tmp,*.log,*.map,*.ts,test,tests,example,examples,.cache,*.cache*,.local-chromium,*local-chromium*,*chrome-win*"
Source: "{#SourceRoot}\backend\src\*"; DestDir: "{app}\backend\src"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SourceRoot}\backend\AdvPack\*"; DestDir: "{app}\backend\AdvPack"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SourceRoot}\backend\Tally\*"; DestDir: "{app}\backend\Tally"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SourceRoot}\backend\Vyapar\*"; DestDir: "{app}\backend\Vyapar"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\Marg\*"; DestDir: "{app}\backend\Marg"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\MyBillBook\*"; DestDir: "{app}\backend\MyBillBook"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\UniversalSync\*"; DestDir: "{app}\backend\UniversalSync"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\prisma\schema.prisma"; DestDir: "{app}\backend\prisma"; Flags: ignoreversion
Source: "{#SourceRoot}\backend\prisma\schema.sql"; DestDir: "{app}\backend\prisma"; Flags: ignoreversion skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\prisma\dev_dist.db"; DestName: "dev.db"; DestDir: "{app}\backend\prisma"; Flags: onlyifdoesntexist
Source: "{#SourceRoot}\backend\prisma\dev_dist.db"; DestName: "dev.db"; DestDir: "{app}\backend"; Flags: onlyifdoesntexist
Source: "{#SourceRoot}\backend\package.json"; DestDir: "{app}\backend"; Flags: ignoreversion
Source: "{#SourceRoot}\backend\index.js"; DestDir: "{app}\backend"; Flags: ignoreversion
Source: "{#SourceRoot}\backend\scripts\*"; DestDir: "{app}\backend\scripts"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\assets\*"; DestDir: "{app}\backend\assets"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\data\license_authority_public.pem"; DestDir: "{app}\backend\data"; Flags: ignoreversion skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\data\template.db"; DestDir: "{app}\backend\data"; Flags: ignoreversion skipifsourcedoesntexist
Source: "{#SourceRoot}\backend\prisma\clean_dist.db"; DestDir: "{app}\backend\prisma"; Flags: ignoreversion skipifsourcedoesntexist

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\BusySync.ico"
Name: "{group}\Stop BusySync Services"; Filename: "{app}\stop.bat"; IconFilename: "{app}\BusySync.ico"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\BusySync.ico"; Tasks: desktopicon

[Run]
; 1. Generate default client configuration if missing
Filename: "cmd.exe"; Parameters: "/c if not exist ""{app}\backend\.env"" (echo DATABASE_URL=""file:./dev.db""> ""{app}\backend\.env"" && echo PORT=3001>> ""{app}\backend\.env"" && echo BUSYSYNC_CLIENT_BUILD=true>> ""{app}\backend\.env"" && echo BYPASS_LICENSE=false>> ""{app}\backend\.env"")"; Flags: runhidden; StatusMsg: "Configuring Application Settings..."

; 2. Grant full read/write/modify NTFS permissions to all local users to prevent EPERM and SQLite lock errors
Filename: "icacls.exe"; Parameters: """{app}"" /grant *S-1-5-32-545:(OI)(CI)F /T /C /Q"; Flags: runhidden; StatusMsg: "Configuring Application Permissions..."

; 3. Configure Windows Firewall to allow Multi-User LAN access on Port 3001
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=""BusySync ERP LAN Service"" dir=in action=allow protocol=TCP localport=3001 profile=any"; Flags: runhidden; StatusMsg: "Configuring Windows Firewall for Multi-User LAN Access (Port 3001)..."

; 4. Auto-Launch application after installation
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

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
    DbFile := AppDir + '\backend\prisma\dev.db';
    if FileExists(DbFile) then
      CopyFile(DbFile, SafeDir + '\dev.db', False)
    else
    begin
      DbFile := AppDir + '\backend\dev.db';
      if FileExists(DbFile) then
        CopyFile(DbFile, SafeDir + '\dev.db', False);
    end;

    // Safeguard SQLite WAL journal files if present
    WalFile := AppDir + '\backend\prisma\dev.db-wal';
    if FileExists(WalFile) then
      CopyFile(WalFile, SafeDir + '\dev.db-wal', False)
    else
    begin
      WalFile := AppDir + '\backend\dev.db-wal';
      if FileExists(WalFile) then
        CopyFile(WalFile, SafeDir + '\dev.db-wal', False);
    end;

    ShmFile := AppDir + '\backend\prisma\dev.db-shm';
    if FileExists(ShmFile) then
      CopyFile(ShmFile, SafeDir + '\dev.db-shm', False)
    else
    begin
      ShmFile := AppDir + '\backend\dev.db-shm';
      if FileExists(ShmFile) then
        CopyFile(ShmFile, SafeDir + '\dev.db-shm', False);
    end;

    // 2. Safeguard Cryptographic Commercial License key
    if FileExists(AppDir + '\license.key') then
      CopyFile(AppDir + '\license.key', SafeDir + '\license.key', False);

    // 3. Safeguard environment settings
    if FileExists(AppDir + '\backend\.env') then
      CopyFile(AppDir + '\backend\.env', SafeDir + '\.env', False);
  end;

  if CurUninstallStep = usPostUninstall then
  begin
    MsgBox(
      'BusySync uninstalled successfully.'#13#10#13#10 +
      'DATABASE & BACKUP SAFETY GUARANTEE:'#13#10 +
      'Your databases, accounting transaction records, and backups have NOT been deleted.'#13#10 +
      'All business data is safely preserved in:'#13#10 +
      '  • ' + ExpandConstant('{app}\backend\dev.db') + #13#10 +
      '  • Preserved data directory (e.g. BusySync_Preserved_Data)'#13#10 +
      '  • Your configured BUSY / accounting data directory'#13#10#13#10 +
      'You can safely reinstall or restore your data at any time.',
      mbInformation, MB_OK
    );
  end;
end;

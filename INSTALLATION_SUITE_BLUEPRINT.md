# Universal Installation & Packaging Suite Blueprint

A complete blueprint and code template to package any Node.js / Full-Stack Web application into an enterprise Windows standalone desktop application and single-file setup installer (`.exe`), matching the architecture of **BusySync**.

---

## 🏗️ 1. Architecture Overview

```
[User Double Clicks App.exe]
           │
           ▼
┌───────────────────────────────────────┐
│       Native C# Launcher (JobObject)  │  <-- launcher.cs (compiled via csc.exe)
│  - System Tray Context Menu           │
│  - Single-Instance Mutex              │
│  - Zero-Zombie Child Process Guardian │
└──────────────────┬────────────────────┘
                   │ Starts silently
                   ▼
┌───────────────────────────────────────┐
│     Watchdog Supervisor (watchdog.js) │  <-- Auto-recovers on crash (2s loop)
│  - Auto-clears port collisions        │
│  - Monitors Backend & Frontend        │
│  - Heartbeat logging in /logs         │
└──────────────────┬────────────────────┘
                   │
         ┌─────────┴─────────┐
         ▼                   ▼
┌──────────────────┐ ┌──────────────────┐
│  Backend Service │ │  Frontend Static │
│  (Node.js/Express│ │  (Vite / React   │
│   Port 3000)     │ │   Port 5173/Dist)│
└──────────────────┘ └──────────────────┘
```

---

## ⚡ 2. Automated One-Line Generation

If you have BusySync on the system, run this single command to scaffold the entire suite into any project folder:

```cmd
cd /d "C:\Software\BusySync"
create_installation_suite.bat --target "C:\Software\TargetApp" --name "TargetApp" --title "Target App Suite" --port 3000 --compile
```

---

## 📄 3. Standalone Code Templates for Any New Software

If configuring manually from scratch, place the following files in your target project root.

Replace the placeholders:
- `{{APP_NAME}}`: e.g. `LiquarSync`
- `{{APP_TITLE}}`: e.g. `LiquarSync ERP Suite`
- `{{APP_PORT}}`: e.g. `3000`
- `{{APP_VERSION}}`: e.g. `1.0.0`
- `{{PUBLISHER}}`: e.g. `LiquarSync Systems`
- `{{APP_GUID}}`: Generate via PowerShell `[guid]::NewGuid().ToString("B").ToUpper()`

---

### File 1: `compile_launcher.bat`
Compiles `launcher.cs` into `{{APP_NAME}}.exe` using the Windows built-in Microsoft .NET Framework compiler (requires no Visual Studio or .NET SDK installation).

```bat
@echo off
setlocal
cd /d "%~dp0"

set "CSC_EXE="
if exist "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" (
    set "CSC_EXE=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
) else if exist "C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe" (
    set "CSC_EXE=C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe"
)

if not defined CSC_EXE (
    echo [ERROR] Microsoft .NET C# Compiler (csc.exe) was not found.
    pause
    exit /b 1
)

set "ICON_FLAG="
if exist "{{APP_NAME}}.ico" set "ICON_FLAG=/win32icon:{{APP_NAME}}.ico"

"%CSC_EXE%" /target:winexe /optimize+ /platform:anycpu %ICON_FLAG% /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:"{{APP_NAME}}.exe" "launcher.cs"
if %ERRORLEVEL% equ 0 (
    echo [OK] Compiled: {{APP_NAME}}.exe
) else (
    echo [ERROR] Compilation failed.
)
```

---

### File 2: `launcher.cs`
Win32 Job Object supervisor, System Tray menu, single-instance mutex, and auto browser opener.

```csharp
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("{{APP_TITLE}}")]
[assembly: AssemblyProduct("{{APP_TITLE}}")]
[assembly: AssemblyCompany("{{PUBLISHER}}")]
[assembly: AssemblyVersion("{{APP_VERSION}}.0")]

namespace {{APP_NAME}}Launcher
{
    public static class JobObjectManager
    {
        private const int JobObjectExtendedLimitInformation = 9;
        private const uint JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000;

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string lpName);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool SetInformationJobObject(IntPtr hJob, int JobObjectInfoClass, IntPtr lpJobObjectInfo, uint cbJobObjectInfoLength);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool AssignProcessToJobObject(IntPtr hJob, IntPtr hProcess);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool CloseHandle(IntPtr hObject);

        [StructLayout(LayoutKind.Sequential)]
        private struct IO_COUNTERS { public ulong r, w, o, rb, wb, ob; }
        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long p, j; public uint LimitFlags;
            public UIntPtr min, max; public uint act; public UIntPtr aff, pri, sch;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION b; public IO_COUNTERS io;
            public UIntPtr pm, jm, ppm, pjm;
        }

        private static IntPtr hJob = IntPtr.Zero;

        public static void Initialize()
        {
            try {
                hJob = CreateJobObject(IntPtr.Zero, "{{APP_NAME}}_Supervisor_JobObject");
                if (hJob != IntPtr.Zero) {
                    var info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
                    info.b.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                    int length = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
                    IntPtr pInfo = Marshal.AllocHGlobal(length);
                    try {
                        Marshal.StructureToPtr(info, pInfo, false);
                        SetInformationJobObject(hJob, JobObjectExtendedLimitInformation, pInfo, (uint)length);
                    } finally { Marshal.FreeHGlobal(pInfo); }
                }
            } catch { }
        }

        public static void TrackProcess(Process process)
        {
            if (process == null || process.HasExited || hJob == IntPtr.Zero) return;
            try { AssignProcessToJobObject(hJob, process.Handle); } catch { }
        }

        public static void Cleanup()
        {
            if (hJob != IntPtr.Zero) { CloseHandle(hJob); hJob = IntPtr.Zero; }
        }
    }

    static class Program
    {
        private static Mutex singleInstanceMutex = null;
        private const string MutexName = "{{APP_NAME}}_SingleInstance_Mutex_v1";

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool isSilentMode = false;
            foreach (string arg in args) {
                if (arg.Equals("--tray", StringComparison.OrdinalIgnoreCase) ||
                    arg.Equals("--silent", StringComparison.OrdinalIgnoreCase)) isSilentMode = true;
            }

            string appDir = AppDomain.CurrentDomain.BaseDirectory;
            string webAppUrl = "http://localhost:{{APP_PORT}}";

            bool createdNew = false;
            try { singleInstanceMutex = new Mutex(true, @"Global\\" + MutexName, out createdNew); }
            catch { try { singleInstanceMutex = new Mutex(true, MutexName, out createdNew); } catch { createdNew = false; } }

            if (!createdNew) {
                if (!isSilentMode) OpenBrowser(webAppUrl);
                return;
            }

            try {
                JobObjectManager.Initialize();
                EnsureServicesRunning(appDir, webAppUrl);
                Application.Run(new AppTrayContext(appDir, webAppUrl, isSilentMode));
            } finally {
                JobObjectManager.Cleanup();
                if (singleInstanceMutex != null) { singleInstanceMutex.ReleaseMutex(); singleInstanceMutex.Dispose(); }
            }
        }

        public static void EnsureServicesRunning(string appDir, string healthUrl)
        {
            if (IsHealthy(healthUrl)) return;
            string nodeExe = ResolveNode(appDir);
            string watchdog = Path.Combine(appDir, "watchdog.js");
            if (File.Exists(watchdog) && File.Exists(nodeExe)) {
                var psi = new ProcessStartInfo(nodeExe, "\\"" + watchdog + "\\"") {
                    WorkingDirectory = appDir,
                    CreateNoWindow = true,
                    UseShellExecute = false,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                var p = Process.Start(psi);
                JobObjectManager.TrackProcess(p);
            }
            for (int i = 0; i < 40; i++) {
                Thread.Sleep(500);
                if (IsHealthy(healthUrl)) break;
            }
        }

        public static void OpenBrowser(string url)
        {
            try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
        }

        public static string ResolveNode(string appDir)
        {
            string b1 = Path.Combine(appDir, "runtime", "node.exe");
            if (File.Exists(b1)) return b1;
            string b2 = Path.Combine(appDir, "backend", "runtime", "node.exe");
            if (File.Exists(b2)) return b2;
            string p64 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
            if (File.Exists(p64)) return p64;
            return "node.exe";
        }

        public static bool IsHealthy(string url)
        {
            try {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Timeout = 1200;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse()) {
                    return (int)resp.StatusCode >= 200 && (int)resp.StatusCode < 400;
                }
            } catch { return false; }
        }
    }

    public class AppTrayContext : ApplicationContext
    {
        private NotifyIcon notifyIcon;
        private ContextMenuStrip contextMenu;
        private ToolStripMenuItem statusItem;
        private System.Windows.Forms.Timer timer;
        private readonly string appDir;
        private readonly string webUrl;

        public AppTrayContext(string appDir, string webUrl, bool isSilent)
        {
            this.appDir = appDir; this.webUrl = webUrl;
            contextMenu = new ContextMenuStrip();

            var open = new ToolStripMenuItem("🚀 Open {{APP_TITLE}}");
            open.Font = new Font(open.Font, FontStyle.Bold);
            open.Click += (s, e) => Program.OpenBrowser(webUrl);
            contextMenu.Items.Add(open);

            statusItem = new ToolStripMenuItem("🟢 Server: Port {{APP_PORT}} (Online)");
            contextMenu.Items.Add(statusItem);

            var restart = new ToolStripMenuItem("🔄 Restart Background Services");
            restart.Click += (s, e) => {
                string stop = Path.Combine(appDir, "stop.bat");
                if (File.Exists(stop)) try { Process.Start(new ProcessStartInfo("cmd.exe", "/c \\"" + stop + "\\"") { CreateNoWindow = true }).WaitForExit(5000); } catch { }
                Program.EnsureServicesRunning(appDir, webUrl);
            };
            contextMenu.Items.Add(restart);

            var exit = new ToolStripMenuItem("❌ Exit Application");
            exit.Click += (s, e) => {
                notifyIcon.Visible = false;
                string stop = Path.Combine(appDir, "stop.bat");
                if (File.Exists(stop)) try { Process.Start(new ProcessStartInfo("cmd.exe", "/c \\"" + stop + "\\"") { CreateNoWindow = true }); } catch { }
                Application.Exit();
            };
            contextMenu.Items.Add(exit);

            notifyIcon = new NotifyIcon {
                Text = "{{APP_TITLE}}",
                ContextMenuStrip = contextMenu,
                Visible = true
            };
            string ico = Path.Combine(appDir, "{{APP_NAME}}.ico");
            notifyIcon.Icon = File.Exists(ico) ? new Icon(ico) : SystemIcons.Application;
            notifyIcon.DoubleClick += (s, e) => Program.OpenBrowser(webUrl);

            timer = new System.Windows.Forms.Timer { Interval = 15000 };
            timer.Tick += (s, e) => {
                bool online = Program.IsHealthy(webUrl);
                statusItem.Text = online ? "🟢 Server: Port {{APP_PORT}} (Online)" : "🔴 Server: Port {{APP_PORT}} (Reconnecting...)";
            };
            timer.Start();

            if (!isSilent) Program.OpenBrowser(webUrl);
        }
    }
}
```

---

### File 3: `watchdog.js`
Auto-restarts crashes, clears port conflicts, logs recovery.

```javascript
const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rootDir = __dirname;
const logsDir = path.join(rootDir, 'logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

function freePorts() {
  try {
    if (process.platform === 'win32') {
      execSync(
        `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort {{APP_PORT}} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"`,
        { stdio: 'ignore', timeout: 5000 }
      );
    }
  } catch (_) {}
}

let backend = null;
let shuttingDown = false;

function resolveNode() {
  const p = path.join(rootDir, 'runtime', 'node.exe');
  return fs.existsSync(p) ? p : (process.execPath || 'node');
}

function start() {
  if (shuttingDown) return;
  const node = resolveNode();
  const entry = fs.existsSync(path.join(rootDir, 'backend', 'index.js'))
    ? path.join(rootDir, 'backend', 'index.js')
    : (fs.existsSync(path.join(rootDir, 'server.js')) ? 'server.js' : 'index.js');

  const cwd = fs.existsSync(path.join(rootDir, 'backend')) ? path.join(rootDir, 'backend') : rootDir;

  backend = spawn(node, [entry], { cwd, env: { ...process.env, PORT: '{{APP_PORT}}' }, stdio: 'inherit' });
  backend.on('exit', () => {
    if (!shuttingDown) setTimeout(start, 2000);
  });
}

freePorts();
start();

process.on('SIGINT', () => { shuttingDown = true; if (backend) backend.kill(); freePorts(); process.exit(0); });
process.on('SIGTERM', () => { shuttingDown = true; if (backend) backend.kill(); freePorts(); process.exit(0); });
```

---

### File 4: `start.bat` & `stop.bat`

**`start.bat`**:
```bat
@echo off
cd /d "%~dp0"
if exist "%~dp0runtime\node.exe" set "PATH=%~dp0runtime;%PATH%"
if exist "{{APP_NAME}}.exe" (
    start "" "{{APP_NAME}}.exe"
) else (
    node watchdog.js
)
```

**`stop.bat`**:
```bat
@echo off
powershell -NoProfile -Command "Stop-Process -Name {{APP_NAME}} -Force -ErrorAction SilentlyContinue" >nul 2>&1
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort {{APP_PORT}} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }" >nul 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"name = 'node.exe'\" | Where-Object { $_.CommandLine -like '*{{APP_NAME}}*' -or $_.CommandLine -like '*watchdog.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
```

---

### File 5: `install_windows_service.bat`
Registers 24/7 background task with Windows Task Scheduler on user login and opens Windows Firewall for Multi-User LAN access.

```bat
@echo off
setlocal
net session >nul 2>&1
if %errorlevel% neq 0 (
    powershell -Command "Start-Process cmd -ArgumentList '/c \"%~dpnx0\"' -Verb RunAs"
    exit /b
)
set "APP_DIR=%~dp0"
set "APP_DIR=%APP_DIR:~0,-1%"

:: 1. Open Firewall for Multi-User LAN
netsh advfirewall firewall add rule name="{{APP_NAME}} LAN Service" dir=in action=allow protocol=TCP localport={{APP_PORT}} profile=any >nul 2>&1

:: 2. Register Startup Task
schtasks /Create /TN "{{APP_NAME}}_Logon_Supervisor" /TR "\"%APP_DIR%\{{APP_NAME}}.exe\" --tray" /SC ONLOGON /RL HIGHEST /F >nul 2>&1
echo [OK] 24/7 Background Service Registered on Port {{APP_PORT}}.
pause
```

---

### File 6: `installerBuilder.js`
Inno Setup ISCC generator that compiles a single `.exe` installer.

```javascript
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function findIscc() {
  const paths = [
    'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
    'C:\\Program Files\\Inno Setup 6\\ISCC.exe'
  ];
  for (const p of paths) if (fs.existsSync(p)) return p;
  try {
    const w = execSync('where iscc', { encoding: 'utf8' }).trim();
    if (w) return w.split(/\r?\n/)[0];
  } catch (_) {}
  return null;
}

async function build() {
  const root = __dirname;
  const outDir = path.join(root, 'dist_installer');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const iscc = findIscc();
  if (!iscc) throw new Error('Inno Setup 6 ISCC.exe not found. Install from https://jrsoftware.org/isinfo.php');

  // Bundle runtime node.exe
  const rtDir = path.join(root, 'runtime');
  if (!fs.existsSync(rtDir)) fs.mkdirSync(rtDir, { recursive: true });
  if (!fs.existsSync(path.join(rtDir, 'node.exe'))) {
    fs.copyFileSync(process.execPath, path.join(rtDir, 'node.exe'));
  }

  const iss = `
#define MyAppName "{{APP_TITLE}}"
#define MyAppVersion "{{APP_VERSION}}"
#define MyAppExeName "{{APP_NAME}}.exe"

[Setup]
AppId={{APP_GUID}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
DefaultDirName=C:\\{{APP_NAME}}
OutputDir=${outDir}
OutputBaseFilename={{APP_NAME}}_Setup_v{{APP_VERSION}}
Compression=lzma2/fast
SolidCompression=yes
PrivilegesRequired=admin

[Files]
Source: "${path.join(root, '{{APP_NAME}}.exe')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(root, 'runtime', 'node.exe')}"; DestDir: "{app}\\runtime"; Flags: ignoreversion
Source: "${path.join(root, 'start.bat')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(root, 'stop.bat')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(root, 'watchdog.js')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "${path.join(root, 'install_windows_service.bat')}"; DestDir: "{app}"; Flags: ignoreversion
${fs.existsSync(path.join(root, 'frontend', 'dist')) ? `Source: "${path.join(root, 'frontend', 'dist')}\\*"; DestDir: "{app}\\frontend\\dist"; Flags: ignoreversion recursesubdirs createallsubdirs` : ''}
${fs.existsSync(path.join(root, 'backend')) ? `Source: "${path.join(root, 'backend')}\\*"; DestDir: "{app}\\backend"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.log,*.tmp"` : ''}
${fs.existsSync(path.join(root, 'prisma')) ? `Source: "${path.join(root, 'prisma')}\\*"; DestDir: "{app}\\prisma"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp,*.log"` : ''}
${fs.existsSync(path.join(root, 'data')) ? `Source: "${path.join(root, 'data')}\\*"; DestDir: "{app}\\data"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp,*.log"` : ''}
${fs.existsSync(path.join(root, 'node_modules')) ? `Source: "${path.join(root, 'node_modules')}\\*"; DestDir: "{app}\\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp,*.log,test,tests"` : ''}

[Icons]
Name: "{autodesktop}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"
Name: "{group}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"
Name: "{group}\\Stop Services"; Filename: "{app}\\stop.bat"
Name: "{group}\\Uninstall"; Filename: "{uninstallexe}"

[Run]
; 1. Generate default client configuration if missing
Filename: "cmd.exe"; Parameters: "/c if not exist \"\"{app}\\.env\"\" (echo PORT={{APP_PORT}}> \"\"{app}\\.env\"\" && echo DATABASE_URL=\"\"file:./dev.db\"\">> \"\"{app}\\.env\"\" && echo BYPASS_LICENSE=true>> \"\"{app}\\.env\"\")"; Flags: runhidden; StatusMsg: "Configuring Application Settings..."
${fs.existsSync(path.join(root, 'backend')) ? `Filename: "cmd.exe"; Parameters: "/c if not exist \"\"{app}\\backend\\.env\"\" (echo PORT={{APP_PORT}}> \"\"{app}\\backend\\.env\"\" && echo DATABASE_URL=\"\"file:./dev.db\"\">> \"\"{app}\\backend\\.env\"\" && echo BYPASS_LICENSE=true>> \"\"{app}\\backend\\.env\"\")"; Flags: runhidden; StatusMsg: "Configuring Backend Settings..."` : ''}

; 2. Multi-User Firewall Configuration
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=\"\"{{APP_NAME}} LAN Service\"\" dir=in action=allow protocol=TCP localport={{APP_PORT}} profile=any"; Flags: runhidden; StatusMsg: "Configuring Windows Firewall..."

; 3. Auto-Launch application after installation
Filename: "{app}\\{#MyAppExeName}"; Flags: nowait postinstall skipifsilent
`;

  const issPath = path.join(outDir, 'setup.iss');
  fs.writeFileSync(issPath, iss, 'utf8');
  execSync(`"${iscc}" "${issPath}"`, { stdio: 'inherit' });
  console.log(`[OK] Created: dist_installer/{{APP_NAME}}_Setup_v{{APP_VERSION}}.exe`);
}

build().catch(e => { console.error(e); process.exit(1); });
```

---

### File 7: `build_exe.bat`
Master 1-click builder that runs the compilation and produces the final setup `.exe`.

```bat
@echo off
cd /d "%~dp0"
call compile_launcher.bat
node installerBuilder.js
pause
```

---

## 🚀 4. How to Build & Distribute

1. Put these files in your software project folder.
2. Run:
   ```cmd
   call build_exe.bat
   ```
3. Deliver the compiled setup wizard from:
   ```
   dist_installer\{{APP_NAME}}_Setup_v{{APP_VERSION}}.exe
   ```
On the client machine, running this single setup `.exe` installs the app to `C:\{{APP_NAME}}`, configures Windows Firewall for Multi-User LAN access, creates desktop shortcuts, and launches the app directly into the system tray.


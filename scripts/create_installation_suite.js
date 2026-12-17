/**
 * BusySync Installation Suite Scaffolder & Generator
 * 
 * Generates an enterprise-grade, battle-tested installation & distribution suite
 * (matching BusySync's architecture) for ANY software project.
 * 
 * Includes:
 * 1. Native C# Desktop Launcher & Tray Supervisor (launcher.cs -> <AppName>.exe)
 * 2. 24/7 Auto-Recovery Watchdog Supervisor (watchdog.js)
 * 3. Batch Launchers (start.bat, stop.bat, start_hidden.vbs)
 * 4. Windows Background Service & Multi-User LAN Firewall (install/uninstall_windows_service.bat)
 * 5. One-Click Inno Setup Installer Builder (package_app.js + installerBuilder.js)
 * 6. Master Build Script (build_exe.bat)
 * 
 * Usage:
 *   node scripts/create_installation_suite.js --target "C:\Software\LiquarSync" --name "LiquarSync" --port 3000
 *   or simply run: create_installation_suite.bat
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');
const readline = require('readline');

// Parse CLI flags
function parseArgs() {
  const args = process.argv.slice(2);
  const params = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      params.help = true;
    } else if (arg === '--target' || arg === '-t') {
      params.target = args[++i];
    } else if (arg === '--name' || arg === '-n') {
      params.name = args[++i];
    } else if (arg === '--title') {
      params.title = args[++i];
    } else if (arg === '--port' || arg === '-p') {
      params.port = parseInt(args[++i], 10);
    } else if (arg === '--frontend-port') {
      params.frontendPort = parseInt(args[++i], 10);
    } else if (arg === '--publisher') {
      params.publisher = args[++i];
    } else if (arg === '--version' || arg === '-v') {
      params.version = args[++i];
    } else if (arg === '--compile') {
      params.compile = true;
    } else if (!arg.startsWith('-') && !params.target) {
      params.target = arg;
    }
  }
  return params;
}

function printHelp() {
  console.log(`
Usage:
  node scripts/create_installation_suite.js [options]
  create_installation_suite.bat [options]

Options:
  -t, --target <path>       Target software folder (e.g. "C:\\Software\\LiquarSync")
  -n, --name <name>         Short application system name (e.g. "LiquarSync")
  --title <title>           Display title (e.g. "LiquarSync ERP Suite")
  -p, --port <port>         Backend web port (e.g. 3000)
  --frontend-port <port>    Frontend dev server port (if separate, e.g. 5173)
  --publisher <name>        Publisher / Company name (e.g. "LiquarSync Systems")
  -v, --version <semver>    App version (e.g. "1.0.0")
  --compile                 Immediately compile <AppName>.exe using .NET C# compiler
  -h, --help                Show this help message

Examples:
  create_installation_suite.bat "C:\\Software\\LiquarSync"
  create_installation_suite.bat -t "C:\\Software\\LiquarSync" -n "LiquarSync" -p 3000 --compile
  node scripts/create_installation_suite.js --target "C:\\Software\\MoneyLenders" --port 4000
`);
}

function prompt(query, defaultValue = '') {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise((resolve) => {
    const promptText = defaultValue ? `${query} [default: ${defaultValue}]: ` : `${query}: `;
    rl.question(promptText, (ans) => {
      rl.close();
      resolve(ans.trim() || defaultValue);
    });
  });
}

function detectProjectConfig(targetDir) {
  let name = path.basename(path.resolve(targetDir));
  let version = '1.0.0';
  let port = 3000;
  let frontendPort = null;
  let title = `${name} ERP Suite`;
  let publisher = `${name} Systems`;

  // Try reading target package.json
  const pkgPath = path.join(targetDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg.name) name = pkg.name.replace(/[^a-zA-Z0-9_-]/g, '');
      if (pkg.version) version = pkg.version;
      if (pkg.author) publisher = typeof pkg.author === 'string' ? pkg.author : (pkg.author.name || publisher);
    } catch (_) {}
  }

  // Try reading .env
  const envPath = path.join(targetDir, '.env');
  if (fs.existsSync(envPath)) {
    try {
      const envText = fs.readFileSync(envPath, 'utf8');
      const portMatch = envText.match(/^\s*PORT\s*=\s*(\d+)/m);
      if (portMatch) port = parseInt(portMatch[1], 10);
    } catch (_) {}
  }

  // Check if frontend folder exists with separate port
  const feDir = path.join(targetDir, 'frontend');
  if (fs.existsSync(feDir)) {
    frontendPort = 5173;
  }

  return { name, title, version, port, frontendPort: frontendPort || port, publisher };
}

function generateGuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16).toUpperCase();
  });
}

async function main() {
  console.log('=======================================================================');
  console.log(' BusySync Installation Suite Scaffolder & Generator for Software');
  console.log('=======================================================================\n');

  let cliParams = parseArgs();
  if (cliParams.help) {
    printHelp();
    return;
  }

  let targetDir = cliParams.target;
  if (!targetDir) {
    targetDir = await prompt('Enter target software directory path (e.g. C:\\Software\\MySoftware)');
  }

  if (!targetDir) {
    console.error('\n❌ Error: No target directory specified.');
    process.exit(1);
  }

  targetDir = path.resolve(targetDir);
  if (!fs.existsSync(targetDir)) {
    console.log(`📁 Directory does not exist. Creating: ${targetDir}`);
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const detected = detectProjectConfig(targetDir);

  const name = cliParams.name || (process.stdin.isTTY ? await prompt('Application System Name (letters/numbers)', detected.name) : detected.name);
  const title = cliParams.title || (process.stdin.isTTY ? await prompt('Application Full Display Title', detected.title) : detected.title);
  const version = cliParams.version || (process.stdin.isTTY ? await prompt('Application Version', detected.version) : detected.version);
  const port = cliParams.port || (process.stdin.isTTY ? parseInt(await prompt('Application Backend Port', detected.port.toString()), 10) : detected.port);
  const frontendPort = cliParams.frontendPort || (process.stdin.isTTY ? parseInt(await prompt('Application Frontend Port', detected.frontendPort.toString()), 10) : detected.frontendPort);
  const publisher = cliParams.publisher || (process.stdin.isTTY ? await prompt('Publisher / Company Name', detected.publisher) : detected.publisher);

  const appIdGuid = `{${generateGuid()}}`;

  console.log('\n-----------------------------------------------------------------------');
  console.log(` Generating Installation Suite in: ${targetDir}`);
  console.log(` - App Name:      ${name}`);
  console.log(` - Display Title: ${title}`);
  console.log(` - Version:       ${version}`);
  console.log(` - Backend Port:  ${port}`);
  console.log(` - Frontend Port: ${frontendPort}`);
  console.log(` - Publisher:     ${publisher}`);
  console.log(` - AppId GUID:    ${appIdGuid}`);
  console.log('-----------------------------------------------------------------------\n');

  // 1. Generate launcher.cs
  const launcherCsContent = `using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("${title}")]
[assembly: AssemblyDescription("${title} Desktop Launcher, System Tray & Process Supervisor")]
[assembly: AssemblyCompany("${publisher}")]
[assembly: AssemblyProduct("${title}")]
[assembly: AssemblyCopyright("Copyright © ${new Date().getFullYear()} ${publisher}")]
[assembly: AssemblyVersion("${version}.0")]
[assembly: AssemblyFileVersion("${version}.0")]

namespace ${name}Launcher
{
    // =========================================================================
    // Win32 Job Object: Guarantees zero zombie processes on crash or tray exit
    // =========================================================================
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
        private struct IO_COUNTERS
        {
            public ulong ReadOperationCount;
            public ulong WriteOperationCount;
            public ulong OtherOperationCount;
            public ulong ReadTransferCount;
            public ulong WriteTransferCount;
            public ulong OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryLimit;
            public UIntPtr PeakJobMemoryLimit;
        }

        private static IntPtr hJob = IntPtr.Zero;

        public static void Initialize()
        {
            try
            {
                hJob = CreateJobObject(IntPtr.Zero, "${name}_Supervisor_JobObject");
                if (hJob != IntPtr.Zero)
                {
                    JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
                    info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;

                    int length = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
                    IntPtr pInfo = Marshal.AllocHGlobal(length);
                    try
                    {
                        Marshal.StructureToPtr(info, pInfo, false);
                        SetInformationJobObject(hJob, JobObjectExtendedLimitInformation, pInfo, (uint)length);
                    }
                    finally
                    {
                        Marshal.FreeHGlobal(pInfo);
                    }
                }
            }
            catch { }
        }

        public static void TrackProcess(Process process)
        {
            if (process == null || process.HasExited || hJob == IntPtr.Zero) return;
            try
            {
                AssignProcessToJobObject(hJob, process.Handle);
            }
            catch { }
        }

        public static void Cleanup()
        {
            if (hJob != IntPtr.Zero)
            {
                CloseHandle(hJob);
                hJob = IntPtr.Zero;
            }
        }
    }

    static class Program
    {
        private static Mutex singleInstanceMutex = null;
        private const string MutexName = "${name}_SingleInstance_Mutex_v1";
        private const string RunRegistryKey = @"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
        private const string AppRegistryName = "${name}";

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool isSilentMode = false;
            foreach (string arg in args)
            {
                if (arg.Equals("--tray", StringComparison.OrdinalIgnoreCase) ||
                    arg.Equals("--silent", StringComparison.OrdinalIgnoreCase) ||
                    arg.Equals("--startup", StringComparison.OrdinalIgnoreCase) ||
                    arg.Equals("/tray", StringComparison.OrdinalIgnoreCase))
                {
                    isSilentMode = true;
                }
            }

            string appDir = AppDomain.CurrentDomain.BaseDirectory;
            string webAppUrl = "http://localhost:${port}";
            string targetHealthUrl = "http://localhost:${port}";

            string frontendPkg = Path.Combine(appDir, "frontend", "package.json");
            string frontendNodeModules = Path.Combine(appDir, "frontend", "node_modules");
            bool isDevMode = File.Exists(frontendPkg) && Directory.Exists(frontendNodeModules);
            if (isDevMode && ${frontendPort} != ${port})
            {
                webAppUrl = "http://localhost:${frontendPort}";
                targetHealthUrl = "http://localhost:${frontendPort}";
            }

            // Single-Instance Check with cross-session Global Mutex support
            bool createdNew = false;
            try
            {
                singleInstanceMutex = new Mutex(true, @"Global\\${name}_SingleInstance_Mutex_v1", out createdNew);
            }
            catch (UnauthorizedAccessException)
            {
                createdNew = false;
            }
            catch
            {
                try
                {
                    singleInstanceMutex = new Mutex(true, MutexName, out createdNew);
                }
                catch
                {
                    createdNew = false;
                }
            }

            if (!createdNew)
            {
                if (!isSilentMode)
                {
                    OpenBrowser(webAppUrl);
                }
                return;
            }

            try
            {
                JobObjectManager.Initialize();
                EnsureServicesRunning(appDir, targetHealthUrl, isDevMode);
                Application.Run(new ${name}TrayContext(appDir, webAppUrl, targetHealthUrl, isSilentMode));
            }
            catch (Exception ex)
            {
                MessageBox.Show("Unable to run ${title} Supervisor: " + ex.Message, "${title} Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                JobObjectManager.Cleanup();
                if (singleInstanceMutex != null)
                {
                    singleInstanceMutex.ReleaseMutex();
                    singleInstanceMutex.Dispose();
                }
            }
        }

        public static void EnsureServicesRunning(string appDir, string targetHealthUrl, bool isDevMode)
        {
            if (IsServerHealthy(targetHealthUrl))
            {
                return;
            }

            string nodeExe = ResolveNodeExecutable(appDir);
            if (string.IsNullOrEmpty(nodeExe) || !File.Exists(nodeExe))
            {
                MessageBox.Show(
                    "Node.js runtime was not found.\\n\\nPlease ensure Node.js is installed or bundle node.exe in:\\n" + Path.Combine(appDir, "runtime", "node.exe"),
                    "${title} - Runtime Missing",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning
                );
                return;
            }

            string watchdogScript = Path.Combine(appDir, "watchdog.js");
            if (File.Exists(watchdogScript))
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = nodeExe;
                psi.Arguments = "\\"" + watchdogScript + "\\"";
                psi.WorkingDirectory = appDir;
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process p = Process.Start(psi);
                JobObjectManager.TrackProcess(p);
            }
            else
            {
                string startBat = Path.Combine(appDir, "start.bat");
                if (File.Exists(startBat))
                {
                    ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", "/c \\"" + startBat + "\\"");
                    psi.WorkingDirectory = appDir;
                    psi.CreateNoWindow = true;
                    psi.UseShellExecute = false;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    Process p = Process.Start(psi);
                    JobObjectManager.TrackProcess(p);
                }
            }

            // Warm-up poll for up to 25 seconds
            for (int i = 0; i < 50; i++)
            {
                Thread.Sleep(500);
                if (IsServerHealthy(targetHealthUrl))
                {
                    break;
                }
            }
        }

        public static void OpenBrowser(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch
            {
                try { Process.Start(url); } catch { }
            }
        }

        public static string ResolveNodeExecutable(string appDir)
        {
            string bundledBackend = Path.Combine(appDir, "backend", "runtime", "node.exe");
            if (File.Exists(bundledBackend)) return bundledBackend;

            string bundled = Path.Combine(appDir, "runtime", "node.exe");
            if (File.Exists(bundled)) return bundled;

            string p64 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
            if (File.Exists(p64)) return p64;

            string p86 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "nodejs", "node.exe");
            if (File.Exists(p86)) return p86;

            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (!string.IsNullOrEmpty(localAppData))
            {
                string pUser = Path.Combine(localAppData, "Programs", "nodejs", "node.exe");
                if (File.Exists(pUser)) return pUser;
            }

            try
            {
                string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
                string[] paths = pathEnv.Split(';');
                foreach (string p in paths)
                {
                    string candidate = Path.Combine(p.Trim(), "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
            }
            catch { }

            return null;
        }

        public static bool IsServerHealthy(string url)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Timeout = 1500;
                req.Method = "GET";
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    return ((int)resp.StatusCode >= 200 && (int)resp.StatusCode < 400);
                }
            }
            catch
            {
                return false;
            }
        }

        public static bool IsAutoStartupEnabled()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(RunRegistryKey, false))
                {
                    if (key != null)
                    {
                        object val = key.GetValue(AppRegistryName);
                        return val != null;
                    }
                }
            }
            catch { }
            return false;
        }

        public static void SetAutoStartup(bool enable)
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(RunRegistryKey, true))
                {
                    if (key != null)
                    {
                        if (enable)
                        {
                            string exePath = "\\"" + Application.ExecutablePath + "\\" --tray";
                            key.SetValue(AppRegistryName, exePath);
                        }
                        else
                        {
                            key.DeleteValue(AppRegistryName, false);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("Unable to update Windows startup setting: " + ex.Message, "${title}", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }
    }

    public class ${name}TrayContext : ApplicationContext
    {
        private NotifyIcon notifyIcon;
        private ContextMenuStrip contextMenu;
        private ToolStripMenuItem statusMenuItem;
        private ToolStripMenuItem startupMenuItem;
        private System.Windows.Forms.Timer heartbeatTimer;

        private readonly string appDir;
        private readonly string webAppUrl;
        private readonly string targetHealthUrl;

        public ${name}TrayContext(string appDir, string webAppUrl, string targetHealthUrl, bool isSilentMode)
        {
            this.appDir = appDir;
            this.webAppUrl = webAppUrl;
            this.targetHealthUrl = targetHealthUrl;

            InitializeComponents();

            heartbeatTimer = new System.Windows.Forms.Timer();
            heartbeatTimer.Interval = 12000;
            heartbeatTimer.Tick += (s, e) => CheckHealthAndUpdateState();
            heartbeatTimer.Start();

            CheckHealthAndUpdateState();

            notifyIcon.ShowBalloonTip(
                3500,
                "${title}",
                "🟢 ${name} is active in background.\\nDashboard is available at " + webAppUrl,
                ToolTipIcon.Info
            );

            if (!isSilentMode)
            {
                Program.OpenBrowser(webAppUrl);
            }
        }

        private void InitializeComponents()
        {
            contextMenu = new ContextMenuStrip();

            var openItem = new ToolStripMenuItem("🚀 Open ${name} Dashboard");
            openItem.Font = new Font(openItem.Font, FontStyle.Bold);
            openItem.Click += (s, e) => Program.OpenBrowser(webAppUrl);
            contextMenu.Items.Add(openItem);

            contextMenu.Items.Add(new ToolStripSeparator());

            statusMenuItem = new ToolStripMenuItem("🟢 Server: Port ${port} (Online)");
            statusMenuItem.Click += (s, e) => CheckHealthAndUpdateState(true);
            contextMenu.Items.Add(statusMenuItem);

            var restartItem = new ToolStripMenuItem("🔄 Restart Background Services");
            restartItem.Click += (s, e) => TriggerServiceRestart();
            contextMenu.Items.Add(restartItem);

            var stopItem = new ToolStripMenuItem("⏹️ Stop Background Services");
            stopItem.Click += (s, e) => TriggerServiceStop();
            contextMenu.Items.Add(stopItem);

            contextMenu.Items.Add(new ToolStripSeparator());

            startupMenuItem = new ToolStripMenuItem("⚡ Start with Windows (Silent Background)");
            startupMenuItem.CheckOnClick = true;
            startupMenuItem.Checked = Program.IsAutoStartupEnabled();
            startupMenuItem.Click += (s, e) => {
                Program.SetAutoStartup(startupMenuItem.Checked);
                string msg = startupMenuItem.Checked 
                    ? "${name} will now start automatically when Windows logs in."
                    : "Automatic Windows startup has been disabled.";
                notifyIcon.ShowBalloonTip(2000, "Startup Setting Updated", msg, ToolTipIcon.Info);
            };
            contextMenu.Items.Add(startupMenuItem);

            var logFolderItem = new ToolStripMenuItem("📝 Open Logs Folder");
            logFolderItem.Click += (s, e) => OpenLogsFolder();
            contextMenu.Items.Add(logFolderItem);

            contextMenu.Items.Add(new ToolStripSeparator());

            var exitItem = new ToolStripMenuItem("❌ Exit Application");
            exitItem.Click += (s, e) => ExitApplication();
            contextMenu.Items.Add(exitItem);

            notifyIcon = new NotifyIcon();
            notifyIcon.Text = "${title}";
            notifyIcon.ContextMenuStrip = contextMenu;
            notifyIcon.Visible = true;
            notifyIcon.DoubleClick += (s, e) => Program.OpenBrowser(webAppUrl);

            // Load icon if available, otherwise use default SystemIcon
            string iconPath = Path.Combine(appDir, "${name}.ico");
            if (!File.Exists(iconPath)) iconPath = Path.Combine(appDir, "app.ico");
            if (File.Exists(iconPath))
            {
                try { notifyIcon.Icon = new Icon(iconPath); } catch { notifyIcon.Icon = SystemIcons.Application; }
            }
            else
            {
                notifyIcon.Icon = SystemIcons.Application;
            }
        }

        private void CheckHealthAndUpdateState(bool notifyUser = false)
        {
            bool online = Program.IsServerHealthy(targetHealthUrl);
            if (online)
            {
                statusMenuItem.Text = "🟢 Server: Port ${port} (Online)";
                notifyIcon.Text = "${title} (Online)";
                if (notifyUser)
                {
                    notifyIcon.ShowBalloonTip(2000, "${title}", "🟢 Services are healthy and responding on Port ${port}.", ToolTipIcon.Info);
                }
            }
            else
            {
                statusMenuItem.Text = "🔴 Server: Port ${port} (Offline / Starting)";
                notifyIcon.Text = "${title} (Reconnecting...)";
                if (notifyUser)
                {
                    notifyIcon.ShowBalloonTip(3000, "${title}", "⚠️ Services are currently unreachable. Click Restart to recover.", ToolTipIcon.Warning);
                }
            }
        }

        private void TriggerServiceRestart()
        {
            notifyIcon.ShowBalloonTip(2500, "${title}", "🔄 Restarting background services...", ToolTipIcon.Info);
            string stopBat = Path.Combine(appDir, "stop.bat");
            if (File.Exists(stopBat))
            {
                try {
                    Process p = Process.Start(new ProcessStartInfo("cmd.exe", "/c \\"" + stopBat + "\\"") { CreateNoWindow = true, UseShellExecute = false });
                    p.WaitForExit(8000);
                } catch { }
            }
            Program.EnsureServicesRunning(appDir, targetHealthUrl, false);
            CheckHealthAndUpdateState(true);
        }

        private void TriggerServiceStop()
        {
            string stopBat = Path.Combine(appDir, "stop.bat");
            if (File.Exists(stopBat))
            {
                try {
                    Process p = Process.Start(new ProcessStartInfo("cmd.exe", "/c \\"" + stopBat + "\\"") { CreateNoWindow = true, UseShellExecute = false });
                    p.WaitForExit(8000);
                } catch { }
            }
            CheckHealthAndUpdateState(true);
        }

        private void OpenLogsFolder()
        {
            string logs = Path.Combine(appDir, "logs");
            if (!Directory.Exists(logs)) Directory.CreateDirectory(logs);
            try { Process.Start("explorer.exe", logs); } catch { }
        }

        private void ExitApplication()
        {
            notifyIcon.Visible = false;
            heartbeatTimer.Stop();
            TriggerServiceStop();
            Application.Exit();
        }
    }
}
`;

  // 2. Generate compile_launcher.bat
  const compileLauncherBat = `@echo off
setlocal
cd /d "%~dp0"
echo ========================================================
echo   Compiling Native Windows Desktop Launcher (${name}.exe)
echo ========================================================
echo.

set "CSC_EXE="
if exist "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe" (
    set "CSC_EXE=C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
) else if exist "C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe" (
    set "CSC_EXE=C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"
)

if not defined CSC_EXE (
    echo [ERROR] Microsoft .NET C# Compiler (csc.exe) was not found.
    pause
    exit /b 1
)

set "ICON_FLAG="
if exist "${name}.ico" (
    set "ICON_FLAG=/win32icon:${name}.ico"
) else if exist "app.ico" (
    set "ICON_FLAG=/win32icon:app.ico"
)

echo Compiling launcher.cs with .NET C# Compiler...
"%CSC_EXE%" /target:winexe /optimize+ /platform:anycpu %ICON_FLAG% /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:"${name}.exe" "launcher.cs"

if %ERRORLEVEL% equ 0 (
    echo.
    echo ✔ SUCCESS: ${name}.exe compiled successfully!
) else (
    echo.
    echo ❌ Compilation failed with error code %ERRORLEVEL%.
)
echo.
pause
`;

  // 3. Generate watchdog.js
  const watchdogJs = `/**
 * ${title} - Auto-Recovery & Process Watchdog Supervisor
 * 
 * Automatically monitors, supervises, and recovers backend and frontend services.
 * Features:
 * - Instant auto-restart on crashes
 * - Port clearing (Port ${port}${frontendPort !== port ? ` and ${frontendPort}` : ''})
 * - Periodic health heartbeat
 * - Graceful shutdown and zero zombie processes
 */

const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

const rootDir = __dirname;
const logsDir = path.join(rootDir, 'logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

const recoveryLogPath = path.join(logsDir, 'recovery.log');

function logEvent(message) {
  const timestamp = new Date().toISOString();
  const line = \`[\${timestamp}] \${message}\\n\`;
  console.log(line.trim());
  try { fs.appendFileSync(recoveryLogPath, line, 'utf8'); } catch (_) {}
}

function freePorts() {
  try {
    if (process.platform === 'win32') {
      const ports = '${port}${frontendPort !== port ? `,${frontendPort}` : ''}';
      execSync(
        \`powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort \${ports} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"\`,
        { stdio: 'ignore', timeout: 5000 }
      );
    }
  } catch (_) {}
}

let backendProcess = null;
let frontendProcess = null;
let isShuttingDown = false;

function resolveNode() {
  const candidates = [
    path.join(rootDir, 'runtime', 'node.exe'),
    path.join(rootDir, 'backend', 'runtime', 'node.exe'),
    process.execPath
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'node';
}

function startBackend() {
  if (isShuttingDown) return;
  const node = resolveNode();
  
  let entryFile = 'index.js';
  let cwd = rootDir;
  if (fs.existsSync(path.join(rootDir, 'backend', 'index.js'))) {
    entryFile = 'index.js';
    cwd = path.join(rootDir, 'backend');
  } else if (fs.existsSync(path.join(rootDir, 'server.js'))) {
    entryFile = 'server.js';
  } else if (fs.existsSync(path.join(rootDir, 'index.js'))) {
    entryFile = 'index.js';
  }

  logEvent(\`[Backend] Starting \${entryFile} in \${cwd}...\`);
  backendProcess = spawn(node, [entryFile], {
    cwd,
    env: { ...process.env, PORT: '${port}' },
    stdio: 'inherit'
  });

  backendProcess.on('exit', (code, signal) => {
    logEvent(\`[Backend] Process exited (Code: \${code}, Signal: \${signal}).\`);
    if (!isShuttingDown) {
      logEvent('[Backend] Auto-recovering in 2 seconds...');
      setTimeout(startBackend, 2000);
    }
  });
}

function startFrontend() {
  const feDir = path.join(rootDir, 'frontend');
  const nodeModulesDir = path.join(feDir, 'node_modules');
  // Only start dev server if node_modules exists (dev mode)
  if (!fs.existsSync(feDir) || !fs.existsSync(path.join(feDir, 'package.json')) || !fs.existsSync(nodeModulesDir)) {
    logEvent('[Watchdog] Pre-compiled frontend bundle active; served directly via backend.');
    return;
  }

  logEvent('[Frontend] Starting development server...');
  frontendProcess = spawn('npm.cmd', ['run', 'dev', '--', '--port', '${frontendPort}'], {
    cwd: feDir,
    stdio: 'inherit',
    shell: true
  });

  frontendProcess.on('error', (err) => {
    logEvent(\`[Frontend] Dev server notice: \${err.message}\`);
    frontendProcess = null;
  });

  frontendProcess.on('exit', (code, signal) => {
    logEvent(\`[Frontend] Exited with code \${code}.\`);
    if (!isShuttingDown) {
      setTimeout(startFrontend, 5000);
    }
  });
}

// Clean start
freePorts();
startBackend();
if (${frontendPort} !== ${port} && fs.existsSync(path.join(rootDir, 'frontend'))) {
  startFrontend();
}

function shutdown() {
  isShuttingDown = true;
  logEvent('[Watchdog] Stopping all services cleanly...');
  if (backendProcess) try { backendProcess.kill(); } catch (_) {}
  if (frontendProcess) try { frontendProcess.kill(); } catch (_) {}
  freePorts();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
`;

  // 4. Generate start.bat
  const startBat = `@echo off
setlocal enabledelayedexpansion
title ${title} - Launcher
echo ========================================================
echo   ${title} v${version}
echo ========================================================
echo.

cd /d "%~dp0"

:: Check bundled node runtime or PATH
if exist "%~dp0runtime\\node.exe" (
    set "PATH=%~dp0runtime;%PATH%"
) else if exist "%~dp0backend\\runtime\\node.exe" (
    set "PATH=%~dp0backend\\runtime;%PATH%"
)

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js runtime was not found.
    echo Please install Node.js from https://nodejs.org
    pause
    exit /b 1
)

if exist "${name}.exe" (
    start "" "${name}.exe"
) else (
    echo [INFO] Native desktop launcher not compiled yet. Running via watchdog...
    node watchdog.js
)
`;

  // 5. Generate stop.bat
  const stopBat = `@echo off
title Stopping ${title} Services
echo ========================================================
echo   Stopping ${title} Services
echo ========================================================
echo.

echo Terminating desktop launcher...
powershell -NoProfile -Command "Stop-Process -Name ${name} -Force -ErrorAction SilentlyContinue" >nul 2>&1

echo Freeing ports ${port}${frontendPort !== port ? ` and ${frontendPort}` : ''}...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${port}${frontendPort !== port ? `,${frontendPort}` : ''} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo Terminating orphan background node processes...
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name = 'node.exe'\\" | Where-Object { $_.CommandLine -like '*${name}*' -or $_.CommandLine -like '*watchdog.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo.
echo [OK] ${title} services stopped cleanly.
ping 127.0.0.1 -n 2 >nul
`;

  // 6. Generate start_hidden.vbs
  const startHiddenVbs = `' Silent Background Launcher for ${title}
Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)

If CreateObject("Scripting.FileSystemObject").FileExists("${name}.exe") Then
    WshShell.Run """${name}.exe"" --tray", 0, False
Else
    WshShell.Run "cmd /c start.bat", 0, False
End If
`;

  // 7. Generate install_windows_service.bat
  const installServiceBat = `@echo off
:: =======================================================================
::  ${title} - Windows Background Service & Auto-Start Installer
:: =======================================================================
setlocal EnableDelayedExpansion

title ${name} - 24/7 Background Service Installer
echo =======================================================================
echo   ${title} - 24/7 Background Service Installer
echo =======================================================================
echo.

:: Check Admin Rights
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [!] Requesting Administrative Privileges...
    powershell -Command "Start-Process cmd -ArgumentList '/c \\"%~dpnx0\\"' -Verb RunAs"
    exit /b
)

set "APP_DIR=%~dp0"
set "APP_DIR=%APP_DIR:~0,-1%"
set "EXE_PATH=%APP_DIR%\\${name}.exe"

if not exist "%EXE_PATH%" (
    echo [ERROR] ${name}.exe was not found. Compiling first...
    call "%APP_DIR%\\compile_launcher.bat"
)

echo [1/3] Configuring Windows Firewall Port ${port} for LAN Access...
netsh advfirewall firewall delete rule name="${name} LAN Service" >nul 2>&1
netsh advfirewall firewall add rule name="${name} LAN Service" dir=in action=allow protocol=TCP localport=${port} profile=any >nul 2>&1

echo [2/3] Cleaning legacy scheduled tasks...
schtasks /Delete /TN "${name}_Logon_Supervisor" /F >nul 2>&1

echo [3/3] Registering Logon Background Task...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$action = New-ScheduledTaskAction -Execute '%EXE_PATH%' -Argument '--tray'; $trigger = New-ScheduledTaskTrigger -AtLogOn; Register-ScheduledTask -TaskName '${name}_Logon_Supervisor' -Action $action -Trigger $trigger -RunLevel Highest -Force" >nul 2>&1
if %errorlevel% neq 0 (
    schtasks /Create /TN "${name}_Logon_Supervisor" /TR "\"\"\"%EXE_PATH%\"\" --tray\"" /SC ONLOGON /RL HIGHEST /F >nul 2>&1
)

:: Fallback startup shortcut
set "STARTUP_FOLDER=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup"
if exist "%STARTUP_FOLDER%" (
    echo @echo off > "%STARTUP_FOLDER%\\${name}_Start.bat"
    echo cd /d "%APP_DIR%" >> "%STARTUP_FOLDER%\\${name}_Start.bat"
    echo start "" "%EXE_PATH%" --tray >> "%STARTUP_FOLDER%\\${name}_Start.bat"
    echo  [OK] Startup fallback link created in %STARTUP_FOLDER%
)

echo.
echo =======================================================================
echo   SUCCESS: ${title} 24/7 Background Service Registered!
echo   - Starts automatically on Windows login.
echo   - Firewall opened for Port ${port} multi-user LAN access.
echo =======================================================================
echo.
pause
`;

  // 8. Generate uninstall_windows_service.bat
  const uninstallServiceBat = `@echo off
:: =======================================================================
::  ${title} - Windows Service Uninstaller
:: =======================================================================
setlocal EnableDelayedExpansion

title ${name} - Remove Background Service
echo =======================================================================
echo   ${title} - Remove Background Service
echo =======================================================================
echo.

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [!] Requesting Administrative Privileges...
    powershell -Command "Start-Process cmd -ArgumentList '/c \\"%~dpnx0\\"' -Verb RunAs"
    exit /b
)

echo [*] Removing Scheduled Tasks...
schtasks /Delete /TN "${name}_Logon_Supervisor" /F >nul 2>&1

set "STARTUP_FOLDER=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup"
if exist "%STARTUP_FOLDER%\\${name}_Start.bat" (
    del /f /q "%STARTUP_FOLDER%\\${name}_Start.bat" >nul 2>&1
)

echo [*] Removing Firewall Rule...
netsh advfirewall firewall delete rule name="${name} LAN Service" >nul 2>&1

echo.
echo =======================================================================
echo   ${name} background tasks and firewall rules removed.
echo =======================================================================
echo.
pause
`;

  // 9. Generate package_app.js
  const packageAppJs = `const path = require('path');
const { buildInstallerExe } = require('./installerBuilder');

console.log('========================================================');
console.log(' ${title} v${version} - Automated Packaging & EXE Builder');
console.log('========================================================\\n');

(async () => {
  try {
    const result = await buildInstallerExe();
    console.log('\\n========================================================');
    console.log(' SUCCESS: Executable (.exe) and Setup Built Successfully!');
    console.log(\` - File: \${result.fileName} (\${result.fileSizeMb} MB)\`);
    console.log(\` - Path: \${result.filePath}\`);
    console.log(\` - SHA256: \${result.sha256}\`);
    console.log('========================================================');
  } catch (err) {
    console.error('❌ Error compiling setup executable:', err.message);
    process.exit(1);
  }
})();
`;

  // 10. Generate installerBuilder.js
  const installerBuilderJs = `const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

function findIsccCompiler() {
  const possiblePaths = [
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Inno Setup 6', 'ISCC.exe') : null,
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Inno Setup 6', 'ISCC.exe') : null,
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Inno Setup 6', 'ISCC.exe') : null,
    'C:\\\\Program Files (x86)\\\\Inno Setup 6\\\\ISCC.exe',
    'C:\\\\Program Files\\\\Inno Setup 6\\\\ISCC.exe'
  ].filter(Boolean);

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) return p;
  }

  try {
    const stdout = execSync('where iscc', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (stdout && fs.existsSync(stdout.split(/\\r?\\n/)[0])) {
      return stdout.split(/\\r?\\n/)[0];
    }
  } catch (_) {}

  return null;
}

async function buildInstallerExe(options = {}) {
  const rootDir = __dirname;
  const outputDir = path.join(rootDir, 'dist_installer');
  const releasesDir = path.join(rootDir, 'releases');

  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  if (!fs.existsSync(releasesDir)) fs.mkdirSync(releasesDir, { recursive: true });

  const baseFileName = \`${name}_Setup_v${version}\`;
  const outputExePath = path.join(outputDir, \`\${baseFileName}.exe\`);
  const releaseExePath = path.join(releasesDir, \`\${baseFileName}.exe\`);
  const issScriptPath = path.join(outputDir, \`\${baseFileName}.iss\`);
  const manifestFile = path.join(outputDir, \`\${baseFileName}_manifest.json\`);

  const isccPath = findIsccCompiler();
  if (!isccPath) {
    throw new Error('Inno Setup compiler (ISCC.exe) was not found. Please install Inno Setup 6 from https://jrsoftware.org/isinfo.php');
  }

  // Ensure bundled node runtime exists
  const runtimeDir = path.join(rootDir, 'runtime');
  const bundledNodeExe = path.join(runtimeDir, 'node.exe');
  if (!fs.existsSync(bundledNodeExe)) {
    if (!fs.existsSync(runtimeDir)) fs.mkdirSync(runtimeDir, { recursive: true });
    const systemNode = process.execPath;
    if (fs.existsSync(systemNode)) {
      try { fs.copyFileSync(systemNode, bundledNodeExe); } catch (_) {}
    }
  }

  // Ensure native launcher exists
  const launcherExe = path.join(rootDir, '${name}.exe');
  const launcherCs = path.join(rootDir, 'launcher.cs');
  if (!fs.existsSync(launcherExe) && fs.existsSync(launcherCs)) {
    const cscPath = 'C:\\\\Windows\\\\Microsoft.NET\\\\Framework64\\\\v4.0.30319\\\\csc.exe';
    if (fs.existsSync(cscPath)) {
      try {
        execSync(\`"\${cscPath}" /target:winexe /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:"\${launcherExe}" "\${launcherCs}"\`, { stdio: 'pipe' });
      } catch (_) {}
    }
  }

  // Pre-build frontend if frontend directory exists
  const feDir = path.join(rootDir, 'frontend');
  if (fs.existsSync(feDir) && fs.existsSync(path.join(feDir, 'package.json'))) {
    console.log('[InstallerBuilder] Pre-compiling frontend assets...');
    try {
      execSync('npm.cmd run build', { cwd: feDir, stdio: 'inherit', timeout: 120000 });
    } catch (e) {
      console.warn('[InstallerBuilder] Warning during frontend build: ' + e.message);
    }
  }

  const issContent = \`; ========================================================
;  ${title} - Automated Single-File Setup Wizard
;  Auto-Generated: \${new Date().toISOString()}
; ========================================================

#define MyAppName "${title}"
#define MyAppVersion "${version}"
#define MyAppPublisher "${publisher}"
#define MyAppURL "http://localhost:${port}"
#define MyAppExeName "${name}.exe"

[Setup]
AppId=${appIdGuid}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName=C:\\\\${name}
DisableDirPage=no
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
OutputDir=\${outputDir}
OutputBaseFilename=\${baseFileName}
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
\${fs.existsSync(path.join(rootDir, 'backend')) ? \`Name: "{app}\\\\backend\\\\prisma"; Permissions: users-full
Name: "{app}\\\\backend\\\\data"; Permissions: users-full
Name: "{app}\\\\backend\\\\logs"; Permissions: users-full
Name: "{app}\\\\backend\\\\uploads"; Permissions: users-full\` : ''}

[Files]
; 1. Core Launcher & Runtime
Source: "\${path.join(rootDir, '${name}.exe')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "\${path.join(rootDir, '${name}.ico')}"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "\${bundledNodeExe}"; DestDir: "{app}\\\\runtime"; Flags: ignoreversion
Source: "\${path.join(rootDir, 'start.bat')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "\${path.join(rootDir, 'start_hidden.vbs')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "\${path.join(rootDir, 'stop.bat')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "\${path.join(rootDir, 'watchdog.js')}"; DestDir: "{app}"; Flags: ignoreversion
Source: "\${path.join(rootDir, 'install_windows_service.bat')}"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "\${path.join(rootDir, 'README.md')}"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist

; 2. Application Files & Dependencies
\${fs.existsSync(path.join(rootDir, 'frontend', 'dist')) ? \`Source: "\${path.join(rootDir, 'frontend', 'dist')}\\\\*"; DestDir: "{app}\\\\frontend\\\\dist"; Flags: ignoreversion recursesubdirs createallsubdirs\` : ''}
\${fs.existsSync(path.join(rootDir, 'backend')) ? \`Source: "\${path.join(rootDir, 'backend')}\\\\*"; DestDir: "{app}\\\\backend"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.log,*.tmp,.git*"\` : ''}
\${fs.existsSync(path.join(rootDir, 'prisma')) ? \`Source: "\${path.join(rootDir, 'prisma')}\\\\*"; DestDir: "{app}\\\\prisma"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp,*.log"\` : ''}
\${fs.existsSync(path.join(rootDir, 'data')) ? \`Source: "\${path.join(rootDir, 'data')}\\\\*"; DestDir: "{app}\\\\data"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp,*.log"\` : ''}
\${fs.existsSync(path.join(rootDir, 'node_modules')) ? \`Source: "\${path.join(rootDir, 'node_modules')}\\\\*"; DestDir: "{app}\\\\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "*.tmp,*.log,*.map,*.ts,test,tests,example,examples,.cache"\` : ''}

[Icons]
Name: "{group}\\\\{#MyAppName}"; Filename: "{app}\\\\{#MyAppExeName}"; IconFilename: "{app}\\\\${name}.ico"
Name: "{group}\\\\Stop {#MyAppName} Services"; Filename: "{app}\\\\stop.bat"
Name: "{group}\\\\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\\\\{#MyAppName}"; Filename: "{app}\\\\{#MyAppExeName}"; IconFilename: "{app}\\\\${name}.ico"; Tasks: desktopicon

[Run]
; 1. Generate default client configuration if missing
Filename: "cmd.exe"; Parameters: "/c if not exist \\"\"{app}\\\\.env\\"\" (echo PORT=${port}> \\"\"{app}\\\\.env\\"\" && echo DATABASE_URL=\\"\"file:./dev.db\\"\"^>\\> \\"\"{app}\\\\.env\\"\" && echo BYPASS_LICENSE=true^>\\> \\"\"{app}\\\\.env\\"\")"; Flags: runhidden; StatusMsg: "Configuring Application Settings..."
\${fs.existsSync(path.join(rootDir, 'backend')) ? \`Filename: "cmd.exe"; Parameters: "/c if not exist \\\\\\"\\"{app}\\\\\\\\backend\\\\\\\\.env\\\\\\"\\" (echo PORT=${port}> \\\\\\"\\"{app}\\\\\\\\backend\\\\\\\\.env\\\\\\"\\" && echo DATABASE_URL=\\\\\\"\\"file:./dev.db\\\\\\"\\"^>\\> \\\\\\"\\"{app}\\\\\\\\backend\\\\\\\\.env\\\\\\"\\" && echo BYPASS_LICENSE=true^>\\> \\\\\\"\\"{app}\\\\\\\\backend\\\\\\\\.env\\\\\\"\\")"; Flags: runhidden; StatusMsg: "Configuring Backend Settings..."\` : ''}

; 2. Grant full read/write/modify NTFS permissions to all local users
Filename: "icacls.exe"; Parameters: "\\"\"{app}\\"\" /grant *S-1-5-32-545:(OI)(CI)F /T /C /Q"; Flags: runhidden; StatusMsg: "Configuring Application Permissions..."

; 3. Multi-User Firewall Configuration
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=\\"\"${name} LAN Service\\"\" dir=in action=allow protocol=TCP localport=${port} profile=any"; Flags: runhidden; StatusMsg: "Configuring Windows Firewall for Multi-User LAN Access (Port ${port})..."

; 4. Launch application after setup completes
Filename: "{app}\\\\${name}.exe"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\\\\stop.bat"; Flags: runhidden
Filename: "netsh"; Parameters: "advfirewall firewall delete rule name=\\"\"${name} LAN Service\\"\""; Flags: runhidden
\`;

  fs.writeFileSync(issScriptPath, issContent, 'utf8');

  console.log(\`[InstallerBuilder] Compiling Inno Setup wizard: \${issScriptPath}...\`);
  execSync(\`"\${isccPath}" "\${issScriptPath}"\`, { stdio: 'inherit', timeout: 300000 });

  if (!fs.existsSync(outputExePath)) {
    throw new Error('ISCC compilation finished but installer executable was not created.');
  }

  try { fs.copyFileSync(outputExePath, releaseExePath); } catch (_) {}

  const stats = fs.statSync(outputExePath);
  const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(outputExePath)).digest('hex');

  const manifest = {
    appName: '${title}',
    version: '${version}',
    buildDate: new Date().toISOString(),
    setupExecutable: \`\${baseFileName}.exe\`,
    targetDirectory: 'C:\\\\${name}',
    fileSizeBytes: stats.size,
    fileSizeMb: \`\${sizeMb} MB\`,
    sha256
  };

  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), 'utf8');

  return {
    success: true,
    fileName: \`\${baseFileName}.exe\`,
    filePath: outputExePath,
    fileSizeMb: sizeMb,
    sha256,
    manifest
  };
}

module.exports = { buildInstallerExe, findIsccCompiler };
`;

  // 11. Generate build_exe.bat
  const buildExeBat = `@echo off
setlocal enabledelayedexpansion
title ${title} Automated Setup & EXE Builder
echo ========================================================
echo   ${title} v${version} - One-Click Setup & EXE Builder
echo ========================================================
echo.

cd /d "%~dp0"

echo [1/3] Checking Node.js runtime...
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ❌ Node.js not found. Please install Node.js LTS from https://nodejs.org
    pause
    exit /b 1
)

echo [2/3] Compiling Native C# Windows Launcher (${name}.exe)...
call compile_launcher.bat

echo.
echo [3/3] Packaging Application & Compiling Inno Setup (.exe)...
node package_app.js
if %ERRORLEVEL% neq 0 (
    echo.
    echo ❌ Packaging failed! Check logs above.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo ========================================================
echo   SUCCESS! ${title} installer has been built!
echo   - Desktop App: %~dp0${name}.exe
echo   - Setup Wizard: %~dp0dist_installer\\${name}_Setup_v${version}.exe
echo ========================================================
echo.
pause
`;

  // 12. Generate README documentation for the installation suite
  const suiteReadme = `# ${title} - Installation & Distribution Suite

This directory contains the production-grade Windows packaging and deployment suite for **${title}**, engineered using the same robust architecture as BusySync.

---

## 📂 Suite Components

| File | Purpose |
| :--- | :--- |
| **\`launcher.cs\`** | High-performance C# Windows desktop launcher with Win32 Job Object (zero zombie processes), single-instance mutex, and system tray menu. |
| **\`compile_launcher.bat\`** | Compiles \`launcher.cs\` into \`${name}.exe\` using the built-in Microsoft .NET Framework compiler (\`csc.exe\`). |
| **\`watchdog.js\`** | 24/7 process supervisor that auto-restarts the backend/frontend on crash and clears port conflicts. |
| **\`start.bat\`** | Production startup script with runtime detection. |
| **\`stop.bat\`** | Graceful shutdown script that terminates all running instances and frees ports. |
| **\`start_hidden.vbs\`** | Starts the app silently in the background with zero visible cmd prompt windows. |
| **\`install_windows_service.bat\`** | Registers a 24/7 Windows Task Scheduler logon service and configures Windows Firewall for multi-user LAN access on Port ${port}. |
| **\`uninstall_windows_service.bat\`**| Uninstalls the service and removes firewall rules cleanly. |
| **\`package_app.js\`** | One-command packaging script. |
| **\`installerBuilder.js\`** | Automated Inno Setup compiler that builds a standalone installer: \`dist_installer/${name}_Setup_v${version}.exe\`. |
| **\`build_exe.bat\`** | Master 1-click builder that compiles \`${name}.exe\` and produces the setup installer. |

---

## 🚀 How to Build the Standalone Setup Wizard

1. Ensure **Inno Setup 6** is installed on your computer: [Download Inno Setup](https://jrsoftware.org/isinfo.php).
2. Double-click or run:
   \`\`\`cmd
   build_exe.bat
   \`\`\`
3. The standalone setup wizard will be output to:
   \`\`\`
   dist_installer\\${name}_Setup_v${version}.exe
   \`\`\`

---

## 🌐 Multi-User LAN Access
When clients install using the setup wizard or run \`install_windows_service.bat\`, Windows Firewall is automatically configured to allow inbound TCP traffic on port **${port}**. Other PCs on the local network can then access the app via:
\`\`\`
http://<HOST_PC_IP>:${port}
\`\`\`
`;

  // Write all generated files to target project
  const filesToWrite = [
    { name: 'launcher.cs', content: launcherCsContent },
    { name: 'compile_launcher.bat', content: compileLauncherBat },
    { name: 'watchdog.js', content: watchdogJs },
    { name: 'start.bat', content: startBat },
    { name: 'stop.bat', content: stopBat },
    { name: 'start_hidden.vbs', content: startHiddenVbs },
    { name: 'install_windows_service.bat', content: installServiceBat },
    { name: 'uninstall_windows_service.bat', content: uninstallServiceBat },
    { name: 'package_app.js', content: packageAppJs },
    { name: 'installerBuilder.js', content: installerBuilderJs },
    { name: 'build_exe.bat', content: buildExeBat },
    { name: 'INSTALLATION_SUITE_README.md', content: suiteReadme }
  ];

  for (const file of filesToWrite) {
    const filePath = path.join(targetDir, file.name);
    fs.writeFileSync(filePath, file.content, 'utf8');
    console.log(`  ✔ Generated: ${file.name}`);
  }

  // Check if an icon exists, or copy BusySync.ico as placeholder if none exists
  const targetIcon = path.join(targetDir, `${name}.ico`);
  const appIcon = path.join(targetDir, 'app.ico');
  const sourceIcon = path.join(__dirname, '..', 'BusySync.ico');
  if (!fs.existsSync(targetIcon) && !fs.existsSync(appIcon) && fs.existsSync(sourceIcon)) {
    try {
      fs.copyFileSync(sourceIcon, targetIcon);
      console.log(`  ✔ Provided default icon: ${name}.ico`);
    } catch (_) {}
  }

  // Attempt launcher compilation if requested or if csc.exe exists
  if (cliParams.compile) {
    console.log('\nCompiling native launcher executable...');
    const cscPath = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
    if (fs.existsSync(cscPath)) {
      try {
        const outExe = path.join(targetDir, `${name}.exe`);
        const srcCs = path.join(targetDir, 'launcher.cs');
        execSync(`"${cscPath}" /target:winexe /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:"${outExe}" "${srcCs}"`, { stdio: 'inherit' });
        console.log(`  ✔ Compiled: ${name}.exe`);
      } catch (e) {
        console.warn(`  ⚠️ Could not compile launcher immediately: ${e.message}`);
      }
    }
  }

  console.log('\n=======================================================================');
  console.log(` 🎉 SUCCESS: Installation Suite successfully created for ${title}!`);
  console.log('=======================================================================');
  console.log(`Target Directory: ${targetDir}`);
  console.log(`\nNext Steps:`);
  console.log(` 1. Open the target project: cd "${targetDir}"`);
  console.log(` 2. Compile launcher:       call compile_launcher.bat`);
  console.log(` 3. Build setup wizard:     call build_exe.bat`);
  console.log(` 4. Test run app:           call start.bat (or double click ${name}.exe)`);
  console.log('=======================================================================\n');
}

main().catch(err => {
  console.error('\n❌ Fatal error:', err);
  process.exit(1);
});

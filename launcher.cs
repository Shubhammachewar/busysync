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

[assembly: AssemblyTitle("BusySync ERP Suite")]
[assembly: AssemblyDescription("BusySync Desktop Launcher, System Tray & Process Supervisor")]
[assembly: AssemblyCompany("BusySync Systems Pvt Ltd")]
[assembly: AssemblyProduct("BusySync ERP Suite")]
[assembly: AssemblyCopyright("Copyright © 2026 BusySync Systems")]
[assembly: AssemblyVersion("1.3.1.0")]
[assembly: AssemblyFileVersion("1.3.1.0")]

namespace BusySyncLauncher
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
                hJob = CreateJobObject(IntPtr.Zero, "BusySync_Supervisor_JobObject");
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
        private const string MutexName = "BusySync_SingleInstance_Mutex_v1";
        private const string RunRegistryKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string AppRegistryName = "BusySyncERP";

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
            string webAppUrl = "http://localhost:3001";
            string targetHealthUrl = "http://localhost:3001/health";

            string frontendPkg = Path.Combine(appDir, "frontend", "package.json");
            string frontendNodeModules = Path.Combine(appDir, "frontend", "node_modules");
            bool isDevMode = File.Exists(frontendPkg) && Directory.Exists(frontendNodeModules);
            if (isDevMode)
            {
                webAppUrl = "http://localhost:5173";
                targetHealthUrl = "http://localhost:5173";
            }

            // Single-Instance Check with cross-session Global Mutex support
            bool createdNew = false;
            try
            {
                singleInstanceMutex = new Mutex(true, @"Global\BusySync_SingleInstance_Mutex_v1", out createdNew);
            }
            catch (UnauthorizedAccessException)
            {
                // Mutex already exists and was opened by another user or elevated process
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
                // App already running: simply open web app in browser and exit this instance
                if (!isSilentMode)
                {
                    OpenBrowser(webAppUrl);
                }
                return;
            }

            try
            {
                // Initialize Win32 Job Object supervisor
                JobObjectManager.Initialize();

                // Start background services if not healthy
                EnsureServicesRunning(appDir, targetHealthUrl, isDevMode);

                // Run Tray Application Context
                Application.Run(new BusySyncTrayContext(appDir, webAppUrl, targetHealthUrl, isSilentMode));
            }
            catch (Exception ex)
            {
                MessageBox.Show("Unable to run BusySync Supervisor: " + ex.Message, "BusySync Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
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
                if (!isDevMode || IsServerHealthy("http://localhost:3001/health"))
                {
                    return;
                }
            }

            string nodeExe = ResolveNodeExecutable(appDir);
            if (string.IsNullOrEmpty(nodeExe) || !File.Exists(nodeExe))
            {
                MessageBox.Show(
                    "Node.js runtime was not found.\n\nPlease reinstall BusySync or ensure the runtime folder exists at:\n" + Path.Combine(appDir, "backend", "runtime", "node.exe"),
                    "BusySync - Runtime Missing",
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
                psi.Arguments = "\"" + watchdogScript + "\"";
                psi.WorkingDirectory = appDir;
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process p = Process.Start(psi);
                JobObjectManager.TrackProcess(p);
            }
            else
            {
                string backendIndex = Path.Combine(appDir, "backend", "index.js");
                if (File.Exists(backendIndex))
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = nodeExe;
                    psi.Arguments = "\"" + backendIndex + "\"";
                    psi.WorkingDirectory = Path.Combine(appDir, "backend");
                    psi.CreateNoWindow = true;
                    psi.UseShellExecute = false;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    Process p = Process.Start(psi);
                    JobObjectManager.TrackProcess(p);
                }
            }

            // Warm up poll
            for (int i = 0; i < 60; i++)
            {
                Thread.Sleep(500);
                if (IsServerHealthy(targetHealthUrl))
                {
                    if (!isDevMode || IsServerHealthy("http://localhost:3001/health"))
                    {
                        break;
                    }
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
                req.Timeout = 1200;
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
                            string exePath = "\"" + Application.ExecutablePath + "\" --tray";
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
                MessageBox.Show("Unable to update Windows startup setting: " + ex.Message, "BusySync", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }
    }

    public class BusySyncTrayContext : ApplicationContext
    {
        private NotifyIcon notifyIcon;
        private ContextMenuStrip contextMenu;
        private ToolStripMenuItem statusMenuItem;
        private ToolStripMenuItem startupMenuItem;
        private System.Windows.Forms.Timer heartbeatTimer;

        private readonly string appDir;
        private readonly string webAppUrl;
        private readonly string targetHealthUrl;

        public BusySyncTrayContext(string appDir, string webAppUrl, string targetHealthUrl, bool isSilentMode)
        {
            this.appDir = appDir;
            this.webAppUrl = webAppUrl;
            this.targetHealthUrl = targetHealthUrl;

            InitializeComponents();

            // Heartbeat supervisor timer (polls every 12 seconds)
            heartbeatTimer = new System.Windows.Forms.Timer();
            heartbeatTimer.Interval = 12000;
            heartbeatTimer.Tick += (s, e) => CheckHealthAndUpdateState();
            heartbeatTimer.Start();

            // Initial health update
            CheckHealthAndUpdateState();

            // Show startup balloon tip
            notifyIcon.ShowBalloonTip(
                3500,
                "BusySync ERP Suite",
                "🟢 BusySync is active in background.\nWhatsApp socket & ERP services are online.",
                ToolTipIcon.Info
            );

            // Open browser if not started in silent background mode
            if (!isSilentMode)
            {
                Program.OpenBrowser(webAppUrl);
            }
        }

        private void InitializeComponents()
        {
            contextMenu = new ContextMenuStrip();

            // 1. Open Web App (Default Action)
            var openItem = new ToolStripMenuItem("🚀 Open BusySync ERP");
            openItem.Font = new Font(openItem.Font, FontStyle.Bold);
            openItem.Click += (s, e) => Program.OpenBrowser(webAppUrl);
            contextMenu.Items.Add(openItem);

            // 2. WhatsApp Gateway
            var waItem = new ToolStripMenuItem("📱 WhatsApp Gateway");
            waItem.Click += (s, e) => Program.OpenBrowser(webAppUrl + "/whatsapp-suite");
            contextMenu.Items.Add(waItem);

            // 3. Overdue Interest (Vyaaj Engine)
            var interestItem = new ToolStripMenuItem("💰 Overdue Interest (Vyaaj)");
            interestItem.Click += (s, e) => Program.OpenBrowser(webAppUrl + "/overdue-interest");
            contextMenu.Items.Add(interestItem);

            contextMenu.Items.Add(new ToolStripSeparator());

            // 4. Service Status Indicator (Click to re-check)
            statusMenuItem = new ToolStripMenuItem("🟢 Server: Port 3001 (Online)");
            statusMenuItem.Click += (s, e) => CheckHealthAndUpdateState(true);
            contextMenu.Items.Add(statusMenuItem);

            // 5. Restart Services
            var restartItem = new ToolStripMenuItem("🔄 Restart Background Services");
            restartItem.Click += (s, e) => TriggerServiceRestart();
            contextMenu.Items.Add(restartItem);

            // 6. Stop Services
            var stopItem = new ToolStripMenuItem("⏹️ Stop Background Services");
            stopItem.Click += (s, e) => TriggerServiceStop();
            contextMenu.Items.Add(stopItem);

            contextMenu.Items.Add(new ToolStripSeparator());

            // 7. Auto-start with Windows Toggle
            startupMenuItem = new ToolStripMenuItem("⚡ Start with Windows (Silent Background)");
            startupMenuItem.CheckOnClick = true;
            startupMenuItem.Checked = Program.IsAutoStartupEnabled();
            startupMenuItem.Click += (s, e) => {
                Program.SetAutoStartup(startupMenuItem.Checked);
                string msg = startupMenuItem.Checked 
                    ? "BusySync will now start automatically in the background when Windows boots."
                    : "Automatic Windows startup has been disabled.";
                notifyIcon.ShowBalloonTip(2000, "Startup Setting Updated", msg, ToolTipIcon.Info);
            };
            contextMenu.Items.Add(startupMenuItem);

            // 8. Open BUSY Data Folder
            var dataFolderItem = new ToolStripMenuItem("📂 Open BUSY Backup Folder");
            dataFolderItem.Click += (s, e) => OpenDataFolder();
            contextMenu.Items.Add(dataFolderItem);

            // 9. View Live Logs
            var logsItem = new ToolStripMenuItem("📋 View Live Logs");
            logsItem.Click += (s, e) => OpenLogs();
            contextMenu.Items.Add(logsItem);

            contextMenu.Items.Add(new ToolStripSeparator());

            // 10. Exit
            var exitItem = new ToolStripMenuItem("🚪 Exit BusySync");
            exitItem.Click += (s, e) => ExitApplication();
            contextMenu.Items.Add(exitItem);

            // NotifyIcon
            notifyIcon = new NotifyIcon();
            notifyIcon.ContextMenuStrip = contextMenu;
            notifyIcon.Text = "BusySync ERP Suite - 🟢 Online";
            notifyIcon.Visible = true;

            // Load Icon
            Icon appIcon = LoadAppIcon();
            if (appIcon != null)
            {
                notifyIcon.Icon = appIcon;
            }
            else
            {
                notifyIcon.Icon = SystemIcons.Application;
            }

            // Double Click -> Open Web App
            notifyIcon.DoubleClick += (s, e) => Program.OpenBrowser(webAppUrl);
        }

        private Icon LoadAppIcon()
        {
            try
            {
                string icoPath = Path.Combine(appDir, "BusySync.ico");
                if (File.Exists(icoPath))
                {
                    return new Icon(icoPath);
                }

                string assetsIco = Path.Combine(appDir, "assets", "BusySync.ico");
                if (File.Exists(assetsIco))
                {
                    return new Icon(assetsIco);
                }

                // Fallback to executable's own icon
                return Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
            }
            catch
            {
                return null;
            }
        }

        private void CheckHealthAndUpdateState(bool notifyUser = false)
        {
            bool healthy = Program.IsServerHealthy(targetHealthUrl);
            if (healthy)
            {
                statusMenuItem.Text = "🟢 Server: Port 3001 (Healthy)";
                notifyIcon.Text = "BusySync ERP Suite - 🟢 Online";
                if (notifyUser)
                {
                    notifyIcon.ShowBalloonTip(2000, "BusySync Status", "All backend and sync services are operational.", ToolTipIcon.Info);
                }
            }
            else
            {
                statusMenuItem.Text = "🟡 Server: Recovering...";
                notifyIcon.Text = "BusySync ERP Suite - 🟡 Reconnecting...";
                if (notifyUser)
                {
                    notifyIcon.ShowBalloonTip(3000, "BusySync Status", "Services are initializing or recovering.", ToolTipIcon.Warning);
                }

                // Attempt auto-recovery
                Program.EnsureServicesRunning(appDir, targetHealthUrl, false);
            }
        }

        private void TriggerServiceRestart()
        {
            try
            {
                string logsDir = Directory.Exists(Path.Combine(appDir, "backend", "logs"))
                    ? Path.Combine(appDir, "backend", "logs")
                    : Path.Combine(appDir, "logs");
                if (!Directory.Exists(logsDir)) Directory.CreateDirectory(logsDir);
                string cmdFile = Path.Combine(logsDir, "supervisor.cmd");
                File.WriteAllText(cmdFile, "RESTART_ALL");

                statusMenuItem.Text = "🔄 Restarting Services...";
                notifyIcon.ShowBalloonTip(2500, "BusySync", "Restarting background services. Web app will be ready in 3 seconds.", ToolTipIcon.Info);

                Thread.Sleep(2000);
                CheckHealthAndUpdateState();
            }
            catch (Exception ex)
            {
                MessageBox.Show("Unable to signal restart: " + ex.Message, "BusySync", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }

        private void TriggerServiceStop()
        {
            try
            {
                string stopBat = Path.Combine(appDir, "stop.bat");
                if (File.Exists(stopBat))
                {
                    ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", "/c \"" + stopBat + "\"");
                    psi.CreateNoWindow = true;
                    psi.UseShellExecute = false;
                    Process.Start(psi);
                }
                statusMenuItem.Text = "🔴 Server: Stopped";
                notifyIcon.Text = "BusySync ERP Suite - 🔴 Stopped";
                notifyIcon.ShowBalloonTip(2000, "BusySync", "Background services stopped.", ToolTipIcon.Info);
            }
            catch (Exception ex)
            {
                MessageBox.Show("Unable to stop services: " + ex.Message, "BusySync", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }

        private string ReadConfiguredDataFolder()
        {
            string envVal = Environment.GetEnvironmentVariable("BUSY_DATA_FOLDER");
            if (!string.IsNullOrEmpty(envVal))
            {
                envVal = envVal.Trim().Trim('"', '\'');
                if (Directory.Exists(envVal)) return envVal;
            }

            string[] envFiles = new string[]
            {
                Path.Combine(appDir, "backend", ".env"),
                Path.Combine(appDir, ".env")
            };
            foreach (string envPath in envFiles)
            {
                try
                {
                    if (!File.Exists(envPath)) continue;
                    string[] lines = File.ReadAllLines(envPath);
                    foreach (string rawLine in lines)
                    {
                        string line = rawLine.Trim();
                        if (line.Length == 0 || line.StartsWith("#")) continue;
                        if (line.StartsWith("BUSY_DATA_FOLDER="))
                        {
                            string val = line.Substring("BUSY_DATA_FOLDER=".Length).Trim().Trim('"', '\'');
                            if (val.Length > 0 && Directory.Exists(val)) return val;
                        }
                    }
                }
                catch { }
            }
            return null;
        }

        private void OpenDataFolder()
        {
            string busyFolder = ReadConfiguredDataFolder();
            if (string.IsNullOrEmpty(busyFolder) || !Directory.Exists(busyFolder))
            {
                string[] candidates = new string[]
                {
                    @"D:\Busy Data",
                    @"C:\Busy Data",
                    @"C:\BusyWin\Data",
                    @"C:\Busy Backup"
                };
                foreach (string candidate in candidates)
                {
                    if (Directory.Exists(candidate))
                    {
                        busyFolder = candidate;
                        break;
                    }
                }
            }
            if (string.IsNullOrEmpty(busyFolder) || !Directory.Exists(busyFolder))
            {
                busyFolder = appDir;
            }
            try
            {
                Process.Start("explorer.exe", busyFolder);
            }
            catch { }
        }

        private void OpenLogs()
        {
            try
            {
                string logsDir = Directory.Exists(Path.Combine(appDir, "backend", "logs"))
                    ? Path.Combine(appDir, "backend", "logs")
                    : Path.Combine(appDir, "logs");
                string logFile = Path.Combine(logsDir, "backend.log");
                if (File.Exists(logFile))
                {
                    Process.Start("notepad.exe", logFile);
                }
                else
                {
                    string recoveryLog = Path.Combine(logsDir, "recovery.log");
                    if (File.Exists(recoveryLog))
                    {
                        Process.Start("notepad.exe", recoveryLog);
                    }
                    else
                    {
                        MessageBox.Show("No log file found in: " + logsDir, "BusySync Logs", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    }
                }
            }
            catch { }
        }

        private void ExitApplication()
        {
            DialogResult dr = MessageBox.Show(
                "Are you sure you want to stop BusySync?\n\nWhatsApp automations, payment reminders, and customer passbook sync will be paused until BusySync is reopened.",
                "Exit BusySync ERP",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Question
            );

            if (dr == DialogResult.Yes)
            {
                heartbeatTimer.Stop();
                notifyIcon.Visible = false;

                // Stop backend and watchdog
                try
                {
                    string stopBat = Path.Combine(appDir, "stop.bat");
                    if (File.Exists(stopBat))
                    {
                        ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", "/c \"" + stopBat + "\"");
                        psi.CreateNoWindow = true;
                        psi.UseShellExecute = false;
                        Process.Start(psi);
                    }
                }
                catch { }

                JobObjectManager.Cleanup();
                Application.Exit();
            }
        }
    }
}

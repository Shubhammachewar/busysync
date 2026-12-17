/**
 * BusySync Auto-Recovery & Process Watchdog Supervisor
 * 
 * Automatically manages, monitors, and recovers BusySync Backend and Frontend services.
 * Features:
 * - Instant auto-restart on unexpected crashes
 * - Port collision auto-clearance (Ports 3001 & 5173)
 * - WhatsApp Chrome session lock auto-cleaning
 * - Periodic health-check heartbeat
 * - Graceful child process lifecycle management
 */

const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

const rootDir = __dirname;
const backendDir = path.join(rootDir, 'backend');
const frontendDir = path.join(rootDir, 'frontend');
const logsDir = fs.existsSync(path.join(backendDir, 'logs'))
  ? path.join(backendDir, 'logs')
  : path.join(rootDir, 'logs');

if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const recoveryLogPath = path.join(logsDir, 'recovery.log');

// Ensure single watchdog instance for BusySync: terminate only other BusySync watchdog instances
try {
  if (process.platform === 'win32') {
    execSync(
      `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name = 'node.exe'\\" | Where-Object { $_.ProcessId -ne ${process.pid} -and $_.CommandLine -like '*BusySync*watchdog.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`,
      { stdio: 'ignore', timeout: 5000 }
    );
  }
} catch (_) {}

function rotateLogIfNeeded(filePath, maxBytes = 10 * 1024 * 1024) {
  try {
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      if (stat.size > maxBytes) {
        const oldFile = `${filePath}.old`;
        try { if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile); } catch (_) {}
        try { fs.renameSync(filePath, oldFile); } catch (_) {}
      }
    }
  } catch (_) {}
}

function logEvent(message) {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] ${message}\n`;
  console.log(line.trim());
  try {
    rotateLogIfNeeded(recoveryLogPath);
    fs.appendFileSync(recoveryLogPath, line, 'utf8');
  } catch (_) {}
}

// Supervisors forward declarations to avoid TDZ (Temporal Dead Zone)
let backendSupervisor = null;
let frontendSupervisor = null;

function getExcludedPids() {
  const pids = [process.pid];
  if (backendSupervisor && backendSupervisor.process && backendSupervisor.process.pid) {
    pids.push(backendSupervisor.process.pid);
  }
  if (frontendSupervisor && frontendSupervisor.process && frontendSupervisor.process.pid) {
    pids.push(frontendSupervisor.process.pid);
  }
  return pids;
}

function freePortsAndLocks(targetPort = null) {
  try {
    if (process.platform === 'win32') {
      const portFilter = targetPort ? targetPort : '3001,5173';
      const excludePids = getExcludedPids().join(',');

      execSync(
        `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${portFilter} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { if (@(${excludePids}) -notcontains $_ -and $_ -gt 4) { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } }"`,
        { stdio: 'ignore', timeout: 5000 }
      );
      execSync(
        `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name = 'node.exe'\\" | Where-Object { @(${excludePids}) -notcontains $_.ProcessId -and ($_.CommandLine -like '*BusySync*index.js*' -or $_.CommandLine -like '*BusySync*backend*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`,
        { stdio: 'ignore', timeout: 5000 }
      );
      execSync(
        `powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and ($_.CommandLine -like '*wwebjs_auth*' -or $_.CommandLine -like '*\\.wwebjs_auth*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`,
        { stdio: 'ignore', timeout: 5000 }
      );
    }
  } catch (_) {}

  // Clean lockfiles
  const authDirs = [
    path.join(rootDir, '.wwebjs_auth'),
    path.join(backendDir, '.wwebjs_auth')
  ];

  authDirs.forEach(dir => {
    if (fs.existsSync(dir)) {
      const cleanDir = (d) => {
        try {
          const files = fs.readdirSync(d, { withFileTypes: true });
          for (const f of files) {
            const p = path.join(d, f.name);
            if (f.isDirectory()) {
              cleanDir(p);
            } else if (
              f.name.toLowerCase().includes('singleton') ||
              f.name.toLowerCase().includes('lockfile') ||
              f.name.toLowerCase().includes('devtoolsactiveport')
            ) {
              try { fs.unlinkSync(p); } catch (_) {}
            }
          }
        } catch (_) {}
      };
      cleanDir(dir);
    }
  });
}

function killPort(port) {
  try {
    if (process.platform === 'win32') {
      const excludePids = getExcludedPids().join(',');
      execSync(
        `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { if (@(${excludePids}) -notcontains $_ -and $_ -gt 4) { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } }"`,
        { stdio: 'ignore', timeout: 5000 }
      );
    }
  } catch (_) {}
}

class ServiceSupervisor {
  constructor(name, command, args, cwd, options = {}) {
    this.name = name;
    this.command = command;
    this.args = args;
    this.cwd = cwd;
    this.options = options;
    this.process = null;
    this.restarts = 0;
    this.isShuttingDown = false;
    this.restartTimestamps = [];
    this.recoveryTimer = null;
  }

  start() {
    if (this.isShuttingDown) return;

    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }

    if (this.process && !this.process.killed) {
      return;
    }

    logEvent(`[${this.name}] Starting process...`);

    const isWindows = process.platform === 'win32';
    const isCmd = this.command.endsWith('.cmd') || this.command.endsWith('.bat');

    const logFile = path.join(logsDir, `${this.name.toLowerCase()}.log`);
    const errLogFile = path.join(logsDir, `${this.name.toLowerCase()}_err.log`);

    this.process = spawn(this.command, this.args, {
      cwd: this.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: isCmd && isWindows,
      env: { ...process.env, ...this.options.env }
    });

    if (this.process.stdout) {
      this.process.stdout.on('data', (chunk) => {
        process.stdout.write(chunk);
        try {
          rotateLogIfNeeded(logFile);
          fs.appendFileSync(logFile, chunk);
        } catch (_) {}
      });
    }

    if (this.process.stderr) {
      this.process.stderr.on('data', (chunk) => {
        process.stderr.write(chunk);
        try {
          rotateLogIfNeeded(errLogFile);
          fs.appendFileSync(errLogFile, chunk);
        } catch (_) {}
      });
    }

    logEvent(`[${this.name}] 🟢 Online (PID: ${this.process.pid})`);

    this.process.on('error', (err) => {
      this.process = null;
      logEvent(`[${this.name}] ❌ Process error: ${err.message}`);
      try { fs.appendFileSync(errLogFile, `[${new Date().toISOString()}] Process Error: ${err.stack || err.message}\n`); } catch (_) {}
      this.handleCrash();
    });

    this.process.on('exit', (code, signal) => {
      this.process = null;
      if (this.isShuttingDown) {
        logEvent(`[${this.name}] Process stopped cleanly.`);
        return;
      }

      logEvent(`[${this.name}] ⚠️ Process exited unexpectedly (Code: ${code}, Signal: ${signal}).`);
      this.handleCrash();
    });
  }

  handleCrash() {
    if (this.isShuttingDown) return;

    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }

    const now = Date.now();
    this.restartTimestamps = this.restartTimestamps.filter(t => now - t < 30000);
    this.restartTimestamps.push(now);

    this.restarts++;

    let backoffDelay = 2000;
    if (this.restartTimestamps.length > 5) {
      backoffDelay = 10000;
      logEvent(`[${this.name}] Frequent crashes detected (${this.restartTimestamps.length} in 30s). Delaying restart by 10s...`);
    }

    logEvent(`[${this.name}] 🔄 Auto-Recovery triggered (Restart #${this.restarts}). Recovering in ${backoffDelay / 1000}s...`);

    this.recoveryTimer = setTimeout(() => {
      this.recoveryTimer = null;
      if (this.isShuttingDown) return;
      if (this.options.targetPort) {
        freePortsAndLocks(this.options.targetPort);
      }
      this.start();
    }, backoffDelay);
  }

  stop() {
    this.isShuttingDown = true;
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }
    if (this.process && !this.process.killed) {
      try {
        if (process.platform === 'win32') {
          execSync(`taskkill /F /T /PID ${this.process.pid}`, { stdio: 'ignore' });
        } else {
          this.process.kill('SIGTERM');
        }
      } catch (_) {}
      this.process = null;
    }
  }
}

// ----------------------------------------------------
// Initialize Supervisors
// ----------------------------------------------------

logEvent('========================================================');
logEvent(' BusySync Auto-Recovery Supervisor Initialized');
logEvent('========================================================');

freePortsAndLocks();

const bundledNode = fs.existsSync(path.join(backendDir, 'runtime', 'node.exe'))
  ? path.join(backendDir, 'runtime', 'node.exe')
  : path.join(rootDir, 'runtime', 'node.exe');
const nodeBin = fs.existsSync(bundledNode) ? bundledNode : 'node';

backendSupervisor = new ServiceSupervisor(
  'Backend',
  nodeBin,
  ['index.js'],
  backendDir,
  { targetPort: 3001 }
);

const hasFrontendDev = fs.existsSync(path.join(frontendDir, 'package.json')) && fs.existsSync(path.join(frontendDir, 'node_modules'));

if (hasFrontendDev) {
  frontendSupervisor = new ServiceSupervisor(
    'Frontend',
    'npm.cmd',
    ['run', 'dev'],
    frontendDir,
    { targetPort: 5173 }
  );
  frontendSupervisor.start();
} else {
  logEvent('[Watchdog] 📦 Production Client Mode: Pre-compiled frontend bundle is served via Backend on port 3001.');
}

// Pre-flight Database Auto-Recovery check
try {
  const prismaDbFile = path.join(backendDir, 'prisma', 'dev.db');
  const rootDbFile = path.join(backendDir, 'dev.db');
  
  // If rootDbFile exists but prismaDbFile does not, migrate/copy it over to prisma folder
  if (fs.existsSync(rootDbFile) && fs.statSync(rootDbFile).size > 0 && (!fs.existsSync(prismaDbFile) || fs.statSync(prismaDbFile).size === 0)) {
    try {
      fs.mkdirSync(path.join(backendDir, 'prisma'), { recursive: true });
      fs.copyFileSync(rootDbFile, prismaDbFile);
      logEvent('[Watchdog] Synchronized existing database from backend/dev.db to backend/prisma/dev.db');
    } catch (_) {}
  }

  const activeDbFile = (fs.existsSync(prismaDbFile) && fs.statSync(prismaDbFile).size > 0) ? prismaDbFile : rootDbFile;

  // Pre-flight database safety snapshot
  if (fs.existsSync(activeDbFile) && fs.statSync(activeDbFile).size > 0) {
    try {
      const backupDir = path.join(backendDir, 'data', 'auto_backups');
      if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
      const snapFile = path.join(backupDir, 'dev.db.preflight_safety');
      fs.copyFileSync(activeDbFile, snapFile);
    } catch (_) {}
  }

  const prismaCli = path.join(backendDir, 'node_modules', 'prisma', 'build', 'index.js');
  if (fs.existsSync(prismaCli) && (!fs.existsSync(activeDbFile) || fs.statSync(activeDbFile).size === 0)) {
    logEvent('[Watchdog] Database file missing or empty. Auto-pushing Prisma schema...');
    try {
      execSync(`"${nodeBin}" "${prismaCli}" db push --accept-data-loss --skip-generate`, {
        cwd: backendDir,
        stdio: 'ignore',
        timeout: 45000
      });
      logEvent('[Watchdog] Database schema auto-initialized successfully.');
    } catch (e) {
      logEvent('[Watchdog] Schema init notice: ' + e.message);
    }
  }
} catch (_) {}

function applyPendingDbRestore() {
  const pendingRestore = path.join(backendDir, 'prisma', 'dev.db.pending_restore');
  if (fs.existsSync(pendingRestore)) {
    logEvent('[Watchdog] 🔄 Applying pending database restore snapshot...');
    const targetDb = path.join(backendDir, 'prisma', 'dev.db');
    const targetRootDb = path.join(backendDir, 'dev.db');
    try {
      fs.copyFileSync(pendingRestore, targetDb);
      if (fs.existsSync(targetRootDb)) {
        try { fs.copyFileSync(pendingRestore, targetRootDb); } catch (_) {}
      }
      fs.unlinkSync(pendingRestore);
      const walFile = path.join(backendDir, 'prisma', 'dev.db-wal');
      const shmFile = path.join(backendDir, 'prisma', 'dev.db-shm');
      try { if (fs.existsSync(walFile)) fs.unlinkSync(walFile); } catch (_) {}
      try { if (fs.existsSync(shmFile)) fs.unlinkSync(shmFile); } catch (_) {}
      logEvent('[Watchdog] ✅ Pending database restore applied successfully.');
    } catch (err) {
      logEvent('[Watchdog] ❌ Failed to apply pending database restore: ' + err.message);
    }
  }
}

applyPendingDbRestore();
backendSupervisor.start();

// ----------------------------------------------------
// Health Check & Memory Watchdog Heartbeat (Every 20s)
// ----------------------------------------------------
let consecutiveHealthFailures = 0;
let consecutiveHighMemoryCount = 0;
let lastLoggedTunnelState = null;
let lastLoggedTunnelUrl = null;

const healthInterval = setInterval(() => {
  const req = http.get('http://localhost:3001/health', (res) => {
    let body = '';
    res.on('data', chunk => { body += chunk; });
    res.on('end', () => {
      if (res.statusCode === 200) {
        consecutiveHealthFailures = 0;

        try {
          const data = JSON.parse(body);
          if (data.memoryRssMb && data.memoryRssMb > 2500) {
            consecutiveHighMemoryCount++;
            if (consecutiveHighMemoryCount >= 3) {
              logEvent(`[Watchdog] ⚠️ Sustained high memory usage detected (${data.memoryRssMb} MB). Performing preventive worker recycling...`);
              consecutiveHighMemoryCount = 0;
              backendSupervisor.stop();
              backendSupervisor.isShuttingDown = false;
              setTimeout(() => {
                freePortsAndLocks(3001);
                backendSupervisor.start();
              }, 2000);
            }
          } else {
            consecutiveHighMemoryCount = 0;
          }

          // Monitor Cloudflare Quick Tunnel
          if (data.cloudflareTunnel) {
            const currentTunnelState = data.cloudflareTunnel.running ? 'ONLINE' : (data.cloudflareTunnel.starting ? 'STARTING' : 'OFFLINE');
            const currentUrl = data.cloudflareTunnel.publicUrl;

            if (currentTunnelState !== lastLoggedTunnelState || (currentUrl && currentUrl !== lastLoggedTunnelUrl)) {
              if (data.cloudflareTunnel.running && currentUrl) {
                logEvent(`[Watchdog] 🌐 Cloudflare Tunnel: ONLINE -> ${currentUrl}`);
              } else if (data.cloudflareTunnel.starting) {
                logEvent(`[Watchdog] ⏳ Cloudflare Tunnel: Initializing quick tunnel...`);
              } else {
                logEvent(`[Watchdog] ⚪ Cloudflare Tunnel: OFFLINE${data.cloudflareTunnel.error ? ` (${data.cloudflareTunnel.error})` : ''}`);
              }
              lastLoggedTunnelState = currentTunnelState;
              lastLoggedTunnelUrl = currentUrl;
            }
          }
        } catch (_) {}
      } else {
        consecutiveHealthFailures++;
      }
    });
  });

  req.on('error', () => {
    consecutiveHealthFailures++;
    if (consecutiveHealthFailures >= 5) {
      logEvent('[Watchdog] ⚠️ Backend unresponsive for 100s. Auto-recovering backend process...');
      consecutiveHealthFailures = 0;
      backendSupervisor.stop();
      backendSupervisor.isShuttingDown = false;
      setTimeout(() => {
        freePortsAndLocks(3001);
        backendSupervisor.start();
      }, 3000);
    }
  });

  req.setTimeout(10000, () => {
    req.destroy();
  });
}, 20000);

// ----------------------------------------------------
// Remote Supervisor Command Listener (Without AnyDesk)
// ----------------------------------------------------
const supervisorCmdFile = path.join(logsDir, 'supervisor.cmd');

function executeSupervisorCommand(cmd) {
  const cleanCmd = (cmd || '').trim().toUpperCase();
  if (!cleanCmd) return;

  logEvent(`[Watchdog] 🕹️ Received Remote Supervisor Command: ${cleanCmd}`);

  if (cleanCmd === 'RESTART_BACKEND') {
    logEvent('[Watchdog] Recycling backend service on remote command...');
    backendSupervisor.stop();
    backendSupervisor.isShuttingDown = false;
    setTimeout(() => {
      freePortsAndLocks(3001);
      applyPendingDbRestore();
      backendSupervisor.start();
    }, 1500);
  } else if (cleanCmd === 'RESTART_ALL' || cleanCmd === 'CLEAN_RECYCLE') {
    logEvent('[Watchdog] Performing full-stack cold recycle on remote command...');
    backendSupervisor.stop();
    backendSupervisor.isShuttingDown = false;
    if (frontendSupervisor) {
      frontendSupervisor.stop();
      frontendSupervisor.isShuttingDown = false;
    }
    setTimeout(() => {
      freePortsAndLocks();
      applyPendingDbRestore();
      backendSupervisor.start();
      if (frontendSupervisor) frontendSupervisor.start();
    }, 2000);
  }
}

const supervisorCommandTimer = setInterval(() => {
  if (fs.existsSync(supervisorCmdFile)) {
    try {
      const cmd = fs.readFileSync(supervisorCmdFile, 'utf8').trim();
      fs.unlinkSync(supervisorCmdFile);
      if (cmd) {
        executeSupervisorCommand(cmd);
      }
    } catch (_) {}
  }
}, 1000);

// ----------------------------------------------------
// Graceful Exit Handler
// ----------------------------------------------------
function handleShutdown() {
  logEvent('[Watchdog] Shutting down all BusySync services gracefully...');
  clearInterval(healthInterval);
  if (supervisorCommandTimer) clearInterval(supervisorCommandTimer);
  backendSupervisor.stop();
  if (frontendSupervisor) frontendSupervisor.stop();
  freePortsAndLocks();
  logEvent('[Watchdog] All services stopped.');
  process.exit(0);
}

process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);

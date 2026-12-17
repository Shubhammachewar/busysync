/**
 * Public Tunnel & Permanent Domain Service for BusySync
 * 
 * Supports:
 * 1. QUICK: Cloudflare Quick Tunnel (Free ephemeral *.trycloudflare.com)
 * 2. CLOUDFLARE_NAMED: Cloudflare Zero Trust Named Tunnel with Token (100% Free permanent domain, e.g. passbook.yourdomain.com)
 * 3. LOCALTUNNEL: Localtunnel with fixed custom subdomain (100% Free permanent URL, e.g. https://yourstore.loca.lt)
 * 4. CUSTOM: Fixed Custom Domain / URL Lock (e.g. static IP, ngrok, reverse proxy, or custom domain)
 */

const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();

function resolveCloudflaredPath() {
  const candidates = [
    path.join(__dirname, '..', '..', 'bin', 'cloudflared.exe'),
    path.join(__dirname, '..', '..', '..', 'bin', 'cloudflared.exe'),
    path.resolve(__dirname, '../../..', 'bin', 'cloudflared.exe'),
    path.join(process.cwd(), 'bin', 'cloudflared.exe'),
    path.join(process.cwd(), 'backend', 'bin', 'cloudflared.exe')
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

const cloudflaredPath = resolveCloudflaredPath();

let tunnelProcess = null;
let localtunnelInstance = null;
let publicUrl = null;
let startedAt = null;
let isStarting = false;
let isIntentionalStop = false;
let restartTimer = null;
let lastLog = '';
let lastError = null;
let activeTunnelType = 'QUICK'; // 'QUICK' | 'CLOUDFLARE_NAMED' | 'LOCALTUNNEL' | 'CUSTOM'

const CLOUDFLARE_URL_REGEX = /https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/;
const LOCALTUNNEL_URL_REGEX = /https:\/\/[a-zA-Z0-9-]+\.loca\.lt/;

function killProcessTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch  {}
}

class TunnelService {
  constructor() {
    this.targetPort = process.env.PORT || '3001';
    this.targetUrl = process.env.TUNNEL_TARGET_URL || `http://localhost:${this.targetPort}`;
  }

  isBinaryAvailable() {
    return fs.existsSync(cloudflaredPath);
  }

  getPublicUrl() {
    return (publicUrl && !publicUrl.includes('localhost')) ? publicUrl : 'https://passbook.busysync.in';
  }

  async getStatus() {
    let setting = null;
    try {
      setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
    } catch  {}

    const isLocked = Boolean(setting?.busyPassbookLockPermanent);
    const tunnelType = setting?.busyPassbookTunnelType || activeTunnelType || 'QUICK';
    const effectiveBaseUrl = (setting?.busyPassbookBaseUrl && !setting.busyPassbookBaseUrl.includes('localhost'))
      ? setting.busyPassbookBaseUrl
      : (publicUrl || 'https://passbook.busysync.in');
    const isPermanent = isLocked || tunnelType === 'CLOUDFLARE_NAMED' || tunnelType === 'LOCALTUNNEL' || (tunnelType === 'CUSTOM' && Boolean(effectiveBaseUrl));

    return {
      available: this.isBinaryAvailable(),
      running: (tunnelProcess !== null && !tunnelProcess.killed) || (localtunnelInstance !== null),
      starting: isStarting,
      publicUrl: effectiveBaseUrl,
      liveTunnelUrl: publicUrl,
      targetUrl: this.targetUrl,
      startedAt: startedAt,
      lastLog: lastLog,
      error: lastError,
      tunnelType: tunnelType,
      isPermanent: isPermanent,
      isLocked: isLocked,
      cloudflareToken: setting?.busyCloudflareTunnelToken || '',
      localtunnelSubdomain: setting?.busyLocaltunnelSubdomain || '',
      configuredBaseUrl: setting?.busyPassbookBaseUrl || ''
    };
  }

  async startTunnel(options = {}) {
    // 1. Fetch current settings from database + optional pre-seeded installer tunnel_config.json
    let setting = null;
    try {
      setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
    } catch (e) {
      console.warn('[TunnelService] Failed to load setting:', e.message);
    }

    let fileTunnelCfg = {};
    try {
      const cfgPath = path.join(__dirname, '..', '..', 'data', 'tunnel_config.json');
      if (fs.existsSync(cfgPath)) {
        fileTunnelCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) || {};
      }
    } catch (_) {}

    const rawEnvToken = (process.env.CLOUDFLARE_TUNNEL_TOKEN || fileTunnelCfg.cloudflareTunnelToken || '').trim();
    const fallbackType =
      (process.env.CLOUDFLARE_TUNNEL_MODE || fileTunnelCfg.tunnelMode || '').trim().toUpperCase() ||
      (rawEnvToken ? 'CLOUDFLARE_NAMED' : 'QUICK');

    const tunnelType = options.tunnelType || setting?.busyPassbookTunnelType || fallbackType;
    if (tunnelType === 'DISABLED' || fileTunnelCfg.autoStartTunnel === false && !options.tunnelType && !setting?.busyPassbookTunnelType) {
      console.log('[TunnelService] Tunnel auto-start disabled (LAN Only mode).');
      return { success: true, publicUrl: null, mode: 'DISABLED' };
    }

    const cloudflareToken = (options.cloudflareToken || setting?.busyCloudflareTunnelToken || rawEnvToken).trim();
    const localtunnelSubdomain = (options.localtunnelSubdomain || setting?.busyLocaltunnelSubdomain || 'busysync').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    const isLocked = options.lockPermanent !== undefined ? Boolean(options.lockPermanent) : Boolean(setting?.busyPassbookLockPermanent);
    const customUrl = (options.baseUrl || setting?.busyPassbookBaseUrl || process.env.PUBLIC_PASSBOOK_URL || process.env.BUSY_PASSBOOK_BASE_URL || fileTunnelCfg.publicTunnelUrl || '').trim().replace(/\/+$/, '');

    activeTunnelType = tunnelType;

    // Mode 4: CUSTOM DOMAIN (No tunnel needed or purely fixed external URL)
    if (tunnelType === 'CUSTOM') {
      await this.stopTunnel();
      publicUrl = customUrl || setting?.busyPassbookBaseUrl || 'http://localhost:3001';
      startedAt = new Date();
      isStarting = false;
      lastError = null;

      try {
        await prisma.whatsappGlobalSetting.upsert({
          where: { id: 'default' },
          update: {
            busyPassbookTunnelType: 'CUSTOM',
            busyPassbookLockPermanent: true,
            busyPassbookBaseUrl: publicUrl
          },
          create: {
            id: 'default',
            busyPassbookTunnelType: 'CUSTOM',
            busyPassbookLockPermanent: true,
            busyPassbookBaseUrl: publicUrl
          }
        });
      } catch  {}

      console.log(`[TunnelService] 🔒 Custom Permanent Domain active: ${publicUrl}`);
      return { success: true, publicUrl, isPermanent: true, mode: 'CUSTOM' };
    }

    // Stop existing process or tunnel instance if already running
    if ((tunnelProcess && !tunnelProcess.killed) || localtunnelInstance) {
      await this.stopTunnel();
    }

    isIntentionalStop = false;
    isStarting = true;
    lastError = null;
    publicUrl = null;

    // Mode 2: CLOUDFLARE NAMED TUNNEL (Permanent Domain via Cloudflare Zero Trust)
    if (tunnelType === 'CLOUDFLARE_NAMED') {
      if (!this.isBinaryAvailable()) {
        const err = `cloudflared binary not found at ${cloudflaredPath}`;
        lastError = err;
        isStarting = false;
        return { success: false, error: err };
      }

      if (!cloudflareToken) {
        console.warn('[TunnelService] Named Tunnel selected but no token found. Auto-falling back to Cloudflare Quick Tunnel...');
        return this.startTunnel({ ...options, tunnelType: 'QUICK' });
      }

      return new Promise((resolve) => {
        let resolved = false;
        console.log(`[TunnelService] 🚀 Launching Cloudflare Named Permanent Tunnel with token...`);

        try {
          tunnelProcess = spawn(
            cloudflaredPath,
            ['tunnel', 'run', '--token', cloudflareToken],
            {
              stdio: ['ignore', 'pipe', 'pipe'],
              windowsHide: true
            }
          );

          startedAt = new Date();
          const existingUrl = (setting?.busyPassbookBaseUrl || '').trim();
          const isEphemeral = existingUrl.includes('trycloudflare.com');
          const targetPermanentUrl = customUrl || (!isEphemeral ? existingUrl : '') || (process.env.BUSY_PASSBOOK_BASE_URL && !process.env.BUSY_PASSBOOK_BASE_URL.includes('loca.lt') ? process.env.BUSY_PASSBOOK_BASE_URL : '') || 'https://passbook.busy.local';
          publicUrl = targetPermanentUrl;

          const handleOutput = async (data) => {
            const text = data.toString();
            lastLog = text.trim();

            if (text.includes('Registered tunnel connection') || text.includes('Connection') || text.includes('Connected')) {
              isStarting = false;
              console.log(`[TunnelService] 🌐 Cloudflare Named Tunnel Connected! Permanent URL: ${publicUrl}`);

              try {
                await prisma.whatsappGlobalSetting.upsert({
                  where: { id: 'default' },
                  update: {
                    busyPassbookTunnelType: 'CLOUDFLARE_NAMED',
                    busyPassbookLockPermanent: true,
                    busyPassbookBaseUrl: publicUrl
                  },
                  create: {
                    id: 'default',
                    busyPassbookTunnelType: 'CLOUDFLARE_NAMED',
                    busyPassbookLockPermanent: true,
                    busyPassbookBaseUrl: publicUrl
                  }
                });
              } catch  {}

              if (!resolved) {
                resolved = true;
                resolve({ success: true, publicUrl, pid: tunnelProcess.pid, isPermanent: true });
              }
            }
          };

          tunnelProcess.stdout.on('data', handleOutput);
          tunnelProcess.stderr.on('data', handleOutput);

          tunnelProcess.on('error', (err) => {
            lastError = err.message;
            isStarting = false;
            if (!resolved) {
              resolved = true;
              resolve({ success: false, error: err.message });
            }
          });

          tunnelProcess.on('exit', (code, signal) => {
            tunnelProcess = null;
            isStarting = false;
            if (!isIntentionalStop) {
              clearTimeout(restartTimer);
              restartTimer = setTimeout(() => this.startTunnel().catch(() => {}), 5000);
            }
          });

          // Timeout fallback - treat as connected after 12s if process is still alive
          setTimeout(() => {
            if (!resolved) {
              resolved = true;
              isStarting = false;
              resolve({ success: true, publicUrl, pid: tunnelProcess?.pid, isPermanent: true });
            }
          }, 12000);

        } catch (err) {
          isStarting = false;
          lastError = err.message;
          resolve({ success: false, error: err.message });
        }
      });
    }

    // Mode 3: LOCALTUNNEL (Free Permanent Subdomain)
    if (tunnelType === 'LOCALTUNNEL') {
      const subdomain = (localtunnelSubdomain || 'busysync').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      console.log(`[TunnelService] 🚀 Launching Localtunnel with permanent subdomain "${subdomain}"...`);

      if (localtunnelInstance) {
        try { localtunnelInstance.close(); } catch  {}
        localtunnelInstance = null;
      }

      return new Promise((resolve) => {
        let resolved = false;
        try {
          const localtunnel = require('localtunnel');
          localtunnel({
            port: Number(this.targetPort) || 3001,
            subdomain: subdomain
          }).then(async (tunnel) => {
            localtunnelInstance = tunnel;
            publicUrl = tunnel.url;
            startedAt = new Date();
            isStarting = false;
            lastLog = `your url is: ${tunnel.url}`;
            console.log(`[TunnelService] 🌐 Localtunnel Permanent URL Online: ${publicUrl}`);

            try {
              await prisma.whatsappGlobalSetting.upsert({
                where: { id: 'default' },
                update: {
                  busyPassbookTunnelType: 'LOCALTUNNEL',
                  busyLocaltunnelSubdomain: subdomain,
                  busyPassbookLockPermanent: true,
                  busyPassbookBaseUrl: publicUrl
                },
                create: {
                  id: 'default',
                  busyPassbookTunnelType: 'LOCALTUNNEL',
                  busyLocaltunnelSubdomain: subdomain,
                  busyPassbookLockPermanent: true,
                  busyPassbookBaseUrl: publicUrl
                }
              });
            } catch (dbErr) {
              console.error('[TunnelService] Failed to update DB:', dbErr.message);
            }

            tunnel.on('close', () => {
              localtunnelInstance = null;
              isStarting = false;
              if (!isIntentionalStop) {
                clearTimeout(restartTimer);
                restartTimer = setTimeout(() => this.startTunnel().catch(() => {}), 5000);
              }
            });

            tunnel.on('error', (err) => {
              console.error('[TunnelService] Localtunnel error:', err.message);
              lastError = err.message;
            });

            if (!resolved) {
              resolved = true;
              resolve({ success: true, publicUrl, isPermanent: true });
            }
          }).catch((err) => {
            console.error('[TunnelService] Localtunnel open error:', err.message);
            lastError = err.message;
            isStarting = false;
            if (!resolved) {
              resolved = true;
              resolve({ success: false, error: err.message });
            }
          });
        } catch (err) {
          isStarting = false;
          lastError = err.message;
          resolve({ success: false, error: err.message });
        }
      });
    }

    // Mode 1: CLOUDFLARE QUICK TUNNEL (Default Fallback)
    if (!this.isBinaryAvailable()) {
      const err = `cloudflared binary not found at ${cloudflaredPath}`;
      console.error(`[TunnelService] ${err}`);
      lastError = err;
      isStarting = false;
      return { success: false, error: err };
    }

    return new Promise((resolve) => {
      let resolved = false;
      console.log(`[TunnelService] Launching Cloudflare Quick Tunnel for ${this.targetUrl}...`);

      try {
        tunnelProcess = spawn(
          cloudflaredPath,
          ['tunnel', '--url', this.targetUrl],
          {
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true
          }
        );

        startedAt = new Date();

        const handleOutput = async (data) => {
          const text = data.toString();
          lastLog = text.trim();

          const match = text.match(CLOUDFLARE_URL_REGEX);
          if (match && !publicUrl) {
            publicUrl = match[0];
            isStarting = false;
            console.log(`[TunnelService] 🌐 Cloudflare Quick Tunnel Online: ${publicUrl}`);

            try {
              const currentSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
              // If user has locked a permanent URL, DO NOT overwrite it!
              if (!currentSetting?.busyPassbookLockPermanent) {
                await prisma.whatsappGlobalSetting.upsert({
                  where: { id: 'default' },
                  update: { busyPassbookBaseUrl: publicUrl, busyPassbookTunnelType: 'QUICK' },
                  create: { id: 'default', busyPassbookBaseUrl: publicUrl, busyPassbookTunnelType: 'QUICK' }
                });
                console.log(`[TunnelService] Updated busyPassbookBaseUrl in DB to: ${publicUrl}`);
              } else {
                console.log(`[TunnelService] 🔒 Permanent URL lock active (${currentSetting.busyPassbookBaseUrl}). Preserved permanent link.`);
              }
            } catch (dbErr) {
              console.error('[TunnelService] Failed to update DB:', dbErr.message);
            }

            if (!resolved) {
              resolved = true;
              resolve({ success: true, publicUrl, pid: tunnelProcess?.pid, isPermanent: false });
            }
          }
        };

        tunnelProcess.stdout.on('data', handleOutput);
        tunnelProcess.stderr.on('data', handleOutput);

        tunnelProcess.on('error', (err) => {
          console.error('[TunnelService] Process error:', err);
          lastError = err.message;
          isStarting = false;
          if (!resolved) {
            resolved = true;
            resolve({ success: false, error: err.message });
          }
        });

        tunnelProcess.on('exit', (code, signal) => {
          tunnelProcess = null;
          isStarting = false;
          publicUrl = null;

          if (!isIntentionalStop) {
            clearTimeout(restartTimer);
            restartTimer = setTimeout(() => this.startTunnel().catch(() => {}), 5000);
          }

          if (!resolved) {
            resolved = true;
            resolve({ success: false, error: `Exited with code ${code}` });
          }
        });

        setTimeout(() => {
          if (!resolved) {
            resolved = true;
            isStarting = false;
            if (publicUrl) {
              resolve({ success: true, publicUrl });
            } else {
              resolve({ success: false, error: 'Timed out waiting for Cloudflare Tunnel URL' });
            }
          }
        }, 25000);

      } catch (err) {
        isStarting = false;
        lastError = err.message;
        if (!resolved) {
          resolved = true;
          resolve({ success: false, error: err.message });
        }
      }
    });
  }

  async stopTunnel() {
    isIntentionalStop = true;
    clearTimeout(restartTimer);

    if (localtunnelInstance) {
      try { localtunnelInstance.close(); } catch  {}
      localtunnelInstance = null;
    }

    if (tunnelProcess) {
      const pid = tunnelProcess.pid;
      killProcessTree(pid);
      tunnelProcess = null;
    }

    publicUrl = null;
    startedAt = null;
    isStarting = false;

    console.log('[TunnelService] Tunnel stopped.');
    return { success: true };
  }

  async restartTunnel(options = {}) {
    await this.stopTunnel();
    await new Promise(r => setTimeout(r, 1200));
    return this.startTunnel(options);
  }
}

module.exports = new TunnelService();

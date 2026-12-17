const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

class BrowserPool {
  constructor() {
    this.browser = null;
    this.isLaunching = false;
    this.launchPromise = null;
    this.renderCount = 0;
    this.activeTabs = 0;
    this.maxRendersBeforeRecycle = 75; // Recycle browser after 75 renders to prevent Chrome memory creep
    this.idleTimeoutMs = 60000; // 60 seconds idle spin-down to free RAM for the machine
    this.idleTimer = null;
  }

  /**
   * Find available Chrome or Edge binary on the system
   */
  getChromeExecutablePath() {
    const possiblePaths = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe') : null,
      process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Microsoft\\Edge\\Application\\msedge.exe') : null,
      process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'Google\\Chrome\\Application\\chrome.exe') : null,
      process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'Microsoft\\Edge\\Application\\msedge.exe') : null,
      process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'Google\\Chrome\\Application\\chrome.exe') : null,
      process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'Microsoft\\Edge\\Application\\msedge.exe') : null,
      'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'
    ].filter(Boolean);

    for (const p of possiblePaths) {
      if (fs.existsSync(p)) return p;
    }

    // Fast Windows Registry check for installed Chrome or Edge
    if (process.platform === 'win32') {
      try {
        const { execSync } = require('child_process');
        const regKeys = [
          'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\msedge.exe',
          'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\chrome.exe',
          'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\msedge.exe',
          'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\chrome.exe'
        ];
        for (const rk of regKeys) {
          try {
            const raw = execSync(`reg query "${rk}" /ve`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000 });
            const match = raw.match(/REG_SZ\s+(.*)/i);
            if (match && match[1]) {
              const cleanPath = match[1].trim();
              if (fs.existsSync(cleanPath)) return cleanPath;
            }
          } catch (_) {}
        }
      } catch (_) {}
    }

    try {
      const userHome = process.env.USERPROFILE || process.env.HOME || '';
      const puppeteerCacheDir = path.join(userHome, '.cache', 'puppeteer', 'chrome');
      if (fs.existsSync(puppeteerCacheDir)) {
        const findChrome = (dir) => {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              const res = findChrome(full);
              if (res) return res;
            } else if (entry.name.toLowerCase() === 'chrome.exe' || entry.name.toLowerCase() === 'msedge.exe') {
              return full;
            }
          }
          return null;
        };
        const found = findChrome(puppeteerCacheDir);
        if (found) return found;
      }
    } catch {}

    try {
      if (typeof puppeteer.executablePath === 'function') {
        const pPath = puppeteer.executablePath();
        if (pPath && fs.existsSync(pPath)) return pPath;
      }
    } catch {}

    return undefined;
  }

  /**
   * Get launch options with maximum performance and minimal memory overhead
   */
  getLaunchOptions() {
    const opts = {
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-default-apps',
        '--disable-sync',
        '--disable-translate',
        '--hide-scrollbars',
        '--metrics-recording-only',
        '--mute-audio',
        '--no-first-run',
        '--safebrowsing-disable-auto-update',
        '--no-zygote'
      ]
    };

    const chromePath = this.getChromeExecutablePath();
    if (chromePath) {
      opts.executablePath = chromePath;
    }
    return opts;
  }

  /**
   * Get or launch the singleton browser instance
   */
  async getBrowser() {
    // Clear any pending idle shutdown timer
    this.clearIdleTimer();

    if (this.browser && this.browser.connected) {
      return this.browser;
    }

    if (this.isLaunching && this.launchPromise) {
      return await this.launchPromise;
    }

    this.isLaunching = true;
    this.launchPromise = (async () => {
      try {
        console.log('[BrowserPool] 🚀 Initializing shared headless Chrome instance...');
        const startTime = Date.now();
        const browser = await puppeteer.launch(this.getLaunchOptions());

        browser.on('disconnected', () => {
          console.log('[BrowserPool] Shared browser disconnected.');
          this.browser = null;
          this.renderCount = 0;
          this.activeTabs = 0;
        });

        this.browser = browser;
        this.renderCount = 0;
        console.log(`[BrowserPool] Shared headless Chrome ready in ${Date.now() - startTime}ms.`);
        return browser;
      } catch (err) {
        console.error('[BrowserPool] Failed to launch shared Chrome instance:', err.message);
        this.browser = null;
        throw err;
      } finally {
        this.isLaunching = false;
        this.launchPromise = null;
      }
    })();

    return await this.launchPromise;
  }

  /**
   * Reset idle shutdown timer
   */
  resetIdleTimer() {
    this.clearIdleTimer();
    if (this.activeTabs <= 0 && this.browser && this.browser.connected) {
      this.idleTimer = setTimeout(() => {
        this.closeBrowser();
      }, this.idleTimeoutMs);

      if (this.idleTimer.unref) {
        this.idleTimer.unref();
      }
    }
  }

  clearIdleTimer() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  /**
   * Gracefully close the browser
   */
  async closeBrowser() {
    this.clearIdleTimer();
    if (this.browser) {
      const b = this.browser;
      this.browser = null;
      this.renderCount = 0;
      this.activeTabs = 0;
      try {
        console.log('[BrowserPool] 💤 Closing idle browser to release system RAM...');
        await b.close();
      } catch {}
    }
  }

  /**
   * Render HTML directly to PDF Buffer with automated page lifecycle & recycling
   * @param {string} html 
   * @param {Object} pdfOptions 
   * @param {Object} waitOptions 
   * @returns {Promise<Buffer>} pdfBuffer
   */
  async renderHtmlToPdf(html, pdfOptions = {}, waitOptions = { waitUntil: 'networkidle0', timeout: 30000 }) {
    const browser = await this.getBrowser();
    this.activeTabs += 1;
    let page = null;

    try {
      page = await browser.newPage();
      
      // Speed optimization: Block unnecessary resource types (fonts/images still allowed for rendering)
      await page.setRequestInterception(false).catch(() => {});

      // Load HTML content
      await page.setContent(html, waitOptions);

      // Render PDF Buffer
      const rawPdf = await page.pdf(pdfOptions);
      const pdfBuffer = Buffer.from(rawPdf);

      this.renderCount += 1;
      return pdfBuffer;
    } finally {
      this.activeTabs = Math.max(0, this.activeTabs - 1);

      // Cleanly close the individual tab
      if (page) {
        await page.close().catch(() => {});
      }

      // Check if browser reached recycle threshold
      if (this.renderCount >= this.maxRendersBeforeRecycle && this.activeTabs === 0) {
        console.log(`[BrowserPool] ♻️ Reached ${this.renderCount} renders. Cleanly recycling browser...`);
        this.closeBrowser().catch(() => {});
      } else {
        // Start idle countdown
        this.resetIdleTimer();
      }
    }
  }
}

module.exports = new BrowserPool();

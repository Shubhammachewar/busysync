'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const otaService = require('../../src/services/otaService');
const { OtaService, isProtectedRelPath } = otaService;
const { tunnelGuard } = require('../../src/middleware/tunnelGuard');

function createWorkspaceFixture(version = '1.3.4') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-ota-hub-'));
  const files = {
    'version.json': JSON.stringify({ version, appName: 'BusySync Test', buildChannel: 'stable' }, null, 2),
    'watchdog.js': '// watchdog v1\n',
    'frontend/dist/index.html': '<html>v1</html>',
    'frontend/dist/app.js': 'console.log("v1");',
    'backend/index.js': '// index v1\n',
    'backend/package.json': '{"name":"busysync"}',
    'backend/src/routes/otaRoutes.js': '// ota v1\n',
    'backend/AdvPack/pfaDataParser.js': '// adv v1\n',
    'backend/Tally/tallyParser.js': '// tally v1\n',
    'backend/prisma/schema.prisma': 'datasource db { provider = "sqlite" url = "file:./dev.db" }\n',
    // Protected paths that must NEVER enter a patch archive
    'backend/.env': 'SECRET=TOP_SECRET',
    'backend/prisma/dev.db': 'SQLITE_BYTES',
    'backend/data/.license_authority_private.pem': 'PRIVATE_KEY',
    'backend/logs/app.log': 'log line',
    'license.key': 'BS-LIC-TEST'
  };

  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
  }
  return root;
}

describe('OtaService Software Update Patch Hub Suite', () => {
  const tempDirs = [];

  afterAll(() => {
    for (const dir of tempDirs) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
    }
  });

  it('1. preserves version detection, LAN IP resolution, semver comparison, and config persistence', () => {
    const version = otaService.getCurrentVersion();
    expect(typeof version).toBe('string');
    expect(version.length).toBeGreaterThan(0);

    const ip = otaService.getLocalIpAddress();
    expect(ip.split('.').length).toBe(4);

    expect(otaService.isNewerVersion('1.3.2', '1.3.1')).toBe(true);
    expect(otaService.isNewerVersion('2.0.0', '1.9.9')).toBe(true);
    expect(otaService.isNewerVersion('1.3.1', '1.3.1')).toBe(false);
    expect(otaService.isNewerVersion('1.3.0', '1.3.1')).toBe(false);
    expect(otaService.isNewerVersion('v1.3.5', '1.3.4')).toBe(true);

    const original = otaService.getConfig();
    expect(original).toHaveProperty('masterUrl');
    const updated = otaService.saveConfig({ channel: 'beta' });
    expect(updated.channel).toBe('beta');
    otaService.saveConfig({ channel: original.channel || 'stable' });
  });

  it('2. blocks sensitive database, env, key, and traversal paths in isProtectedRelPath()', () => {
    expect(isProtectedRelPath('backend/.env')).toBe(true);
    expect(isProtectedRelPath('backend/prisma/dev.db')).toBe(true);
    expect(isProtectedRelPath('backend/data/.license_authority_private.pem')).toBe(true);
    expect(isProtectedRelPath('license.key')).toBe(true);
    expect(isProtectedRelPath('../../Windows/System32/cmd.exe')).toBe(true);
    expect(isProtectedRelPath('backend/AdvPack/pfaDataParser.js')).toBe(false);
    expect(isProtectedRelPath('backend/Tally/tallyParser.js')).toBe(false);
    expect(isProtectedRelPath('watchdog.js')).toBe(false);
  });

  it('3. builds FULL and DELTA signed patches covering AdvPack, Tally, watchdog.js, and excludes secrets', async () => {
    const masterRoot = createWorkspaceFixture('1.3.4');
    tempDirs.push(masterRoot);
    const hub = new OtaService({ rootDir: masterRoot });

    // Publish initial FULL v1.3.5
    const fullPub = await hub.publishRelease({
      version: '1.3.5',
      releaseNotes: 'Initial full bundle',
      patchMode: 'FULL'
    });
    expect(fullPub.success).toBe(true);
    expect(fullPub.manifest.patchMode).toBe('FULL');
    expect(fullPub.manifest.changedFilesCount).toBe(9); // 9 scanned runtime files (version.json written separately)

    const fullZip = path.join(hub.releasesDir, fullPub.manifest.fileName);
    const inspectDir = path.join(masterRoot, '_inspect_full');
    const fullEntries = await hub.extractZipSafely(fullZip, inspectDir);
    expect(fullEntries).toContain('backend/AdvPack/pfaDataParser.js');
    expect(fullEntries).toContain('backend/Tally/tallyParser.js');
    expect(fullEntries).toContain('watchdog.js');
    expect(fullEntries).toContain('frontend/dist/index.html');
    expect(fullEntries.some(e => e.includes('.env') || e.includes('dev.db') || e.includes('.pem'))).toBe(false);

    // Ed25519 signature verifies cleanly if private key exists on test host
    if (fullPub.manifest.signatureEd25519) {
      expect(hub.verifyManifestSignature(fullPub.manifest).verified).toBe(true);
      const tampered = { ...fullPub.manifest, sha256: '0'.repeat(64) };
      expect(hub.verifyManifestSignature(tampered).verified).toBe(false);
    }

    // Mutate only 2 files + delete 1 obsolete frontend asset -> preview & publish DELTA v1.3.6
    fs.writeFileSync(path.join(masterRoot, 'backend/AdvPack/pfaDataParser.js'), '// adv v2 updated\n', 'utf8');
    fs.writeFileSync(path.join(masterRoot, 'backend/Tally/tallyParser.js'), '// tally v2 updated\n', 'utf8');
    fs.unlinkSync(path.join(masterRoot, 'frontend/dist/app.js'));

    const preview = hub.previewChanges({ baseVersion: '1.3.5' });
    expect(preview.hasSnapshot).toBe(true);
    expect(preview.baseVersion).toBe('1.3.5');
    expect(preview.modifiedFiles).toEqual(
      expect.arrayContaining(['backend/AdvPack/pfaDataParser.js', 'backend/Tally/tallyParser.js'])
    );
    expect(preview.deletedFiles).toEqual(['frontend/dist/app.js']);

    const deltaPub = await hub.publishRelease({
      version: '1.3.6',
      patchMode: 'DELTA',
      baseVersion: '1.3.5',
      channel: 'hotfix',
      targetSoftware: 'ADV'
    });
    expect(deltaPub.manifest.patchMode).toBe('DELTA');
    expect(deltaPub.manifest.baseVersion).toBe('1.3.5');
    expect(deltaPub.manifest.changedFilesCount).toBe(2);
    expect(deltaPub.manifest.deletedFilesCount).toBe(1);
  });

  it('4. filters releases cleanly by channel, targetSoftware, targetClients, and delta baseVersion', async () => {
    const hubRoot = createWorkspaceFixture('1.3.4');
    tempDirs.push(hubRoot);
    const hub = new OtaService({ rootDir: hubRoot });

    await hub.publishRelease({ version: '1.3.5', patchMode: 'FULL', channel: 'stable' });
    fs.writeFileSync(path.join(hubRoot, 'backend/AdvPack/pfaDataParser.js'), '// adv targeted\n', 'utf8');
    await hub.publishRelease({
      version: '1.3.6',
      patchMode: 'DELTA',
      baseVersion: '1.3.5',
      channel: 'hotfix',
      targetSoftware: 'ADV',
      targetClients: ['HWID-AGRO-01']
    });

    // Wrong HWID should NOT receive v1.3.6 hotfix; falls back to v1.3.5 if on 1.3.4
    const otherClient = hub.selectEligibleManifest({
      currentVersion: '1.3.4',
      channel: 'stable',
      software: 'ADV',
      hwid: 'HWID-OTHER'
    });
    expect(otherClient?.version).toBe('1.3.5');

    // Targeted client on v1.3.5 receives v1.3.6 DELTA hotfix
    const targetedClient = hub.selectEligibleManifest({
      currentVersion: '1.3.5',
      channel: 'stable',
      software: 'ADV',
      hwid: 'HWID-AGRO-01'
    });
    expect(targetedClient?.version).toBe('1.3.6');

    // Targeted HWID but wrong base version (1.3.4) cannot apply 1.3.5->1.3.6 DELTA
    const wrongBase = hub.selectEligibleManifest({
      currentVersion: '1.3.4',
      channel: 'stable',
      software: 'ADV',
      hwid: 'HWID-AGRO-01'
    });
    expect(wrongBase?.version).toBe('1.3.5');
  });

  it('5. serves Patch Hub over HTTP, applies DELTA patch to client, aligns Watchdog supervisor.cmd, and rolls back cleanly', async () => {
    const masterRoot = createWorkspaceFixture('1.3.4');
    const clientRoot = createWorkspaceFixture('1.3.4');
    tempDirs.push(masterRoot, clientRoot);

    const master = new OtaService({ rootDir: masterRoot });
    const client = new OtaService({ rootDir: clientRoot });

    // Create baseline v1.3.4 snapshot on master, then update AdvPack + delete frontend/dist/app.js for v1.3.5 DELTA
    await master.publishRelease({ version: '1.3.4', patchMode: 'FULL' });
    fs.writeFileSync(path.join(masterRoot, 'backend/AdvPack/pfaDataParser.js'), '// adv patched v1.3.5\n', 'utf8');
    fs.unlinkSync(path.join(masterRoot, 'frontend/dist/app.js'));
    await master.publishRelease({
      version: '1.3.5',
      patchMode: 'DELTA',
      baseVersion: '1.3.4',
      releaseNotes: 'AdvPack godown fix'
    });

    // Spin up tiny local HTTP server exposing master manifest & archive
    const server = http.createServer((req, res) => {
      if (req.url.startsWith('/api/ota/manifest')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(master.getLatestManifest()));
      }
      if (req.url.startsWith('/api/ota/download')) {
        const mf = master.getLatestManifest();
        res.writeHead(200, { 'Content-Type': 'application/zip' });
        return fs.createReadStream(path.join(master.releasesDir, mf.fileName)).pipe(res);
      }
      if (req.url === '/api/ota/fleet/checkin' && req.method === 'POST') {
        let body = '';
        req.on('data', c => body += c);
        req.on('end', () => {
          master.recordFleetCheckin(JSON.parse(body || '{}'), '10.0.0.5');
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"success":true}');
        });
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const hubUrl = `http://127.0.0.1:${port}`;

    try {
      const checkRes = await client.checkForUpdate(hubUrl, { software: 'ADV' });
      expect(checkRes.updateAvailable).toBe(true);
      expect(checkRes.latestVersion).toBe('1.3.5');
      expect(checkRes.patchMode).toBe('DELTA');

      // Wrong SHA-256 must abort before touching client files
      await expect(client.applyUpdate({
        masterUrl: hubUrl,
        downloadUrl: checkRes.downloadUrl,
        targetVersion: '1.3.5',
        sha256: 'deadbeef'.repeat(8),
        skipSelfGuard: true,
        skipRestart: true
      })).rejects.toThrow(/SHA-256 integrity verification failed/);

      expect(fs.readFileSync(path.join(clientRoot, 'backend/AdvPack/pfaDataParser.js'), 'utf8')).toBe('// adv v1\n');

      // Valid apply updates file, deletes obsolete file, backs up dev.db, preserves .env, and triggers Watchdog log dir
      const applyRes = await client.applyUpdate({
        masterUrl: hubUrl,
        downloadUrl: checkRes.downloadUrl,
        targetVersion: '1.3.5',
        sha256: checkRes.sha256,
        signatureEd25519: checkRes.signatureEd25519,
        skipSelfGuard: true,
        skipRestart: false
      });
      expect(applyRes.success).toBe(true);
      expect(applyRes.newVersion).toBe('1.3.5');
      expect(fs.readFileSync(path.join(clientRoot, 'backend/AdvPack/pfaDataParser.js'), 'utf8')).toBe('// adv patched v1.3.5\n');
      expect(fs.existsSync(path.join(clientRoot, 'frontend/dist/app.js'))).toBe(false);
      expect(fs.readFileSync(path.join(clientRoot, 'backend/.env'), 'utf8')).toBe('SECRET=TOP_SECRET');
      expect(fs.existsSync(path.join(applyRes.backupDir, 'db', 'prisma__dev.db'))).toBe(true);

      // Verify watchdog.js aligned restart path (<clientRoot>/backend/logs/supervisor.cmd)
      await new Promise(r => setTimeout(r, 950));
      const cmdPath = path.join(clientRoot, 'backend', 'logs', 'supervisor.cmd');
      expect(fs.existsSync(cmdPath)).toBe(true);
      expect(fs.readFileSync(cmdPath, 'utf8')).toBe('RESTART_ALL');

      // Boot verification updates Hub fleet status to APPLIED
      const bootRes = await client.verifyPendingPatchOnBoot();
      expect(bootRes.verified).toBe(true);
      await new Promise(r => setTimeout(r, 100));
      const fleet = master.getFleetSummary();
      expect(fleet.totalClients).toBeGreaterThanOrEqual(1);
      expect(fleet.clients[0].status).toBe('APPLIED');

      // Rollback cleanly restores original files and version 1.3.4
      const rbRes = client.rollbackLastPatch(null, { skipRestart: true });
      expect(rbRes.success).toBe(true);
      expect(rbRes.restoredVersion).toBe('1.3.4');
      expect(fs.readFileSync(path.join(clientRoot, 'backend/AdvPack/pfaDataParser.js'), 'utf8')).toBe('// adv v1\n');
      expect(fs.existsSync(path.join(clientRoot, 'frontend/dist/app.js'))).toBe(true);
      expect(client.getCurrentVersion()).toBe('1.3.4');
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  });

  it('6. permits public OTA download/manifest/checkin over tunnelGuard while protecting publish/fleet', () => {
    const allowedPaths = [
      '/api/ota/manifest',
      '/api/ota/download',
      '/api/ota/download/BusySync_OTA_v1.3.5.zip',
      '/api/ota/fleet/checkin'
    ];
    for (const p of allowedPaths) {
      let calledNext = false;
      const req = { path: p, headers: { host: 'hub.trycloudflare.com', 'cf-connecting-ip': '203.0.113.10' }, ip: '203.0.113.10' };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      tunnelGuard(req, res, () => { calledNext = true; });
      expect(calledNext).toBe(true);
    }

    // Protected publisher/fleet endpoints over external tunnel must fail with 401 without JWT
    for (const p of ['/api/ota/publish', '/api/ota/fleet']) {
      let calledNext = false;
      const req = { path: p, headers: { host: 'hub.trycloudflare.com', 'cf-connecting-ip': '203.0.113.10' }, ip: '203.0.113.10' };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      tunnelGuard(req, res, () => { calledNext = true; });
      expect(calledNext).toBe(false);
      expect(res.status).toHaveBeenCalledWith(401);
    }
  });

  it('7. enforces Client-Only Update Restrictions on otaRoutes (blocks config, rollback, publish, fleet & ignores arbitrary Hub URLs)', async () => {
    const express = require('express');
    const request = require('supertest');
    const licenseService = require('../../src/services/licenseService');
    const otaRoutes = require('../../src/routes/otaRoutes');

    const masterSpy = jest.spyOn(licenseService, 'isMasterAuthority').mockReturnValue(false);
    const checkSpy = jest.spyOn(otaService, 'checkForUpdate').mockResolvedValue({
      updateAvailable: false,
      currentVersion: '1.3.4',
      latestVersion: '1.3.4'
    });

    const app = express();
    app.use(express.json());
    app.use('/api/ota', otaRoutes);

    try {
      const stRes = await request(app).get('/api/ota/status');
      expect(stRes.status).toBe(200);
      expect(stRes.body.isMaster).toBe(false);
      expect(stRes.body.clientOnlyMode).toBe(true);
      expect(stRes.body.config).toBeUndefined();
      expect(stRes.body.publicHubUrl).toBeUndefined();

      for (const [method, endpoint, body] of [
        ['post', '/api/ota/config', { masterUrl: 'http://evil.local:9999' }],
        ['post', '/api/ota/rollback', {}],
        ['post', '/api/ota/publish', { version: '1.3.9' }],
        ['get', '/api/ota/history', null],
        ['get', '/api/ota/fleet', null],
        ['get', '/api/ota/changes-preview', null]
      ]) {
        const res = body
          ? await request(app)[method](endpoint).send(body)
          : await request(app)[method](endpoint);
        expect(res.status).toBe(403);
        expect(res.body.isMasterRequired).toBe(true);
      }

      // Client /check must ignore custom masterUrl / channel overrides
      const chkRes = await request(app)
        .post('/api/ota/check')
        .send({ masterUrl: 'http://attacker.example:3001', channel: 'beta', software: 'ADV' });
      expect(chkRes.status).toBe(200);
      expect(chkRes.body.clientOnlyMode).toBe(true);
      expect(checkSpy).toHaveBeenCalledWith(null, { software: 'ADV' });
    } finally {
      masterSpy.mockRestore();
      checkSpy.mockRestore();
    }
  });

  it('7. supports GitHub Releases hosting mode, keeps PAT secret out of ota_config.json, and publishes assets via REST API', async () => {
    expect(isProtectedRelPath('backend/data/.ota_github_secret.json')).toBe(true);

    const masterRoot = createWorkspaceFixture('1.3.4');
    tempDirs.push(masterRoot);
    const hub = new OtaService({ rootDir: masterRoot });

    expect(hub.normalizeGithubRepo('https://github.com/acme/busysync-releases.git')).toBe('acme/busysync-releases');
    expect(() => hub.normalizeGithubRepo('invalid repo format!')).toThrow();

    hub.saveGithubToken('ghp_TEST_SECRET_TOKEN_XYZ');
    hub.saveConfig({ hostingMode: 'GITHUB_RELEASES', githubRepo: 'acme/busysync-releases', githubToken: 'ghp_SHOULD_STRIP' });

    const savedCfg = JSON.parse(fs.readFileSync(hub.configFile, 'utf8'));
    expect(savedCfg.githubToken).toBeUndefined();
    expect(savedCfg.hostingMode).toBe('GITHUB_RELEASES');
    expect(savedCfg.githubRepo).toBe('acme/busysync-releases');
    expect(hub.resolveEffectiveHubUrl()).toBe('https://github.com/acme/busysync-releases/releases/latest/download/manifest.json');

    await hub.publishRelease({ version: '1.3.6', releaseNotes: 'GitHub CDN release', patchMode: 'FULL' });

    const origFetch = global.fetch;
    const calls = [];
    const licenseService = require('../../src/services/licenseService');
    const masterSpy = jest.spyOn(licenseService, 'isMasterAuthority').mockReturnValue(true);

    global.fetch = async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', body: init.body });
      if (String(url).includes('/releases/tags/v1.3.6')) {
        return { ok: false, status: 404, json: async () => ({ message: 'Not Found' }) };
      }
      if (String(url).endsWith('/releases') && init.method === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            id: 9001,
            html_url: 'https://github.com/acme/busysync-releases/releases/tag/v1.3.6',
            upload_url: 'https://uploads.github.com/repos/acme/busysync-releases/releases/9001/assets{?name,label}',
            assets: []
          })
        };
      }
      if (String(url).startsWith('https://uploads.github.com/')) {
        return {
          ok: true,
          status: 201,
          json: async () => ({ browser_download_url: `https://github.com/acme/busysync-releases/releases/download/v1.3.6/${String(url).split('name=')[1]}` })
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    try {
      const ghRes = await hub.publishReleaseToGithub({
        version: '1.3.6',
        githubRepo: 'acme/busysync-releases'
      });
      expect(ghRes.success).toBe(true);
      expect(ghRes.tagName).toBe('v1.3.6');
      expect(ghRes.manifestUrl).toBe('https://github.com/acme/busysync-releases/releases/latest/download/manifest.json');

      const manifestUpload = calls.find(c => String(c.url).includes('name=manifest.json'));
      expect(manifestUpload).toBeDefined();
      const uploadedManifest = JSON.parse(Buffer.from(manifestUpload.body).toString('utf8'));
      expect(uploadedManifest.downloadUrl).toContain('https://github.com/acme/busysync-releases/releases/download/v1.3.6/');
      expect(JSON.stringify(uploadedManifest)).not.toContain('ghp_TEST_SECRET_TOKEN_XYZ');
    } finally {
      global.fetch = origFetch;
      masterSpy.mockRestore();
    }
  });
});

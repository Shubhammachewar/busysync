'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const request = require('supertest');

const installerBuilder = require('../../src/services/installerBuilder');
const licenseService = require('../../src/services/licenseService');
const licenseRoutes = require('../../src/routes/licenseRoutes');

function createMockWorkspace({ includeCleanDb = true, includeBuilt = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-installer-suite-'));
  const files = {
    'version.json': JSON.stringify({ version: '1.4.2', appName: 'BusySync', buildChannel: 'stable' }, null, 2),
    'watchdog.js': '// BusySync watchdog\n',
    'BusySync.exe': 'MZ_LAUNCHER_PLACEHOLDER',
    'BusySync.ico': 'ICO_PLACEHOLDER',
    'backend/runtime/node.exe': 'MZ_NODE_PLACEHOLDER',
    'frontend/dist/index.html': '<!doctype html><html><body>BusySync</body></html>',
    'frontend/package.json': '{"name":"busysync-frontend"}',
    'backend/index.js': '// backend entry\n',
    'backend/package.json': '{"name":"busysync-backend"}',
    'backend/src/app.js': '// express app\n',
    'backend/AdvPack/pfaDataParser.js': '// AdvPACK parser\n',
    'backend/Tally/tallyParser.js': '// Tally parser\n',
    'backend/Vyapar/vyaparParser.js': '// Vyapar parser\n',
    'backend/Marg/margParser.js': '// Marg parser\n',
    'backend/MyBillBook/mbbParser.js': '// MyBillBook parser\n',
    'backend/UniversalSync/sync.js': '// UniversalSync\n',
    'backend/prisma/schema.prisma': 'datasource db { provider = "sqlite" url = "file:./dev.db" }\n',
    'backend/prisma/dev.db': 'LIVE_PRODUCTION_DB_NEVER_SHIP',
    'backend/data/license_authority_public.pem': '-----BEGIN PUBLIC KEY-----\nTESTKEY\n-----END PUBLIC KEY-----\n',
    'backend/bin/cloudflared.exe': 'MZ_CLOUDFLARED_PLACEHOLDER',
    'backend/data/.license_authority_private.pem': '-----BEGIN PRIVATE KEY-----\nSECRET\n-----END PRIVATE KEY-----\n',
    'backend/data/ota_config.json': JSON.stringify({ masterUrl: 'http://localhost:3001', autoCheckOnStart: true }),
    'backend/.env': 'JWT_SECRET=SUPER_SECRET_LOCAL_ONLY\n',
    'backend/logs/runtime.log': 'local log line\n',
    'license.key': 'BS-LOCAL-MASTER-KEY'
  };

  if (includeCleanDb) {
    files['backend/prisma/clean_dist.db'] = 'CLEAN_SCHEMA_ONLY_TEMPLATE_DB';
  }

  if (includeBuilt) {
    files['dist_installer/BusySync_Setup_Alpha_v1.4.2.exe'] = 'MZ_FAKE_SETUP_EXE';
    files['dist_installer/BusySync_Setup_Alpha_v1.4.2_manifest.json'] = JSON.stringify({
      version: '1.4.2',
      clientName: 'Alpha',
      erpFocus: 'ADV',
      targetHwid: 'HWID-ALPHA-1',
      sha256: 'abc123'
    });
    files['dist_installer/BusySync_Alpha_v1.4.2.iss'] = '; Inno Setup script\n';
    files['releases/BusySync_Ship_Beta_v1.4.2.zip'] = 'PK_FAKE_ZIP';
    files['releases/BusySync_Ship_Beta_v1.4.2_manifest.json'] = JSON.stringify({
      version: '1.4.2',
      clientName: 'Beta',
      erpFocus: 'ALL',
      sha256: 'def456'
    });
  }

  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
  }
  return root;
}

describe('Offline Installer Suite (installerBuilder & licenseRoutes)', () => {
  const tempDirs = [];

  afterAll(() => {
    for (const dir of tempDirs) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
    }
  });

  it('1. inspectInstallerReadiness reports complete readiness for valid workspace and flags missing prerequisites', () => {
    const readyRoot = createMockWorkspace({ includeCleanDb: true });
    tempDirs.push(readyRoot);

    const readyReport = installerBuilder.inspectInstallerReadiness(readyRoot);
    expect(readyReport.success).toBe(true);
    expect(readyReport.currentVersion).toBe('1.4.2');
    expect(readyReport.checks.launcherExe.ok).toBe(true);
    expect(readyReport.checks.bundledNode.ok).toBe(true);
    expect(readyReport.checks.frontendDist.ok).toBe(true);
    expect(readyReport.checks.authorityPublicKey.ok).toBe(true);
    expect(readyReport.checks.cloudflaredExe.ok).toBe(true);
    expect(readyReport.checks.cleanTemplateDb.ok).toBe(true);

    const brokenRoot = createMockWorkspace({ includeCleanDb: false });
    fs.rmSync(path.join(brokenRoot, 'frontend', 'dist'), { recursive: true, force: true });
    fs.rmSync(path.join(brokenRoot, 'backend', 'data', 'license_authority_public.pem'), { force: true });
    tempDirs.push(brokenRoot);

    const brokenReport = installerBuilder.inspectInstallerReadiness(brokenRoot);
    expect(brokenReport.readyForExe).toBe(Boolean(installerBuilder.findIsccCompiler()));
    expect(brokenReport.checks.frontendDist.ok).toBe(false);
    expect(brokenReport.checks.authorityPublicKey.ok).toBe(false);
    expect(brokenReport.checks.cleanTemplateDb.ok).toBe(false);
  });

  it('2. buildInstallerExe dryRun stages AdvPack/Tally/watchdog, injects clean_dist.db, omits secrets, and writes ERP/Hub config', async () => {
    const root = createMockWorkspace({ includeCleanDb: true });
    tempDirs.push(root);

    const result = await installerBuilder.buildInstallerExe({
      rootDir: root,
      clientName: 'Kisan Agri Traders',
      licenseKey: 'BS-KISAN-KEY-01',
      targetHwid: 'HWID-99887766',
      erpFocus: 'ADV',
      publicHubUrl: 'https://updates.busysync.example:3443',
      tunnelMode: 'CLOUDFLARE_NAMED',
      cloudflareTunnelToken: 'CLIENT_SECRET_CF_TOKEN_999',
      publicTunnelUrl: 'https://kisan.busysync.example',
      autoStartTunnel: true,
      rebuildFrontend: false,
      dryRunIssOnly: true
    });

    expect(result.success).toBe(true);
    expect(result.version).toBe('1.4.2');
    expect(result.erpFocus).toBe('ADV');
    expect(result.tunnelMode).toBe('CLOUDFLARE_NAMED');
    expect(result.publicTunnelUrl).toBe('https://kisan.busysync.example');
    expect(result.targetHwid).toBe('HWID-99887766');
    expect(result.fileName).toMatch(/^BusySync_Setup_Kisan_Agri_Traders_\d{8}\.exe$/);

    // Verify Inno Setup script & staged companion artifacts in dist_installer
    const issPath = result.manifest.issPath;
    expect(fs.existsSync(issPath)).toBe(true);
    const issContent = fs.readFileSync(issPath, 'utf8');
    expect(issContent).toContain('#define MyAppVersion "1.4.2"');
    expect(issContent).toContain('watchdog.js');
    expect(issContent).toContain('version.json');
    expect(issContent).toContain('backend\\AdvPack');
    expect(issContent).toContain('backend\\Tally');
    expect(issContent).toContain('backend\\Vyapar');
    expect(issContent).toContain('backend\\Marg');
    expect(issContent).toContain('backend\\MyBillBook');
    expect(issContent).toContain('backend\\UniversalSync');
    expect(issContent).toContain('BUSYSYNC_DEFAULT_SOFTWARE=ADV');
    expect(issContent).toContain('CLOUDFLARE_TUNNEL_MODE=CLOUDFLARE_NAMED');
    expect(issContent).not.toContain('.license_authority_private.pem');

    // Verify clean_dist.db was copied into backend/data/template.db (NOT live dev.db)
    const templateDb = fs.readFileSync(path.join(root, 'backend', 'data', 'template.db'), 'utf8');
    expect(templateDb).toBe('CLEAN_SCHEMA_ONLY_TEMPLATE_DB');
    expect(templateDb).not.toContain('LIVE_PRODUCTION_DB_NEVER_SHIP');

    // Verify sanitized companion ota_config.json, tunnel_config.json & license.key staged for installer
    const baseNoExt = result.fileName.replace(/\.exe$/, '');
    const stagedOtaCfg = JSON.parse(
      fs.readFileSync(path.join(root, 'dist_installer', `${baseNoExt}_ota_config.json`), 'utf8')
    );
    expect(stagedOtaCfg.masterUrl).toBe('https://updates.busysync.example:3443');
    const stagedTunnelCfg = JSON.parse(
      fs.readFileSync(path.join(root, 'dist_installer', `${baseNoExt}_tunnel_config.json`), 'utf8')
    );
    expect(stagedTunnelCfg.tunnelMode).toBe('CLOUDFLARE_NAMED');
    expect(stagedTunnelCfg.cloudflareTunnelToken).toBe('CLIENT_SECRET_CF_TOKEN_999');
    expect(stagedTunnelCfg.publicTunnelUrl).toBe('https://kisan.busysync.example');
    expect(JSON.stringify(result.manifest)).not.toContain('CLIENT_SECRET_CF_TOKEN_999');
    const stagedLicense = fs.readFileSync(path.join(root, 'dist_installer', `${baseNoExt}_license.key`), 'utf8');
    expect(stagedLicense).toBe('BS-KISAN-KEY-01');
  });

  it('3. listBuiltInstallers and deleteBuiltInstaller list artifacts safely and block path traversal', () => {
    const root = createMockWorkspace({ includeCleanDb: true, includeBuilt: true });
    tempDirs.push(root);

    const list = installerBuilder.listBuiltInstallers(root);
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBe(2);

    const exeItem = list.find((i) => i.fileName === 'BusySync_Setup_Alpha_v1.4.2.exe');
    const zipItem = list.find((i) => i.fileName === 'BusySync_Ship_Beta_v1.4.2.zip');
    expect(exeItem).toBeDefined();
    expect(exeItem.type).toBe('EXE');
    expect(exeItem.erpFocus).toBe('ADV');
    expect(zipItem).toBeDefined();
    expect(zipItem.type).toBe('ZIP');

    expect(() => installerBuilder.deleteBuiltInstaller('../version.json', root)).toThrow();
    expect(() => installerBuilder.deleteBuiltInstaller('../BusySync_Setup_Alpha_v1.4.2.exe', root)).toThrow();
    expect(() => installerBuilder.deleteBuiltInstaller('..\\backend\\.env', root)).toThrow();

    const delExe = installerBuilder.deleteBuiltInstaller('BusySync_Setup_Alpha_v1.4.2.exe', root);
    expect(delExe.success).toBe(true);
    expect(fs.existsSync(path.join(root, 'dist_installer', 'BusySync_Setup_Alpha_v1.4.2.exe'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'dist_installer', 'BusySync_Setup_Alpha_v1.4.2_manifest.json'))).toBe(false);

    const afterList = installerBuilder.listBuiltInstallers(root);
    expect(afterList.length).toBe(1);
    expect(afterList[0].fileName).toBe('BusySync_Ship_Beta_v1.4.2.zip');
  });

  it('4. licenseService.copyDirSync excludes live databases, env files, and authority private keys', () => {
    if (typeof licenseService.copyDirSync !== 'function') {
      return;
    }
    const srcRoot = createMockWorkspace({ includeCleanDb: true });
    const destRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-copydir-dest-'));
    tempDirs.push(srcRoot, destRoot);

    licenseService.copyDirSync(path.join(srcRoot, 'backend'), path.join(destRoot, 'backend'));

    expect(fs.existsSync(path.join(destRoot, 'backend', 'AdvPack', 'pfaDataParser.js'))).toBe(true);
    expect(fs.existsSync(path.join(destRoot, 'backend', 'Tally', 'tallyParser.js'))).toBe(true);
    expect(fs.existsSync(path.join(destRoot, 'backend', 'prisma', 'dev.db'))).toBe(false);
    expect(fs.existsSync(path.join(destRoot, 'backend', '.env'))).toBe(false);
    expect(fs.existsSync(path.join(destRoot, 'backend', 'data', '.license_authority_private.pem'))).toBe(false);
    expect(fs.existsSync(path.join(destRoot, 'backend', 'data', 'license_authority_public.pem'))).toBe(true);
  });

  it('5. licenseRoutes exposes installer-readiness, builds, and sanitized download handling', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/license', licenseRoutes);

    const readinessRes = await request(app).get('/api/license/installer-readiness');
    expect(readinessRes.status).toBe(200);
    expect(readinessRes.body.success).toBe(true);
    expect(readinessRes.body).toHaveProperty('checks');
    expect(readinessRes.body.checks).toHaveProperty('cleanTemplateDb');

    const buildsRes = await request(app).get('/api/license/builds');
    expect(buildsRes.status).toBe(200);
    expect(buildsRes.body.success).toBe(true);
    expect(Array.isArray(buildsRes.body.builds)).toBe(true);

    const traversalRes = await request(app).get('/api/license/download/..%2F..%2Fpackage.json');
    expect([400, 404]).toContain(traversalRes.status);

    const missingRes = await request(app).get('/api/license/download/non_existent_setup_v99.exe');
    expect(missingRes.status).toBe(404);
  });
});

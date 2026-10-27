const otaService = require('../../src/services/otaService');

describe('OtaService Suite', () => {
  it('should detect current version from version.json or package.json', () => {
    const version = otaService.getCurrentVersion();
    expect(typeof version).toBe('string');
    expect(version.length).toBeGreaterThan(0);
  });

  it('should resolve local LAN IP address', () => {
    const ip = otaService.getLocalIpAddress();
    expect(typeof ip).toBe('string');
    expect(ip.split('.').length).toBe(4);
  });

  it('should correctly compare semver versions', () => {
    expect(otaService.isNewerVersion('1.3.2', '1.3.1')).toBe(true);
    expect(otaService.isNewerVersion('2.0.0', '1.9.9')).toBe(true);
    expect(otaService.isNewerVersion('1.4.0', '1.3.9')).toBe(true);
    expect(otaService.isNewerVersion('1.3.1', '1.3.1')).toBe(false);
    expect(otaService.isNewerVersion('1.3.0', '1.3.1')).toBe(false);
    expect(otaService.isNewerVersion('v1.3.5', '1.3.4')).toBe(true);
  });

  it('should read and update configuration', () => {
    const originalConfig = otaService.getConfig();
    expect(originalConfig).toHaveProperty('masterUrl');

    const updated = otaService.saveConfig({ channel: 'beta' });
    expect(updated.channel).toBe('beta');

    // restore
    otaService.saveConfig({ channel: 'stable' });
  });
});

const licenseService = require('../../src/services/licenseService');

describe('Hardware ID Licensing & Machine Lock Engine', () => {
  let machineHwid;

  beforeAll(() => {
    machineHwid = licenseService.getMachineHwid();
  });

  test('generates valid and consistent machine HWID format', () => {
    expect(machineHwid).toBeDefined();
    expect(machineHwid).toMatch(/^BS-MACH-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    // Subsequent calls should be cached and identical
    expect(licenseService.getMachineHwid()).toBe(machineHwid);
  });

  test('generates signed license key with valid cryptographic signature and payload', () => {
    const gen = licenseService.generateLicense({
      targetHwid: machineHwid,
      clientName: 'Test Client Kendra',
      expiryDate: '2028-12-31',
      disabledFeatures: ['loyalty', 'ai_cfo'],
      licenseType: 'COMMERCIAL'
    });

    expect(gen.success).toBe(true);
    expect(gen.licenseKey).toMatch(/^BS-LIC-(ED-)?.+/);
    expect(gen.algorithm).toBe('ED25519');
    expect(gen.txtContent).toContain('BUSYSYNC ERP - OFFICIAL LICENSE CERTIFICATE');
    expect(gen.txtContent).toContain('Ed25519 Asymmetric Digital Signature');
    expect(gen.txtContent).toContain(machineHwid);
    expect(gen.txtContent).toContain('Test Client Kendra');
    expect(gen.txtContent).toContain('[✖ DISABLED] Customer Loyalty');
    expect(gen.txtContent).toContain('[✖ DISABLED] AI CFO');
  });

  test('verifies valid license matching current machine HWID', () => {
    const gen = licenseService.generateLicense({
      targetHwid: machineHwid,
      clientName: 'Valid Client',
      expiryDate: '2029-01-01',
      disabledFeatures: []
    });

    const verify = licenseService.verifyLicenseKey(gen.licenseKey);
    expect(verify.valid).toBe(true);
    expect(verify.algorithm).toBe('ED25519_ASYMMETRIC');
    expect(verify.payload.client).toBe('Valid Client');
    expect(verify.payload.hwid).toBe(machineHwid);
    expect(typeof verify.daysRemaining).toBe('number');
    expect(verify.daysRemaining).toBeGreaterThan(0);
  });

  test('verifies legacy HMAC v2 license key for full backward compatibility', () => {
    const legacyGen = licenseService.generateLicense({
      targetHwid: machineHwid,
      clientName: 'Legacy Client',
      expiryDate: '2029-01-01',
      preferAsymmetric: false
    });

    expect(legacyGen.licenseKey).toMatch(/^BS-LIC-[a-zA-Z0-9_-]+\.[a-f0-9]{64}$/);
    const verify = licenseService.verifyLicenseKey(legacyGen.licenseKey);
    expect(verify.valid).toBe(true);
    expect(verify.algorithm).toBe('HMAC_SHA256_LEGACY');
    expect(verify.payload.client).toBe('Legacy Client');
  });

  test('rejects license key if target HWID does not match current machine', () => {
    const fakeHwid = 'BS-MACH-0000-1111-2222-3333';
    const gen = licenseService.generateLicense({
      targetHwid: fakeHwid,
      clientName: 'Mismatched PC Client',
      expiryDate: '2029-01-01'
    });

    const verify = licenseService.verifyLicenseKey(gen.licenseKey, machineHwid);
    expect(verify.valid).toBe(false);
    expect(verify.reason).toBe('HWID_MISMATCH');
    expect(verify.message).toContain('Hardware lock mismatch');
  });

  test('rejects expired license key', () => {
    const pastDate = '2020-01-01';
    const gen = licenseService.generateLicense({
      targetHwid: machineHwid,
      clientName: 'Expired Client',
      expiryDate: pastDate
    });

    const verify = licenseService.verifyLicenseKey(gen.licenseKey, machineHwid);
    expect(verify.valid).toBe(false);
    expect(verify.reason).toBe('EXPIRED');
    expect(verify.message).toContain('License expired');
  });

  test('rejects tampered license key', () => {
    const gen = licenseService.generateLicense({
      targetHwid: machineHwid,
      clientName: 'Genuine Client',
      expiryDate: '2028-01-01'
    });

    const tamperedKey = gen.licenseKey.replace('e', 'x');
    const verify = licenseService.verifyLicenseKey(tamperedKey);
    expect(verify.valid).toBe(false);
    expect(verify.reason).toMatch(/SIGNATURE_MISMATCH|CORRUPTED|INVALID_FORMAT/);
  });

  test('LAN Multi-User Seat Tracking allocates up to maxUsers and blocks excess counters', () => {
    // Clear seats
    licenseService.activeSeats.clear();

    // 1. Host request (always allowed)
    const hostReq = {
      headers: { 'user-agent': 'Chrome Host' },
      socket: { remoteAddress: '127.0.0.1' },
      ip: '127.0.0.1'
    };
    const hostCheck = licenseService.registerOrHeartbeatSeat(hostReq, 3);
    expect(hostCheck.allowed).toBe(true);
    expect(hostCheck.seat.isHost).toBe(true);

    // 2. Billing Counter 1 (192.168.1.10)
    const counter1Req = {
      headers: { 'user-agent': 'Counter 1 Laptop', 'x-terminal-name': 'Billing Counter 1' },
      socket: { remoteAddress: '192.168.1.10' },
      ip: '192.168.1.10'
    };
    const c1Check = licenseService.registerOrHeartbeatSeat(counter1Req, 3);
    expect(c1Check.allowed).toBe(true);
    expect(c1Check.seat.terminal).toBe('Billing Counter 1');

    // 3. Billing Counter 2 (192.168.1.20)
    const counter2Req = {
      headers: { 'user-agent': 'Counter 2 Tablet', 'x-terminal-name': 'Billing Counter 2' },
      socket: { remoteAddress: '192.168.1.20' },
      ip: '192.168.1.20'
    };
    const c2Check = licenseService.registerOrHeartbeatSeat(counter2Req, 3);
    expect(c2Check.allowed).toBe(true);

    // Now total seats = 3 (Host + Counter 1 + Counter 2), maxUsers = 3

    // 4. Billing Counter 3 (192.168.1.30) - should exceed seat limit!
    const counter3Req = {
      headers: { 'user-agent': 'Counter 3 Excess PC' },
      socket: { remoteAddress: '192.168.1.30' },
      ip: '192.168.1.30'
    };
    const c3Check = licenseService.registerOrHeartbeatSeat(counter3Req, 3);
    expect(c3Check.allowed).toBe(false);
    expect(c3Check.reason).toBe('SEAT_LIMIT_EXCEEDED');

    // Releasing Counter 2 allows Counter 3 to join
    const releaseRes = licenseService.releaseSeat('192.168.1.20');
    expect(releaseRes.success).toBe(true);

    const c3Retry = licenseService.registerOrHeartbeatSeat(counter3Req, 3);
    expect(c3Retry.allowed).toBe(true);
  });

  test('System clock rollback protection detects when system time is turned backward', () => {
    const futureTime = Date.now() + 2 * 24 * 60 * 60 * 1000; // 2 days in future
    licenseService.saveClockWatermark(futureTime, 100);

    const oldEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const integrity = licenseService.checkClockIntegrity();
      expect(integrity.valid).toBe(false);
      expect(integrity.reason).toBe('CLOCK_ROLLBACK_DETECTED');
      expect(integrity.rollbackMinutes).toBeGreaterThan(60);
      expect(licenseService.getBackupWatermarkPaths()).toEqual([licenseService.watermarkFile]);
      expect(licenseService.watermarkFile).not.toContain(licenseService.dataDir);
    } finally {
      process.env.NODE_ENV = oldEnv;
      licenseService.resetClockWatermark();
    }
  });
});

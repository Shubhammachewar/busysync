const {
  signToken,
  verifyToken,
  hashPasswordSecure,
  hashPasswordLegacy,
  verifyPassword
} = require('../../src/utils/tokenManager');

describe('tokenManager', () => {
  test('should generate and verify valid JWT token', () => {
    const payload = { userId: 'u1', username: 'admin', role: 'ADMIN' };
    const token = signToken(payload, 3600);
    expect(typeof token).toBe('string');

    const decoded = verifyToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded.userId).toBe('u1');
    expect(decoded.username).toBe('admin');
    expect(decoded.role).toBe('ADMIN');
  });

  test('should reject tampered JWT token', () => {
    const payload = { userId: 'u1', username: 'admin', role: 'ADMIN' };
    const token = signToken(payload, 3600);
    const parts = token.split('.');
    // Tamper with payload
    const tampered = `${parts[0]}.eyJhZG1pbiI6dHJ1ZX0.${parts[2]}`;
    expect(verifyToken(tampered)).toBeNull();
  });

  test('should reject expired token', () => {
    const payload = { userId: 'u1', username: 'admin' };
    const expiredToken = signToken(payload, -10); // Expired 10 seconds ago
    expect(verifyToken(expiredToken)).toBeNull();
  });

  test('should securely hash and verify scrypt passwords', () => {
    const pwd = 'StrongSecurePassword2026!';
    const hash = hashPasswordSecure(pwd);
    expect(hash.startsWith('scrypt:')).toBe(true);

    const verification = verifyPassword(pwd, hash);
    expect(verification.valid).toBe(true);
    expect(verification.needsRehash).toBe(false);

    const wrong = verifyPassword('WrongPassword', hash);
    expect(wrong.valid).toBe(false);
  });

  test('should verify legacy SHA-256 passwords and flag for rehash', () => {
    const pwd = 'admin123';
    const legacyHash = hashPasswordLegacy(pwd);

    const verification = verifyPassword(pwd, legacyHash);
    expect(verification.valid).toBe(true);
    expect(verification.needsRehash).toBe(true);
  });
});

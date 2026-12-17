'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const BusyWriterService = require('../../src/services/busyWriter');

describe('BDS Anti-Corruption & Instant Auto-Rollback Guard', () => {
  let tempDir;
  let dummyBds;
  let writer;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'busysync-anticorrupt-test-'));
    dummyBds = path.join(tempDir, 'db12026.bds');
    // Write mock pristine BDS content
    fs.writeFileSync(dummyBds, 'PRISTINE_BUSY_BDS_DATA_INTEGRITY_VERIFIED');

    writer = new BusyWriterService(tempDir);
    // Override resolveCompanyBdsPath to return our test file
    writer.resolveCompanyBdsPath = async () => dummyBds;
    // Mock verifyBdsIntegrity to succeed initially
    writer.verifyBdsIntegrity = jest.fn().mockResolvedValue(true);
  });

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (_) {}
  });

  test('🛡️ safeWrite executes successfully and removes rollback snapshot', async () => {
    const result = await writer.safeWrite('COMP0001', async (bdsPath) => {
      fs.appendFileSync(bdsPath, '_APPENDED_TRANSACTION');
      return { success: true };
    });

    expect(result.success).toBe(true);
    expect(fs.readFileSync(dummyBds, 'utf8')).toBe('PRISTINE_BUSY_BDS_DATA_INTEGRITY_VERIFIED_APPENDED_TRANSACTION');

    // Verify no leftover .tmp rollback snapshots exist
    const leftovers = fs.readdirSync(tempDir).filter(f => f.includes('.tmp'));
    expect(leftovers.length).toBe(0);
  });

  test('🚨 safeWrite AUTOMATICALLY ROLLS BACK if writeAction throws an error', async () => {
    await expect(
      writer.safeWrite('COMP0001', async (bdsPath) => {
        // Simulate partial write before crash
        fs.writeFileSync(bdsPath, 'CORRUPTED_HALF_WRITTEN_VOUCHER_CRASH');
        throw new Error('Simulated power cut or network failure during write');
      })
    ).rejects.toThrow(/BUSY Write Aborted Safely/);

    // CRITICAL: The BDS file MUST be restored to its exact pristine pre-write content!
    const restoredContent = fs.readFileSync(dummyBds, 'utf8');
    expect(restoredContent).toBe('PRISTINE_BUSY_BDS_DATA_INTEGRITY_VERIFIED');

    // Quarantine folder should contain the failed state for forensic audit
    const qDir = path.join(tempDir, 'BusySync_Quarantine');
    expect(fs.existsSync(qDir)).toBe(true);
    const quarantinedFiles = fs.readdirSync(qDir);
    expect(quarantinedFiles.length).toBe(1);
    expect(fs.readFileSync(path.join(qDir, quarantinedFiles[0]), 'utf8')).toBe('CORRUPTED_HALF_WRITTEN_VOUCHER_CRASH');
  });

  test('🚨 safeWrite AUTOMATICALLY ROLLS BACK if post-write integrity check fails', async () => {
    // Simulate integrity check failure after write
    writer.verifyBdsIntegrity = jest.fn()
      .mockResolvedValueOnce(true) // pre-flight succeeds
      .mockRejectedValueOnce(new Error('Tran1 table header checksum mismatch')); // post-write fails

    await expect(
      writer.safeWrite('COMP0001', async (bdsPath) => {
        fs.appendFileSync(bdsPath, '_DAMAGED_DATA');
      })
    ).rejects.toThrow(/BUSY Write Aborted Safely/);

    // The BDS file MUST be restored to pristine state!
    expect(fs.readFileSync(dummyBds, 'utf8')).toBe('PRISTINE_BUSY_BDS_DATA_INTEGRITY_VERIFIED');
  });
});

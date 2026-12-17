'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Resilient FoxPro / dBase DBF reader for Marg ERP 9+ databases.
 * Includes non-exclusive file reading and snapshot copy fallback to bypass Marg locks.
 */
class MargDbfReader {
  constructor(filePath) {
    this.originalFilePath = filePath;
    this.filePath = filePath;
    this.isSnapshot = false;
    this.snapshotPath = null;
    this.header = null;
    this.fields = [];
    this.records = [];
  }

  _createSnapshotCopy() {
    try {
      const snapDir = path.join(__dirname, '..', '..', 'scratch', 'marg_snapshots');
      if (!fs.existsSync(snapDir)) {
        fs.mkdirSync(snapDir, { recursive: true });
      }
      const ext = path.extname(this.originalFilePath);
      const base = path.basename(this.originalFilePath, ext);
      const snapFile = path.join(snapDir, `${base}_snap_${Date.now()}_${process.pid}${ext}`);
      
      fs.copyFileSync(this.originalFilePath, snapFile);
      this.snapshotPath = snapFile;
      this.filePath = snapFile;
      this.isSnapshot = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  _cleanupSnapshot() {
    if (this.snapshotPath && fs.existsSync(this.snapshotPath)) {
      try {
        fs.unlinkSync(this.snapshotPath);
      } catch (_) {}
      this.snapshotPath = null;
      this.isSnapshot = false;
      this.filePath = this.originalFilePath;
    }
  }

  _openFileWithRetry(maxRetries = 5, initialDelayMs = 80) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return fs.openSync(this.filePath, 'r');
      } catch (err) {
        lastError = err;
        if (['EBUSY', 'EPERM', 'EAGAIN', 'EACCES'].includes(err.code)) {
          if (attempt === 2 && !this.isSnapshot) {
            if (this._createSnapshotCopy()) {
              try {
                return fs.openSync(this.filePath, 'r');
              } catch (_) {}
            }
          }
          const start = Date.now();
          while (Date.now() - start < initialDelayMs * attempt) {}
        } else {
          throw err;
        }
      }
    }
    throw lastError;
  }

  read() {
    if (!fs.existsSync(this.filePath)) {
      throw new Error(`Marg DBF file not found: ${this.filePath}`);
    }

    const fd = this._openFileWithRetry();
    try {
      // 1. Read DBF Header (32 bytes)
      const headerBuf = Buffer.alloc(32);
      fs.readSync(fd, headerBuf, 0, 32, 0);

      const version = headerBuf.readUInt8(0);
      const year = 1900 + headerBuf.readUInt8(1);
      const month = headerBuf.readUInt8(2);
      const day = headerBuf.readUInt8(3);
      const recordCount = headerBuf.readUInt32LE(4);
      const headerLength = headerBuf.readUInt16LE(8);
      const recordLength = headerBuf.readUInt16LE(10);

      this.header = {
        version,
        lastUpdate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        recordCount,
        headerLength,
        recordLength
      };

      // 2. Read Field Descriptors (32 bytes each until 0x0D terminator)
      this.fields = [];
      let offset = 32;
      while (offset < headerLength - 1) {
        const fieldBuf = Buffer.alloc(32);
        fs.readSync(fd, fieldBuf, 0, 32, offset);
        if (fieldBuf[0] === 0x0d) break;

        const nameEnd = fieldBuf.indexOf(0x00);
        const name = fieldBuf.toString('ascii', 0, nameEnd > 0 && nameEnd < 11 ? nameEnd : 11).trim().toUpperCase();
        const type = String.fromCharCode(fieldBuf[11]);
        const length = fieldBuf.readUInt8(16);
        const decimalCount = fieldBuf.readUInt8(17);

        if (name.length > 0) {
          this.fields.push({ name, type, length, decimalCount });
        }
        offset += 32;
      }

      // 3. Read Records
      this.records = [];
      const recBuf = Buffer.alloc(recordLength);

      for (let i = 0; i < recordCount; i++) {
        const recOffset = headerLength + (i * recordLength);
        const bytesRead = fs.readSync(fd, recBuf, 0, recordLength, recOffset);
        if (bytesRead < recordLength) break;

        const isDeleted = recBuf[0] === 0x2a; // '*' marker
        if (isDeleted) continue;

        const record = {};
        let fieldOffset = 1;

        for (const field of this.fields) {
          const rawStr = recBuf.toString('utf8', fieldOffset, fieldOffset + field.length).trim();
          fieldOffset += field.length;

          if (field.type === 'N' || field.type === 'F') {
            record[field.name] = rawStr ? parseFloat(rawStr) || 0 : 0;
          } else if (field.type === 'D') {
            record[field.name] = rawStr.length === 8
              ? `${rawStr.substring(0, 4)}-${rawStr.substring(4, 6)}-${rawStr.substring(6, 8)}`
              : rawStr;
          } else if (field.type === 'L') {
            record[field.name] = ['Y', 'y', 'T', 't'].includes(rawStr);
          } else {
            record[field.name] = rawStr;
          }
        }

        this.records.push(record);
      }

      return {
        header: this.header,
        fields: this.fields,
        records: this.records
      };
    } finally {
      try {
        fs.closeSync(fd);
      } catch (_) {}
      this._cleanupSnapshot();
    }
  }
}

module.exports = MargDbfReader;


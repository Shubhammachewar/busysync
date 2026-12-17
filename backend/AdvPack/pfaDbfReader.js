const fs = require('fs');
const path = require('path');

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch (_) {
    const start = Date.now();
    while (Date.now() - start < ms) {}
  }
}

/**
 * Low-level binary reader for Visual FoxPro / dBase DBF & DAT files.
 * Custom-built for PFA 9.1 (AdvPACK) and FoxPro database formats.
 */
class PfaDbfReader {
  constructor(filePath, options = {}) {
    this.originalFilePath = filePath;
    this.filePath = filePath;
    this.isSnapshot = false;
    this.snapshotPath = null;
    this.header = null;
    this.fields = [];
    this.records = [];
  }

  /**
   * Creates a snapshot copy in a temporary location to safely bypass FoxPro exclusive locks
   */
  _createSnapshotCopy() {
    try {
      const snapDir = path.join(__dirname, '..', 'scratch', 'adv_snapshots');
      if (!fs.existsSync(snapDir)) {
        fs.mkdirSync(snapDir, { recursive: true });
      }
      const ext = path.extname(this.originalFilePath);
      const base = path.basename(this.originalFilePath, ext);
      const snapFile = path.join(snapDir, `${base}_snap_${Date.now()}_${process.pid}${ext}`);
      
      // Use standard read stream with non-exclusive sharing or copyFileSync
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

  /**
   * Resilient file opener with exponential backoff retry and snapshot copy fallback for FoxPro EBUSY / EPERM file locks
   */
  _openFileWithRetry(maxRetries = 6, initialDelayMs = 100) {
    let lastError = null;
    let delay = initialDelayMs;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return fs.openSync(this.filePath, 'r');
      } catch (err) {
        lastError = err;
        if (['EBUSY', 'EPERM', 'EAGAIN', 'EACCES'].includes(err.code)) {
          if (attempt === 3 && !this.isSnapshot) {
            // Attempt snapshot creation on attempt 3
            if (this._createSnapshotCopy()) {
              try {
                return fs.openSync(this.filePath, 'r');
              } catch (_) {}
            }
          }
          if (attempt < maxRetries) {
            sleepSync(delay);
            delay = Math.min(delay * 2, 800);
            continue;
          }
        }
        throw err;
      }
    }
    throw lastError;
  }

  /**
   * Reads header and field descriptors
   */
  readSchema() {
    if (!fs.existsSync(this.filePath)) {
      throw new Error(`File not found: ${this.filePath}`);
    }

    const fd = this._openFileWithRetry();
    try {
      const stats = fs.fstatSync(fd);
      const fileSize = stats.size;

      const headerBuf = Buffer.alloc(32);
      fs.readSync(fd, headerBuf, 0, 32, 0);

      const magic = headerBuf[0];
      const headerNumRecs = headerBuf.readUInt32LE(4);
      const headerLen = headerBuf.readUInt16LE(8);
      const recLen = headerBuf.readUInt16LE(10);

      // FoxPro often delays updating header numRecs during active POS transactions.
      // Calculate authentic record count from physical file size so uncommitted records are read:
      const calculatedRecs = recLen > 0 ? Math.floor(Math.max(0, fileSize - headerLen) / recLen) : 0;
      const numRecs = Math.max(headerNumRecs, calculatedRecs);

      this.header = {
        magic: `0x${magic.toString(16)}`,
        numRecs,
        headerNumRecs,
        headerLen,
        recLen,
        fileSize,
        lastUpdate: `${2000 + headerBuf[1]}-${String(headerBuf[2]).padStart(2, '0')}-${String(headerBuf[3]).padStart(2, '0')}`
      };

      this.fields = [];
      let pos = 32;
      while (pos < headerLen - 1) {
        const fBuf = Buffer.alloc(32);
        fs.readSync(fd, fBuf, 0, 32, pos);
        if (fBuf[0] === 0x0D) break; // End of field descriptors

        const name = fBuf.slice(0, 11).toString('latin1').replace(/\0/g, '').trim();
        const type = String.fromCharCode(fBuf[11]);
        const len = fBuf[16];
        const dec = fBuf[17];

        this.fields.push({ name, type, len, dec, offset: 0 });
        pos += 32;
      }

      // Calculate record offsets
      let currOffset = 1; // skip deletion flag
      for (const field of this.fields) {
        field.offset = currOffset;
        currOffset += field.len;
      }

      return { header: this.header, fields: this.fields };
    } finally {
      fs.closeSync(fd);
    }
  }

  /**
   * Reads all records from the DBF/DAT file
   * @param {Object} options { includeDeleted: false, maxRecords: null }
   */
  readRecords(options = {}) {
    if (!this.header) this.readSchema();

    const { includeDeleted = false, maxRecords = null } = options;
    const totalToRead = maxRecords ? Math.min(this.header.numRecs, maxRecords) : this.header.numRecs;
    const recs = [];

    const fd = this._openFileWithRetry();
    try {
      const buf = Buffer.alloc(this.header.recLen);

      for (let i = 0; i < totalToRead; i++) {
        const filePos = this.header.headerLen + (i * this.header.recLen);
        fs.readSync(fd, buf, 0, this.header.recLen, filePos);

        const isDeleted = buf[0] === 0x2A;
        if (isDeleted && !includeDeleted) continue;

        const row = {
          _index: i,
          _deleted: isDeleted
        };

        for (const field of this.fields) {
          const rawSlice = buf.slice(field.offset, field.offset + field.len);
          row[field.name] = this._parseFieldValue(rawSlice, field);
        }

        recs.push(row);
      }

      this.records = recs;
      return recs;
    } finally {
      fs.closeSync(fd);
      this._cleanupSnapshot();
    }
  }

  /**
   * Internal parser for FoxPro data types
   */
  _parseFieldValue(rawSlice, field) {
    switch (field.type) {
      case 'I': // 4-byte LE Integer
        return rawSlice.length >= 4 ? rawSlice.readInt32LE(0) : 0;

      case 'B': // 8-byte LE Double precision IEEE float
        return rawSlice.length >= 8 ? rawSlice.readDoubleLE(0) : 0;

      case 'N': { // Numeric string
        const str = rawSlice.toString('latin1').trim();
        if (!str) return 0;
        const val = parseFloat(str);
        return isNaN(val) ? 0 : val;
      }

      case 'D': { // Date string YYYYMMDD
        const str = rawSlice.toString('latin1').trim();
        if (!str || str.length !== 8) return null;
        const y = str.slice(0, 4);
        const m = str.slice(4, 6);
        const d = str.slice(6, 8);
        return `${y}-${m}-${d}`;
      }

      case 'L': { // Logical
        const char = rawSlice.toString('latin1').trim().toUpperCase();
        return char === 'T' || char === 'Y';
      }

      case 'T': { // FoxPro 8-byte DateTime (4-byte Julian Day LE + 4-byte ms since midnight LE)
        if (rawSlice.length >= 8) {
          const julianDay = rawSlice.readInt32LE(0);
          const msSinceMidnight = rawSlice.readInt32LE(4);
          if (julianDay > 0) {
            const unixEpochDay = 2440588; // 1970-01-01 in Julian Day
            const daysSinceEpoch = julianDay - unixEpochDay;
            const date = new Date(daysSinceEpoch * 86400000 + msSinceMidnight);
            if (!isNaN(date.getTime())) return date.toISOString();
          }
        }
        return null;
      }

      case 'C':
      case 'M':
      default:
        // Character string (preserve characters, normalize whitespace)
        return rawSlice.toString('latin1').trim();
    }
  }
}

module.exports = PfaDbfReader;

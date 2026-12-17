'use strict';

const fs = require('fs');
const path = require('path');
const PfaDbfReader = require('../pfaDbfReader');
const { resolvePrimaryCompanyCode } = require('../../src/utils/companyHelper');

// Try loading PrismaClient from backend
let PrismaClient;
try {
  const backendPrisma = path.join(__dirname, '..', '..', 'node_modules', '@prisma/client');
  const prismaPkg = fs.existsSync(backendPrisma) ? require(backendPrisma) : require('@prisma/client');
  PrismaClient = prismaPkg.PrismaClient;
} catch {
  PrismaClient = null;
}

/**
 * Service to inject BUSY ERP data (Accounts, Items, Batches) directly
 * into AdvPACK / PFA 9.1 database files ($s_*.dat, $S_*.BK2, $S_*.BK4).
 */
class AdvDataInjector {
  constructor(options = {}) {
    this.options = options;
    this.pfaDir = options.pfaDir || '';
    this.prisma = null;
    if (PrismaClient) {
      try {
        this.prisma = new PrismaClient();
      } catch {
        this.prisma = null;
      }
    }
  }

  /**
   * Loads accounts, items, and batches from BUSY ERP database
   */
  async loadBusyData(companyCode = '') {
    companyCode = await resolvePrimaryCompanyCode(this.prisma, companyCode);
    let accounts = [];
    let items = [];
    let batches = [];

    if (this.prisma) {
      try {
        const comp = await this.prisma.company.findUnique({
          where: { companyCode },
          include: { financialYears: true }
        });

        if (comp) {
          const [accList, itemList, batchList] = await Promise.all([
            this.prisma.account.findMany({ where: { companyId: comp.id } }),
            this.prisma.item.findMany({ where: { companyId: comp.id } }),
            this.prisma.batch.findMany({ where: { companyId: comp.id } })
          ]);
          accounts = accList;
          items = itemList;
          batches = batchList;
        }
      } catch (err) {
        console.warn(`[AdvDataInjector] Prisma load note: ${err.message}`);
      }
    }

    // Fallback to local Data/{companyCode} JSON if needed
    if (accounts.length === 0) {
      const mastersPath = fs.existsSync(path.join(__dirname, '..', '..', 'data', companyCode, 'masters.json'))
        ? path.join(__dirname, '..', '..', 'data', companyCode, 'masters.json')
        : path.join(__dirname, '..', '..', '..', 'Data', companyCode, 'masters.json');
      if (fs.existsSync(mastersPath)) {
        try {
          const m = JSON.parse(fs.readFileSync(mastersPath, 'utf8'));
          accounts = m.accounts || [];
          items = m.items || [];
          batches = m.batches || [];
        } catch (_) {}
      }
    }

    return { accounts, items, batches };
  }

  /**
   * Safely backs up target company files before modification
   */
  backupTargetCompany(targetCompCode = '26002') {
    const backupFolder = path.join(this.pfaDir, `Backup_${targetCompCode}_${Date.now()}`);
    if (!fs.existsSync(backupFolder)) {
      fs.mkdirSync(backupFolder, { recursive: true });
    }

    const files = fs.readdirSync(this.pfaDir).filter(f => {
      const p = path.join(this.pfaDir, f);
      return !fs.statSync(p).isDirectory() && f.toLowerCase().includes(targetCompCode);
    });

    for (const f of files) {
      fs.copyFileSync(path.join(this.pfaDir, f), path.join(backupFolder, f));
    }
    console.log(`[AdvDataInjector] 🛡️ Created safety backup of ${files.length} files in: ${backupFolder}`);
    return backupFolder;
  }

  /**
   * Injects BUSY accounts and items into target AdvPACK company
   */
  async injectData(sourceCompanyCode = '', targetCompCode = '', limit = null) {
    sourceCompanyCode = await resolvePrimaryCompanyCode(this.prisma, sourceCompanyCode);
    if (!targetCompCode) {
      throw new Error('Target AdvPACK company code is required.');
    }
    const targetDatPath = path.join(this.pfaDir, `$s_${targetCompCode}.dat`);
    const targetBk2Path = path.join(this.pfaDir, `$S_${targetCompCode}.BK2`);
    const targetBk4Path = path.join(this.pfaDir, `$S_${targetCompCode}.BK4`);

    if (!fs.existsSync(targetDatPath)) {
      throw new Error(`Target AdvPACK company database not found at: ${targetDatPath}`);
    }

    // 1. Create safety backup first
    this.backupTargetCompany(targetCompCode);

    // 2. Load BUSY data
    console.log(`[AdvDataInjector] 📦 Loading BUSY records from: ${sourceCompanyCode}…`);
    const { accounts, items, batches } = await this.loadBusyData(sourceCompanyCode);

    const accountsToInject = limit ? accounts.slice(0, limit) : accounts;
    const itemsToInject = limit ? items.slice(0, limit) : items;
    console.log(`[AdvDataInjector] Preparing to inject ${accountsToInject.length} accounts & ${itemsToInject.length} items…`);

    // 3. Read existing $s_*.dat
    const datBuf = fs.readFileSync(targetDatPath);
    const datHeaderLen = datBuf.readUInt16LE(8);
    const datRecLen = datBuf.readUInt16LE(10); // 605
    let datNumRecs = datBuf.readUInt32LE(4);

    // 4. Read existing $S_*.BK2 (or initialize if empty)
    let bk2Buf = fs.existsSync(targetBk2Path) ? fs.readFileSync(targetBk2Path) : null;
    const bk2HeaderLen = bk2Buf ? bk2Buf.readUInt16LE(8) : 520;
    const bk2RecLen = bk2Buf ? bk2Buf.readUInt16LE(10) : 115;
    let bk2NumRecs = bk2Buf ? bk2Buf.readUInt32LE(4) : 0;

    // 5. Read existing $S_*.BK4 (or initialize if empty)
    let bk4Buf = fs.existsSync(targetBk4Path) ? fs.readFileSync(targetBk4Path) : null;
    const bk4HeaderLen = bk4Buf ? bk4Buf.readUInt16LE(8) : 616;
    const bk4RecLen = bk4Buf ? bk4Buf.readUInt16LE(10) : 159;
    let bk4NumRecs = bk4Buf ? bk4Buf.readUInt32LE(4) : 0;

    // Extract existing records from DAT to avoid duplicate names
    const datReader = new PfaDbfReader(targetDatPath);
    const existingDatRecs = datReader.readRecords();
    const existingAccountNames = new Set();
    const existingItemNames = new Set();
    for (const r of existingDatRecs) {
      if (r.LINE06M) {
        existingAccountNames.add(r.LINE06M.trim().toLowerCase());
        existingItemNames.add(r.LINE06M.trim().toLowerCase());
      }
    }

    const newDatRecords = [];
    const newBk2Records = [];
    const newBk4Records = [];

    let currentDatX = datNumRecs + 1;
    let currentBk2X = bk2NumRecs + 1;
    let currentBk4X = bk4NumRecs + 1;

    let accountsAdded = 0;
    let itemsAdded = 0;

    // Template for 605-byte DAT record
    const baseDatRec = Buffer.alloc(datRecLen, 0x20); // fill with spaces
    baseDatRec[0] = 0x20; // deletion flag = active

    // Template for 115-byte BK2 record
    const baseBk2Rec = Buffer.alloc(bk2RecLen, 0x20);
    baseBk2Rec[0] = 0x20;
    // Zero out numeric double fields (LINE04A, LINE04B, LINE04DB, LINE04CR)
    baseBk2Rec.fill(0x00, 79, 115);

    // Template for 159-byte BK4 record
    const baseBk4Rec = Buffer.alloc(bk4RecLen, 0x20);
    baseBk4Rec[0] = 0x20;
    // Zero out numeric double fields (LINE04A, LINE04DB, LINE04CR, LINE05DB, LINE05CR, LINE04X)
    baseBk4Rec.fill(0x00, 99, 143);

    // 6. Build new Account Records
    for (const acc of accountsToInject) {
      const accName = (acc.name || '').trim();
      if (!accName || existingAccountNames.has(accName.toLowerCase())) continue;
      existingAccountNames.add(accName.toLowerCase());

      const opBal = parseFloat(acc.openingBal || 0) || 0;
      const isDebit = opBal >= 0;
      const absBal = Math.abs(opBal);

      // A. Create DAT record (605 bytes)
      const recDat = Buffer.from(baseDatRec);
      recDat.write('101', 580, 3, 'ascii'); // LINE01S = '101' (Account Ledger)
      recDat.write(accName.padEnd(250, ' ').slice(0, 250), 330, 250, 'ascii'); // LINE06M = Account Name
      recDat.writeInt32LE(currentDatX, 601); // LINE04X = autoincrement ID

      newDatRecords.push(recDat);

      // B. Create BK2 ledger balance record (115 bytes)
      if (bk2Buf) {
        const recBk2 = Buffer.from(baseBk2Rec);
        // Write LINE04DB (Debit) or LINE04CR (Credit) as IEEE double float
        if (isDebit && absBal > 0) {
          recBk2.writeDoubleLE(absBal, 95); // LINE04DB at offset 95
        } else if (!isDebit && absBal > 0) {
          recBk2.writeDoubleLE(absBal, 103); // LINE04CR at offset 103
        }
        recBk2.writeInt32LE(currentBk2X, 111); // LINE04X
        newBk2Records.push(recBk2);
        currentBk2X++;
      }

      currentDatX++;
      accountsAdded++;
    }

    // 7. Build new Item Records
    for (const itm of itemsToInject) {
      const itmName = (itm.name || '').trim();
      if (!itmName || existingItemNames.has(itmName.toLowerCase())) continue;
      existingItemNames.add(itmName.toLowerCase());

      const opStock = parseFloat(itm.openingStock || 0) || 0;

      // A. Create DAT record for Item (605 bytes)
      const recDat = Buffer.from(baseDatRec);
      recDat.write('131', 580, 3, 'ascii'); // LINE01S = '131' (Item Master)
      recDat.write(itmName.padEnd(250, ' ').slice(0, 250), 330, 250, 'ascii'); // LINE06M = Item Name
      recDat.writeInt32LE(currentDatX, 601); // LINE04X
      newDatRecords.push(recDat);

      // B. Create BK4 batch stock record (159 bytes)
      if (bk4Buf) {
        const recBk4 = Buffer.from(baseBk4Rec);
        if (opStock > 0) {
          recBk4.writeDoubleLE(opStock, 99);  // LINE04A (Qty)
          recBk4.writeDoubleLE(opStock, 107); // LINE04DB (Inward)
          recBk4.writeDoubleLE(opStock, 123); // LINE05DB (Closing Stock)
        }
        recBk4.writeInt32LE(currentBk4X, 139); // LINE04X
        // Manufacturing date (2026-04-01) and Expiry date (2028-04-01)
        recBk4.write('20260401', 143, 8, 'ascii'); // LINE06MFG
        recBk4.write('20280401', 151, 8, 'ascii'); // LINE06EXP
        newBk4Records.push(recBk4);
        currentBk4X++;
      }

      currentDatX++;
      itemsAdded++;
    }

    // 8. Commit to $s_*.dat
    if (newDatRecords.length > 0) {
      const currentDatData = datBuf.subarray(0, datHeaderLen + datNumRecs * datRecLen);
      const updatedDatHeader = Buffer.from(datBuf.subarray(0, datHeaderLen));
      const totalDatRecs = datNumRecs + newDatRecords.length;
      updatedDatHeader.writeUInt32LE(totalDatRecs, 4);

      // Update date
      const now = new Date();
      updatedDatHeader[1] = now.getFullYear() - 2000;
      updatedDatHeader[2] = now.getMonth() + 1;
      updatedDatHeader[3] = now.getDate();

      const newDatBuffer = Buffer.concat([
        updatedDatHeader,
        currentDatData.subarray(datHeaderLen),
        ...newDatRecords,
        Buffer.from([0x1A])
      ]);
      fs.writeFileSync(targetDatPath, newDatBuffer);
      console.log(`[AdvDataInjector] ✓ Wrote ${newDatRecords.length} new records to ${path.basename(targetDatPath)} (Total: ${totalDatRecs})`);
    }

    // 9. Commit to $S_*.BK2
    if (bk2Buf && newBk2Records.length > 0) {
      const currentBk2Data = bk2Buf.subarray(0, bk2HeaderLen + bk2NumRecs * bk2RecLen);
      const updatedBk2Header = Buffer.from(bk2Buf.subarray(0, bk2HeaderLen));
      const totalBk2Recs = bk2NumRecs + newBk2Records.length;
      updatedBk2Header.writeUInt32LE(totalBk2Recs, 4);

      const newBk2Buffer = Buffer.concat([
        updatedBk2Header,
        currentBk2Data.subarray(bk2HeaderLen),
        ...newBk2Records,
        Buffer.from([0x1A])
      ]);
      fs.writeFileSync(targetBk2Path, newBk2Buffer);
      console.log(`[AdvDataInjector] ✓ Wrote ${newBk2Records.length} balance records to ${path.basename(targetBk2Path)} (Total: ${totalBk2Recs})`);
    }

    // 10. Commit to $S_*.BK4
    if (bk4Buf && newBk4Records.length > 0) {
      const currentBk4Data = bk4Buf.subarray(0, bk4HeaderLen + bk4NumRecs * bk4RecLen);
      const updatedBk4Header = Buffer.from(bk4Buf.subarray(0, bk4HeaderLen));
      const totalBk4Recs = bk4NumRecs + newBk4Records.length;
      updatedBk4Header.writeUInt32LE(totalBk4Recs, 4);

      const newBk4Buffer = Buffer.concat([
        updatedBk4Header,
        currentBk4Data.subarray(bk4HeaderLen),
        ...newBk4Records,
        Buffer.from([0x1A])
      ]);
      fs.writeFileSync(targetBk4Path, newBk4Buffer);
      console.log(`[AdvDataInjector] ✓ Wrote ${newBk4Records.length} batch records to ${path.basename(targetBk4Path)} (Total: ${totalBk4Recs})`);
    }

    // 11. FoxPro CDX Compound Index Synchronization Advisory & Flag
    if (newDatRecords.length > 0 || newBk2Records.length > 0 || newBk4Records.length > 0) {
      const reindexNoticePath = path.join(this.pfaDir, `REINDEX_REQUIRED_${targetCompCode}.txt`);
      const reindexContent = [
        '===================================================================',
        '       ADVPACK / PFA 9.1 - FOXPRO CDX REINDEX REQUIRED            ',
        '===================================================================',
        `Timestamp      : ${new Date().toISOString()}`,
        `Target Company : ${targetCompCode}`,
        `Accounts Added : ${accountsAdded}`,
        `Items Added    : ${itemsAdded}`,
        '',
        'CRITICAL INSTRUCTION:',
        'Direct binary injection inserted records into FoxPro tables.',
        'FoxPro Compound Index files (.CDX, .BK1, .BK3, .BK5) must be updated.',
        '',
        'HOW TO SYNCHRONIZE:',
        '1. Launch AdvPACK / PFA 9.1 executable in your configured AdvPACK folder',
        `2. Select Company: ${targetCompCode}`,
        '3. Navigate to: Utilities -> Database Maintenance -> Reindex Data',
        '4. Once complete, delete this file or click "Clear Advisory" in BusySync.',
        '==================================================================='
      ].join('\r\n');
      
      try {
        fs.writeFileSync(reindexNoticePath, reindexContent, 'utf8');
        console.log(`[AdvDataInjector] ⚠️ Created CDX Reindex flag: ${reindexNoticePath}`);
        console.log('[AdvDataInjector] 📢 Please launch AdvPACK and run "Utilities -> Reindex Data" to rebuild CDX index tags.');
      } catch (err) {
        console.warn('[AdvDataInjector] Notice writing reindex flag:', err.message);
      }
    }

    if (this.prisma) {
      await this.prisma.$disconnect().catch(() => {});
    }

    return {
      success: true,
      targetCompCode,
      accountsAdded,
      itemsAdded,
      totalDatRecords: datNumRecs + newDatRecords.length,
      totalBk2Records: bk2NumRecs + newBk2Records.length,
      totalBk4Records: bk4NumRecs + newBk4Records.length,
      reindexRequired: true,
      reindexNotice: `Launch AdvPACK and execute "Utilities -> Reindex Data" for company ${targetCompCode}.`
    };
  }

  /**
   * Checks if target company has pending CDX reindex requirement
   */
  static checkReindexStatus(pfaDir = '', targetCompCode = '') {
    if (!pfaDir || !targetCompCode) return { isPending: false, noticePath: null, details: null };
    const noticePath = path.join(pfaDir, `REINDEX_REQUIRED_${targetCompCode}.txt`);
    const isPending = fs.existsSync(noticePath);
    let details = null;
    if (isPending) {
      try {
        details = fs.readFileSync(noticePath, 'utf8');
      } catch (_) {}
    }
    return {
      isPending,
      noticePath,
      details
    };
  }

  /**
   * Clears the pending reindex marker once verified
   */
  static clearReindexStatus(pfaDir = '', targetCompCode = '') {
    if (!pfaDir || !targetCompCode) return { success: true, message: 'No reindex marker path specified.' };
    const noticePath = path.join(pfaDir, `REINDEX_REQUIRED_${targetCompCode}.txt`);
    if (fs.existsSync(noticePath)) {
      try {
        fs.unlinkSync(noticePath);
        return { success: true, message: `Reindex status cleared for ${targetCompCode}.` };
      } catch (err) {
        return { success: false, error: err.message };
      }
    }
    return { success: true, message: 'No reindex marker was present.' };
  }
}

module.exports = AdvDataInjector;

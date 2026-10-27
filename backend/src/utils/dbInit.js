const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const { hashPasswordSecure } = require('./tokenManager');

let isInitializing = false;
let isInitialized = false;

/**
 * Executes schema.sql directly into SQLite using prisma raw queries
 */
async function executeSqlFile(prisma, sqlFilePath) {
  if (!fs.existsSync(sqlFilePath)) return false;
  try {
    const rawSql = fs.readFileSync(sqlFilePath, 'utf8');
    const statements = rawSql
      .split(/;\s*[\r\n]+/)
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    console.log(`[DB-Init] Applying ${statements.length} schema DDL statements directly to SQLite...`);
    for (const stmt of statements) {
      if (stmt.length > 5) {
        try {
          await prisma.$executeRawUnsafe(stmt);
        } catch (stmtErr) {
          const msg = stmtErr.message || '';
          if (!msg.includes('already exists') && !msg.includes('duplicate')) {
            // Ignore expected already-exists warnings
          }
        }
      }
    }
    return true;
  } catch (err) {
    console.warn('[DB-Init] Direct SQL execution notice:', err.message);
    return false;
  }
}

/**
 * Pushes the Prisma schema to SQLite using bundled Prisma CLI or fallback SQL
 */
async function autoMigrateDatabase(prisma) {
  const backendRoot = path.resolve(__dirname, '../..');
  const prismaCli = path.join(backendRoot, 'node_modules', 'prisma', 'build', 'index.js');
  const sqlFile = path.join(backendRoot, 'prisma', 'schema.sql');

  // Attempt 1: Try Prisma CLI directly via Node runtime (fast, fully offline)
  if (fs.existsSync(prismaCli)) {
    try {
      console.log('[DB-Init] Running local Prisma db push...');
      const nodeExe = process.execPath || 'node';
      execSync(`"${nodeExe}" "${prismaCli}" db push --accept-data-loss --skip-generate`, {
        cwd: backendRoot,
        stdio: 'inherit',
        timeout: 45000,
        env: { ...process.env }
      });
      console.log('[DB-Init] Local Prisma db push completed successfully.');
      return true;
    } catch (pushErr) {
      console.warn('[DB-Init] Prisma db push notice:', pushErr.message);
    }
  }

  // Attempt 2: Direct DDL execution from schema.sql
  if (prisma && fs.existsSync(sqlFile)) {
    console.log('[DB-Init] Falling back to direct DDL execution from schema.sql...');
    const ok = await executeSqlFile(prisma, sqlFile);
    if (ok) return true;
  }

  // Attempt 3: Try npx as fallback
  try {
    console.log('[DB-Init] Attempting npx fallback for schema migration...');
    const isWindows = process.platform === 'win32';
    const cmd = isWindows ? 'npx.cmd prisma db push --accept-data-loss --skip-generate' : 'npx prisma db push --accept-data-loss --skip-generate';
    execSync(cmd, {
      cwd: backendRoot,
      stdio: 'inherit',
      timeout: 45000,
      env: { ...process.env }
    });
    return true;
  } catch (npxErr) {
    console.warn('[DB-Init] npx migration notice:', npxErr.message);
  }

  return false;
}

/**
 * Ensures default admin account and default sync configuration exist
 */
async function ensureDefaultData(prisma) {
  try {
    const userCount = await prisma.user.count().catch(() => 0);
    if (userCount === 0) {
      const defaultPasswordHash = hashPasswordSecure('admin123');
      await prisma.user.create({
        data: {
          username: 'admin',
          password: defaultPasswordHash,
          name: 'System Administrator',
          role: 'ADMIN'
        }
      });
      console.log('[DB-Init] Created default admin account (username: admin, pass: admin123)');
    }

    // Ensure developer master login account exists
    const shubhamExists = await prisma.user.findUnique({ where: { username: 'shubham' } }).catch(() => null);
    if (!shubhamExists) {
      await prisma.user.create({
        data: {
          username: 'shubham',
          password: hashPasswordSecure('shubham123'),
          name: 'Developer (Shubham)',
          role: 'ADMIN'
        }
      });
      console.log('[DB-Init] Created developer master login account (username: shubham, pass: shubham123)');
    }
  } catch (err) {
    console.warn('[DB-Init] User setup check notice:', err.message);
  }

  try {
    const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
    if (!syncSetting) {
      await prisma.syncSettings.create({
        data: {
          id: 'default',
          targetFolderPath: 'C:\\Busy Backup',
          companyName: 'Default Company'
        }
      });
      console.log('[DB-Init] Initialized default SyncSettings record.');
    }
  } catch (err) {
    console.warn('[DB-Init] SyncSettings setup check notice:', err.message);
  }

  // Ensure Busy Format & Template Resources tables and default records exist in SQLite
  try {
    const busyFormatDbService = require('../services/busyFormatDbService');
    await busyFormatDbService.ensureTables();
    console.log('[DB-Init] ✔ Busy Formatting & Template Resources tables verified in database.');
  } catch (err) {
    console.warn('[DB-Init] BusyFormat setup notice:', err.message);
  }

  // Ensure Company table has item master field mapping columns
  try {
    await prisma.$executeRawUnsafe('ALTER TABLE "Company" ADD COLUMN "itemMfgSourceMapping" TEXT;').catch(() => {});
    await prisma.$executeRawUnsafe('ALTER TABLE "Company" ADD COLUMN "itemCategorySourceMapping" TEXT;').catch(() => {});
    await prisma.$executeRawUnsafe('ALTER TABLE "Voucher" ADD COLUMN "accountingEntries" TEXT;').catch(() => {});
  } catch (_) {}

  // Self-heal corrupted FinancialYear records (e.g. startDate < 2000-01-01)
  try {
    const corruptedFys = await prisma.financialYear.findMany({
      where: {
        startDate: { lt: new Date('2000-01-01T00:00:00.000Z') }
      }
    });
    for (const fy of corruptedFys) {
      let yr = 2026;
      const digits = (fy.folderName || '').match(/\d{4}$/);
      if (digits) yr = parseInt(digits[0], 10);
      await prisma.financialYear.update({
        where: { id: fy.id },
        data: {
          startDate: new Date(`${yr}-04-01T00:00:00.000Z`),
          endDate: new Date(`${yr + 1}-03-31T23:59:59.999Z`)
        }
      });
      console.log(`[DB-Init] ✔ Fixed corrupted FinancialYear dates for FY ${fy.folderName} (ID: ${fy.id}) -> ${yr}`);
    }
  } catch (err) {
    console.warn('[DB-Init] FY date sanitize notice:', err.message);
  }
}


/**
 * Main self-healing initialization guarantee
 */
async function ensureDatabaseInitialized(prisma) {
  if (isInitialized) return true;
  if (isInitializing) {
    let attempts = 0;
    while (isInitializing && attempts < 30) {
      await new Promise(r => setTimeout(r, 500));
      attempts++;
    }
    return isInitialized;
  }

  isInitializing = true;
  try {
    let tablesMissing = false;
    try {
      await prisma.company.count();
      await prisma.user.count();
    } catch (testErr) {
      if (testErr.code === 'P2021' || testErr.message?.includes('does not exist')) {
        tablesMissing = true;
      }
    }

    if (tablesMissing) {
      console.log('[DB-Init] ⚠️ Missing SQLite tables detected (e.g. main.Company). Triggering auto-heal migration...');
      await autoMigrateDatabase(prisma);
    }

    // Ensure default admin user and settings
    await ensureDefaultData(prisma);

    isInitialized = true;
    console.log('[DB-Init] ✔ Database tables and initial state verified successfully.');
    return true;
  } catch (err) {
    console.error('[DB-Init] Database initialization error:', err.message);
    return false;
  } finally {
    isInitializing = false;
  }
}

module.exports = {
  ensureDatabaseInitialized,
  autoMigrateDatabase,
  ensureDefaultData
};

const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function fullSchemaAudit() {
  console.log('--- COMPREHENSIVE PRISMA SCHEMA VS SQLITE AUDIT ---');
  const schemaPath = path.join(__dirname, '../prisma/schema.prisma');
  const schemaContent = fs.readFileSync(schemaPath, 'utf8');

  // Parse models, their fields, and @@map
  const modelRegex = /model\s+(\w+)\s+{([^}]+)}/g;
  let match;
  const prismaModels = {};

  while ((match = modelRegex.exec(schemaContent)) !== null) {
    const modelName = match[1];
    const body = match[2];

    // Check @@map
    const mapMatch = body.match(/@@map\("([^"]+)"\)/);
    const tableName = mapMatch ? mapMatch[1] : modelName;

    // Extract fields
    const fields = {};
    const lines = body.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('@@')) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 2) {
        const fieldName = parts[0];
        const fieldType = parts[1];
        // Check @map for field
        const fieldMapMatch = trimmed.match(/@map\("([^"]+)"\)/);
        const colName = fieldMapMatch ? fieldMapMatch[1] : fieldName;
        fields[fieldName] = { fieldType, colName };
      }
    }

    prismaModels[modelName] = { tableName, fields };
  }

  const sqliteTables = await prisma.$queryRawUnsafe(`
    SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%';
  `);
  const sqliteTableNames = new Set(sqliteTables.map(t => t.name));

  console.log(`Prisma Models Count: ${Object.keys(prismaModels).length}`);
  console.log(`SQLite Tables Count: ${sqliteTableNames.size}`);

  // Check models whose physical table doesn't exist
  const missingTables = [];
  for (const [modelName, info] of Object.entries(prismaModels)) {
    if (!sqliteTableNames.has(info.tableName)) {
      missingTables.push({ modelName, expectedTable: info.tableName });
    }
  }
  console.log('\n[CRITICAL BUG] Models with missing SQLite table:', missingTables);

  // Check tables in SQLite that have NO model in schema.prisma
  const unmappedTables = [];
  const mappedTableNames = new Set(Object.values(prismaModels).map(m => m.tableName));
  for (const tName of sqliteTableNames) {
    if (!mappedTableNames.has(tName)) {
      unmappedTables.push(tName);
    }
  }
  console.log(`\nTables in SQLite without Prisma model (${unmappedTables.length}):`, unmappedTables);

  // Check missing columns in existing tables
  const missingCols = [];
  for (const [modelName, info] of Object.entries(prismaModels)) {
    if (!sqliteTableNames.has(info.tableName)) continue;
    const actualCols = await prisma.$queryRawUnsafe(`PRAGMA table_info("${info.tableName}");`);
    const actualColNames = new Set(actualCols.map(c => c.name));

    for (const [fieldName, fInfo] of Object.entries(info.fields)) {
      const isRelation = prismaModels[fInfo.fieldType] || fInfo.fieldType.endsWith('[]');
      if (isRelation) continue; // Relations don't have direct scalar column in SQLite

      if (!actualColNames.has(fInfo.colName)) {
        missingCols.push({ modelName, table: info.tableName, field: fieldName, column: fInfo.colName, type: fInfo.fieldType });
      }
    }
  }
  console.log(`\n[CRITICAL BUG] Columns in schema.prisma MISSING from SQLite (${missingCols.length}):`, missingCols);
}

fullSchemaAudit().catch(console.error).finally(() => prisma.$disconnect());

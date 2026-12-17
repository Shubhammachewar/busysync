const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function auditSchemaDrift() {
  console.log('--- AUDITING SCHEMA DRIFT (Prisma vs SQLite) ---');
  const schemaPath = path.join(__dirname, '../prisma/schema.prisma');
  const schemaContent = fs.readFileSync(schemaPath, 'utf8');

  // Parse models and their fields from schema.prisma
  const modelRegex = /model\s+(\w+)\s+\{([\s\S]*?)\n\}/g;
  let match;
  const prismaModels = {};

  while ((match = modelRegex.exec(schemaContent)) !== null) {
    const modelName = match[1];
    const body = match[2];
    const fields = [];
    const lines = body.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('@@')) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 2) {
        fields.push(parts[0]);
      }
    }
    prismaModels[modelName] = fields;
  }

  // Get all SQLite tables and columns
  const sqliteTables = await prisma.$queryRawUnsafe(`
    SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%';
  `);

  const missingTables = [];
  const columnMismatches = [];

  for (const [modelName, expectedFields] of Object.entries(prismaModels)) {
    const tableExists = sqliteTables.some(t => t.name === modelName);
    if (!tableExists) {
      missingTables.push(modelName);
      continue;
    }

    const actualCols = await prisma.$queryRawUnsafe(`PRAGMA table_info("${modelName}");`);
    const actualColNames = new Set(actualCols.map(c => c.name));

    // Check if expected scalar fields exist in SQLite
    // Note: relation fields (e.g. vouchers Voucher[]) are not physical columns
    for (const field of expectedFields) {
      // If the field name doesn't exist in SQLite, check if it's a relation field or a missing column
      if (!actualColNames.has(field)) {
        // Let's check the line in schema.prisma for this field to see its type
        const fieldLineRegex = new RegExp(`^\\s*${field}\\s+(\\w+)(\\?|\\[\\])?`, 'm');
        const lineMatch = bodyOf(schemaContent, modelName).match(fieldLineRegex);
        if (lineMatch) {
          const fieldType = lineMatch[1];
          const isArray = lineMatch[2] === '[]';
          // If fieldType is one of the other models, it's a relation
          if (prismaModels[fieldType] || isArray) {
            // Relation, not a column
          } else {
            columnMismatches.push({
              model: modelName,
              missingColumnInSqlite: field,
              type: fieldType
            });
          }
        }
      }
    }
  }

  function bodyOf(content, model) {
    const r = new RegExp(`model\\s+${model}\\s+\\{([\\s\\S]*?)\\n\\}`);
    const m = content.match(r);
    return m ? m[1] : '';
  }

  console.log(`Prisma models checked: ${Object.keys(prismaModels).length}`);
  console.log(`Missing tables in SQLite (${missingTables.length}):`, missingTables);
  console.log(`Missing columns in SQLite (${columnMismatches.length}):`, columnMismatches);

  // Now check reverse: SQLite columns that exist in DB but NOT in schema.prisma!
  // This causes Prisma to ignore them or code to fail if it queries them through Prisma!
  console.log('\n--- CHECKING DB COLUMNS NOT IN PRISMA SCHEMA ---');
  const unmappedDbCols = [];
  for (const table of sqliteTables) {
    const modelFields = prismaModels[table.name];
    if (!modelFields) continue;
    const modelFieldSet = new Set(modelFields);
    const actualCols = await prisma.$queryRawUnsafe(`PRAGMA table_info("${table.name}");`);
    for (const col of actualCols) {
      if (!modelFieldSet.has(col.name)) {
        unmappedDbCols.push({ table: table.name, column: col.name, type: col.type });
      }
    }
  }
  console.log(`DB columns missing from Prisma schema (${unmappedDbCols.length}):`);
  for (const u of unmappedDbCols) {
    console.log(`  Table [${u.table}]: column '${u.column}' (${u.type}) is in SQLite but NOT in schema.prisma!`);
  }
}

auditSchemaDrift().catch(console.error).finally(() => prisma.$disconnect());

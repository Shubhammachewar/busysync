'use strict';

const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

/**
 * Ensures template.db has all Busy Formatting categories & templates
 * from the active database, ready for shipping to clients.
 */
async function syncTemplateDb() {
  const rootDir = path.resolve(__dirname, '../../..');
  const activeDbPath = path.join(rootDir, 'backend', 'prisma', 'dev.db');
  const templateDbDir = path.join(rootDir, 'backend', 'data');
  const templateDbPath = path.join(templateDbDir, 'template.db');

  if (!fs.existsSync(templateDbDir)) {
    fs.mkdirSync(templateDbDir, { recursive: true });
  }

  // 1. Connect to active DB and fetch all categories and format resources
  const activePrisma = new PrismaClient({
    datasources: { db: { url: `file:${activeDbPath}` } }
  });

  try {
    const categories = await activePrisma.$queryRawUnsafe(`SELECT * FROM BusyFormatCategory`);
    const resources = await activePrisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource`);
    await activePrisma.$disconnect();

    console.log(`[syncTemplateDb] Active DB has ${categories.length} categories and ${resources.length} format resources.`);

    // If template.db does not exist, create it from schema.sql or copy activeDb skeleton
    const templatePrisma = new PrismaClient({
      datasources: { db: { url: `file:${templateDbPath}` } }
    });

    try {
      await templatePrisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS BusyFormatCategory (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT,
          icon TEXT DEFAULT 'Folder',
          color TEXT DEFAULT '#3b82f6',
          allowedExts TEXT DEFAULT '[]',
          isSystem INTEGER NOT NULL DEFAULT 0,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await templatePrisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS BusyFormatResource (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          originalName TEXT NOT NULL,
          storedFileName TEXT NOT NULL,
          categoryId TEXT NOT NULL,
          relativePath TEXT NOT NULL,
          size INTEGER NOT NULL DEFAULT 0,
          extension TEXT,
          content TEXT,
          isBinary INTEGER NOT NULL DEFAULT 0,
          description TEXT,
          version TEXT DEFAULT 'v1.0',
          uploadedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // Sync categories into template.db
      for (const cat of categories) {
        await templatePrisma.$executeRawUnsafe(`
          INSERT INTO BusyFormatCategory (id, name, description, icon, color, allowedExts, isSystem, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            description = excluded.description,
            icon = excluded.icon,
            color = excluded.color,
            allowedExts = excluded.allowedExts,
            updatedAt = CURRENT_TIMESTAMP
        `, cat.id, cat.name, cat.description || '', cat.icon || 'Folder', cat.color || '#3b82f6', cat.allowedExts || '[]', cat.isSystem || 0, cat.createdAt || new Date().toISOString(), cat.updatedAt || new Date().toISOString());
      }

      // Sync resources into template.db
      for (const res of resources) {
        await templatePrisma.$executeRawUnsafe(`
          INSERT INTO BusyFormatResource (
            id, title, originalName, storedFileName, categoryId,
            relativePath, size, extension, content, isBinary,
            description, version, uploadedAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            originalName = excluded.originalName,
            storedFileName = excluded.storedFileName,
            categoryId = excluded.categoryId,
            relativePath = excluded.relativePath,
            size = excluded.size,
            extension = excluded.extension,
            content = excluded.content,
            isBinary = excluded.isBinary,
            description = excluded.description,
            version = excluded.version,
            updatedAt = CURRENT_TIMESTAMP
        `,
          res.id,
          res.title,
          res.originalName,
          res.storedFileName,
          res.categoryId,
          res.relativePath,
          res.size || 0,
          res.extension || '',
          res.content || '',
          res.isBinary || 0,
          res.description || '',
          res.version || 'v1.0',
          res.uploadedAt || new Date().toISOString(),
          res.updatedAt || new Date().toISOString()
        );
      }

      console.log(`[syncTemplateDb] Successfully synced ${categories.length} categories and ${resources.length} formatting resources into template.db.`);
      await templatePrisma.$disconnect();
      return { success: true, categoriesCount: categories.length, resourcesCount: resources.length };
    } catch (tErr) {
      await templatePrisma.$disconnect().catch(() => {});
      throw tErr;
    }
  } catch (err) {
    await activePrisma.$disconnect().catch(() => {});
    console.error('[syncTemplateDb] Error:', err.message);
    return { success: false, error: err.message };
  }
}

module.exports = { syncTemplateDb };

if (require.main === module) {
  syncTemplateDb().then(r => console.log('Result:', r));
}

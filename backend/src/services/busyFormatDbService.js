'use strict';

const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const FORMATS_ROOT = path.resolve(__dirname, '../../uploads/busy_formats');
const REGISTRY_PATH = path.join(FORMATS_ROOT, 'registry.json');

// Ensure root directory exists
if (!fs.existsSync(FORMATS_ROOT)) {
  fs.mkdirSync(FORMATS_ROOT, { recursive: true });
}

// Default Categories
const DEFAULT_CATEGORIES = [
  {
    id: 'invoice_formats',
    name: 'Invoice Formatting',
    description: 'Standard Sales Invoices, GST Tax Invoices, Thermal POS 3-inch, B2B Multi-Copy & Export layouts',
    icon: 'FileText',
    color: '#3b82f6',
    allowedExts: ['.fmt', '.dat', '.xml', '.rpt', '.txt', '.cfg', '.json', '.prn', '.pdf', '.zip']
  },
  {
    id: 'receipt_formats',
    name: 'Receipt & Payment Formatting',
    description: 'Customer payment receipts, cash vouchers, bank deposit slips & contra formatting files',
    icon: 'Receipt',
    color: '#10b981',
    allowedExts: ['.fmt', '.dat', '.xml', '.rpt', '.txt', '.cfg', '.json', '.prn', '.pdf', '.zip']
  },
  {
    id: 'challan_formats',
    name: 'Challan & Delivery Notes',
    description: 'Delivery challans, material dispatch slips, job work transfers & e-way bill formats',
    icon: 'Truck',
    color: '#8b5cf6',
    allowedExts: ['.fmt', '.dat', '.xml', '.rpt', '.txt', '.cfg', '.json', '.prn', '.pdf', '.zip']
  },
  {
    id: 'barcode_labels',
    name: 'Barcodes & Price Labels',
    description: 'Item barcode stickers, shelf pricing tags, batch QR codes & packaging label formats',
    icon: 'Tag',
    color: '#f59e0b',
    allowedExts: ['.fmt', '.dat', '.prn', '.lbl', '.btw', '.txt', '.xml', '.cfg', '.pdf', '.zip']
  },
  {
    id: 'passbook_formats',
    name: 'Ledger & Passbook Formatting',
    description: 'Customer passbook layouts, periodic party statement sheets & audit confirmation letters',
    icon: 'BookOpen',
    color: '#06b6d4',
    allowedExts: ['.fmt', '.dat', '.xml', '.rpt', '.txt', '.cfg', '.json', '.prn', '.pdf', '.zip']
  },
  {
    id: 'custom_formats',
    name: 'Custom Reports & Other Formats',
    description: 'Stock summaries, daily sale registers, daybook prints & miscellaneous Busy customization scripts',
    icon: 'Layers',
    color: '#ec4899',
    allowedExts: ['.fmt', '.dat', '.xml', '.rpt', '.txt', '.cfg', '.json', '.prn', '.pdf', '.zip']
  }
];

class BusyFormatDbService {
  constructor() {
    this.initialized = false;
  }

  /**
   * Initializes SQLite tables and seeds/migrates data from disk registry.json
   */
  async ensureTables() {
    if (this.initialized) return true;

    try {
      await prisma.$executeRawUnsafe(`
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

      await prisma.$executeRawUnsafe(`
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

      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS BusyFormatResource_categoryId_idx ON BusyFormatResource(categoryId);
      `);

      // Seed/sync with registry.json and disk
      await this.syncDiskAndRegistryToDb();

      this.initialized = true;
      return true;
    } catch (err) {
      console.error('[BusyFormatDbService] Table init error:', err.message);
      return false;
    }
  }

  /**
   * Syncs existing registry.json & disk files into SQLite DB, ensuring 100% data persistence
   */
  async syncDiskAndRegistryToDb() {
    try {
      let regData = { categories: [], files: [] };
      if (fs.existsSync(REGISTRY_PATH)) {
        try {
          regData = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
        } catch (_) {}
      }

      // 1. Ensure categories in DB
      const existingCats = await prisma.$queryRawUnsafe(`SELECT id FROM BusyFormatCategory`);
      const existingCatIds = new Set(existingCats.map(c => c.id));

      const sourceCats = (regData.categories && regData.categories.length > 0)
        ? regData.categories
        : DEFAULT_CATEGORIES;

      for (const cat of sourceCats) {
        if (!existingCatIds.has(cat.id)) {
          const allowedStr = JSON.stringify(cat.allowedExts || []);
          await prisma.$executeRawUnsafe(`
            INSERT INTO BusyFormatCategory (id, name, description, icon, color, allowedExts, isSystem)
            VALUES (?, ?, ?, ?, ?, ?, 1)
          `, cat.id, cat.name, cat.description || '', cat.icon || 'Folder', cat.color || '#3b82f6', allowedStr);
          existingCatIds.add(cat.id);
        } else {
          // Update in DB if existing
          await prisma.$executeRawUnsafe(`
            UPDATE BusyFormatCategory 
            SET name = ?, description = ?, color = ?, icon = ?, updatedAt = CURRENT_TIMESTAMP
            WHERE id = ?
          `, cat.name, cat.description || '', cat.color || '#3b82f6', cat.icon || 'Folder', cat.id);
        }
      }

      // Also ensure all DEFAULT_CATEGORIES exist
      for (const def of DEFAULT_CATEGORIES) {
        if (!existingCatIds.has(def.id)) {
          await prisma.$executeRawUnsafe(`
            INSERT INTO BusyFormatCategory (id, name, description, icon, color, allowedExts, isSystem)
            VALUES (?, ?, ?, ?, ?, ?, 1)
          `, def.id, def.name, def.description || '', def.icon || 'Folder', def.color || '#3b82f6', JSON.stringify(def.allowedExts));
          existingCatIds.add(def.id);
        }
      }

      // 2. Ensure files in DB
      const existingFiles = await prisma.$queryRawUnsafe(`SELECT id FROM BusyFormatResource`);
      const existingFileIds = new Set(existingFiles.map(f => f.id));

      const filesToSync = regData.files || [];
      for (const file of filesToSync) {
        const fullPath = path.resolve(FORMATS_ROOT, file.relativePath);
        let content = null;
        let isBinary = 0;
        let size = file.size || 0;

        if (fs.existsSync(fullPath)) {
          const stat = fs.statSync(fullPath);
          size = stat.size;

          // Attempt to read text content if <= 2MB
          if (size <= 2 * 1024 * 1024) {
            try {
              const buf = fs.readFileSync(fullPath);
              isBinary = buf.includes(0) ? 1 : 0;
              if (!isBinary) {
                content = buf.toString('utf8');
              }
            } catch (_) {}
          } else {
            isBinary = 1;
          }
        }

        if (!existingFileIds.has(file.id)) {
          await prisma.$executeRawUnsafe(`
            INSERT INTO BusyFormatResource (
              id, title, originalName, storedFileName, categoryId, 
              relativePath, size, extension, content, isBinary, 
              description, version, uploadedAt, updatedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          `,
            file.id,
            file.title || file.originalName,
            file.originalName,
            file.storedFileName,
            file.category,
            file.relativePath,
            size,
            file.extension || '',
            content,
            isBinary,
            file.description || '',
            file.version || 'v1.0',
            file.uploadedAt || new Date().toISOString()
          );
          existingFileIds.add(file.id);
        } else if (content) {
          // If already in DB but content is empty, update content
          await prisma.$executeRawUnsafe(`
            UPDATE BusyFormatResource 
            SET content = ?, isBinary = ?, size = ?, updatedAt = CURRENT_TIMESTAMP
            WHERE id = ? AND (content IS NULL OR content = '')
          `, content, isBinary, size, file.id);
        }
      }

      // 3. Reverse Check: If files are in DB but missing from disk, auto-reconstruct from DB content!
      const allDbFiles = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource`);
      for (const dbf of allDbFiles) {
        const fullPath = path.resolve(FORMATS_ROOT, dbf.relativePath);
        if (!fs.existsSync(fullPath) && dbf.content) {
          try {
            const dir = path.dirname(fullPath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(fullPath, dbf.content, 'utf8');
            console.log(`[BusyFormatDbService] Auto-reconstructed physical file from database: ${dbf.relativePath}`);
          } catch (e) {
            console.warn(`[BusyFormatDbService] Could not reconstruct file ${dbf.relativePath}:`, e.message);
          }
        }
      }

      // Keep registry.json up to date as secondary mirror
      await this.saveRegistryMirror();
    } catch (err) {
      console.error('[BusyFormatDbService] Sync error:', err);
    }
  }

  /**
   * Saves database state into registry.json as mirror file for backup
   */
  async saveRegistryMirror() {
    try {
      const categories = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatCategory ORDER BY name ASC`);
      const files = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource ORDER BY uploadedAt DESC`);

      const parsedCategories = categories.map(c => {
        let allowedExts = [];
        try { allowedExts = JSON.parse(c.allowedExts || '[]'); } catch (_) {}
        return {
          id: c.id,
          name: c.name,
          description: c.description || '',
          icon: c.icon || 'Folder',
          color: c.color || '#3b82f6',
          allowedExts
        };
      });

      const parsedFiles = files.map(f => ({
        id: f.id,
        title: f.title,
        originalName: f.originalName,
        storedFileName: f.storedFileName,
        category: f.categoryId,
        relativePath: f.relativePath,
        size: f.size,
        extension: f.extension,
        uploadedAt: f.uploadedAt,
        description: f.description,
        version: f.version
      }));

      const payload = {
        categories: parsedCategories,
        files: parsedFiles,
        updatedAt: new Date().toISOString(),
        databaseBacked: true
      };

      fs.writeFileSync(REGISTRY_PATH, JSON.stringify(payload, null, 2), 'utf8');
      return true;
    } catch (err) {
      console.error('[BusyFormatDbService] Registry mirror save error:', err);
      return false;
    }
  }

  /**
   * Get all categories and format files from SQLite database
   */
  async getAllResources() {
    await this.ensureTables();

    const categories = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatCategory ORDER BY name ASC`);
    const files = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource ORDER BY uploadedAt DESC`);

    let totalBytes = 0;
    const parsedFiles = files.map(f => {
      totalBytes += (f.size || 0);
      return {
        id: f.id,
        title: f.title,
        originalName: f.originalName,
        storedFileName: f.storedFileName,
        category: f.categoryId,
        relativePath: f.relativePath,
        size: f.size,
        extension: f.extension,
        uploadedAt: f.uploadedAt,
        description: f.description,
        version: f.version,
        hasContentInDb: !!f.content
      };
    });

    const parsedCategories = categories.map(c => {
      let allowedExts = [];
      try { allowedExts = JSON.parse(c.allowedExts || '[]'); } catch (_) {}
      return {
        id: c.id,
        name: c.name,
        description: c.description || '',
        icon: c.icon || 'Folder',
        color: c.color || '#3b82f6',
        allowedExts
      };
    });

    // Detect typical Busy win location on machine
    const typicalBusyFormatDirs = [
      'C:\\BusyWin\\Format',
      'C:\\BusyWin\\Templates',
      'D:\\BusyWin\\Format'
    ];
    const detectedBusyFormatDir = typicalBusyFormatDirs.find(d => fs.existsSync(d)) || 'C:\\BusyWin\\Format';

    return {
      success: true,
      databaseBacked: true,
      categories: parsedCategories,
      files: parsedFiles,
      stats: {
        totalFiles: parsedFiles.length,
        totalCategories: parsedCategories.length,
        totalBytes,
        detectedBusyFormatDir,
        databaseSaved: true
      }
    };
  }

  /**
   * Save directly pasted format snippet into SQLite Database AND write to disk
   */
  async savePasteSnippet({ category, header, filename, content, description, version }) {
    await this.ensureTables();

    if (!content || !content.trim()) {
      throw new Error('Content/Code to paste is required.');
    }

    const categoryId = (category || 'custom_formats').trim();
    let rawFilename = (filename || header || 'custom_format.fmt').trim().replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!rawFilename.includes('.')) {
      rawFilename += '.fmt';
    }

    const timestamp = Date.now();
    const storedFileName = `${timestamp}_${rawFilename}`;
    const catDir = path.join(FORMATS_ROOT, categoryId);

    if (!fs.existsSync(catDir)) {
      fs.mkdirSync(catDir, { recursive: true });
    }

    const fullPath = path.join(catDir, storedFileName);
    fs.writeFileSync(fullPath, content, 'utf8');

    const stat = fs.statSync(fullPath);
    const ext = path.extname(rawFilename).toLowerCase();
    const relativePath = path.relative(FORMATS_ROOT, fullPath).replace(/\\/g, '/');
    const fileId = `fmt_${timestamp}_${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();

    // 1. Insert into SQLite Database
    await prisma.$executeRawUnsafe(`
      INSERT INTO BusyFormatResource (
        id, title, originalName, storedFileName, categoryId,
        relativePath, size, extension, content, isBinary,
        description, version, uploadedAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      fileId,
      (header || rawFilename).trim(),
      rawFilename,
      storedFileName,
      categoryId,
      relativePath,
      stat.size,
      ext,
      content,
      0,
      description?.trim() || `Pasted format snippet (${header || rawFilename})`,
      version?.trim() || 'v1.0',
      nowIso,
      nowIso
    );

    // 2. Sync registry.json mirror
    await this.saveRegistryMirror();

    return {
      id: fileId,
      title: (header || rawFilename).trim(),
      originalName: rawFilename,
      storedFileName,
      category: categoryId,
      relativePath,
      size: stat.size,
      extension: ext,
      uploadedAt: nowIso,
      description: description?.trim() || `Pasted format snippet (${header || rawFilename})`,
      version: version?.trim() || 'v1.0',
      databaseSaved: true
    };
  }

  /**
   * Save uploaded files into SQLite Database AND write to disk
   */
  async saveUploadFiles(files, { categoryId, description, customTitle, version }) {
    await this.ensureTables();

    const newRecords = [];
    for (const f of files) {
      const ext = path.extname(f.originalname).toLowerCase();
      const relativePath = path.relative(FORMATS_ROOT, f.path).replace(/\\/g, '/');
      const fileId = `fmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();

      // Read text content if not binary and <= 2MB
      let content = null;
      let isBinary = 0;
      if (f.size <= 2 * 1024 * 1024) {
        try {
          const buf = fs.readFileSync(f.path);
          isBinary = buf.includes(0) ? 1 : 0;
          if (!isBinary) {
            content = buf.toString('utf8');
          }
        } catch (_) {}
      } else {
        isBinary = 1;
      }

      const title = files.length === 1 && customTitle ? customTitle : f.originalname;

      // Insert into SQLite DB
      await prisma.$executeRawUnsafe(`
        INSERT INTO BusyFormatResource (
          id, title, originalName, storedFileName, categoryId,
          relativePath, size, extension, content, isBinary,
          description, version, uploadedAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
        fileId,
        title,
        f.originalname,
        f.filename,
        categoryId,
        relativePath,
        f.size,
        ext,
        content,
        isBinary,
        description || `Busy format template (${ext || 'binary'})`,
        version || 'v1.0',
        nowIso,
        nowIso
      );

      newRecords.push({
        id: fileId,
        title,
        originalName: f.originalname,
        storedFileName: f.filename,
        category: categoryId,
        relativePath,
        size: f.size,
        extension: ext,
        uploadedAt: nowIso,
        description: description || `Busy format template (${ext || 'binary'})`,
        version: version || 'v1.0',
        databaseSaved: true
      });
    }

    // Mirror to registry.json
    await this.saveRegistryMirror();

    return newRecords;
  }

  /**
   * Fetch format file preview (preferring SQLite DB content, falling back to disk)
   */
  async getPreview(fileId) {
    await this.ensureTables();

    const rows = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource WHERE id = ? LIMIT 1`, fileId);
    if (!rows || rows.length === 0) {
      throw new Error('File not found in database.');
    }

    const file = rows[0];

    // If text content is stored in DB, return it directly!
    if (file.content && !file.isBinary) {
      return {
        file: {
          id: file.id,
          title: file.title,
          originalName: file.originalName,
          category: file.categoryId,
          size: file.size,
          version: file.version
        },
        isBinary: false,
        content: file.content,
        bytesRead: Buffer.byteLength(file.content, 'utf8'),
        source: 'database'
      };
    }

    // Otherwise attempt to read from disk
    const fullPath = path.resolve(FORMATS_ROOT, file.relativePath);
    if (!fs.existsSync(fullPath)) {
      return {
        file,
        isBinary: !!file.isBinary,
        content: file.isBinary ? 'Binary formatting file' : (file.content || 'Content not available on disk.'),
        source: 'database'
      };
    }

    const fd = fs.openSync(fullPath, 'r');
    const buffer = Buffer.alloc(Math.min(65536, file.size));
    const bytesRead = fs.readSync(fd, buffer, 0, buffer.length, 0);
    fs.closeSync(fd);

    const isBinary = buffer.includes(0);
    const content = isBinary ? null : buffer.slice(0, bytesRead).toString('utf8');

    // Update DB with read content if missing
    if (content && !file.content) {
      await prisma.$executeRawUnsafe(`
        UPDATE BusyFormatResource SET content = ?, isBinary = 0 WHERE id = ?
      `, content, fileId).catch(() => {});
    }

    return {
      file: {
        id: file.id,
        title: file.title,
        originalName: file.originalName,
        category: file.categoryId,
        size: file.size,
        version: file.version
      },
      isBinary,
      content: isBinary ? 'Binary formatting file (use Download to view in Busy ERP / Visual Format Designer).' : content,
      bytesRead,
      source: 'disk'
    };
  }

  /**
   * Create a new category in SQLite DB
   */
  async createCategory({ name, description, icon, color, allowedExts }) {
    await this.ensureTables();

    const catId = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const existing = await prisma.$queryRawUnsafe(`SELECT id FROM BusyFormatCategory WHERE id = ? LIMIT 1`, catId);
    if (existing && existing.length > 0) {
      throw new Error('A category with this name already exists.');
    }

    const allowedStr = JSON.stringify(allowedExts || ['.fmt', '.dat', '.xml', '.rpt', '.txt', '.cfg', '.json', '.prn', '.pdf', '.zip']);
    const nowIso = new Date().toISOString();

    await prisma.$executeRawUnsafe(`
      INSERT INTO BusyFormatCategory (id, name, description, icon, color, allowedExts, isSystem, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    `, catId, name.trim(), description?.trim() || '', icon || 'Folder', color || '#8b5cf6', allowedStr, nowIso, nowIso);

    await this.saveRegistryMirror();

    return {
      id: catId,
      name: name.trim(),
      description: description?.trim() || '',
      icon: icon || 'Folder',
      color: color || '#8b5cf6',
      allowedExts: JSON.parse(allowedStr),
      databaseSaved: true
    };
  }

  /**
   * Rename and update category in SQLite DB
   */
  async updateCategory(categoryId, { name, description, color, icon }) {
    await this.ensureTables();

    const existing = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatCategory WHERE id = ? LIMIT 1`, categoryId);
    if (!existing || existing.length === 0) {
      throw new Error('Category not found in database.');
    }

    await prisma.$executeRawUnsafe(`
      UPDATE BusyFormatCategory
      SET name = ?, description = ?, color = COALESCE(?, color), icon = COALESCE(?, icon), updatedAt = CURRENT_TIMESTAMP
      WHERE id = ?
    `, name.trim(), description !== undefined ? description.trim() : existing[0].description, color || null, icon || null, categoryId);

    await this.saveRegistryMirror();

    return {
      id: categoryId,
      name: name.trim(),
      description: description || existing[0].description,
      color: color || existing[0].color,
      icon: icon || existing[0].icon,
      databaseSaved: true
    };
  }

  /**
   * Delete category from SQLite DB (and reassign files to custom_formats)
   */
  async deleteCategory(categoryId, deleteFiles = false) {
    await this.ensureTables();

    const existing = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatCategory WHERE id = ? LIMIT 1`, categoryId);
    if (!existing || existing.length === 0) {
      throw new Error('Category not found in database.');
    }

    const catName = existing[0].name;

    if (deleteFiles) {
      const filesToDelete = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource WHERE categoryId = ?`, categoryId);
      for (const f of filesToDelete) {
        const fullPath = path.resolve(FORMATS_ROOT, f.relativePath);
        try { if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath); } catch (_) {}
      }
      await prisma.$executeRawUnsafe(`DELETE FROM BusyFormatResource WHERE categoryId = ?`, categoryId);
    } else {
      // Reassign to custom_formats
      await prisma.$executeRawUnsafe(`UPDATE BusyFormatResource SET categoryId = 'custom_formats' WHERE categoryId = ?`, categoryId);
    }

    await prisma.$executeRawUnsafe(`DELETE FROM BusyFormatCategory WHERE id = ?`, categoryId);
    await this.saveRegistryMirror();

    return { success: true, message: `Category "${catName}" deleted from database.` };
  }

  /**
   * Delete formatting file from SQLite DB and disk
   */
  async deleteFile(fileId) {
    await this.ensureTables();

    const rows = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource WHERE id = ? LIMIT 1`, fileId);
    if (!rows || rows.length === 0) {
      throw new Error('File not found in database.');
    }

    const file = rows[0];
    const fullPath = path.resolve(FORMATS_ROOT, file.relativePath);

    if (fs.existsSync(fullPath)) {
      try { fs.unlinkSync(fullPath); } catch (_) {}
    }

    await prisma.$executeRawUnsafe(`DELETE FROM BusyFormatResource WHERE id = ?`, fileId);
    await this.saveRegistryMirror();

    return { success: true, message: `Format file "${file.originalName}" was deleted from database and disk.` };
  }

  /**
   * Update file details in SQLite DB
   */
  async updateFile(fileId, { title, description, category, version }) {
    await this.ensureTables();

    const rows = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource WHERE id = ? LIMIT 1`, fileId);
    if (!rows || rows.length === 0) {
      throw new Error('File not found in database.');
    }

    const current = rows[0];
    const newTitle = title ? title.trim() : current.title;
    const newDesc = description !== undefined ? description.trim() : current.description;
    const newCat = category ? category.trim() : current.categoryId;
    const newVer = version ? version.trim() : current.version;

    await prisma.$executeRawUnsafe(`
      UPDATE BusyFormatResource
      SET title = ?, description = ?, categoryId = ?, version = ?, updatedAt = CURRENT_TIMESTAMP
      WHERE id = ?
    `, newTitle, newDesc, newCat, newVer, fileId);

    await this.saveRegistryMirror();

    return {
      id: fileId,
      title: newTitle,
      description: newDesc,
      category: newCat,
      version: newVer,
      databaseSaved: true
    };
  }

  /**
   * Get physical file download path
   */
  async getDownloadPath(fileId) {
    await this.ensureTables();
    const rows = await prisma.$queryRawUnsafe(`SELECT * FROM BusyFormatResource WHERE id = ? LIMIT 1`, fileId);
    if (!rows || rows.length === 0) {
      throw new Error('File not found in database.');
    }

    const file = rows[0];
    const fullPath = path.resolve(FORMATS_ROOT, file.relativePath);

    // If missing from disk but has content in DB, auto-reconstruct!
    if (!fs.existsSync(fullPath) && file.content) {
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(fullPath, file.content, 'utf8');
    }

    if (!fs.existsSync(fullPath)) {
      throw new Error('Physical file not found on disk.');
    }

    return { fullPath, originalName: file.originalName, file };
  }
}

module.exports = new BusyFormatDbService();

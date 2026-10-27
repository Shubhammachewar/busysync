'use strict';

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const archiver = require('archiver');
const busyFormatDbService = require('../services/busyFormatDbService');

const FORMATS_ROOT = path.resolve(__dirname, '../../uploads/busy_formats');

// Ensure root directory exists
if (!fs.existsSync(FORMATS_ROOT)) {
  fs.mkdirSync(FORMATS_ROOT, { recursive: true });
}

// Multer storage for multi-file formatting uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const category = (req.body.category || 'custom_formats').replace(/[^a-zA-Z0-9_-]/g, '_');
    const catDir = path.join(FORMATS_ROOT, category);
    if (!fs.existsSync(catDir)) {
      fs.mkdirSync(catDir, { recursive: true });
    }
    cb(null, catDir);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeOriginal = (file.originalname || 'format_file').replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${timestamp}_${safeOriginal}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB per format file/bundle
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. GET /api/resources/busy-formats
// Lists all format categories, files, and disk statistics from SQLite database
// ─────────────────────────────────────────────────────────────────────────────
router.get('/busy-formats', async (req, res) => {
  try {
    const data = await busyFormatDbService.getAllResources();
    res.json(data);
  } catch (err) {
    console.error('[ResourceRoutes] Error fetching busy formats from DB:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. POST /api/resources/busy-formats/upload
// Uploads 1 or multiple Busy formatting files, saved to disk and SQLite DB
// ─────────────────────────────────────────────────────────────────────────────
router.post('/busy-formats/upload', upload.array('files', 25), async (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ success: false, error: 'No files provided for upload.' });
    }

    const categoryId = (req.body.category || 'custom_formats').trim();
    const description = (req.body.description || '').trim();
    const customTitle = (req.body.customTitle || '').trim();
    const version = (req.body.version || 'v1.0').trim();

    const uploaded = await busyFormatDbService.saveUploadFiles(files, {
      categoryId,
      description,
      customTitle,
      version
    });

    res.json({
      success: true,
      message: `Successfully uploaded ${uploaded.length} format file(s) into database and disk (${categoryId}).`,
      uploaded
    });
  } catch (err) {
    console.error('[ResourceRoutes] Upload error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. GET /api/resources/busy-formats/download/:fileId
// Downloads an individual formatting file
// ─────────────────────────────────────────────────────────────────────────────
router.get('/busy-formats/download/:fileId', async (req, res) => {
  try {
    const { fullPath, originalName } = await busyFormatDbService.getDownloadPath(req.params.fileId);
    res.download(fullPath, originalName);
  } catch (err) {
    console.error('[ResourceRoutes] Download error:', err);
    res.status(404).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. GET /api/resources/busy-formats/preview/:fileId
// Reads snippet/text content from SQLite database (or disk fallback)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/busy-formats/preview/:fileId', async (req, res) => {
  try {
    const preview = await busyFormatDbService.getPreview(req.params.fileId);
    res.json({
      success: true,
      ...preview
    });
  } catch (err) {
    console.error('[ResourceRoutes] Preview error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. GET /api/resources/busy-formats/download-category/:categoryId
// Bundles all files of a category into a single ZIP archive
// ─────────────────────────────────────────────────────────────────────────────
router.get('/busy-formats/download-category/:categoryId', async (req, res) => {
  try {
    const { categoryId } = req.params;
    const { categories, files } = await busyFormatDbService.getAllResources();
    const category = categories.find(c => c.id === categoryId) || { name: categoryId };
    const catFiles = files.filter(f => f.category === categoryId);

    if (catFiles.length === 0) {
      return res.status(404).json({ success: false, error: `No files found in category ${categoryId}` });
    }

    const zipName = `Busy_${category.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_Formats.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.pipe(res);

    for (const f of catFiles) {
      const fullPath = path.resolve(FORMATS_ROOT, f.relativePath);
      if (fs.existsSync(fullPath)) {
        archive.file(fullPath, { name: f.originalName });
      }
    }

    archive.finalize();
  } catch (err) {
    console.error('[ResourceRoutes] Zip category error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. GET /api/resources/busy-formats/download-all
// Creates a complete backup zip containing all categories, database exports & files
// ─────────────────────────────────────────────────────────────────────────────
router.get('/busy-formats/download-all', async (req, res) => {
  try {
    const { files } = await busyFormatDbService.getAllResources();
    const zipName = `Busy_All_Formatting_Resources_Backup_${Date.now()}.zip`;

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.pipe(res);

    for (const f of files) {
      const fullPath = path.resolve(FORMATS_ROOT, f.relativePath);
      if (fs.existsSync(fullPath)) {
        archive.file(fullPath, { name: `${f.category}/${f.originalName}` });
      }
    }

    const regPath = path.join(FORMATS_ROOT, 'registry.json');
    if (fs.existsSync(regPath)) {
      archive.file(regPath, { name: 'registry_manifest.json' });
    }

    archive.finalize();
  } catch (err) {
    console.error('[ResourceRoutes] Zip all error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. DELETE /api/resources/busy-formats/:fileId
// Deletes an individual formatting file from SQLite database and disk
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/busy-formats/:fileId', async (req, res) => {
  try {
    const result = await busyFormatDbService.deleteFile(req.params.fileId);
    res.json(result);
  } catch (err) {
    console.error('[ResourceRoutes] Delete file error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. PUT /api/resources/busy-formats/:fileId
// Updates file title, description, or category in SQLite database
// ─────────────────────────────────────────────────────────────────────────────
router.put('/busy-formats/:fileId', async (req, res) => {
  try {
    const { title, description, category, version } = req.body || {};
    const updated = await busyFormatDbService.updateFile(req.params.fileId, {
      title,
      description,
      category,
      version
    });

    res.json({
      success: true,
      message: 'Format file details updated in database.',
      file: updated
    });
  } catch (err) {
    console.error('[ResourceRoutes] Update file error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. POST /api/resources/busy-formats/paste
// Saves directly pasted text/code snippet into SQLite Database AND writes to disk
// ─────────────────────────────────────────────────────────────────────────────
router.post('/busy-formats/paste', async (req, res) => {
  try {
    const { category, header, filename, content, description, version } = req.body || {};

    const record = await busyFormatDbService.savePasteSnippet({
      category,
      header,
      filename,
      content,
      description,
      version
    });

    res.json({
      success: true,
      message: `Format "${record.title}" saved successfully to database and disk (${record.category}).`,
      file: record
    });
  } catch (err) {
    console.error('[ResourceRoutes] Paste snippet error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 10. POST /api/resources/busy-formats/categories
// Creates a new custom format category in SQLite Database
// ─────────────────────────────────────────────────────────────────────────────
router.post('/busy-formats/categories', async (req, res) => {
  try {
    const { name, description, icon, color } = req.body || {};
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Category name is required.' });
    }

    const newCat = await busyFormatDbService.createCategory({
      name,
      description,
      icon,
      color
    });

    res.json({
      success: true,
      message: `Category "${newCat.name}" created and saved to database.`,
      category: newCat
    });
  } catch (err) {
    console.error('[ResourceRoutes] Create category error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 11. PUT /api/resources/busy-formats/categories/:categoryId
// Renames and updates a category in SQLite Database
// ─────────────────────────────────────────────────────────────────────────────
router.put('/busy-formats/categories/:categoryId', async (req, res) => {
  try {
    const { categoryId } = req.params;
    const { name, description, color, icon } = req.body || {};

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Category name cannot be empty.' });
    }

    const updated = await busyFormatDbService.updateCategory(categoryId, {
      name,
      description,
      color,
      icon
    });

    res.json({
      success: true,
      message: `Category renamed to "${updated.name}" in database.`,
      category: updated
    });
  } catch (err) {
    console.error('[ResourceRoutes] Rename category error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 12. DELETE /api/resources/busy-formats/categories/:categoryId
// Deletes a category in SQLite Database
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/busy-formats/categories/:categoryId', async (req, res) => {
  try {
    const { categoryId } = req.params;
    const deleteFiles = req.query.deleteFiles === 'true';
    const result = await busyFormatDbService.deleteCategory(categoryId, deleteFiles);
    res.json(result);
  } catch (err) {
    console.error('[ResourceRoutes] Delete category error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

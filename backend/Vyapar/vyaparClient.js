'use strict';

const fs = require('fs');
const path = require('path');
const VyaparParser = require('./vyaparParser');

/**
 * Vyapar Software System Client & Directory Scanner
 * Detects Vyapar Desktop installations, company databases, and backup files across the machine.
 */
class VyaparClient {
  /**
   * Returns standard Windows directories where Vyapar stores databases and backups
   */
  static getDefaultSearchPaths() {
    const userProfile = process.env.USERPROFILE || 'C:\\Users\\Default';
    const appData = process.env.APPDATA || path.join(userProfile, 'AppData', 'Roaming');
    const localAppData = process.env.LOCALAPPDATA || path.join(userProfile, 'AppData', 'Local');

    const candidates = [
      path.join(appData, 'Vyapar'),
      path.join(localAppData, 'Vyapar'),
      path.join(localAppData, 'Programs', 'Vyapar'),
      path.join(userProfile, 'Documents', 'Vyapar'),
      path.join(userProfile, 'Documents', 'Vyapar', 'Backups'),
      'C:\\Vyapar',
      'C:\\VyaparBackup',
      'D:\\Vyapar',
      'D:\\VyaparBackup'
    ];

    return candidates.filter(p => fs.existsSync(p));
  }

  /**
   * Scans a target path (or system defaults) for Vyapar company databases & backups
   */
  static async scanDirectory(targetPath = null) {
    const searchDirs = targetPath && fs.existsSync(targetPath)
      ? [path.resolve(targetPath)]
      : this.getDefaultSearchPaths();

    const companies = [];
    const scannedPaths = [];

    for (const sDir of searchDirs) {
      scannedPaths.push(sDir);
      try {
        const entries = fs.readdirSync(sDir, { withFileTypes: true });

        for (const e of entries) {
          const fullPath = path.join(sDir, e.name);

          // 1. Direct SQLite database files (.db)
          if (!e.isDirectory() && (e.name.toLowerCase().endsWith('.db') || e.name.toLowerCase().endsWith('.sqlite'))) {
            try {
              const compMeta = await VyaparParser.parseCompany(fullPath);
              companies.push({
                ...compMeta,
                fileType: 'SQLITE_DB',
                fileName: e.name,
                sourcePath: fullPath,
                financialYears: [
                  {
                    folderName: 'Main Database (Live)',
                    fullPath: fullPath
                  }
                ]
              });
            } catch (_) {}
          }

          // 2. Vyapar backup archive files (.vyapar)
          if (!e.isDirectory() && e.name.toLowerCase().endsWith('.vyapar')) {
            const compName = path.basename(e.name, '.vyapar');
            companies.push({
              companyCode: `VYAPAR_BAK_${compName.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase().slice(0, 16)}`,
              name: compName,
              address: 'Vyapar Backup Archive',
              gstin: '',
              software: 'VYAPAR',
              softwareLabel: 'Vyapar Backup (.vyapar)',
              fileType: 'BACKUP_ARCHIVE',
              fileName: e.name,
              sourcePath: fullPath,
              financialYears: [
                {
                  folderName: `Backup ${new Date(fs.statSync(fullPath).mtime).toISOString().slice(0, 10)}`,
                  fullPath: fullPath
                }
              ]
            });
          }

          // 3. Subdirectories containing databases (company folders)
          if (e.isDirectory() && !e.name.startsWith('.')) {
            try {
              const subEntries = fs.readdirSync(fullPath);
              const dbFile = subEntries.find(f => f.toLowerCase().endsWith('.db') || f.toLowerCase().endsWith('.sqlite'));
              if (dbFile) {
                const subDbPath = path.join(fullPath, dbFile);
                const compMeta = await VyaparParser.parseCompany(subDbPath);
                companies.push({
                  ...compMeta,
                  fileType: 'COMPANY_FOLDER',
                  fileName: dbFile,
                  sourcePath: subDbPath,
                  financialYears: [
                    {
                      folderName: `Folder (${e.name})`,
                      fullPath: subDbPath
                    }
                  ]
                });
              }
            } catch (_) {}
          }
        }
      } catch (err) {
        console.warn(`[VyaparClient] Scan notice for ${sDir}:`, err.message);
      }
    }

    // Deduplicate companies by companyCode
    const unique = [];
    const seen = new Set();
    for (const c of companies) {
      if (!seen.has(c.companyCode)) {
        seen.add(c.companyCode);
        unique.push(c);
      }
    }

    return {
      software: 'VYAPAR',
      softwareLabel: 'Vyapar Accounting App',
      scannedPaths,
      count: unique.length,
      companies: unique
    };
  }
}

module.exports = VyaparClient;


'use strict';

const fs = require('fs');
const path = require('path');
const { getCurrentIndianFy } = require('../src/utils/fyHelper');

/**
 * Discovery service for myBillBook (FloBiz)
 */
class MyBillBookClient {
  static getDefaultSearchPaths() {
    const candidates = [];
    if (process.env.APPDATA) {
      candidates.push(path.join(process.env.APPDATA, 'mybillbook'));
      candidates.push(path.join(process.env.APPDATA, 'myBillBook'));
      candidates.push(path.join(process.env.APPDATA, 'FloBiz'));
    }
    if (process.env.LOCALAPPDATA) {
      candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'mybillbook'));
      candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'myBillBook'));
      candidates.push(path.join(process.env.LOCALAPPDATA, 'mybillbook'));
    }
    if (process.env.USERPROFILE) {
      candidates.push(path.join(process.env.USERPROFILE, 'Documents', 'myBillBook'));
      candidates.push(path.join(process.env.USERPROFILE, 'Documents', 'mybillbook'));
    }
    candidates.push('C:\\mybillbook', 'C:\\myBillBook', 'D:\\mybillbook');

    return candidates.filter(p => fs.existsSync(p));
  }

  static async scanDirectory(targetPath = null) {
    const searchDirs = targetPath && fs.existsSync(targetPath)
      ? [targetPath]
      : this.getDefaultSearchPaths();

    if (searchDirs.length === 0) {
      return {
        software: 'MYBILLBOOK',
        installed: false,
        path: targetPath || (process.env.APPDATA ? path.join(process.env.APPDATA, 'mybillbook') : 'C:\\mybillbook'),
        exists: false,
        companies: [],
        message: 'No local myBillBook database or backup files detected.'
      };
    }

    const companies = [];
    const scanned = new Set();

    for (const searchDir of searchDirs) {
      if (scanned.has(searchDir)) continue;
      scanned.add(searchDir);

      try {
        const files = fs.readdirSync(searchDir, { withFileTypes: true });
        for (const file of files) {
          const fullPath = path.join(searchDir, file.name);
          const isDb = file.name.toLowerCase().endsWith('.db') || file.name.toLowerCase().endsWith('.sqlite');
          const isBackup = file.name.toLowerCase().endsWith('.mbb') || (file.name.toLowerCase().endsWith('.zip') && file.name.toLowerCase().includes('billbook'));

          if (isDb || isBackup) {
            const base = path.basename(file.name, path.extname(file.name)).replace(/[^a-zA-Z0-9_-]/g, '_');
            const cleanCode = `MBB_${base.toUpperCase()}`;

            companies.push({
              companyCode: cleanCode,
              name: `myBillBook - ${base}`,
              formalName: `myBillBook Company (${file.name})`,
              address: fullPath,
              software: 'MYBILLBOOK',
              softwareLabel: 'myBillBook (FloBiz)',
              path: fullPath,
              isLive: true,
              isBackup,
              financialYears: [
                (() => {
                  const fy = getCurrentIndianFy();
                  return {
                    folderName: fy.fullLabel,
                    startDate: fy.startDateStr,
                    endDate: fy.endDateStr
                  };
                })()
              ]
            });
          }
        }
      } catch (err) {
        console.warn(`[MyBillBookClient] Scan error on ${searchDir}:`, err.message);
      }
    }

    return {
      software: 'MYBILLBOOK',
      installed: companies.length > 0 || searchDirs.length > 0,
      path: searchDirs[0] || 'C:\\mybillbook',
      exists: true,
      count: companies.length,
      companies
    };
  }
}

module.exports = MyBillBookClient;


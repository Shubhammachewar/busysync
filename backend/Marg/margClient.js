'use strict';

const fs = require('fs');
const path = require('path');
const MargParser = require('./margParser');
const { getCurrentIndianFy } = require('../src/utils/fyHelper');

/**
 * System and directory discovery service for Marg ERP 9+
 */
class MargClient {
  /**
   * Returns list of standard Marg ERP paths to search
   */
  static getDefaultSearchPaths() {
    const candidates = [
      'C:\\MargERP\\Data',
      'C:\\MargWin\\Data',
      'D:\\MargERP\\Data',
      'D:\\MargWin\\Data',
      'E:\\MargERP\\Data',
      'C:\\MargERP',
      'C:\\MargWin',
      'C:\\Marg',
      'D:\\Marg'
    ];

    return candidates.filter(p => fs.existsSync(p));
  }

  /**
   * Scans a target path or system defaults for Marg companies and data folders
   */
  static async scanDirectory(targetPath = null) {
    const searchDirs = targetPath && fs.existsSync(targetPath)
      ? [targetPath]
      : this.getDefaultSearchPaths();

    if (searchDirs.length === 0) {
      return {
        software: 'MARG',
        installed: false,
        path: targetPath || 'C:\\MargERP\\Data',
        exists: false,
        companies: [],
        message: 'No Marg ERP data directories detected on standard drives.'
      };
    }

    const companies = [];
    const scannedPaths = new Set();

    for (const searchDir of searchDirs) {
      if (scannedPaths.has(searchDir)) continue;
      scannedPaths.add(searchDir);

      try {
        const entries = fs.readdirSync(searchDir, { withFileTypes: true });

        // Check if the searchDir itself directly contains DBF files (single-firm layout)
        const dbfFiles = entries.filter(e => !e.isDirectory() && e.name.toLowerCase().endsWith('.dbf'));
        if (dbfFiles.length >= 2) {
          const compCode = `MARG_${path.basename(searchDir).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'MAIN'}`;
          companies.push({
            companyCode: compCode,
            name: `Marg ERP - ${path.basename(searchDir)}`,
            formalName: `Marg ERP Company (${searchDir})`,
            address: searchDir,
            software: 'MARG',
            softwareLabel: 'Marg ERP 9+',
            path: searchDir,
            isLive: true,
            dbfCount: dbfFiles.length,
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

        // Check subdirectories (multi-firm layout: COMP01, COMP02, 01, 02, etc.)
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          const subPath = path.join(searchDir, entry.name);

          try {
            const subEntries = fs.readdirSync(subPath);
            const subDbfs = subEntries.filter(f => f.toLowerCase().endsWith('.dbf'));
            if (subDbfs.length >= 2) {
              const cleanCode = `MARG_${entry.name.toUpperCase().replace(/[^A-Z0-9]/g, '')}`;
              companies.push({
                companyCode: cleanCode,
                name: `Marg ERP - ${entry.name}`,
                formalName: `Marg ERP Firm ${entry.name}`,
                address: subPath,
                software: 'MARG',
                softwareLabel: 'Marg ERP 9+',
                path: subPath,
                isLive: true,
                dbfCount: subDbfs.length,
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
          } catch (_) {}
        }
      } catch (err) {
        console.warn(`[MargClient] Error scanning ${searchDir}:`, err.message);
      }
    }

    return {
      software: 'MARG',
      installed: companies.length > 0 || searchDirs.length > 0,
      path: searchDirs[0] || 'C:\\MargERP\\Data',
      exists: true,
      count: companies.length,
      companies
    };
  }
}

module.exports = MargClient;


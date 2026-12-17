const PfaDbfReader = require('./pfaDbfReader');
const PfaDataParser = require('./pfaDataParser');
const PfaSyncService = require('./pfaSyncService');
const AdvSyncEngine = require('./advSyncEngine');
const AdvWatcherService = require('./advWatcherService');
const advRoutes = require('./advRoutes');
const AdvDataInjector = require('./AdvDataInjector');
const AdvExportGenerator = require('./AdvExportGenerator');
const { getDefaultPfaFolder } = require('../src/config/appConfig');

/**
 * Main export for AdvPack (AdvPACK / PFA 9.1) integration module
 */
module.exports = {
  PfaDbfReader,
  PfaDataParser,
  PfaSyncService,
  AdvSyncEngine,
  AdvWatcherService,
  advWatcherService: AdvWatcherService.advWatcherService,
  advRoutes,
  AdvDataInjector,
  AdvExportGenerator,

  /**
   * Helper to scan any folder for PFA company data files
   */
  scanPfaFolder: (folderPath = null) => {
    const parser = new PfaDataParser(folderPath || getDefaultPfaFolder());
    return parser.scanCompanies();
  },

  /**
   * Helper to parse and sync an entire folder into BusySync
   */
  syncPfaFolder: async (folderPath = null, prisma = null) => {
    const resolvedPath = folderPath || getDefaultPfaFolder();
    const engine = new AdvSyncEngine({ folderPath: resolvedPath, prisma });
    return await engine.runSync({ folderPath: resolvedPath });
  }
};

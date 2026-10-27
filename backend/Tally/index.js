'use strict';

const TallyClient = require('./tallyClient');
const { TallyXmlBuilder, escapeXml, formatTallyDate } = require('./tallyXmlBuilder');
const TallyParser = require('./tallyParser');
const TallySyncEngine = require('./tallySyncEngine');
const tallyRoutes = require('./tallyRoutes');
const TallyConverter = require('./TallyConverter');

/**
 * Main export for Tally connector & converter module
 */
module.exports = {
  TallyClient,
  TallyXmlBuilder,
  escapeXml,
  formatTallyDate,
  TallyParser,
  TallySyncEngine,
  tallyRoutes,
  TallyConverter,

  /**
   * Helper to quickly test connection to TallyPrime
   * @param {string} [host='127.0.0.1']
   * @param {number} [port=9000]
   */
  testTallyConnection: async (host = '127.0.0.1', port = 9000) => {
    const client = new TallyClient({ host, port });
    return await client.testConnection();
  },

  /**
   * Helper to list open companies in TallyPrime
   */
  listOpenCompanies: async (host = '127.0.0.1', port = 9000) => {
    const client = new TallyClient({ host, port });
    const queryXml = TallyXmlBuilder.buildCompanyListQuery();
    const responseXml = await client.sendXml(queryXml);
    return TallyParser.parseCompanies(responseXml);
  },

  /**
   * Helper to sync active TallyPrime company into BusySync
   */
  syncTallyCompany: async (companyName = null, options = {}) => {
    const engine = new TallySyncEngine({ companyName, ...options });
    return await engine.runSync(options);
  }
};

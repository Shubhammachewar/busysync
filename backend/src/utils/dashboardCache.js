'use strict';

const { getSharedPrisma } = require('./prismaClient');

/**
 * Shared versioned in-memory dashboard/analytics cache with in-flight
 * promise deduplication so heavy ERP aggregations compute once and serve fast.
 */
const cacheStore = new Map();
const inFlightStore = new Map();
const MAX_CACHE_ENTRIES = 300;
let syncVersion = 1;

function getSyncVersion() {
  return syncVersion;
}

function makeKey(namespace, rawKey) {
  return `${syncVersion}::${namespace}::${rawKey}`;
}

function pruneIfNeeded() {
  if (cacheStore.size <= MAX_CACHE_ENTRIES) return;
  // Evict oldest insertion first (Map preserves insertion order)
  const oldestKey = cacheStore.keys().next().value;
  if (oldestKey !== undefined) cacheStore.delete(oldestKey);
}

/**
 * Gets a cached value or deduplicates concurrent computations.
 * @param {string} namespace
 * @param {string} rawKey
 * @param {Function} computeFn async () => result
 * @param {number} ttlMs default 120000 ms (2 minutes)
 */
async function getOrCompute(namespace, rawKey, computeFn, ttlMs = 120000) {
  const key = makeKey(namespace, rawKey);
  const now = Date.now();
  const cached = cacheStore.get(key);
  if (cached && now - cached.timestamp < ttlMs) {
    return cached.data;
  }

  if (inFlightStore.has(key)) {
    return inFlightStore.get(key);
  }

  const promise = (async () => {
    try {
      const data = await computeFn();
      cacheStore.set(key, { timestamp: Date.now(), data });
      pruneIfNeeded();
      return data;
    } finally {
      inFlightStore.delete(key);
    }
  })();

  inFlightStore.set(key, promise);
  return promise;
}

function getCacheStats() {
  return {
    syncVersion,
    entries: cacheStore.size,
    inFlight: inFlightStore.size
  };
}

/**
 * Clears all backend analytics caches and bumps syncVersion.
 * Also invokes legacy per-service cache clear hooks and runs PRAGMA optimize.
 */
function invalidateAllCaches(options = {}) {
  syncVersion += 1;
  cacheStore.clear();

  const clearCalls = [
    () => require('./outstandingHelper').clearOutstandingCache?.(),
    () => require('./companyHelper').clearCompanyResolutionCache?.(),
    () => require('../services/inventoryDashboardService').clearInventoryCache?.(),
    () => require('../services/executiveDashboardService').clearExecutiveCache?.(),
    () => require('../services/partiesDashboardService').clearPartiesCache?.(),
    () => require('../services/vyapaarCreditService').clearCache?.(),
    () => require('../services/masterCacheService').clearAll?.(),
    () => require('../routes/cfoDashboardRoutes').clearCfoCache?.()
  ];
  for (const fn of clearCalls) {
    try { fn(); } catch (_) {}
  }

  if (options.optimizeDb !== false) {
    try {
      const prisma = getSharedPrisma();
      if (prisma && typeof prisma.$queryRawUnsafe === 'function') {
        Promise.resolve(prisma.$queryRawUnsafe('PRAGMA optimize;')).catch(() => {});
      }
    } catch (_) {}
  }
}

/**
 * Lazily pre-warms core analytics caches in the background after sync/startup
 * so first dashboard open hits warm RAM.
 */
function prewarmCompanyDashboards(companyId = null, financialYearId = null) {
  const timer = setTimeout(async () => {
    try {
      const prisma = getSharedPrisma();
      let compId = companyId;
      let fyId = financialYearId;
      if (!compId || !fyId) {
        const fy = await prisma.financialYear.findFirst({
          orderBy: { startDate: 'desc' },
          select: { id: true, companyId: true }
        });
        if (!compId) compId = fy?.companyId || null;
        if (!fyId) fyId = fy?.id || null;
      }
      if (!compId || !fyId) return;

      const { calculateCashAndBankBalances } = require('./cashHelper');
      const { calculateOutstandingBalances } = require('./outstandingHelper');
      const inventoryService = require('../services/inventoryDashboardService');
      const executiveService = require('../services/executiveDashboardService');

      const allFys = await prisma.financialYear.findMany({
        where: { companyId: compId },
        orderBy: { startDate: 'asc' },
        select: { id: true }
      });
      const cumFys = allFys.map(f => f.id);
      const rawFyWhere = `v.financialYearId IN ('${fyId}')`;

      await calculateCashAndBankBalances(prisma, compId, cumFys).catch(() => {});
      await calculateOutstandingBalances(prisma, compId, [fyId]).catch(() => {});
      await executiveService.getExecutiveDashboard(fyId, compId, rawFyWhere, cumFys).catch(() => {});
      await inventoryService.getInventoryDashboard(compId, fyId, {}).catch(() => {});
    } catch (_) {}
  }, 300);
  if (typeof timer.unref === 'function') timer.unref();
}

module.exports = {
  getOrCompute,
  invalidateAllCaches,
  prewarmCompanyDashboards,
  getSyncVersion,
  getCacheStats
};

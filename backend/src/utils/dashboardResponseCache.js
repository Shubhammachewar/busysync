'use strict';

/**
 * Fast in-memory TTL response cache for read-only heavy dashboard GET endpoints.
 * Automatically invalidated when SyncEngine commits new/updated vouchers or masters.
 */
const CACHE_TTL_MS = 20000;
const MAX_CACHE_ENTRIES = 150;
const cache = new Map();

const CACHEABLE_PREFIXES = [
  '/executive',
  '/sales',
  '/purchase',
  '/inventory',
  '/outstanding',
  '/customers',
  '/suppliers',
  '/pnl',
  '/balance-sheet',
  '/cashflow',
  '/gst',
  '/item-analytics'
];

function isCacheablePath(pathStr) {
  if (!pathStr) return false;
  return CACHEABLE_PREFIXES.some(prefix => pathStr === prefix || pathStr.startsWith(prefix + '?'));
}

function invalidateDashboardResponseCache() {
  cache.clear();
}

function dashboardCacheMiddleware(ttlMs = CACHE_TTL_MS) {
  return (req, res, next) => {
    if (req.method !== 'GET' || !isCacheablePath(req.path)) {
      return next();
    }
    if (req.query?.noCache === '1' || req.headers['x-no-cache']) {
      return next();
    }

    const compId = req.resolved?.companyId || 'all';
    const fyId = req.resolved?.financialYearId || 'all';
    const key = `${compId}:::${fyId}:::${req.originalUrl}`;

    const hit = cache.get(key);
    if (hit && Date.now() - hit.timestamp < ttlMs) {
      res.setHeader('X-BusySync-Cache', 'HIT');
      return res.json(hit.payload);
    }

    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300 && body !== undefined) {
        if (cache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey !== undefined) cache.delete(oldestKey);
        }
        cache.set(key, { timestamp: Date.now(), payload: body });
      }
      res.setHeader('X-BusySync-Cache', 'MISS');
      return origJson(body);
    };

    return next();
  };
}

module.exports = {
  dashboardCacheMiddleware,
  invalidateDashboardResponseCache
};

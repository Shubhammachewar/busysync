'use strict';

const EventEmitter = require('events');

/**
 * BusySync High-Performance In-Memory Item & Price Cache
 * 
 * Features:
 * 1. Fast sub-millisecond retrieval of item prices and master lists.
 * 2. Event-driven immediate invalidation on any price update, voucher save, or delta sync.
 * 3. In-place price patching so POS checkouts see updated prices immediately (<1ms).
 * 4. Company-isolated caching to prevent multi-tenant data leaks.
 */
class BusyItemCacheService extends EventEmitter {
  constructor() {
    super();
    // companyCode -> { timestamp: number, data: { [itemCode]: { Code, D1, D2, D3, D4 } } }
    this.priceCaches = new Map();

    // cacheKey -> { timestamp: number, items: Array, groups: Array, count: number }
    this.enrichedItemsCaches = new Map();

    // In-memory quick lookup indices: companyCode -> Map(itemCode -> itemObj)
    this.itemIndices = new Map();

    // Default maximum TTL: 5 minutes (invalidation events clear it much sooner)
    this.defaultTtlMs = 5 * 60 * 1000;
  }

  _normalizeCode(companyCode) {
    return String(companyCode || 'COMP0001').trim().toUpperCase();
  }

  /**
   * Get cached BDS prices for a company
   */
  getPriceMap(companyCode) {
    const key = this._normalizeCode(companyCode);
    const entry = this.priceCaches.get(key);
    if (!entry) return null;

    const age = Date.now() - entry.timestamp;
    if (age > this.defaultTtlMs) {
      this.priceCaches.delete(key);
      return null;
    }
    return entry.data;
  }

  /**
   * Store BDS prices for a company
   */
  setPriceMap(companyCode, priceMap) {
    const key = this._normalizeCode(companyCode);
    this.priceCaches.set(key, {
      timestamp: Date.now(),
      data: priceMap || {}
    });
  }

  /**
   * Instantly patch price for a single item in the in-memory cache
   */
  patchItemPrice(companyCode, itemCode, { salePrice, mrp, purchasePrice, hsnCode } = {}) {
    if (!itemCode) return;
    const key = this._normalizeCode(companyCode);
    const sCode = String(itemCode);

    // 1. Update Price Cache entry
    let priceEntry = this.priceCaches.get(key);
    if (!priceEntry) {
      priceEntry = { timestamp: Date.now(), data: {} };
      this.priceCaches.set(key, priceEntry);
    }
    const currentPrice = priceEntry.data[sCode] || { Code: itemCode };
    if (salePrice !== undefined && salePrice !== '') currentPrice.D2 = parseFloat(salePrice) || 0;
    if (purchasePrice !== undefined && purchasePrice !== '') currentPrice.D3 = parseFloat(purchasePrice) || 0;
    if (mrp !== undefined && mrp !== '') currentPrice.D4 = parseFloat(mrp) || 0;
    if (hsnCode !== undefined && hsnCode !== '') currentPrice.HSNCode = String(hsnCode);
    priceEntry.data[sCode] = currentPrice;
    priceEntry.timestamp = Date.now();

    // 2. Invalidate enriched lists so next request re-enriches with new pricing
    this.invalidateEnrichedItems(key);

    this.emit('price_updated', { companyCode: key, itemCode: sCode, salePrice, mrp, purchasePrice });
  }

  /**
   * Get cached enriched items response
   */
  getEnrichedItems(companyId, fyId, group, search) {
    // If a search query is passed, do not serve entire cache directly to allow accurate filtering
    if (search && search.trim().length > 0) return null;

    const key = `${companyId || 'all'}_${fyId || 'all'}_${group || 'ALL'}`;
    const entry = this.enrichedItemsCaches.get(key);
    if (!entry) return null;

    if (Date.now() - entry.timestamp > this.defaultTtlMs) {
      this.enrichedItemsCaches.delete(key);
      return null;
    }
    return entry;
  }

  /**
   * Store enriched items response in cache
   */
  setEnrichedItems(companyId, fyId, group, items, groups) {
    const key = `${companyId || 'all'}_${fyId || 'all'}_${group || 'ALL'}`;
    this.enrichedItemsCaches.set(key, {
      timestamp: Date.now(),
      items: items || [],
      groups: groups || [],
      count: (items || []).length
    });
  }

  /**
   * Clear enriched item lists for a company or all companies
   */
  invalidateEnrichedItems(companyKey) {
    if (!companyKey) {
      this.enrichedItemsCaches.clear();
      return;
    }
    const prefix = String(companyKey).trim();
    for (const k of this.enrichedItemsCaches.keys()) {
      if (k.startsWith(prefix) || k.includes(prefix)) {
        this.enrichedItemsCaches.delete(k);
      }
    }
  }

  /**
   * Comprehensive Event-Driven Cache Invalidation
   * Called on:
   * - /item/update-price
   * - /items/bulk-price-update
   * - /item/modify or /item/create
   * - /voucher/sales-bill, purchase-bill, stock-transfer
   * - BDS Watcher delta sync completion
   */
  invalidateCompany(companyCode, companyId) {
    const codeKey = companyCode ? this._normalizeCode(companyCode) : null;
    if (codeKey) {
      this.priceCaches.delete(codeKey);
      this.itemIndices.delete(codeKey);
    } else {
      this.priceCaches.clear();
      this.itemIndices.clear();
    }

    if (companyId) {
      this.invalidateEnrichedItems(companyId);
    }
    if (codeKey) {
      this.invalidateEnrichedItems(codeKey);
    }
    // Also clear general keys
    this.invalidateEnrichedItems('all');

    this.emit('invalidated', { companyCode: codeKey, companyId });
  }

  /**
   * Get telemetry stats
   */
  getStats() {
    return {
      priceCacheCompanies: Array.from(this.priceCaches.keys()),
      enrichedListEntries: this.enrichedItemsCaches.size,
      ttlMs: this.defaultTtlMs
    };
  }
}

const busyItemCache = new BusyItemCacheService();
module.exports = busyItemCache;


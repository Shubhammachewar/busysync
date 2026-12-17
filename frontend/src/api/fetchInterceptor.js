// Global Fetch Interceptor to inject JWT Auth Token, financialYearId, fyId, companyId,
// and smart client-side GET response caching / in-flight deduplication across all pages.
const originalFetch = window.fetch;

const API_GET_CACHE_TTL_MS = 45000;
const API_GET_CACHE_MAX_ENTRIES = 120;
const apiGetCache = new Map();
const apiInFlightGet = new Map();
let lastCacheContextKey = '';

function clearApiGetCache() {
  apiGetCache.clear();
}

if (typeof window !== 'undefined') {
  window.__busysyncClearApiCache = clearApiGetCache;
  window.addEventListener('busysync:clear-api-cache', clearApiGetCache);
}

const VOLATILE_GET_PATTERNS = [
  '/status', '/logs', '/terminal-logs', '/qr', '/health', '/progress',
  '/live', '/queue', '/audit', '/backup/list', '/sync/', '/auth/me',
  '/whatsapp/', '/pdf', '/export', '/download', '/erp-autoshare/',
  '/messages/', '/reminders/'
];

function isCacheableApiGet(url, options) {
  if (!url || !url.includes('/api/')) return false;
  const method = String(options?.method || 'GET').toUpperCase();
  if (method !== 'GET') return false;
  if (options?.cache === 'no-store' || options?.cache === 'no-cache') return false;
  if (options?.headers) {
    const h = options.headers;
    const noCache = h instanceof Headers
      ? (h.get('x-no-cache') || h.get('cache-control'))
      : (!Array.isArray(h) ? (h['x-no-cache'] || h['X-No-Cache']) : false);
    if (noCache) return false;
  }
  const lower = url.toLowerCase();
  return !VOLATILE_GET_PATTERNS.some(p => lower.includes(p));
}

function makeCachedResponse(entry) {
  return new Response(entry.bodyText, {
    status: entry.status,
    statusText: entry.statusText,
    headers: new Headers(entry.headersList)
  });
}

window.fetch = async function (resource, config = {}) {
  let url = typeof resource === 'string' ? resource : (resource && resource.url ? resource.url : null);
  let options = { ...config };
  let companyId = null;
  let fyId = null;
  let adminToken = null;

  if (url && url.includes('/api/')) {
    // 1. Inject Authentication Token if available
    adminToken = localStorage.getItem('busysync_token');
    const supplierToken = sessionStorage.getItem('supplier_token');

    // Pick appropriate token
    const token = (url.includes('/api/supplier/') && supplierToken) ? supplierToken : adminToken;

    if (token) {
      if (!options.headers) {
        options.headers = {};
      }

      if (options.headers instanceof Headers) {
        if (!options.headers.has('Authorization')) {
          options.headers.set('Authorization', `Bearer ${token}`);
        }
      } else if (Array.isArray(options.headers)) {
        const hasAuth = options.headers.some(([k]) => k.toLowerCase() === 'authorization');
        if (!hasAuth) {
          options.headers.push(['Authorization', `Bearer ${token}`]);
        }
      } else {
        if (!options.headers['Authorization'] && !options.headers['authorization']) {
          options.headers['Authorization'] = `Bearer ${token}`;
        }
      }
    }

    // 2. Inject Company & Financial Year context for ERP queries via HTTP Headers & Query Params
    companyId = sessionStorage.getItem('selectedCompanyId') || localStorage.getItem('selectedCompanyId');
    fyId = sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId');

    const ctxKey = `${companyId || ''}::${fyId || ''}`;
    if (ctxKey !== lastCacheContextKey) {
      lastCacheContextKey = ctxKey;
      apiGetCache.clear();
    }

    if (companyId) {
      if (!options.headers) {
        options.headers = {};
      }

      if (options.headers instanceof Headers) {
        if (!options.headers.has('X-Company-Id')) options.headers.set('X-Company-Id', companyId);
        if (fyId && fyId !== 'all' && !options.headers.has('X-Fy-Id')) options.headers.set('X-Fy-Id', fyId);
      } else if (Array.isArray(options.headers)) {
        if (!options.headers.some(([k]) => k.toLowerCase() === 'x-company-id')) {
          options.headers.push(['X-Company-Id', companyId]);
        }
        if (fyId && fyId !== 'all' && !options.headers.some(([k]) => k.toLowerCase() === 'x-fy-id')) {
          options.headers.push(['X-Fy-Id', fyId]);
        }
      } else {
        if (!options.headers['X-Company-Id'] && !options.headers['x-company-id']) {
          options.headers['X-Company-Id'] = companyId;
        }
        if (fyId && fyId !== 'all' && !options.headers['X-Fy-Id'] && !options.headers['x-fy-id']) {
          options.headers['X-Fy-Id'] = fyId;
        }
      }
    }

    // 3. Inject URL query params on API endpoints
    const isPublicAuthOrPassbook = url.includes('/api/auth/login') || url.includes('/api/auth/supplier') || url.includes('/api/passbook');
    if (!isPublicAuthOrPassbook) {
      try {
        const parsedUrl = new URL(url, window.location.origin);
        let modified = false;

        if (companyId && !parsedUrl.searchParams.has('companyId') && !url.includes('/api/auth/login') && !url.includes('/api/auth/supplier')) {
          parsedUrl.searchParams.set('companyId', companyId);
          modified = true;
        }
        if (fyId && fyId !== 'all' && fyId !== 'ALL' && !url.includes('/api/auth/login') && !url.includes('/api/auth/supplier')) {
          if (!parsedUrl.searchParams.has('financialYearId')) {
            parsedUrl.searchParams.set('financialYearId', fyId);
            modified = true;
          }
          if (!parsedUrl.searchParams.has('fyId')) {
            parsedUrl.searchParams.set('fyId', fyId);
            modified = true;
          }
        }

        if (modified) {
          url = parsedUrl.toString();
          if (typeof resource === 'string') {
            resource = url;
          } else if (typeof Request !== 'undefined' && resource instanceof Request) {
            resource = new Request(url, options);
          }
        }
      } catch {}
    }
  }

  const method = String(options?.method || 'GET').toUpperCase();
  if (url && url.includes('/api/') && method !== 'GET') {
    // Any API mutation invalidates cached read views immediately
    apiGetCache.clear();
  }

  let response;
  const cacheable = isCacheableApiGet(url, options);
  const cacheKey = cacheable ? `${companyId || ''}::${fyId || ''}::${url}` : null;

  if (cacheable && cacheKey) {
    const now = Date.now();
    const cached = apiGetCache.get(cacheKey);
    if (cached && (now - cached.timestamp < API_GET_CACHE_TTL_MS)) {
      return hardenResponse(makeCachedResponse(cached), url);
    }

    if (apiInFlightGet.has(cacheKey)) {
      const sharedEntry = await apiInFlightGet.get(cacheKey);
      if (sharedEntry && !sharedEntry.rawResponse) {
        return hardenResponse(makeCachedResponse(sharedEntry), url);
      }
      return originalFetch.call(this, resource, options).then(res => hardenResponse(res, url));
    }

    const fetchPromise = (async () => {
      const res = await originalFetch.call(this, resource, options);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        const bodyText = await res.clone().text();
        const entry = {
          timestamp: Date.now(),
          bodyText,
          status: res.status,
          statusText: res.statusText,
          headersList: Array.from(res.headers.entries())
        };
        apiGetCache.set(cacheKey, entry);
        if (apiGetCache.size > API_GET_CACHE_MAX_ENTRIES) {
          const oldest = apiGetCache.keys().next().value;
          if (oldest !== undefined) apiGetCache.delete(oldest);
        }
        return entry;
      }
      return { rawResponse: res };
    })();

    apiInFlightGet.set(cacheKey, fetchPromise);
    try {
      const result = await fetchPromise;
      if (result && result.rawResponse) {
        response = result.rawResponse;
      } else if (result) {
        response = makeCachedResponse(result);
      } else {
        response = await originalFetch.call(this, resource, options);
      }
    } finally {
      apiInFlightGet.delete(cacheKey);
    }
  } else {
    response = await originalFetch.call(this, resource, options);
  }

  // 3. Handle Token Expiration on Protected Routes
  if (response.status === 401 && url && url.includes('/api/')) {
    const isPublic = 
      url.includes('/api/auth/login') || 
      url.includes('/api/auth/companies') ||
      url.includes('/api/auth/supplier') || 
      url.includes('/api/passbook') ||
      url.includes('/api/license/');
    const isMeCheck = url.includes('/api/auth/me');

    if (!isPublic && !isMeCheck && adminToken) {
      console.warn('[FetchInterceptor] 401 Unauthorized encountered on protected API. Session expired.');
      // Dispatch custom event for UI reaction
      window.dispatchEvent(new CustomEvent('busysync:auth-expired'));
    }
  }

  // 4. In Demo Presentation Mode: Mask party names, customer names, phones & addresses
  const isDemo = localStorage.getItem('busysync_demo_mode') === 'true';
  if (isDemo && response.ok && url && url.includes('/api/') && !url.includes('/api/auth/demo-log')) {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        const rawJson = await response.clone().json();
        const masked = maskDemoData(rawJson);
        const demoResponse = new Response(JSON.stringify(masked), {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers
        });
        return hardenResponse(demoResponse, url);
      } catch (_) {
        // Fallback to original response on clone/json error
      }
    }
  }

  return hardenResponse(response, url);
};

// Harden Response against Unexpected token '<' ("<!DOCTYPE ...") JSON parsing crashes
function hardenResponse(response, url) {
  if (!response) return response;

  let cachedTextPromise = null;
  const originalText = response.text ? response.text.bind(response) : null;

  const getText = () => {
    if (!cachedTextPromise && originalText) {
      cachedTextPromise = originalText();
    }
    return cachedTextPromise || Promise.resolve('');
  };

  const safeJson = async function () {
    try {
      const text = await getText();
      const trimmed = (text || '').trim();

      if (!trimmed) {
        return {};
      }

      // Check if response contains HTML tags, <!DOCTYPE, or error HTML page
      const lower = trimmed.toLowerCase();
      if (trimmed.startsWith('<') || lower.startsWith('<!doctype') || lower.startsWith('<html') || lower.startsWith('<pre')) {
        const errorMsg = response.status === 404
          ? `API route not found (404): ${url || ''}`
          : (response.status >= 500
            ? `Server error (${response.status} ${response.statusText || 'Error'}). Please check backend status.`
            : `Server returned non-JSON HTML response (${response.status} ${response.statusText || ''}).`);

        console.warn(`[FetchInterceptor] HTML response intercepted from ${url || 'API'} (${response.status}):`, trimmed.slice(0, 140));

        return {
          success: false,
          error: errorMsg,
          message: errorMsg,
          status: response.status,
          statusText: response.statusText,
          isHtmlFallback: true,
          htmlSnippet: trimmed.slice(0, 160)
        };
      }

      return JSON.parse(text);
    } catch (parseErr) {
      console.warn(`[FetchInterceptor] JSON parse failure from ${url || 'API'}:`, parseErr.message);
      return {
        success: false,
        error: `Invalid JSON response: ${parseErr.message}`,
        message: `Invalid JSON response: ${parseErr.message}`,
        status: response.status,
        statusText: response.statusText
      };
    }
  };

  const safeText = async function () {
    return await getText();
  };

  try {
    response.json = safeJson;
    response.text = safeText;
  } catch (_) {
    try {
      Object.defineProperty(response, 'json', { value: safeJson, configurable: true, writable: true });
      Object.defineProperty(response, 'text', { value: safeText, configurable: true, writable: true });
    } catch (__) {}
  }

  const originalClone = response.clone ? response.clone.bind(response) : null;
  if (originalClone) {
    response.clone = function () {
      const cloned = originalClone();
      return hardenResponse(cloned, url);
    };
  }

  return response;
}

// Helper: Recursively mask sensitive personal/party data for Demo presentations
function maskDemoData(val, key = '', parent = null) {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.map((item) => maskDemoData(item, key, val));
  }
  if (typeof val === 'object') {
    const res = {};
    for (const [k, v] of Object.entries(val)) {
      res[k] = maskDemoData(v, k, val);
    }
    return res;
  }
  if (typeof val === 'string') {
    const lk = key.toLowerCase();
    // Specific customer / party / account name fields
    if (['partyname', 'customername', 'suppliername', 'accountname', 'patientname', 'doctorname', 'contactperson', 'ownername'].includes(lk)) {
      return 'Party ****';
    }
    if (lk === 'name') {
      // Preserve company identity
      if (parent && (parent.companyCode || parent.databaseVersion || parent.totalFinancialYears !== undefined)) {
        return val;
      }
      // Preserve product items / formulation / SKU info
      if (parent && (parent.itemCode || parent.partNumber || parent.stock !== undefined || parent.sku || parent.isItem || parent.mfgMonth !== undefined || parent.unit || parent.scmCode)) {
        return val;
      }
      // If customer / party / vendor entity
      if (parent && (parent.accountCode || parent.mobileNo || parent.rfmTier || parent.creditLimit !== undefined || parent.partyCode || parent.supplierCode || parent.totalSales !== undefined || parent.outstanding !== undefined)) {
        return 'Party ****';
      }
    }
    // Phone numbers & mobiles
    if (['mobileno', 'mobile', 'phone', 'phoneno', 'contactno', 'whatsappno'].includes(lk)) {
      return '****';
    }
    // GSTIN & PAN
    if (['gstin', 'panno', 'aadhaarno', 'taxid'].includes(lk)) {
      return '****';
    }
    // Addresses
    if (['patientaddress', 'shippingaddress'].includes(lk)) {
      return 'Station ****';
    }
    return val;
  }
  return val;
}


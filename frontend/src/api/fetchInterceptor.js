// Global Fetch Interceptor to inject JWT Auth Token, financialYearId, fyId, and companyId
const originalFetch = window.fetch;

window.fetch = async function (resource, config = {}) {
  let url = typeof resource === 'string' ? resource : (resource && resource.url ? resource.url : null);
  let options = { ...config };

  if (url && url.includes('/api/')) {
    // 1. Inject Authentication Token if available
    const adminToken = localStorage.getItem('busysync_token');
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
    const companyId = sessionStorage.getItem('selectedCompanyId') || localStorage.getItem('selectedCompanyId');
    const fyId = sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId');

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

        if (companyId && !parsedUrl.searchParams.has('companyId') && !url.includes('/api/auth/')) {
          parsedUrl.searchParams.set('companyId', companyId);
          modified = true;
        }
        if (fyId && fyId !== 'all' && fyId !== 'ALL' && !url.includes('/api/auth/')) {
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

  const response = await originalFetch.call(this, resource, options);

  // 3. Handle Token Expiration on Protected Routes
  if (response.status === 401 && url && url.includes('/api/')) {
    const isPublic = url.includes('/api/auth/login') || url.includes('/api/auth/supplier') || url.includes('/api/passbook');
    const isMeCheck = url.includes('/api/auth/me');

    if (!isPublic && !isMeCheck) {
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
        return new Response(JSON.stringify(masked), {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers
        });
      } catch (_) {
        // Fallback to original response on clone/json error
      }
    }
  }

  return response;
};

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


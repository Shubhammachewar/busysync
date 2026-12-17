const { PrismaClient } = require('@prisma/client');

const resolutionCache = new Map();
const RESOLUTION_TTL = 15000;

function clearCompanyResolutionCache() {
  resolutionCache.clear();
}

/**
 * Resolves companyId (UUID or companyCode) and financialYearId (or fyId)
 * to standard Prisma filter objects and resolved IDs.
 * Inspects all possible incoming locations: source object, HTTP headers, query, body, user context, and fallbackReq.
 */
async function resolveCompanyAndFy(prisma, source = {}, fallbackReq = null) {
  const reqObj = source || {};
  const reqFallback = fallbackReq || {};

  // Extract rawCompanyId across headers, query, body, user, and direct properties
  const rawCompanyId = 
    reqObj.companyId ||
    reqObj.companyCode ||
    (reqObj.headers && (reqObj.headers['x-company-id'] || reqObj.headers['x-company-code'] || reqObj.headers['companyid'])) ||
    (reqObj.query && (reqObj.query.companyId || reqObj.query.companyCode)) ||
    (reqObj.body && (reqObj.body.companyId || reqObj.body.companyCode)) ||
    (reqObj.user && reqObj.user.selectedCompanyId) ||
    (reqFallback.headers && (reqFallback.headers['x-company-id'] || reqFallback.headers['x-company-code'] || reqFallback.headers['companyid'])) ||
    (reqFallback.query && (reqFallback.query.companyId || reqFallback.query.companyCode)) ||
    (reqFallback.body && (reqFallback.body.companyId || reqFallback.body.companyCode)) ||
    (reqFallback.user && reqFallback.user.selectedCompanyId) ||
    '';

  // Extract rawFyId across headers, query, body, and direct properties
  const rawFyId = 
    reqObj.financialYearId ||
    reqObj.fyId ||
    (reqObj.headers && (reqObj.headers['x-fy-id'] || reqObj.headers['financialyearid'])) ||
    (reqObj.query && (reqObj.query.financialYearId || reqObj.query.fyId)) ||
    (reqObj.body && (reqObj.body.financialYearId || reqObj.body.fyId)) ||
    (reqFallback.headers && (reqFallback.headers['x-fy-id'] || reqFallback.headers['financialyearid'])) ||
    (reqFallback.query && (reqFallback.query.financialYearId || reqFallback.query.fyId)) ||
    (reqFallback.body && (reqFallback.body.financialYearId || reqFallback.body.fyId)) ||
    '';

  const cacheKey = `${String(rawCompanyId).trim()}:::${String(rawFyId).trim()}`;

  const cached = resolutionCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < RESOLUTION_TTL)) {
    return cached.data;
  }

  let company = null;
  let companyId = null;
  let companyCode = null;
  let companyFyIds = [];

  if (rawCompanyId) {
    company = await prisma.company.findFirst({
      where: {
        OR: [
          { id: String(rawCompanyId) },
          { companyCode: String(rawCompanyId) }
        ]
      },
      include: {
        financialYears: { select: { id: true } }
      }
    });

    if (company) {
      companyId = company.id;
      companyCode = company.companyCode;
      companyFyIds = company.financialYears.map(fy => fy.id);
    } else {
      companyId = String(rawCompanyId);
    }
  }

  // If no company explicit in request, check active company in SyncSettings (BDS Target)
  if (!company && prisma.syncSettings?.findFirst) {
    const syncSettings = await prisma.syncSettings.findFirst().catch(() => null);
    if (syncSettings?.targetCompanyCode && prisma.company?.findFirst) {
      company = await prisma.company.findFirst({
        where: {
          OR: [
            { id: String(syncSettings.targetCompanyCode) },
            { companyCode: String(syncSettings.targetCompanyCode) }
          ]
        },
        include: {
          financialYears: { select: { id: true } }
        }
      });

      if (company) {
        companyId = company.id;
        companyCode = company.companyCode;
        companyFyIds = company.financialYears.map(fy => fy.id);
      }
    }
  }

  // Fallback to default company with active voucher data if company is still not resolved
  if (!company && prisma.company?.findMany) {
    const companies = await prisma.company.findMany({
      include: {
        financialYears: {
          select: { id: true, _count: { select: { vouchers: true } } }
        }
      }
    }).catch(() => []);

    if (companies.length > 0) {
      companies.sort((a, b) => {
        const vA = a.financialYears.reduce((sum, fy) => sum + (fy._count?.vouchers || 0), 0);
        const vB = b.financialYears.reduce((sum, fy) => sum + (fy._count?.vouchers || 0), 0);
        return vB - vA;
      });
      company = companies[0];
      companyId = company.id;
      companyCode = company.companyCode;
      companyFyIds = company.financialYears.map(fy => fy.id);
    }
  }

  let financialYearId = (rawFyId && rawFyId !== 'all' && rawFyId !== 'ALL') ? String(rawFyId) : null;

  // Safety net: If financialYearId does not belong to the resolved company's FYs, invalidate it
  if (financialYearId && companyFyIds.length > 0 && !companyFyIds.includes(financialYearId)) {
    financialYearId = null;
  }

  const accountWhere = companyId ? { companyId } : { companyId: 'NO_COMPANY_MATCH' };
  const itemWhere = companyId ? { companyId } : { companyId: 'NO_COMPANY_MATCH' };
  const batchWhere = companyId ? { companyId } : { companyId: 'NO_COMPANY_MATCH' };

  let voucherWhere = {};
  if (financialYearId) {
    voucherWhere.financialYearId = financialYearId;
  } else if (companyFyIds.length > 0) {
    voucherWhere.financialYearId = { in: companyFyIds };
  } else if (companyId) {
    voucherWhere.financialYear = { companyId };
  } else {
    voucherWhere.financialYearId = 'NO_COMPANY_MATCH';
  }

  const result = {
    company,
    companyId,
    companyCode,
    financialYearId,
    companyFyIds,
    accountWhere,
    itemWhere,
    batchWhere,
    voucherWhere
  };

  resolutionCache.set(cacheKey, { timestamp: Date.now(), data: result });
  return result;
}

async function resolvePrimaryCompanyCode(prisma, preferredCode = null) {
  if (preferredCode && String(preferredCode).trim()) {
    return String(preferredCode).trim();
  }
  try {
    if (prisma?.syncSettings?.findFirst) {
      const settings = await prisma.syncSettings.findFirst({ select: { targetCompanyCode: true } }).catch(() => null);
      if (settings?.targetCompanyCode) return settings.targetCompanyCode;
    }
    if (prisma?.company?.findFirst) {
      const comp = await prisma.company.findFirst({
        where: { companyCode: { not: 'DEMO_CORP' } },
        orderBy: { createdAt: 'asc' },
        select: { companyCode: true }
      }).catch(() => null);
      if (comp?.companyCode) return comp.companyCode;
    }
  } catch (_) {}
  return '';
}

module.exports = { resolveCompanyAndFy, clearCompanyResolutionCache, resolvePrimaryCompanyCode };

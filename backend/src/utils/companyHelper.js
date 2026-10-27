const { PrismaClient } = require('@prisma/client');

/**
 * Resolves companyId (UUID or companyCode) and financialYearId (or fyId)
 * to standard Prisma filter objects and resolved IDs.
 */
async function resolveCompanyAndFy(prisma, source = {}) {
  const reqObj = source || {};
  let rawCompanyId = reqObj.companyId || reqObj.companyCode || null;
  let rawFyId = reqObj.financialYearId || reqObj.fyId || null;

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

  // Fallback to default company with active voucher data if company is not resolved
  if (!company) {
    const companies = await prisma.company.findMany({
      include: {
        financialYears: {
          select: { id: true, _count: { select: { vouchers: true } } }
        }
      }
    });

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

  const accountWhere = companyId ? { companyId } : {};
  const itemWhere = companyId ? { companyId } : {};
  const batchWhere = companyId ? { companyId } : {};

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

  return {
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
}

module.exports = { resolveCompanyAndFy };

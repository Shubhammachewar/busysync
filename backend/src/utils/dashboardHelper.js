const { resolveCleanAddress } = require('./addressHelper');

function parseDateRangeFilter(reqQuery, resolved = null) {
  const { duration, startDate, endDate } = reqQuery || {};
  const filter = {};
  const now = new Date();
  const dUpper = String(duration || '').toUpperCase();
  
  if (dUpper === 'TODAY') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'YESTERDAY') {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const start = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 0, 0, 0, 0);
    const end = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_7_DAYS' || dUpper === 'LAST_7') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_30_DAYS' || dUpper === 'LAST_30') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'THIS_MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_3M' || dUpper === 'LAST_3_MONTHS') {
    const start = new Date(now);
    start.setMonth(now.getMonth() - 3);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_6M' || dUpper === 'LAST_6_MONTHS') {
    const start = new Date(now);
    start.setMonth(now.getMonth() - 6);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'THIS_YEAR' || dUpper === 'THIS_FY') {
    const curYr = now.getFullYear();
    const startYr = now.getMonth() >= 3 ? curYr : curYr - 1;
    const start = new Date(startYr, 3, 1, 0, 0, 0, 0);
    const end = new Date(startYr + 1, 2, 31, 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if ((dUpper === 'CUSTOM' || !duration || dUpper === '') && (startDate || endDate)) {
    const dateRange = {};
    if (startDate && typeof startDate === 'string' && startDate.trim()) {
      const cleanStart = startDate.trim();
      let sDate;
      if (cleanStart.length === 10 && cleanStart.includes('-')) {
        const [y, m, d] = cleanStart.split('-').map(Number);
        sDate = new Date(y, m - 1, d, 0, 0, 0, 0);
      } else {
        sDate = new Date(cleanStart);
      }
      if (!isNaN(sDate.getTime())) {
        dateRange.gte = sDate;
      }
    }
    if (endDate && typeof endDate === 'string' && endDate.trim()) {
      const cleanEnd = endDate.trim();
      let eDate;
      if (cleanEnd.length === 10 && cleanEnd.includes('-')) {
        const [y, m, d] = cleanEnd.split('-').map(Number);
        eDate = new Date(y, m - 1, d, 23, 59, 59, 999);
      } else {
        eDate = new Date(cleanEnd);
      }
      if (!isNaN(eDate.getTime())) {
        dateRange.lte = eDate;
      }
    }
    if (Object.keys(dateRange).length > 0) {
      filter.date = dateRange;
    }
  }

  const compId = (resolved && resolved.companyId) || (reqQuery && (reqQuery.companyId || reqQuery.companyCode));
  const compFyIds = (resolved && resolved.companyFyIds) || [];
  let fyId = (reqQuery && (reqQuery.financialYearId || reqQuery.fyId)) || (resolved && resolved.financialYearId);

  // Validate that requested fyId actually belongs to this company
  if (fyId && compFyIds.length > 0 && !compFyIds.includes(fyId)) {
    fyId = null;
  }

  if (fyId && fyId !== 'all' && fyId !== 'ALL') {
    filter.financialYearId = fyId;
  } else if (compFyIds.length > 0) {
    filter.financialYearId = { in: compFyIds };
  } else if (compId) {
    filter.financialYear = { companyId: compId };
  } else {
    filter.financialYearId = 'NO_COMPANY_MATCH';
  }

  return filter;
}

function resolveParty(vch, accountMap) {
  const isInvalidParty = (acc) => {
    if (!acc) return true;
    const n = (acc.name || '').toLowerCase().trim();
    const g = (acc.group || '').toLowerCase().trim();
    const p = (acc.parentGrp || '').toString().trim();
    if (p === '2303' || g.includes('duties & taxes') || g.includes('duties and taxes') || g.includes('sales account') || g.includes('purchase account')) return true;
    return (
      n.includes('sgst') ||
      n.includes('cgst') ||
      n.includes('igst') ||
      n.includes('gst output') ||
      n.includes('gst input') ||
      n.includes('sales tax') ||
      n.includes('rounded off') ||
      n.includes('round off') ||
      n.includes('freight') ||
      n.includes('frieght') ||
      n.includes('discount') ||
      n.includes('packing charge') ||
      n.includes('insurance charge') ||
      n.startsWith('sales ') ||
      n === 'sales' ||
      n.startsWith('purchase ') ||
      n === 'purchase'
    );
  };

  const isCreditParty = vch.type === 'PURCHASE' || vch.type === 'PURCHASE_RETURN' || vch.type === 'SALES_RETURN';
  const primaryCode = isCreditParty ? vch.accountCode2 : vch.accountCode;
  const secondaryCode = isCreditParty ? vch.accountCode : vch.accountCode2;

  let partyAcc = null;
  if (primaryCode && accountMap.has(primaryCode) && !isInvalidParty(accountMap.get(primaryCode))) {
    partyAcc = accountMap.get(primaryCode);
  } else if (secondaryCode && accountMap.has(secondaryCode) && !isInvalidParty(accountMap.get(secondaryCode))) {
    partyAcc = accountMap.get(secondaryCode);
  } else if (primaryCode && accountMap.has(primaryCode)) {
    partyAcc = accountMap.get(primaryCode);
  } else if (secondaryCode && accountMap.has(secondaryCode)) {
    partyAcc = accountMap.get(secondaryCode);
  }

  let rawName = (vch.partyName && vch.partyName.trim()) || '';
  if (rawName) {
    const rLower = rawName.toLowerCase();
    if (
      rLower.includes('sgst') || 
      rLower.includes('cgst') || 
      rLower.includes('igst') || 
      rLower.includes('gst output') || 
      rLower.includes('sales tax') || 
      rLower.includes('sales account') || 
      rLower.includes('purchase account') ||
      rLower.includes('freight') ||
      rLower.includes('frieght') ||
      rLower.includes('round off') ||
      rLower.includes('discount')
    ) {
      rawName = '';
    }
  }

  let name = '';
  if (rawName && rawName.toLowerCase() !== 'cash' && rawName.toLowerCase() !== 'cash sales' && rawName.toLowerCase() !== 'cash purchase') {
    name = rawName;
  } else if (partyAcc && !isInvalidParty(partyAcc) && partyAcc.name && partyAcc.name.toLowerCase() !== 'cash' && partyAcc.name.toLowerCase() !== 'cash sales' && partyAcc.name.toLowerCase() !== 'cash purchase') {
    name = partyAcc.name;
  } else {
    const isPurchase = vch.type === 'PURCHASE' || vch.type === 'PURCHASE_RETURN';
    const defaultFallback = isPurchase ? 'Cash Purchase' : 'Cash Sales';
    name = rawName || (partyAcc && !isInvalidParty(partyAcc) ? partyAcc.name : '') || defaultFallback;
  }

  const mobile  = (vch.mobileNo && vch.mobileNo.trim()) || (partyAcc?.mobileNo && partyAcc.mobileNo.trim()) || '';
  const isCashPartyAcc = partyAcc?.masterCode === '1' || (partyAcc?.parentGrp || '').toLowerCase().includes('cash');
  const address = resolveCleanAddress({
    accountAddress: !isCashPartyAcc ? partyAcc?.address : null,
    voucherAddress: vch.address,
    partyName: name
  });
  const parentGrp = partyAcc?.parentGrp || partyAcc?.group || (name.toLowerCase().includes('cash') ? 'Cash-in-hand' : 'General Account');
  return { name, mobileNo: mobile, address, accountCode: partyAcc?.masterCode || vch.accountCode || vch.accountCode2 || null, parentGrp };
}

const sanitizeId = (id) => String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');

function getRawFyWhere(req) {
  const resolved = req.resolved || {};
  const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || resolved.financialYearId;
  
  if (fyId && fyId !== 'all' && fyId !== 'ALL') {
    const cleanFyId = sanitizeId(fyId);
    return cleanFyId ? `v.financialYearId = '${cleanFyId}'` : '1=1';
  }
  
  if (resolved.companyFyIds && resolved.companyFyIds.length > 0) {
    const listStr = resolved.companyFyIds.map(id => `'${sanitizeId(id)}'`).filter(Boolean).join(',');
    return listStr ? `v.financialYearId IN (${listStr})` : '1=1';
  }
  
  if (resolved.companyId) {
    const cleanCompanyId = sanitizeId(resolved.companyId);
    return cleanCompanyId ? `v.financialYearId IN (SELECT id FROM FinancialYear WHERE companyId = '${cleanCompanyId}')` : '1=1';
  }

  return '1=1';
}


function isNonCustomerLedger(name, group, parentGrp) {
  const n = (name || '').toLowerCase().trim();
  const g = (group || '').toLowerCase().trim();
  const p = (parentGrp || '').toString().trim();

  if (p === '2301' || p === '2303' || p === '2304' || p === '2305') return true;
  if (g.includes('sales account') || g.includes('duties & taxes') || g.includes('duties and taxes') || g.includes('direct expenses') || g.includes('indirect expenses')) return true;

  if (!n) return false;

  if (
    n.startsWith('sales ') ||
    n === 'sales' ||
    n.startsWith('gst ') ||
    n.startsWith('output ') ||
    n.startsWith('input ') ||
    n.includes('sales of gst') ||
    n.includes('sales gst') ||
    n.includes('sales tax') ||
    n.includes('sales @') ||
    n.includes('sales 18%') ||
    n.includes('sales 5%') ||
    n.includes('sales 12%') ||
    n.includes('sales 28%') ||
    n.includes('sales local') ||
    n.includes('sales central') ||
    n.includes('sales exempt') ||
    n.includes('sales taxable') ||
    n.includes('sales a/c') ||
    n.includes('sales account') ||
    n.includes('sales return') ||
    n.includes('purchase a/c') ||
    n.includes('purchase account') ||
    n.includes('sgst') ||
    n.includes('cgst') ||
    n.includes('igst') ||
    n.includes('round off') ||
    n.includes('rounded off') ||
    n.includes('freight') ||
    n.includes('discount') ||
    n.includes('tcs') ||
    n.includes('tds')
  ) {
    return true;
  }

  return false;
}

module.exports = {
  isNonCustomerLedger,
  parseDateRangeFilter,
  resolveParty,
  sanitizeId,
  getRawFyWhere
};

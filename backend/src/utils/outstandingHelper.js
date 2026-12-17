const { getSharedPrisma } = require('./prismaClient');
const defaultPrisma = getSharedPrisma();
const { resolveCompanyAndFy } = require('./companyHelper');
const { roundCurrency } = require('./precisionMath');

const DEFAULT_PARTY_GROUPS = [
  'Farmer', 'Retailer', 'Company', 'Sundry Creditors', 'Company Employee',
  'Sundry Debtors', 'Sundry Debtors - Customers', 'Sundry Debtors - Retailers',
  'Creditors', 'Debtors', 'Suppliers', 'Customers', 'Parties', 'Vendors',
  'Trade Receivables', 'Trade Payables',
  '2268', '2306', '2307', '2308', '2428'
];

function isCashOrBank(acc) {
  if (!acc) return false;
  const code = String(acc.masterCode || '').trim();
  const name = String(acc.name || '').trim().toLowerCase();
  const grp = String(acc.parentGrp || '').trim().toLowerCase();
  return (
    code === '1' ||
    name === 'cash' ||
    name === 'cash a/c' ||
    name === 'cash account' ||
    name.startsWith('cash ') ||
    grp.includes('cash') ||
    grp.includes('bank')
  );
}

function isExcludedLedger(acc) {
  if (!acc) return true;
  if (isCashOrBank(acc)) return true;
  const grp = String(acc.parentGrp || '').trim().toLowerCase();
  const name = String(acc.name || '').trim().toLowerCase();
  return (
    grp.includes('expense') ||
    grp.includes('income') ||
    grp.includes('purchase') ||
    grp.includes('sale') ||
    grp.includes('tax') ||
    grp.includes('duties') ||
    grp.includes('stock') ||
    grp.includes('suspense') ||
    grp.includes('capital') ||
    grp.includes('profit') ||
    grp.includes('loss') ||
    grp.includes('fixed asset') ||
    grp.includes('investment') ||
    grp.includes('loan') ||
    grp.includes('deposit') ||
    grp.includes('provision') ||
    (grp === 'current assets' && !name.includes('debtor') && !name.includes('customer')) ||
    name.includes('round off') ||
    name.includes('diff.in opening') ||
    name.includes('gst')
  );
}

const outstandingCache = new Map();
const outstandingInFlight = new Map();
const CACHE_TTL_MS = 90000;
const yieldEventLoop = () => new Promise(resolve => setImmediate(resolve));

function clearOutstandingCache() {
  outstandingCache.clear();
}

/**
 * Attaches non-enumerable properties for masterCode and uppercase keys
 * so lookups via allPartiesMap[code] or allPartiesMap[name.toUpperCase()] work,
 * without creating duplicate elements in Object.values() or Object.keys().
 */
function attachAccountMappings(partiesMap) {
  if (!partiesMap || typeof partiesMap !== 'object') return partiesMap;
  for (const key of Object.keys(partiesMap)) {
    const p = partiesMap[key];
    if (!p) continue;
    if (p.accountCode && p.accountCode !== key && !partiesMap[p.accountCode]) {
      Object.defineProperty(partiesMap, p.accountCode, {
        value: p,
        enumerable: false,
        writable: true,
        configurable: true
      });
    }
    if (p.accountCodes && p.accountCodes.size > 0) {
      for (const code of p.accountCodes) {
        if (code && code !== key && !partiesMap[code]) {
          Object.defineProperty(partiesMap, code, {
            value: p,
            enumerable: false,
            writable: true,
            configurable: true
          });
        }
      }
    }
    const upperKey = String(key || '').toUpperCase().trim();
    if (upperKey && upperKey !== key && !partiesMap[upperKey]) {
      Object.defineProperty(partiesMap, upperKey, {
        value: p,
        enumerable: false,
        writable: true,
        configurable: true
      });
    }
    if (p.accountCode) {
      const upperCode = String(p.accountCode || '').toUpperCase().trim();
      if (upperCode && !partiesMap[upperCode]) {
        Object.defineProperty(partiesMap, upperCode, {
          value: p,
          enumerable: false,
          writable: true,
          configurable: true
        });
      }
    }
  }
  return partiesMap;
}

async function calculateOutstandingBalances(prismaArg, companyIdArg, allowedFyIdsArg, customGroupsArg = DEFAULT_PARTY_GROUPS) {
  let prisma = prismaArg;
  let companyId = companyIdArg;
  let allowedFyIds = allowedFyIdsArg;
  let customGroups = customGroupsArg;

  // Support single options object: calculateOutstandingBalances({ prisma, companyId, financialYearId, allowedFyIds, customGroups })
  if (prismaArg && typeof prismaArg === 'object' && !prismaArg.$connect && !prismaArg.voucher) {
    const opts = prismaArg;
    prisma = opts.prisma || defaultPrisma;
    companyId = opts.companyId;
    allowedFyIds = opts.allowedFyIds || (opts.financialYearId ? [opts.financialYearId] : (opts.fyId ? [opts.fyId] : []));
    customGroups = opts.customGroups || DEFAULT_PARTY_GROUPS;
  } else if (!prisma) {
    prisma = defaultPrisma;
  }

  const cacheKey = `${companyId || 'all'}_${(allowedFyIds || []).sort().join(',')}_${(customGroups || []).sort().join(',')}`;
  const cached = outstandingCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }
  if (outstandingInFlight.has(cacheKey)) {
    return outstandingInFlight.get(cacheKey);
  }
  const workPromise = (async () => {

  const resolved = await resolveCompanyAndFy(prisma, { companyId });
  const targetCompanyId = resolved.companyId;

  // Validate allowedFyIds strictly against the resolved company's FYs
  let validFyIds = [];
  if (Array.isArray(allowedFyIds) && allowedFyIds.length > 0 && resolved.companyFyIds.length > 0) {
    validFyIds = allowedFyIds.filter(id => resolved.companyFyIds.includes(id));
  } else if (resolved.financialYearId) {
    validFyIds = [resolved.financialYearId];
  } else if (resolved.companyFyIds.length > 0) {
    // When no FY is explicitly requested, default to the latest active FY so that
    // the single Account.openingBal (which reflects latest FY opening) is not double-counted with historical FY vouchers
    validFyIds = [resolved.companyFyIds[resolved.companyFyIds.length - 1]];
  }

  let voucherFilter = { type: { in: ['SALES', 'RECEIPT', 'SALES_RETURN', 'PURCHASE', 'PAYMENT', 'PURCHASE_RETURN', 'DEBIT_NOTE', 'CREDIT_NOTE', 'JOURNAL', 'CONTRA'] } };
  if (validFyIds.length > 0) {
    voucherFilter.financialYearId = { in: validFyIds };
  } else if (targetCompanyId) {
    voucherFilter.financialYear = { companyId: targetCompanyId };
  } else {
    voucherFilter.financialYearId = 'NO_COMPANY_MATCH';
  }

  const vouchers = await prisma.voucher.findMany({ 
    where: voucherFilter, 
    orderBy: { date: 'asc' },
    select: {
      type: true,
      accountCode: true,
      accountCode2: true,
      partyName: true,
      mobileNo: true,
      address: true,
      totalAmt: true,
      settledAmt: true,
      posSettlement: true,
      date: true,
      vchNo: true
    }
  });
  let accountFilter = targetCompanyId ? { companyId: targetCompanyId } : { companyId: 'NO_COMPANY_MATCH' };
  const allAccounts = await prisma.account.findMany({ 
    where: accountFilter,
    select: {
      id: true,
      masterCode: true,
      name: true,
      parentGrp: true,
      openingBal: true,
      mobileNo: true,
      address: true
    }
  });

  // Map accounts by masterCode, uppercase name, and id
  const accountMap = new Map();
  for (const a of allAccounts) {
    if (a.masterCode) accountMap.set(String(a.masterCode), a);
    if (a.name) accountMap.set(a.name.toUpperCase().trim(), a);
    if (a.id) accountMap.set(String(a.id), a);
  }

  const allPartiesMap = {};
  const allowedGroups = Array.isArray(customGroups) && customGroups.length > 0 ? customGroups : DEFAULT_PARTY_GROUPS;

  const isPartyAccount = (acc) => {
    if (!acc || isCashOrBank(acc) || isExcludedLedger(acc)) return false;
    const grp = String(acc.parentGrp || '').trim().toLowerCase();
    const code = String(acc.masterCode || '').trim();
    const matchesGroup = allowedGroups.some(g => {
      const gl = g.toLowerCase();
      return grp.includes(gl) || String(acc.parentGrp) === g || code === g;
    });
    return matchesGroup;
  };

  const getParty = (name, partyObj, initialBal) => {
    const key = (name || 'Unknown Party').trim();
    if (!allPartiesMap[key]) {
      allPartiesMap[key] = { 
        name: key, 
        mobileNo: partyObj.mobileNo || '', 
        address: partyObj.address || '', 
        accountCode: partyObj.accountCode || partyObj.masterCode || '', 
        parentGrp: partyObj.parentGrp || 'Sundry Creditors', 
        balance: initialBal || 0,
        vchs: [],
        accountCodes: new Set()
      };
    }
    const p = allPartiesMap[key];
    const code = partyObj.accountCode || partyObj.masterCode;
    if (code) p.accountCodes.add(String(code));
    return p;
  };

  // 1. Initialize all valid party accounts with their opening balances
  for (const acc of allAccounts) {
    if (isPartyAccount(acc)) {
      if (Math.abs(acc.openingBal || 0) > 0.01) {
        getParty(acc.name, acc, acc.openingBal);
      }
    }
  }

  // 2. Process all vouchers incrementally
  let vchCount = 0;
  for (const vch of vouchers) {
    if (++vchCount % 1000 === 0) await yieldEventLoop();
    const partiesToProcess = [];
    
    const processAcc = (code, isDebit) => {
      if (!code) return;
      const acc = accountMap.get(String(code)) || accountMap.get(String(code).toUpperCase().trim());
      if (acc && isPartyAccount(acc)) {
        partiesToProcess.push({
          party: { name: acc.name, mobileNo: acc.mobileNo, address: acc.address, accountCode: acc.masterCode, parentGrp: acc.parentGrp },
          isDebit
        });
      }
    };

    if (vch.type) {
      processAcc(vch.accountCode, true);
      processAcc(vch.accountCode2, false);
    }

    // Party fallback when retail cash sales has partyName
    if (partiesToProcess.length === 0 && vch.partyName && vch.partyName.trim()) {
      const pName = vch.partyName.trim();
      const matchedAcc = accountMap.get(pName.toUpperCase());
      if (matchedAcc && isPartyAccount(matchedAcc)) {
        const isSales = vch.type === 'SALES' || vch.type === 'POS_SETTLEMENT';
        const isReturn = vch.type === 'SALES_RETURN' || vch.type === 'CREDIT_NOTE';
        if (isSales || isReturn) {
          partiesToProcess.push({
            party: { name: matchedAcc.name, mobileNo: matchedAcc.mobileNo || vch.mobileNo, address: matchedAcc.address || vch.address, accountCode: matchedAcc.masterCode, parentGrp: matchedAcc.parentGrp },
            isDebit: isSales
          });
        }
      }
    }

    for (const { party, isDebit } of partiesToProcess) {
      const amt = Number(vch.totalAmt || 0);
      const openBal = (accountMap.get(party.accountCode) || accountMap.get(party.name.toUpperCase().trim()))?.openingBal || 0;
      const p = getParty(party.name, party, openBal);

      // Extract settled amount (cash / counter settlement)
      let settled = Number(vch.settledAmt || 0);
      if (vch.posSettlement) {
        const pos = vch.posSettlement;
        const settlementTotal = (Number(pos.cashAmt) || 0) + (Number(pos.chequeAmt) || 0) + (Number(pos.ccAmt1) || 0) + (Number(pos.ccAmt2) || 0) + (Number(pos.ccAmt3) || 0);
        settled = Math.max(settled, settlementTotal);
      }

      // If a sales invoice is settled at the counter (e.g. POS Cash sale),
      // only the UNSETTLED (credit) portion is added to the customer's outstanding balance!
      // If fully settled, effective debt added is 0.
      let effectiveAmt = amt;
      const isSalesLike = vch.type === 'SALES' || vch.type === 'POS_SETTLEMENT';
      const isPurchaseLike = vch.type === 'PURCHASE';

      if (isSalesLike && isDebit) {
        effectiveAmt = Math.max(0, amt - settled);
      } else if (isPurchaseLike && !isDebit) {
        effectiveAmt = Math.max(0, amt - settled);
      }
      
      if (isDebit) { 
        p.balance += effectiveAmt; 
        if (effectiveAmt > 0) {
          p.vchs.push({ date: vch.date, amt: effectiveAmt, type: vch.type, vchNo: vch.vchNo });
        }
      } else { 
        p.balance -= effectiveAmt; 
      }
    }
  }

  const now = new Date();
  let partyCount = 0;

  // 3. Compute Aging Analysis
  for (const p of Object.values(allPartiesMap)) {
    if (++partyCount % 1000 === 0) await yieldEventLoop();
    p.b0_30 = 0;
    p.b31_60 = 0;
    p.b61_90 = 0;
    p.b91_180 = 0;
    p.b180_plus = 0;
    p.b90_plus = 0;
    p.overdueDays = 0;

    if (Math.abs(p.balance) > 0.01) {
      let rem = Math.abs(p.balance);
      const sortedVchs = (p.vchs || []).sort((a, b) => new Date(b.date) - new Date(a.date));
      let maxDays = 0;

      for (const v of sortedVchs) {
        if (rem <= 0) break;
        const allocated = Math.min(rem, v.amt);
        const days = Math.floor((now - new Date(v.date)) / (1000 * 60 * 60 * 24));
        if (days > maxDays) maxDays = days;

        if (days <= 30) p.b0_30 += allocated;
        else if (days <= 60) p.b31_60 += allocated;
        else if (days <= 90) p.b61_90 += allocated;
        else if (days <= 180) {
          p.b91_180 += allocated;
          p.b90_plus += allocated;
        } else {
          p.b180_plus += allocated;
          p.b90_plus += allocated;
        }

        rem -= allocated;
      }
      if (rem > 0) {
        p.b180_plus += rem;
        p.b90_plus += rem;
        if (maxDays === 0) maxDays = 180;
      }
      p.overdueDays = maxDays;
    }

    p.balance = roundCurrency(p.balance);
    p.b0_30 = roundCurrency(p.b0_30);
    p.b31_60 = roundCurrency(p.b31_60);
    p.b61_90 = roundCurrency(p.b61_90);
    p.b91_180 = roundCurrency(p.b91_180);
    p.b180_plus = roundCurrency(p.b180_plus);
    p.b90_plus = roundCurrency(p.b90_plus);
  }

  attachAccountMappings(allPartiesMap);
  outstandingCache.set(cacheKey, { timestamp: Date.now(), data: allPartiesMap });
  return allPartiesMap;
  })();

  outstandingInFlight.set(cacheKey, workPromise);
  try {
    return await workPromise;
  } finally {
    outstandingInFlight.delete(cacheKey);
  }
}

module.exports = { calculateOutstandingBalances, clearOutstandingCache, DEFAULT_PARTY_GROUPS, isCashOrBank, isExcludedLedger };

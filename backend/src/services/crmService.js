const { PrismaClient } = require('@prisma/client');
const xlsx = require('xlsx');
const prisma = new PrismaClient();
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { isShopAddress, extractVillageFromName } = require('../utils/addressHelper');
const yieldEventLoop = () => new Promise(resolve => setImmediate(resolve));

const getStats = async (companyId = null) => {
  const totalParties = await prisma.account.count({
    where: companyId ? { companyId } : {}
  });
  return {
    totalParties,
    status: 'Migrated to Service Layer'
  };
};

const getSegmentation = async (companyId, allowedFyIds) => {
  const allPartiesMap = await calculateOutstandingBalances(prisma, companyId, allowedFyIds);
  
  const cleanCompId = companyId ? String(companyId).replace(/[^a-zA-Z0-9_-]/g, '') : null;
  const compJoin = cleanCompId ? `JOIN FinancialYear fy ON v.financialYearId = fy.id AND fy.companyId = '${cleanCompId}'` : '';
  const salesHistory = await prisma.$queryRawUnsafe(`
    SELECT v.accountCode, SUM(v.totalAmt) as totalSales, MAX(v.date) as lastSaleDate, COUNT(*) as invoiceCount
    FROM Voucher v
    ${compJoin}
    WHERE UPPER(v.type) = 'SALES'
    GROUP BY v.accountCode
  `);

  const salesMap = {};
  if (Array.isArray(salesHistory)) {
    let _sCount = 0;
    for (const s of salesHistory) {
       if (++_sCount % 1000 === 0) await yieldEventLoop();
       const rawDate = s.lastSaleDate;
       const normalizedDate = rawDate != null ? (typeof rawDate === 'bigint' ? Number(rawDate) : (rawDate instanceof Date ? rawDate.getTime() : (!isNaN(Number(rawDate)) ? Number(rawDate) : rawDate))) : null;
       salesMap[s.accountCode] = {
         totalSales: Number(s.totalSales) || 0,
         lastSaleDate: normalizedDate,
         invoiceCount: Number(s.invoiceCount) || 0
       };
    }
  }

  const segments = { highValue: [], atRisk: [], dormant: [], active: [] };
  const now = new Date();

  const accounts = await prisma.account.findMany({
     where: companyId ? { companyId } : {}
  });

  let _aCount1 = 0;
  for (const acc of accounts) {
    if (++_aCount1 % 1000 === 0) await yieldEventLoop();
    const code = acc.masterCode;
    const balance = allPartiesMap[acc.name] ? allPartiesMap[acc.name].balance : 0;
    const sales = salesMap[code] || { totalSales: 0, invoiceCount: 0, lastSaleDate: null };
    
    let isSegmented = false;
    const daysSinceLastSale = sales.lastSaleDate ? Math.floor((now - new Date(sales.lastSaleDate)) / (1000 * 60 * 60 * 24)) : 9999;

    if (balance > (acc.creditLimit || 0) && balance > 0) {
       segments.atRisk.push({ ...acc, balance, ...sales, riskReason: 'Exceeded Credit Limit' });
       isSegmented = true;
    } else if (balance > 0 && daysSinceLastSale > 90 && sales.invoiceCount > 3) {
       segments.atRisk.push({ ...acc, balance, ...sales, riskReason: 'Unpaid & Churning' });
       isSegmented = true;
    }
    else if (sales.totalSales > 500000 || sales.invoiceCount > 20) {
       segments.highValue.push({ ...acc, balance, ...sales });
       isSegmented = true;
    }
    
    if (!isSegmented) {
       if (daysSinceLastSale > 180 && sales.invoiceCount > 0) {
          segments.dormant.push({ ...acc, balance, ...sales });
       } else if (sales.invoiceCount > 0) {
          segments.active.push({ ...acc, balance, ...sales });
       }
    }
  }

  segments.atRisk.sort((a,b) => b.balance - a.balance);
  segments.highValue.sort((a,b) => b.totalSales - a.totalSales);
  
  return segments;
};


const isGenericOrTaxAccount = name => {
  if (!name || name.trim() === '') return true;
  const n = name.trim().toLowerCase();
  if (/^cash|^pos|^self|^counter/i.test(n)) return true;
  if (n.includes('gst') || n.includes('tax') || n.includes('round off') || n.includes('sales of') || n.includes('sales account') || n.includes('purchase account') || n.includes('discount')) return true;
  return false;
};

const getCleanMobile = mob => {
  if (!mob) return '';
  const clean = String(mob).replace(/[^0-9]/g, '');
  return clean.length >= 10 ? clean.slice(-10) : '';
};

// --- Town AI Merge Logic ---
const levenshtein = (a, b) => {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1));
      }
    }
  }
  return matrix[b.length][a.length];
};

const getSimilarity = (s1, s2) => {
  let longer = s1.length > s2.length ? s1 : s2;
  if (longer.length === 0) return 1.0;
  return (longer.length - levenshtein(s1, s2)) / parseFloat(longer.length);
};

const canonicalTowns = [];
const getCanonicalTown = (rawTown) => {
  if (!rawTown) return '';
  let t = String(rawTown).trim();
  if (t === '') return '';
  // Check if it's highly similar to a known town
  for (const c of canonicalTowns) {
    if (t.toLowerCase() === c.toLowerCase()) return c;
    const sim = getSimilarity(t.toLowerCase(), c.toLowerCase());
    // E.g., 'koka' and 'koko' (len 4, diff 1 -> 0.75 similarity). So 0.74 threshold is good.
    if (sim >= 0.74 && c.length >= 3) {
      return c; // merge into canonical
    }
  }
  canonicalTowns.push(t);
  return t;
};

const getContactManager = async (companyId = null) => {
  canonicalTowns.length = 0; // Reset state per request
  const accounts = await prisma.account.findMany({
    where: companyId ? { companyId } : {},
    select: { masterCode: true, name: true, parentGrp: true, address: true, mobileNo: true }
  });

  const sales = await prisma.voucher.findMany({
    where: { 
      type: 'SALES',
      ...(companyId ? { financialYear: { companyId } } : {})
    },
    select: { accountCode: true, partyName: true, address: true, mobileNo: true, date: true, totalAmt: true },
    orderBy: { date: 'desc' }
  });

  const contactsMap = new Map();

  let _aCount2 = 0;
  for (const acc of accounts) {
    if (++_aCount2 % 1000 === 0) await yieldEventLoop();
    if (!acc.name || isGenericOrTaxAccount(acc.name)) continue;
    const cleanMob = getCleanMobile(acc.mobileNo);
    const key = cleanMob ? `MOB_${cleanMob}` : (acc.masterCode ? `ACC_${acc.masterCode}` : `NAME_${acc.name.trim().toLowerCase()}`);
    const cleanAddr = isShopAddress(acc.address) ? '' : (acc.address || '');
    let town = cleanAddr ? getCanonicalTown(cleanAddr) : '';
    if (!town && acc.name) {
      town = extractVillageFromName(acc.name) || '';
    }
    contactsMap.set(key, {
      id: key,
      accountCode: acc.masterCode || '',
      partyName: acc.name,
      name: acc.name,
      address: cleanAddr,
      town: town,
      mobileNo: acc.mobileNo || '',
      lastPurchaseDate: null,
      totalSpent: 0,
      spentThisYear: 0,
      spentLastYear: 0
    });
  }

  const currentYear = new Date().getFullYear();

  let _vCount1 = 0;
  for (const sale of sales) {
    if (++_vCount1 % 1000 === 0) await yieldEventLoop();
    if (isGenericOrTaxAccount(sale.partyName)) continue;

    const cleanMob = getCleanMobile(sale.mobileNo);
    const hasSpecificParty = sale.partyName && !isGenericOrTaxAccount(sale.partyName);

    let key = '';
    if (cleanMob) {
      key = `MOB_${cleanMob}`;
    } else if (hasSpecificParty) {
      key = `NAME_${sale.partyName.trim().toLowerCase()}`;
    } else if (sale.accountCode) {
      key = `ACC_${sale.accountCode.trim()}`;
    } else {
      continue;
    }

    if (!contactsMap.has(key)) {
      const cleanSaleAddr = isShopAddress(sale.address) ? '' : (sale.address || '');
      let town = cleanSaleAddr ? getCanonicalTown(cleanSaleAddr) : '';
      if (!town && sale.partyName) {
        town = extractVillageFromName(sale.partyName) || '';
      }
      contactsMap.set(key, {
        id: key,
        accountCode: sale.accountCode || '',
        partyName: sale.partyName || 'Customer',
        name: sale.partyName || 'Customer',
        address: cleanSaleAddr,
        town: town,
        mobileNo: sale.mobileNo || '',
        lastPurchaseDate: sale.date,
        totalSpent: 0,
        spentThisYear: 0,
        spentLastYear: 0
      });
    }

    const contact = contactsMap.get(key);
    if (!contact.lastPurchaseDate || new Date(sale.date) > new Date(contact.lastPurchaseDate)) {
      contact.lastPurchaseDate = sale.date;
    }
    
    const amt = sale.totalAmt || 0;
    contact.totalSpent += amt;
    
    if (sale.date) {
      const saleYear = new Date(sale.date).getFullYear();
      if (saleYear === currentYear) {
        contact.spentThisYear += amt;
      } else if (saleYear === currentYear - 1) {
        contact.spentLastYear += amt;
      }
    }

    if (hasSpecificParty && (contact.partyName === 'Customer' || isGenericOrTaxAccount(contact.partyName))) {
      contact.partyName = sale.partyName;
      contact.name = sale.partyName;
    }
    if (!contact.mobileNo && sale.mobileNo) {
      contact.mobileNo = sale.mobileNo;
    }
    if (!contact.address && sale.address && !isShopAddress(sale.address)) {
      contact.address = sale.address;
      contact.town = getCanonicalTown(sale.address);
    }
    if (!contact.town && contact.partyName) {
      contact.town = extractVillageFromName(contact.partyName) || '';
    }
  }

  const initialContacts = Array.from(contactsMap.values()).filter(c => c.partyName && !isGenericOrTaxAccount(c.partyName));
  
  // Advanced AI Name Merging
  const mergedContacts = [];
  for (const contact of initialContacts) {
    let merged = false;
    for (const existing of mergedContacts) {
      const n1 = existing.partyName.toLowerCase().trim();
      const n2 = contact.partyName.toLowerCase().trim();
      
      // If one name starts with the other, they are likely the same person with extra tags (like town)
      const isSimilar = (n1.length >= 4 && n2.length >= 4) && (n1.startsWith(n2 + ' ') || n2.startsWith(n1 + ' ') || n1.startsWith(n2 + '-') || n2.startsWith(n1 + '-'));
      
      // Or if they share the exact same mobile number and it's valid
      const sameMobile = contact.mobileNo && existing.mobileNo && contact.mobileNo === existing.mobileNo;

      if (isSimilar || sameMobile) {
        // Merge into existing
        if (!existing.mobileNo && contact.mobileNo) existing.mobileNo = contact.mobileNo;
        if (!existing.address && contact.address) {
            existing.address = contact.address;
            existing.town = contact.town;
        }
        // Keep the longer name as it usually contains the town/extra info
        if (contact.partyName.length > existing.partyName.length) {
            existing.partyName = contact.partyName;
            existing.name = contact.name;
        }
        
        if (contact.lastPurchaseDate) {
            if (!existing.lastPurchaseDate || new Date(contact.lastPurchaseDate) > new Date(existing.lastPurchaseDate)) {
                existing.lastPurchaseDate = contact.lastPurchaseDate;
            }
        }
        existing.totalSpent += contact.totalSpent;
        existing.spentThisYear += contact.spentThisYear;
        existing.spentLastYear += contact.spentLastYear;
        
        merged = true;
        break;
      }
    }
    if (!merged) {
      mergedContacts.push(contact);
    }
  }

  return mergedContacts;
};

const exportContactManager = async (companyId = null) => {
  const accounts = await prisma.account.findMany({
    where: companyId ? { companyId } : {},
    select: { masterCode: true, name: true, parentGrp: true, address: true, mobileNo: true }
  });

  const sales = await prisma.voucher.findMany({
    where: { 
      type: 'SALES',
      ...(companyId ? { financialYear: { companyId } } : {})
    },
    select: { accountCode: true, partyName: true, address: true, mobileNo: true, date: true, totalAmt: true },
    orderBy: { date: 'desc' }
  });

  const contactsMap = new Map();

  let _aCount3 = 0;
  for (const acc of accounts) {
    if (++_aCount3 % 1000 === 0) await yieldEventLoop();
    if (!acc.name || isGenericOrTaxAccount(acc.name)) continue;
    const cleanMob = getCleanMobile(acc.mobileNo);
    const key = cleanMob ? `MOB_${cleanMob}` : (acc.masterCode ? `ACC_${acc.masterCode}` : `NAME_${acc.name.trim().toLowerCase()}`);
    contactsMap.set(key, {
      'Party Name': acc.name,
      'Mobile Number': acc.mobileNo || '',
      'Town / Address': acc.address || '',
      'Last Purchase Date': 'N/A',
      'Total Lifetime Value (INR)': 0
    });
  }

  let _vCount2 = 0;
  for (const sale of sales) {
    if (++_vCount2 % 1000 === 0) await yieldEventLoop();
    if (isGenericOrTaxAccount(sale.partyName)) continue;

    const cleanMob = getCleanMobile(sale.mobileNo);
    const hasSpecificParty = sale.partyName && !isGenericOrTaxAccount(sale.partyName);

    let key = '';
    if (cleanMob) {
      key = `MOB_${cleanMob}`;
    } else if (hasSpecificParty) {
      key = `NAME_${sale.partyName.trim().toLowerCase()}`;
    } else if (sale.accountCode) {
      key = `ACC_${sale.accountCode.trim()}`;
    } else {
      continue;
    }

    if (!contactsMap.has(key)) {
      contactsMap.set(key, {
        'Party Name': sale.partyName || 'Customer',
        'Mobile Number': sale.mobileNo || '',
        'Town / Address': sale.address || '',
        'Last Purchase Date': sale.date ? new Date(sale.date).toLocaleDateString('en-IN') : 'N/A',
        'Total Lifetime Value (INR)': 0
      });
    }

    const contact = contactsMap.get(key);
    if (sale.date && contact['Last Purchase Date'] === 'N/A') {
      contact['Last Purchase Date'] = new Date(sale.date).toLocaleDateString('en-IN');
    }
    contact['Total Lifetime Value (INR)'] += (sale.totalAmt || 0);

    if (hasSpecificParty && (contact['Party Name'] === 'Customer' || isGenericOrTaxAccount(contact['Party Name']))) {
      contact['Party Name'] = sale.partyName;
    }
    if (!contact['Mobile Number'] && sale.mobileNo) {
      contact['Mobile Number'] = sale.mobileNo;
    }
    if (!contact['Town / Address'] && sale.address) {
      contact['Town / Address'] = sale.address;
    }
  }

  const contacts = Array.from(contactsMap.values()).filter(c => c['Party Name'] && !isGenericOrTaxAccount(c['Party Name']));
  const worksheet = xlsx.utils.json_to_sheet(contacts);
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, worksheet, 'Contacts');
  return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

module.exports = {
  getContactManager,
  exportContactManager,
  getStats,
  getSegmentation
};

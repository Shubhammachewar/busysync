const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const pdfService = require('../services/pdfService');
const whatsappService = require('../services/whatsappService');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { resolveParty } = require('../utils/dashboardHelper');
const { isShopAddress, resolveCleanAddress } = require('../utils/addressHelper');
const { getOrCompute, invalidateAllCaches } = require('../utils/dashboardCache');

async function fetchPartyLedgerData({ accountCode, partyName, companyId, financialYearId, mobileNo, address }) {
  const cacheKey = `${companyId || ''}::${financialYearId || ''}::${accountCode || ''}::${partyName || ''}::${mobileNo || ''}::${address || ''}`;
  return getOrCompute('partyLedger', cacheKey, () => _computePartyLedgerData({ accountCode, partyName, companyId, financialYearId, mobileNo, address }), 30000);
}

async function _computePartyLedgerData({ accountCode, partyName, companyId, financialYearId, mobileNo, address }) {
  let filter = {};
  let resolvedCompanyId = companyId || null;
  if (!resolvedCompanyId && financialYearId && financialYearId !== 'ALL' && financialYearId !== 'CURRENT') {
    const fyRow = await prisma.financialYear.findUnique({
      where: { id: financialYearId },
      select: { companyId: true }
    });
    if (fyRow?.companyId) resolvedCompanyId = fyRow.companyId;
  }
  const companyScope = resolvedCompanyId ? { companyId: resolvedCompanyId } : {};

  const isTaxOrDuties = (account) => {
    if (!account) return true;
    const n = (account.name || '').toLowerCase().trim();
    const g = (account.group || '').toLowerCase().trim();
    const p = (account.parentGrp || '').toString().trim();
    if (p === '2303' || g.includes('duties & taxes') || g.includes('duties and taxes') || g.includes('sales account') || g.includes('purchase account')) return true;
    return (
      n.includes('sgst') ||
      n.includes('cgst') ||
      n.includes('igst') ||
      n.includes('gst output') ||
      n.includes('gst input') ||
      n.includes('sales tax') ||
      n.includes('rounded off') ||
      n.startsWith('sales ') ||
      n === 'sales' ||
      n.startsWith('purchase ') ||
      n === 'purchase'
    );
  };

  const isCashAccountCode = (code, a) => {
    if (!code && !a) return false;
    const cStr = String(code || '').toLowerCase();
    if (cStr === '1' || cStr.includes('cash')) return true;
    if (a) {
      const g = (a.parentGrp || a.group || '').toLowerCase();
      const n = (a.name || '').toLowerCase();
      if (g.includes('cash-in-hand') || g.includes('cash in hand')) return true;
      if (n === 'cash' || n === 'cash a/c' || n === 'cash account') return true;
    }
    return false;
  };

  const cleanReqMob = (mobileNo || '').replace(/\D/g, '');
  const reqPartyName = (partyName || '').trim();
  const isGenericPartyName = !reqPartyName || ['cash', 'cash a/c', 'cash account', 'cash sales', 'cash purchase', 'general', 'walk-in', 'walk-in cash'].includes(reqPartyName.toLowerCase());

  let acc = null;
  const isBillCode = accountCode && String(accountCode).startsWith('BILL_');
  if (accountCode && !isBillCode) {
    const candidate = await prisma.account.findFirst({
      where: {
        ...companyScope,
        OR: [
          { masterCode: accountCode },
          { id: isNaN(accountCode) ? -1 : Number(accountCode) }
        ]
      }
    });
    if (candidate && !isTaxOrDuties(candidate)) {
      const isCandidateCash = isCashAccountCode(accountCode, candidate);
      // If candidate is a Cash Account but the caller specified a non-generic customer partyName,
      // the Cash Account is merely the transaction's payment method, NOT the party's account!
      if (!isCandidateCash || isGenericPartyName) {
        acc = candidate;
      }
    }
  }

  // Fallback for Cash-in-hand sentinel ('1' / generic 'Cash') in non-Busy companies (e.g. PFA uses 'CASH A/C')
  if (!acc && isGenericPartyName && isCashAccountCode(accountCode || reqPartyName)) {
    const cashCandidates = await prisma.account.findMany({
      where: {
        ...companyScope,
        OR: [
          { masterCode: '1' },
          { parentGrp: 'Cash-in-hand' },
          { parentGrp: '111' }
        ]
      }
    });
    if (cashCandidates.length > 0) {
      acc = cashCandidates.find(c => c.masterCode === '1')
        || cashCandidates.find(c => Math.abs(c.openingBal || 0) > 0)
        || cashCandidates.find(c => String(c.name || '').trim().toUpperCase() === 'CASH A/C')
        || cashCandidates.find(c => String(c.name || '').trim().toUpperCase() === 'CASH')
        || cashCandidates[0];
    }
  }

  if (!acc && reqPartyName && !isBillCode) {
    const exactCandidate = await prisma.account.findFirst({
      where: { ...companyScope, name: reqPartyName }
    });
    if (exactCandidate && !isTaxOrDuties(exactCandidate)) {
      const cleanAccMob = (exactCandidate.mobileNo || '').replace(/\D/g, '');
      if (!cleanReqMob || !cleanAccMob || cleanAccMob === cleanReqMob) {
        acc = exactCandidate;
      }
    }

    if (!acc) {
      const containsCandidate = await prisma.account.findFirst({
        where: { ...companyScope, name: { contains: reqPartyName } }
      });
      if (containsCandidate && !isTaxOrDuties(containsCandidate)) {
        const cleanAccMob = (containsCandidate.mobileNo || '').replace(/\D/g, '');
        if (cleanReqMob && cleanAccMob && cleanAccMob !== cleanReqMob) {
          acc = null;
        } else if (containsCandidate.name.toLowerCase().trim() !== reqPartyName.toLowerCase()) {
          const voucherCount = await prisma.voucher.count({
            where: {
              ...(resolvedCompanyId ? { financialYear: { companyId: resolvedCompanyId } } : {}),
              partyName: reqPartyName,
              ...(cleanReqMob ? { mobileNo: { contains: cleanReqMob } } : {})
            }
          });
          if (voucherCount > 0) {
            acc = null; 
          } else {
            acc = containsCandidate;
          }
        } else {
          acc = containsCandidate;
        }
      }
    }
  }

  const targetCode = acc?.masterCode || (!isBillCode && (isGenericPartyName || !isCashAccountCode(accountCode)) ? accountCode : null);
  const isCashAcc = isGenericPartyName && isCashAccountCode(targetCode, acc);
  const effectivePartyName = reqPartyName || acc?.name || '';
  const isGenericName = !effectivePartyName || ['cash', 'cash a/c', 'cash sales', 'cash purchase', 'general', 'walk-in', 'walk-in cash'].includes(effectivePartyName.toLowerCase().trim());

  const orConditions = [];
  if (targetCode) {
    orConditions.push({ accountCode: targetCode });        
    orConditions.push({ accountCode2: targetCode });       
  }

  if (isCashAcc) {
    filter.OR = [
      ...(targetCode ? [{ accountCode: targetCode }, { accountCode2: targetCode }] : [{ accountCode: '1' }, { accountCode2: '1' }]),
      { posSettlement: { cashAmt: { gt: 0 } } }
    ];
    if (partyName && !isGenericName) {
      filter.AND = [
        { OR: filter.OR },
        {
          OR: [
            { partyName: { contains: partyName } },
            ...(cleanReqMob ? [{ mobileNo: { contains: cleanReqMob } }] : [])
          ]
        }
      ];
      delete filter.OR;
    }
  } else {
    if (!isGenericName) {
      if (cleanReqMob) {
        orConditions.push({
          partyName: { contains: effectivePartyName },
          mobileNo: { contains: cleanReqMob }
        });
        orConditions.push({ partyName: { contains: effectivePartyName } });
      } else {
        orConditions.push({ partyName: { contains: effectivePartyName } });
      }
      if (cleanReqMob && cleanReqMob.length >= 10) {
        orConditions.push({ mobileNo: { contains: cleanReqMob } });
      }
    }
    if (orConditions.length > 0) filter.OR = orConditions;
  }

  const allFys = await prisma.financialYear.findMany({
    where: acc?.companyId ? { companyId: acc.companyId } : {},
    orderBy: { startDate: 'asc' }
  });
  
  const latestFy = allFys.length > 0 ? allFys[allFys.length - 1] : null;

  const resolvedFyId = (!financialYearId || financialYearId === 'CURRENT')
    ? (latestFy?.id || null)
    : (financialYearId === 'ALL' ? null : financialYearId);
  const targetFy = resolvedFyId ? allFys.find(f => f.id === resolvedFyId) : null;
  
  if (resolvedFyId) {
    filter.financialYearId = resolvedFyId;
  } else if (acc?.companyId) {
    filter.financialYear = { companyId: acc.companyId };
  }

  const vouchers = await prisma.voucher.findMany({
    where: filter,
    include: { posSettlement: true, items: true },
    orderBy: { date: 'asc' }
  });

  const seen = new Set();
  let uniqueVouchers = vouchers.filter(v => {
    if (seen.has(v.id)) return false;
    seen.add(v.id);
    return true;
  });

  const normTarget = (!isCashAcc && !isGenericName && effectivePartyName) ? effectivePartyName.trim().toLowerCase() : null;
  if (normTarget) {
    uniqueVouchers = uniqueVouchers.filter(v => {
      if (targetCode && (v.accountCode === targetCode || v.accountCode2 === targetCode)) return true;
      if (cleanReqMob && cleanReqMob.length >= 10 && v.mobileNo) {
        const vMob = v.mobileNo.replace(/\D/g, '');
        if (vMob.includes(cleanReqMob) || cleanReqMob.includes(vMob)) return true;
      }
      if (v.partyName) {
        const vName = v.partyName.trim().toLowerCase();
        if (vName === normTarget) return true;
        if (vName.startsWith(normTarget) && !vName.includes('capital') && !vName.includes('drawing')) return true;
      }
      return false;
    });
  }

  const sortedVouchers = uniqueVouchers.sort((a, b) => new Date(a.date) - new Date(b.date));

  const allItemCodes = [...new Set(sortedVouchers.flatMap(v => (v.items || []).map(i => i.itemCode).filter(Boolean)))];
  const itemMasters = allItemCodes.length > 0
    ? await prisma.item.findMany({
        where: {
          OR: [
            { itemCode: { in: allItemCodes } },
            { name: { in: allItemCodes } }
          ]
        },
        select: { itemCode: true, name: true }
      })
    : [];
  const itemMasterMap = new Map();
  itemMasters.forEach(i => {
    itemMasterMap.set(i.itemCode, i.name);
    itemMasterMap.set(i.name, i.name);
  });

  const cutoffDate = targetFy?.startDate ? new Date(targetFy.startDate) : null;
  const initialOpeningBal = acc ? (acc.openingBal || 0) : 0;

  let actualAccountCode = targetCode || (!isBillCode && (isGenericPartyName || !isCashAccountCode(accountCode)) ? accountCode : null);
  if (!actualAccountCode && !reqPartyName && sortedVouchers.length > 0) {
    const vchWithCode = sortedVouchers.find(v => v.accountCode);
    if (vchWithCode) actualAccountCode = vchWithCode.accountCode;
  }

  let earliestOpeningBal = initialOpeningBal;
  if (allFys.length > 1 && sortedVouchers.length > 0 && latestFy) {
    for (const v of sortedVouchers) {
      if (v.financialYearId !== latestFy.id) {
        const amt = v.totalAmt || 0;
        if (isCashAcc) {
          if (v.accountCode === actualAccountCode || v.accountCode === '1') earliestOpeningBal -= amt;
          if (v.accountCode2 === actualAccountCode || v.accountCode2 === '1') earliestOpeningBal += amt;
          if (v.posSettlement && v.posSettlement.cashAmt > 0 && v.accountCode !== actualAccountCode && v.accountCode !== '1') {
            earliestOpeningBal -= v.posSettlement.cashAmt;
          }
        } else {
          let isPartyDebit = false;
          let isPartyCredit = false;
          if (actualAccountCode && (v.accountCode === actualAccountCode)) isPartyDebit = true;
          else if (actualAccountCode && (v.accountCode2 === actualAccountCode)) isPartyCredit = true;
          else {
            isPartyDebit = ['SALES', 'DEBIT_NOTE'].includes(v.type);
            isPartyCredit = ['SALES_RETURN', 'CREDIT_NOTE', 'RECEIPT'].includes(v.type);
          }

          if (isPartyDebit) earliestOpeningBal -= amt;
          if (isPartyCredit) earliestOpeningBal += amt;
          const isRetailSale = v.type === 'SALES';
          const pos = isRetailSale ? v.posSettlement : null;
          const posCashTotal = pos ? ((pos.cashAmt || 0) + (pos.chequeAmt || 0) + (pos.ccAmt1 || 0) + (pos.ccAmt2 || 0) + (pos.ccAmt3 || 0)) : 0;
          const isCashVch = isRetailSale && isCashAccountCode(v.accountCode);
          const settlementTotal = isRetailSale ? (posCashTotal > 0 ? posCashTotal : (isCashVch ? (v.totalAmt || 0) : 0)) : 0;
          if (settlementTotal > 0) {
            if (isPartyDebit) earliestOpeningBal += settlementTotal;
            else if (isPartyCredit) earliestOpeningBal -= settlementTotal;
          }
        }
      }
    }
  }

  let initialBalance = earliestOpeningBal;
  if (resolvedFyId && latestFy && resolvedFyId === latestFy.id) {
    initialBalance = initialOpeningBal;
  }

  const openingBalanceForLedger = initialBalance;
  let runningBalance = initialBalance;
  let totalDebit = 0;
  let totalCredit = 0;
  let grossSales = 0;
  let salesReturns = 0;

  const mainVouchers = sortedVouchers;

  const accNameMap = await getOrCompute('accNameMap', resolvedCompanyId || 'all', async () => {
    const allAccountsForNames = await prisma.account.findMany({
      where: resolvedCompanyId ? { companyId: resolvedCompanyId } : {},
      select: { masterCode: true, name: true }
    });
    return new Map(allAccountsForNames.map(a => [a.masterCode, a.name]));
  }, 120000);

  const ledgerEntries = [];
  for (const v of mainVouchers) {
    let debit = 0;
    let credit = 0;
    const amt = v.totalAmt || 0;

    let isPartyDebit = false;
    let isPartyCredit = false;

    if (isCashAcc) {
      if (v.accountCode === actualAccountCode || v.accountCode === '1') debit = amt;
      if (v.accountCode2 === actualAccountCode || v.accountCode2 === '1') credit = amt;
      if (v.posSettlement && v.posSettlement.cashAmt > 0 && v.accountCode !== actualAccountCode && v.accountCode !== '1') {
        debit = v.posSettlement.cashAmt;
      }
      totalDebit += debit;
      totalCredit += credit;
      runningBalance += (debit - credit);
      if (v.type === 'SALES') grossSales += (debit || amt);
      if (v.type === 'SALES_RETURN') salesReturns += credit;
    } else {
      if (actualAccountCode && (v.accountCode === actualAccountCode)) {
        isPartyDebit = true;
      } else if (actualAccountCode && (v.accountCode2 === actualAccountCode)) {
        isPartyCredit = true;
      } else {
        isPartyDebit = ['SALES', 'DEBIT_NOTE'].includes(v.type);
        isPartyCredit = ['SALES_RETURN', 'CREDIT_NOTE', 'RECEIPT'].includes(v.type);
      }

      if (isPartyDebit) {
        debit = amt;
        totalDebit += debit;
        runningBalance += debit;
        if (['SALES', 'PURCHASE'].includes(v.type)) {
          grossSales += amt;
        }
      } else if (isPartyCredit) {
        credit = amt;
        totalCredit += credit;
        runningBalance -= credit;
        if (['SALES_RETURN', 'PURCHASE_RETURN'].includes(v.type)) {
          salesReturns += amt;
        }
      }
    }

    const isTaxName = (name) => {
      if (!name) return false;
      const n = name.toLowerCase();
      return (
        n.includes('sgst') ||
        n.includes('cgst') ||
        n.includes('igst') ||
        n.includes('gst output') ||
        n.includes('gst input') ||
        n.includes('sales tax') ||
        n.includes('rounded off') ||
        n.includes('tax account')
      );
    };

    let resolvedPartyName = (v.partyName && !isTaxName(v.partyName)) ? v.partyName : '';
    if (!resolvedPartyName) {
      const altCode = (v.accountCode === actualAccountCode) ? v.accountCode2 : v.accountCode;
      const altName = accNameMap.get(altCode) || '';
      
      if (altName && !isTaxName(altName)) {
        resolvedPartyName = altName;
      } else {
        const mainCode = (v.accountCode !== actualAccountCode && v.accountCode !== '1') ? v.accountCode : v.accountCode2;
        const mainName = accNameMap.get(mainCode) || '';
        if (mainName && !isTaxName(mainName)) {
          resolvedPartyName = mainName;
        } else {
          resolvedPartyName = v.vchNo ? `Bill #${v.vchNo}` : (v.type || 'Voucher');
        }
      }
    }

    const seenSignatures = new Set();
    const uniqueItems = [];
    (v.items || []).forEach(itm => {
      const sig = `${itm.itemCode || 'GEN'}_${itm.qty}_${itm.amount}_${itm.batchNumber || ''}`;
      if (!seenSignatures.has(sig)) {
        seenSignatures.add(sig);
        uniqueItems.push(itm);
      }
    });

    const sumItemAmount = uniqueItems.reduce((sum, i) => sum + (i.amount || 0), 0);
    const vchTotal = v.totalAmt || 0;

    const itemBreakdown = uniqueItems.map(itm => {
      const inclAmount = sumItemAmount > 0 ? (itm.amount / sumItemAmount) * vchTotal : (itm.amount || 0);
      const inclRate = itm.qty > 0 ? (inclAmount / itm.qty) : 0;

      return {
        itemCode: itm.itemCode,
        itemName: itemMasterMap.get(itm.itemCode) || itm.itemName || 'General Item',
        qty: itm.qty,
        rate: Math.round(inclRate * 100) / 100,
        amount: Math.round(inclAmount * 100) / 100,
        exclRate: itm.qty > 0 ? Math.round((itm.amount / itm.qty) * 100) / 100 : 0,
        exclAmount: itm.amount,
        batchNumber: itm.batchNumber
      };
    });

    ledgerEntries.push({
      id: v.id,
      date: v.date,
      vchNo: v.vchNo,
      type: v.type,
      partyName: resolvedPartyName,
      debit,
      credit,
      balance: runningBalance,
      runningBalance: runningBalance,
      items: itemBreakdown
    });
    
    if (!isCashAcc && v.type === 'SALES') {
      const pos = v.posSettlement;
      const posCashTotal = pos ? ((pos.cashAmt || 0) + (pos.chequeAmt || 0) + (pos.ccAmt1 || 0) + (pos.ccAmt2 || 0) + (pos.ccAmt3 || 0)) : 0;
      const isCashVch = isCashAccountCode(v.accountCode);
      const settlementTotal = posCashTotal > 0 ? posCashTotal : (isCashVch ? (v.totalAmt || 0) : 0);

      if (settlementTotal > 0) {
        let posDebit = 0;
        let posCredit = 0;

        if (isPartyDebit) {
          posCredit = settlementTotal;
          totalCredit += posCredit;
          runningBalance -= posCredit;
        } else if (isPartyCredit) {
          posDebit = settlementTotal;
          totalDebit += posDebit;
          runningBalance += posDebit;
        }
        
        if (posDebit > 0 || posCredit > 0) {
          ledgerEntries.push({
            id: v.id + '_pos',
            date: v.date,
            vchNo: v.vchNo || '',
            type: 'POS_SETTLEMENT',
            partyName: resolvedPartyName ? `${resolvedPartyName} (Paid)` : 'Payment Received (Cash)',
            narration: 'Cash Payment Received',
            debit: posDebit,
            credit: posCredit,
            balance: runningBalance,
            runningBalance: runningBalance,
            items: []
          });
        }
      }
    }
  } 

  ledgerEntries.unshift({
    id: 'opening-bal',
    date: cutoffDate || (sortedVouchers.length > 0 ? sortedVouchers[0].date : new Date()),
    vchNo: '—',
    type: 'OPENING_BALANCE',
    partyName: 'Opening Balance (Initial)',
    debit: initialBalance > 0 ? initialBalance : 0,
    credit: initialBalance < 0 ? Math.abs(initialBalance) : 0,
    balance: initialBalance,
    runningBalance: initialBalance
  });

  const finalPartyName = (!isGenericPartyName && reqPartyName)
    ? (acc ? acc.name : reqPartyName)
    : (acc ? acc.name : (partyName || accountCode));
  const finalMobile = (acc?.mobileNo && acc.mobileNo.trim()) || (mobileNo && mobileNo.trim()) || (sortedVouchers.find(v => v.mobileNo && v.mobileNo.trim())?.mobileNo) || '';
  
  const isAccCash = acc && (acc.masterCode === '1' || (acc.parentGrp || '').toLowerCase().includes('cash'));
  const candidateVchAddr = (!isGenericPartyName && sortedVouchers.find(v => v.address && v.address.trim() && !isShopAddress(v.address))?.address) || (!isGenericPartyName ? address : null);
  const finalAddress = (isAccCash && isGenericPartyName) ? '' : resolveCleanAddress({
    accountAddress: !isAccCash ? acc?.address : null,
    voucherAddress: candidateVchAddr,
    partyName: finalPartyName
  });
  const finalAadhar = (acc?.aadharNo && acc.aadharNo.trim()) || '';
  const finalDob = (acc?.dob && acc.dob.trim()) || '';
  const finalAnniversary = (acc?.anniversary && acc.anniversary.trim()) || '';
  const finalPan = (acc?.panNo && acc.panNo.trim()) || '';
  const finalGst = (acc?.gstNo && acc.gstNo.trim()) || '';

  const netSales = grossSales - salesReturns;

  return {
    partyName: finalPartyName,
    mobileNo: finalMobile,
    address: finalAddress,
    aadharNo: finalAadhar,
    dob: finalDob,
    anniversary: finalAnniversary,
    panNo: finalPan,
    gstNo: finalGst,
    parentGroup: acc?.parentGrp || '',
    accountCode: actualAccountCode || (isGenericPartyName ? accountCode : null),
    creditDays: acc?.creditDays ?? null,
    creditLimit: acc?.creditLimit ?? 0,
    ledger: ledgerEntries,
    openingBalance: openingBalanceForLedger,
    totalDebit,
    totalCredit,
    closingBalance: runningBalance,
    currentBalance: runningBalance,
    lastLedgerPdfSentAt: acc?.lastLedgerPdfSentAt || null,
    lastReminderSentAt: acc?.lastReminderSentAt || null,
    kpis: {
      openingBalance: openingBalanceForLedger,
      totalDebit,
      totalCredit,
      grossSales,
      salesReturns,
      netSales,
      closingBalance: runningBalance,
      currentBalance: runningBalance
    }
  };
}

class LedgerDashboardService {

  async getPartyLedgerPdf(query, resolved) {
    const { accountCode, partyName, financialYearId, fyId, mobileNo, address } = query;

    if (!accountCode && !partyName) {
      throw new Error('accountCode or partyName parameter required');
    }

    const data = await fetchPartyLedgerData({
      accountCode,
      partyName,
      companyId: query?.companyId || resolved?.companyId,
      financialYearId: financialYearId || fyId || resolved?.financialYearId,
      mobileNo,
      address
    });

    const { pdfBuffer } = await pdfService.generatePartyLedgerPdf(
      data.partyName,
      data.mobileNo,
      data.address,
      data.ledger,
      {
        openingBalance: data.openingBalance,
        totalDebit: data.totalDebit,
        totalCredit: data.totalCredit,
        closingBalance: data.closingBalance
      },
      data.aadharNo || ''
    );
    
    return { pdfBuffer, partyName: data.partyName };
  }

  async sharePartyLedger(body) {
    const { partyName, mobileNo, address, ledger, totals, targetWhatsApp, aadharNo } = body;
    
    if (!targetWhatsApp) {
      throw new Error('Target WhatsApp number is required');
    }

    const { pdfBuffer } = await pdfService.generatePartyLedgerPdf(
      partyName || 'Unknown Party',
      mobileNo || '',
      address || '',
      ledger || [],
      {
        openingBalance: totals?.openingBalance !== undefined ? totals.openingBalance : 0,
        totalDebit: totals?.totalDebit || 0,
        totalCredit: totals?.totalCredit || 0,
        closingBalance: totals?.closingBalance || 0
      },
      aadharNo || ''
    );

    const tempDir = require('os').tmpdir();
    const pdfPath = path.join(tempDir, `Party_Ledger_${Date.now()}.pdf`);
    fs.writeFileSync(pdfPath, pdfBuffer);

    let setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
    let template = setting?.partyLedgerTemplate || `*Party Ledger: {{partyName}}*\nTotal Debit: {{totalDebit}}\nTotal Credit: {{totalCredit}}\nClosing Balance: {{closingBalance}}\n\nPlease find the detailed ledger attached.`;
    
    let message = template
      .replace('{{partyName}}', partyName || 'Unknown Party')
      .replace('{{totalDebit}}', totals?.totalDebit || 0)
      .replace('{{totalCredit}}', totals?.totalCredit || 0)
      .replace('{{closingBalance}}', totals?.closingBalance || 0);

    let sendResult = null;
    try {
      sendResult = await whatsappService.sendMediaMessage(
        targetWhatsApp, 
        pdfPath, 
        message,
        'PARTY_LEDGER_PDF'
      );

      const cleanDigits = (mobileNo || targetWhatsApp || '').replace(/\D/g, '');
      if (cleanDigits.length >= 10) {
        await prisma.$executeRawUnsafe(
          'UPDATE Account SET lastLedgerPdfSentAt = ? WHERE mobileNo LIKE ? OR mobileNo LIKE ?',
          new Date().toISOString(),
          `%${cleanDigits.slice(-10)}%`,
          `%91${cleanDigits.slice(-10)}%`
        ).catch(() => null);
      }
    } finally {
      if (fs.existsSync(pdfPath)) {
        try { fs.unlinkSync(pdfPath); } catch  {}
      }
    }

    return { success: true, ...(sendResult || {}) };
  }

  async getItemLedgerPdf(query, resolved) {
    const { itemCode, financialYearId, fyId } = query;
    if (!itemCode) throw new Error('itemCode required');

    const selectedFyId = financialYearId || fyId || resolved?.financialYearId;
    let item = await prisma.item.findFirst({
      where: {
        OR: [
          { itemCode: itemCode },
          { name: itemCode },
          ...(isNaN(itemCode) ? [] : [{ id: Number(itemCode) }])
        ]
      }
    });
    if (!item) throw new Error('Item not found');

    const payload = await this.getItemLedger(query);
    const history = payload.history;
    const openingBalance = payload.openingBalance;
    const globalRunningBalance = payload.closingBalance;

    const { pdfBuffer } = await pdfService.generateItemLedgerPdf(
      item,
      item.parentGrp || 'General',
      item.unit || '',
      history,
      {
        openingBalance,
        closingBalance: globalRunningBalance,
        startDate: query.startDate,
        endDate: query.endDate,
        from: query.startDate,
        to: query.endDate,
        caseSize: item.caseSize,
        optField2: item.optField2,
        mfgData: item.mfgData,
        parentGrp: item.parentGrp
      }
    );
    return { pdfBuffer, itemName: item.name || item.itemCode };
  }

  async shareItemLedger(body) {
    const { itemName, itemCode, group, unit, history, totals, targetWhatsApp, startDate, endDate, fromDate, toDate, caseSize, optField2, mfgData } = body;
    if (!targetWhatsApp) throw new Error('Target WhatsApp number is required');

    let itemObj = null;
    if (itemCode || itemName) {
      itemObj = await prisma.item.findFirst({
        where: {
          OR: [
            ...(itemCode ? [{ itemCode: String(itemCode) }] : []),
            ...(itemName ? [{ name: String(itemName) }] : [])
          ]
        }
      });
    }

    const effectiveCaseSize = caseSize !== undefined && caseSize !== null ? Number(caseSize) : (itemObj?.caseSize || (optField2 ? parseFloat(optField2) : null));
    const effectiveOptField2 = optField2 || itemObj?.optField2 || (effectiveCaseSize ? String(effectiveCaseSize) : '');
    const effectiveMfgData = mfgData || itemObj?.mfgData || '';
    const effectiveGroup = group || itemObj?.parentGrp || '';
    const effectiveUnit = unit || itemObj?.unit || '';

    const { pdfBuffer } = await pdfService.generateItemLedgerPdf(
      itemObj || {
        name: itemName || 'Unknown Item',
        itemCode: itemCode || '',
        unit: effectiveUnit,
        caseSize: effectiveCaseSize,
        optField2: effectiveOptField2,
        parentGrp: effectiveGroup,
        mfgData: effectiveMfgData
      },
      effectiveGroup,
      effectiveUnit,
      history || [],
      {
        openingBalance: totals?.openingBalance || 0,
        closingBalance: totals?.closingBalance || 0,
        startDate: startDate || fromDate,
        endDate: endDate || toDate,
        from: startDate || fromDate,
        to: endDate || toDate,
        caseSize: effectiveCaseSize,
        optField2: effectiveOptField2,
        mfgData: effectiveMfgData,
        parentGrp: effectiveGroup
      }
    );

    const tempDir = require('os').tmpdir();
    const pdfPath = path.join(tempDir, `Item_Ledger_${Date.now()}.pdf`);
    fs.writeFileSync(pdfPath, pdfBuffer);

    let setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
    let template = setting?.itemLedgerTemplate || `*Item Ledger: {{itemName}}*\nClosing Balance: {{closingBalance}} {{unit}}{{caseBreakdown}}\n\nPlease find the detailed ledger attached.`;
    
    let caseBreakdownStr = '';
    if (effectiveCaseSize > 0 && totals?.closingBalance) {
      const absBal = Math.abs(Number(totals.closingBalance) || 0);
      const cCount = Math.floor(absBal / effectiveCaseSize);
      const lCount = Math.round((absBal % effectiveCaseSize) * 100) / 100;
      if (cCount > 0 || lCount > 0) {
        caseBreakdownStr = ` (${cCount} Cases${lCount > 0 ? ` + ${lCount} Loose` : ''})`;
      }
    }

    let message = template
      .replace('{{itemName}}', itemName || itemObj?.name || 'Unknown Item')
      .replace('{{closingBalance}}', totals?.closingBalance || 0)
      .replace('{{unit}}', effectiveUnit)
      .replace('{{caseBreakdown}}', caseBreakdownStr)
      .replace('{{caseSize}}', effectiveCaseSize || effectiveOptField2 || '')
      .replace('{{optField2}}', effectiveOptField2 || '');

    let sendResult = null;
    try {
      sendResult = await whatsappService.sendMediaMessage(
        targetWhatsApp,
        pdfPath,
        message,
        'ITEM_LEDGER_PDF'
      );
    } finally {
      if (fs.existsSync(pdfPath)) {
        try { fs.unlinkSync(pdfPath); } catch  {}
      }
    }

    return { success: true, ...(sendResult || {}) };
  }

  async getItemLedger(query) {
    const { itemCode, financialYearId, startDate, endDate } = query;
    if (!itemCode) throw new Error('itemCode required');

    let item = await prisma.item.findFirst({
      where: {
        OR: [
          { itemCode: itemCode },
          { name: itemCode },
          ...(isNaN(itemCode) ? [] : [{ id: Number(itemCode) }])
        ]
      }
    });
    if (!item) throw new Error('Item not found');

    const sStr = typeof startDate === 'string' ? startDate.trim().slice(0, 10) : '';
    const eStr = typeof endDate === 'string' ? endDate.trim().slice(0, 10) : '';

    const voucherItems = await prisma.voucherItem.findMany({
      where: {
        OR: [
          { itemCode: item.itemCode },
          { itemCode: item.name }
        ]
      },
      include: { voucher: true },
      orderBy: { voucher: { date: 'asc' } }
    });

    const accounts = await prisma.account.findMany({
      where: item.companyId ? { companyId: item.companyId } : undefined,
      select: { id: true, masterCode: true, name: true, parentGrp: true, mobileNo: true, address: true }
    });
    const accountMap = new Map();
    accounts.forEach(a => {
      if (a.masterCode) accountMap.set(String(a.masterCode).trim(), a);
      if (a.id) accountMap.set(String(a.id).trim(), a);
    });

    const groupedVouchersMap = new Map();
    voucherItems.forEach(vi => {
      if (!vi.voucher) return;
      const key = `${vi.voucherId}_${vi.batchNumber || ''}`;
      if (groupedVouchersMap.has(key)) {
        const existing = groupedVouchersMap.get(key);
        existing.qty += (vi.qty || 0);
        existing.amount += (vi.amount || 0);
      } else {
        groupedVouchersMap.set(key, { ...vi, voucher: { ...vi.voucher } });
      }
    });
    
    const groupedVoucherItems = Array.from(groupedVouchersMap.values());
    groupedVoucherItems.sort((a, b) => new Date(a.voucher.date) - new Date(b.voucher.date));

    let globalRunningBalance = item.openingStock || 0;
    let openingBalanceForPeriod = globalRunningBalance;
    const history = [];

    let firstVoucherDate = startDate ? new Date(startDate) : new Date();
    if (!startDate) {
      if (financialYearId) {
        const firstV = groupedVoucherItems.find(vi => vi.voucher.financialYearId === financialYearId);
        if (firstV) firstVoucherDate = firstV.voucher.date;
      } else if (groupedVoucherItems.length > 0) {
        firstVoucherDate = groupedVoucherItems[0].voucher.date;
      }
    }

    let foundStartOfPeriod = false;

    groupedVoucherItems.forEach(vi => {
      const v = vi.voucher;
      const vDateStr = v.date ? new Date(v.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '';
      const qty = vi.qty || 0;
      const amount = vi.amount || 0;
      const type = v.type;
      
      let inward = 0;
      let outward = 0;

      if (['PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN'].includes(type)) {
        inward = qty;
      } else if (['SALES', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE'].includes(type)) {
        outward = qty;
      }

      if (sStr && vDateStr && vDateStr < sStr) {
        globalRunningBalance += (inward - outward);
        openingBalanceForPeriod = globalRunningBalance;
        return;
      }
      if (eStr && vDateStr && vDateStr > eStr) {
        return;
      }

      if (!sStr && financialYearId) {
        if (v.financialYearId !== financialYearId && !foundStartOfPeriod) {
          globalRunningBalance += (inward - outward);
          openingBalanceForPeriod = globalRunningBalance;
          return;
        } else if (v.financialYearId === financialYearId) {
          foundStartOfPeriod = true;
        }

        if (v.financialYearId !== financialYearId && foundStartOfPeriod) {
          return;
        }
      }

      globalRunningBalance += (inward - outward);

      const party = resolveParty(v, accountMap);
      const acc = accountMap.get(party.accountCode || v.accountCode);
      const partyMobile = party.mobileNo || v.mobileNo || acc?.mobileNo || '';
      const partyAddr = party.address || v.address || acc?.address || acc?.station || '';

      history.push({
        id: vi.id,
        voucherId: v.id,
        date: v.date,
        vchNo: v.vchNo,
        type: v.type,
        accountCode: party.accountCode || v.accountCode,
        partyName: party.name || v.accountCode,
        mobileNo: partyMobile,
        address: partyAddr,
        parentGrp: party.parentGrp || acc?.parentGrp || acc?.group || 'General Account',
        inward,
        outward,
        amount,
        balance: globalRunningBalance,
        unit: item.unit || ''
      });
    });

    history.unshift({
      id: 'opening-stock',
      voucherId: null,
      date: firstVoucherDate,
      vchNo: '—',
      type: 'OPENING_BALANCE',
      accountCode: '',
      partyName: startDate ? 'Opening Stock (Period Start)' : (financialYearId ? 'Opening Balance (from previous)' : 'Opening Stock (Initial)'),
      inward: 0,
      outward: 0,
      amount: 0,
      balance: openingBalanceForPeriod,
      unit: item.unit || ''
    });

    const partyItemSalesMap = {};

    groupedVoucherItems.forEach(vi => {
      const v = vi.voucher;
      if (!v) return;
      const vDateStr = v.date ? new Date(v.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '';
      if (sStr && vDateStr && vDateStr < sStr) return;
      if (eStr && vDateStr && vDateStr > eStr) return;

      const type = v.type;
      if (!['SALES', 'SALES_RETURN', 'POS_SETTLEMENT'].includes(type)) return;

      const party = resolveParty(v, accountMap);
      const name = party.name || 'Cash Customer';
      const key = party.accountCode || name;

      if (!partyItemSalesMap[key]) {
        partyItemSalesMap[key] = {
          accountCode: party.accountCode || '',
          partyName: name,
          mobileNo: party.mobileNo || '—',
          address: party.address || '—',
          parentGrp: party.parentGrp || 'General Account',
          totalSaleQty: 0,
          totalSaleAmt: 0,
          returnQty: 0,
          returnAmt: 0,
          netSaleQty: 0,
          netSaleAmt: 0
        };
      }

      const qty = Number(vi.qty || 0);
      const amt = Number(vi.amount || 0);

      if (type === 'SALES' || type === 'POS_SETTLEMENT') {
        partyItemSalesMap[key].totalSaleQty += qty;
        partyItemSalesMap[key].totalSaleAmt += amt;
      } else if (type === 'SALES_RETURN') {
        partyItemSalesMap[key].returnQty += qty;
        partyItemSalesMap[key].returnAmt += amt;
      }
    });

    const itemNetSalesByParty = Object.values(partyItemSalesMap).map(p => {
      p.totalSaleQty = Math.round(p.totalSaleQty * 100) / 100;
      p.totalSaleAmt = Math.round(p.totalSaleAmt * 100) / 100;
      p.returnQty = Math.round(p.returnQty * 100) / 100;
      p.returnAmt = Math.round(p.returnAmt * 100) / 100;
      p.netSaleQty = Math.round((p.totalSaleQty - p.returnQty) * 100) / 100;
      p.netSaleAmt = Math.round((p.totalSaleAmt - p.returnAmt) * 100) / 100;
      return p;
    });

    itemNetSalesByParty.sort((a, b) => b.netSaleQty - a.netSaleQty);

    const itemNetSalesTotals = itemNetSalesByParty.reduce((acc, p) => {
      acc.totalSaleQty += p.totalSaleQty;
      acc.totalSaleAmt += p.totalSaleAmt;
      acc.returnQty += p.returnQty;
      acc.returnAmt += p.returnAmt;
      acc.netSaleQty += p.netSaleQty;
      acc.netSaleAmt += p.netSaleAmt;
      return acc;
    }, { totalSaleQty: 0, totalSaleAmt: 0, returnQty: 0, returnAmt: 0, netSaleQty: 0, netSaleAmt: 0 });

    itemNetSalesTotals.totalParties = itemNetSalesByParty.length;

    history.reverse();

    return {
      item,
      history,
      itemNetSalesByParty,
      itemNetSalesTotals,
      openingBalance: openingBalanceForPeriod,
      closingBalance: globalRunningBalance
    };
  }

  async getPartyLedger(query, resolved) {
    const { accountCode, partyName, financialYearId, fyId, mobileNo, address } = query || {};

    if (!accountCode && !partyName) {
      throw new Error('accountCode or partyName required');
    }

    return await fetchPartyLedgerData({
      accountCode,
      partyName,
      companyId: query?.companyId || resolved?.companyId,
      financialYearId: financialYearId || fyId || resolved?.financialYearId,
      mobileNo,
      address
    });
  }

  async updatePartyInfo(body) {
    const { accountCode, aadharNo, dob, anniversary, mobileNo, address, panNo, gstNo, creditDays, creditLimit, partyName, voucherId, vchNo } = body;
    
    let targetCode = accountCode;
    if (!targetCode && (partyName || body.name)) {
      const lookupName = (partyName || body.name).trim();
      const acc = await prisma.account.findFirst({
        where: { name: lookupName }
      });
      if (acc) {
        targetCode = acc.masterCode || acc.id;
      }
    }

    if (!targetCode && !partyName && !voucherId && !vchNo) {
      throw new Error('accountCode, partyName, or voucher identifier is required');
    }

    const cleanAadhar = aadharNo !== undefined ? aadharNo.toString().replace(/[\s-]/g, '') : undefined;
    const cleanDob = dob !== undefined ? (dob ? dob.toString().trim() : '') : undefined;
    const cleanAnniversary = anniversary !== undefined ? (anniversary ? anniversary.toString().trim() : '') : undefined;
    const cleanMobile = mobileNo !== undefined ? mobileNo.toString().trim() : undefined;
    const cleanAddress = address !== undefined ? address.toString().trim() : undefined;
    const cleanPan = panNo !== undefined ? panNo.toString().trim().toUpperCase() : undefined;
    const cleanGst = gstNo !== undefined ? gstNo.toString().trim().toUpperCase() : undefined;

    let cleanCreditDays = undefined;
    if (creditDays !== undefined) {
      if (creditDays === null || creditDays === '' || creditDays === 'default' || creditDays === 0) {
        cleanCreditDays = null;
      } else {
        const parsed = parseInt(creditDays, 10);
        cleanCreditDays = isNaN(parsed) || parsed <= 0 ? null : parsed;
      }
    }

    let cleanCreditLimit = undefined;
    if (creditLimit !== undefined) {
      if (creditLimit === null || creditLimit === '' || creditLimit === 'unlimited') {
        cleanCreditLimit = 0;
      } else {
        const parsed = parseFloat(creditLimit);
        cleanCreditLimit = isNaN(parsed) || parsed < 0 ? 0 : parsed;
      }
    }

    const isTargetCash = String(targetCode || '').trim() === '1' ||
      ['cash', 'cash a/c', 'cash account', 'cash sales', 'cash purchase'].includes(String(partyName || '').toLowerCase().trim());

    // Sanitize address against shop address contamination
    const sanitizedAddress = (cleanAddress !== undefined && isShopAddress(cleanAddress)) ? '' : cleanAddress;

    let updated = { count: 0 };
    if (targetCode) {
      updated = await prisma.account.updateMany({
        where: {
          OR: [
            { masterCode: String(targetCode) },
            { id: isNaN(targetCode) ? -1 : Number(targetCode) }
          ]
        },
        data: {
          ...(cleanAadhar !== undefined ? { aadharNo: cleanAadhar } : {}),
          ...(cleanDob !== undefined ? { dob: cleanDob } : {}),
          ...(cleanAnniversary !== undefined ? { anniversary: cleanAnniversary } : {}),
          ...(cleanMobile !== undefined ? { mobileNo: cleanMobile } : {}),
          ...(sanitizedAddress !== undefined ? { address: isTargetCash ? '' : sanitizedAddress } : {}),
          ...(cleanPan !== undefined ? { panNo: cleanPan } : {}),
          ...(cleanGst !== undefined ? { gstNo: cleanGst } : {}),
          ...(cleanCreditDays !== undefined ? { creditDays: cleanCreditDays } : {}),
          ...(cleanCreditLimit !== undefined ? { creditLimit: cleanCreditLimit } : {})
        }
      });
    }

    // Cascade address update to vouchers for this specific party (NEVER cascade for Cash account)
    if ((sanitizedAddress !== undefined || cleanMobile !== undefined) && !isTargetCash) {
      if (targetCode && String(targetCode) !== '1') {
        await prisma.voucher.updateMany({
          where: { accountCode: String(targetCode) },
          data: {
            ...(sanitizedAddress !== undefined ? { address: sanitizedAddress } : {}),
            ...(cleanMobile !== undefined ? { mobileNo: cleanMobile } : {})
          }
        }).catch(e => console.warn('[LedgerDashboardService] Voucher bulk update notice:', e.message));
      }
      if (partyName && !['cash', 'cash a/c', 'cash account', 'cash sales', 'cash purchase'].includes(String(partyName).toLowerCase().trim())) {
        await prisma.voucher.updateMany({
          where: { partyName: String(partyName).trim() },
          data: {
            ...(sanitizedAddress !== undefined ? { address: sanitizedAddress } : {}),
            ...(cleanMobile !== undefined ? { mobileNo: cleanMobile } : {})
          }
        }).catch(e => console.warn('[LedgerDashboardService] Voucher party update notice:', e.message));
      }
    }

    // Specific voucher update if targeted by ID or Voucher No
    if (voucherId || vchNo) {
      const vchFilters = [];
      if (voucherId) {
        vchFilters.push({ id: voucherId });
        vchFilters.push({ vchCode: String(voucherId) });
      }
      if (vchNo) {
        vchFilters.push({ vchNo: String(vchNo) });
      }
      await prisma.voucher.updateMany({
        where: { OR: vchFilters },
        data: {
          ...(cleanAddress !== undefined ? { address: cleanAddress } : {}),
          ...(cleanMobile !== undefined ? { mobileNo: cleanMobile } : {})
        }
      }).catch(e => console.warn('[LedgerDashboardService] Single voucher update notice:', e.message));
    }

    try {
      const googleContactsService = require('../services/googleContactsService');
      const gCfg = googleContactsService.getConfig();
      if (gCfg.refreshToken) {
        googleContactsService.syncOrUpdateSingleAccount(prisma, accountCode).catch(e => {
          console.warn('[GoogleContacts] Auto-update party info notice:', e.message);
        });
      }
    } catch  {}

    invalidateAllCaches({ optimizeDb: false });
    return { success: true, count: updated.count };
  }
}

const ledgerDashboardServiceInstance = new LedgerDashboardService();
ledgerDashboardServiceInstance.fetchPartyLedgerData = fetchPartyLedgerData;
module.exports = ledgerDashboardServiceInstance;


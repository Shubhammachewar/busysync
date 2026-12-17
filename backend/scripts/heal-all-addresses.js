const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const SHOP_ADDRESSES = [];

function isShopAddress(addr) {
  if (!addr) return false;
  const clean = addr.trim().toLowerCase();
  for (const s of SHOP_ADDRESSES) {
    if (clean === s || clean.includes(s) || s.includes(clean)) return true;
  }
  return false;
}

function extractVillageFromName(name) {
  if (!name) return null;
  const clean = String(name).trim();
  if (clean.includes(',')) {
    const parts = clean.split(',');
    const v = parts[parts.length - 1].replace(/\[.*?\]|\(.*?\)/g, '').trim();
    if (v && v.length >= 2 && !v.toLowerCase().includes('ltd') && !v.toLowerCase().includes('pvt') && !v.toLowerCase().includes('agency') && !v.toLowerCase().includes('kendr')) {
      return v;
    }
  }
  if (clean.includes('(') && clean.includes(')')) {
    const match = clean.match(/\(([^)]+)\)/);
    if (match && match[1] && match[1].length >= 2 && !match[1].toLowerCase().includes('ltd')) {
      return match[1].trim();
    }
  }
  return null;
}

async function healAddresses() {
  console.log('--- STARTING COMPREHENSIVE ADDRESS HEALING ---');

  // 1. Clear shop address from Cash Account (code '1') and system accounts
  const cashAccounts = await prisma.account.updateMany({
    where: {
      OR: [
        { masterCode: '1' },
        { name: { in: ['Cash', 'cash', 'CASH', 'Cash A/c', 'Profit & Loss', 'Stock'] } }
      ]
    },
    data: { address: '' }
  });
  console.log(`[1] Cleared address on ${cashAccounts.count} cash/system accounts.`);

  // 2. Heal Accounts where address is empty or is shop address, but name has village
  const allAccounts = await prisma.account.findMany({
    select: { id: true, masterCode: true, name: true, address: true, mobileNo: true }
  });

  let accountsHealed = 0;
  for (const acc of allAccounts) {
    const hasShopAddr = isShopAddress(acc.address);
    if (!acc.address || acc.address.trim() === '' || hasShopAddr) {
      const extractedVillage = extractVillageFromName(acc.name);
      if (extractedVillage) {
        await prisma.account.update({
          where: { id: acc.id },
          data: { address: extractedVillage }
        });
        acc.address = extractedVillage;
        accountsHealed++;
      } else if (hasShopAddr) {
        await prisma.account.update({
          where: { id: acc.id },
          data: { address: '' }
        });
        acc.address = '';
      }
    }
  }
  console.log(`[2] Healed ${accountsHealed} accounts with village extracted from name.`);

  // 3. Build Account lookup maps for voucher healing
  const refreshedAccounts = await prisma.account.findMany({
    select: { masterCode: true, name: true, address: true, mobileNo: true }
  });
  const accByName = new Map();
  const accByCode = new Map();
  const accByMobile = new Map();

  for (const a of refreshedAccounts) {
    if (a.name) accByName.set(a.name.trim().toLowerCase(), a);
    if (a.masterCode && a.masterCode !== '1') accByCode.set(a.masterCode, a);
    if (a.mobileNo && a.mobileNo.length >= 10) {
      const mob = a.mobileNo.replace(/\D/g, '').slice(-10);
      if (mob) accByMobile.set(mob, a);
    }
  }

  // 4. Heal Vouchers with contaminated shop address (if provided via CLI or active company address)
  const targetBadAddress = process.argv[2] || '';
  const badVouchers = targetBadAddress
    ? await prisma.voucher.findMany({
        where: { address: targetBadAddress },
        select: { id: true, partyName: true, accountCode: true, accountCode2: true, mobileNo: true }
      })
    : [];

  let vchsWithRealAddr = 0;
  let vchsWithExtractedVillage = 0;
  let vchsCleared = 0;

  const BATCH_SIZE = 500;
  for (let i = 0; i < badVouchers.length; i += BATCH_SIZE) {
    const chunk = badVouchers.slice(i, i + BATCH_SIZE);
    const updates = chunk.map(v => {
      let resolvedAddr = '';
      const pName = (v.partyName || '').trim();
      const pNameLower = pName.toLowerCase();
      const cleanMob = (v.mobileNo || '').replace(/\D/g, '').slice(-10);

      // Check Account by party name
      let matchedAcc = pNameLower ? accByName.get(pNameLower) : null;
      // Check Account by mobile
      if (!matchedAcc && cleanMob) matchedAcc = accByMobile.get(cleanMob);
      // Check Account by code (if not cash code 1)
      if (!matchedAcc && v.accountCode && v.accountCode !== '1') matchedAcc = accByCode.get(v.accountCode);
      if (!matchedAcc && v.accountCode2 && v.accountCode2 !== '1') matchedAcc = accByCode.get(v.accountCode2);

      if (matchedAcc && matchedAcc.address && !isShopAddress(matchedAcc.address)) {
        resolvedAddr = matchedAcc.address;
        vchsWithRealAddr++;
      } else {
        const vVillage = extractVillageFromName(pName);
        if (vVillage) {
          resolvedAddr = vVillage;
          vchsWithExtractedVillage++;
        } else {
          resolvedAddr = '';
          vchsCleared++;
        }
      }

      return prisma.voucher.update({
        where: { id: v.id },
        data: { address: resolvedAddr }
      });
    });

    await prisma.$transaction(updates);
    if ((i + BATCH_SIZE) % 2500 === 0 || i + BATCH_SIZE >= badVouchers.length) {
      console.log(`  Processed ${Math.min(i + BATCH_SIZE, badVouchers.length)} / ${badVouchers.length} vouchers...`);
    }
  }

  console.log(`[4] Voucher healing complete:`);
  console.log(`    - Replaced with real account address: ${vchsWithRealAddr}`);
  console.log(`    - Replaced with village from party name: ${vchsWithExtractedVillage}`);
  console.log(`    - Cleared fake shop address: ${vchsCleared}`);
  console.log('--- ALL ADDRESS HEALING FINISHED SUCCESSFULLY ---');
}

healAddresses().catch(console.error).finally(() => prisma.$disconnect());


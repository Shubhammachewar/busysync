const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const pdfService = require('../services/pdfService');
const whatsappService = require('../services/whatsappService');
const fs = require('fs');
const { resolveParty } = require('../utils/dashboardHelper');

class VoucherDashboardService {
  async shareVoucherWhatsApp(body) {
    const { voucherId, targetWhatsApp, customMsg } = body;
    if (!targetWhatsApp) {
      throw new Error('Target WhatsApp number is required');
    }

    let voucher = null;
    const vId = parseInt(voucherId, 10);
    if (!isNaN(vId)) {
      voucher = await prisma.voucher.findUnique({
        where: { id: vId },
        include: { items: true, posSettlement: true, billSundries: true }
      });
    }
    if (!voucher && voucherId) {
      voucher = await prisma.voucher.findFirst({
        where: { vchNo: String(voucherId) },
        include: { items: true, posSettlement: true, billSundries: true }
      });
    }

    if (!voucher) throw new Error('Voucher not found');

    const rawPhones = String(targetWhatsApp).split(/[,\/|-]/);
    const validPhones = [];
    for (let raw of rawPhones) {
      let p = raw.replace(/\\D/g, '');
      if (p.length === 10) p = '91' + p;
      if (p.length >= 10 && p.length <= 15) {
        validPhones.push(p);
      }
    }
    const uniquePhones = [...new Set(validPhones)];
    if (uniquePhones.length === 0) throw new Error('No valid WhatsApp numbers found in target');

    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
    const defaultComp = await prisma.company.findFirst().catch(() => null);
    const shopName = settings.shopName || defaultComp?.name || 'Our Store';
    const shopPhone = settings.shopPhone || defaultComp?.phone || '';

    let acc1 = null;
    let acc2 = null;
    if (voucher.accountCode) {
      acc1 = await prisma.account.findFirst({ where: { masterCode: voucher.accountCode } });
    }
    if (voucher.accountCode2) {
      acc2 = await prisma.account.findFirst({ where: { masterCode: voucher.accountCode2 } });
    }

    const itemCodes = (voucher.items || []).map(i => i.itemCode).filter(Boolean);
    let itemMap = new Map();
    if (itemCodes.length > 0) {
      const dbItems = await prisma.item.findMany({
        where: {
          OR: [
            { itemCode: { in: itemCodes } },
            { name: { in: itemCodes } }
          ]
        }
      });
      dbItems.forEach(i => {
        itemMap.set(i.itemCode, i);
        itemMap.set(i.name, i);
      });
    }

    let message = customMsg;
    if (!message) {
      const vDate = voucher.date ? new Date(voucher.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
      const formattedTotal = (voucher.totalAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const party = voucher.partyName || acc2?.name || acc1?.name || voucher.accountCode || 'Valued Party';

      const itemsList = (voucher.items || []).slice(0, 10).map((item, idx) => {
        const dbItem = itemMap.get(item.itemCode);
        const name = dbItem ? dbItem.name : (item.itemName || 'Item');
        const unit = dbItem ? (dbItem.unit || '') : (item.unit || '');
        return `${idx + 1}. *${name}* x ${item.qty} ${unit} = ₹${(item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
      }).join('\\n');

      if (voucher.type === 'PAYMENT') {
        message = `💸 *PAYMENT ADVICE SLIP - ${shopName.toUpperCase()}*\n` +
          `━━━━━━━━━━━━━━━━━━━━━\n` +
          `📋 *Voucher No:* ${voucher.vchNo || 'Auto'}\n` +
          `📅 *Date:* ${vDate}\n` +
          `👤 *Paid To:* ${party}\n` +
          `💵 *Amount Paid:* ₹${formattedTotal}\n` +
          `🏦 *Payment Source:* ${acc1?.name || 'Cash/Bank'}\n` +
          (voucher.instType ? `💳 *Payment Mode:* ${voucher.instType}${voucher.instNo ? ` (Ref/Cheque: ${voucher.instNo})` : ''}\n` : '') +
          (voucher.shortNarration ? `📌 *Short Narration:* ${voucher.shortNarration}\n` : '') +
          (voucher.longNarration ? `📝 *Long Narration:* ${voucher.longNarration}\n` : (voucher.partyName && voucher.partyName !== party ? `📝 *Remarks:* ${voucher.partyName}\n` : '')) +
          `━━━━━━━━━━━━━━━━━━━━━\n` +
          `✅ Payment processed successfully.\n` +
          `📞 Contact: ${shopPhone}`;
      } else if (voucher.type === 'RECEIPT') {
        message = `🧾 *RECEIPT ACKNOWLEDGEMENT - ${shopName.toUpperCase()}*\n` +
          `━━━━━━━━━━━━━━━━━━━━━\n` +
          `📋 *Receipt No:* ${voucher.vchNo || 'Auto'}\n` +
          `📅 *Date:* ${vDate}\n` +
          `👤 *Received From:* ${party}\n` +
          `💵 *Amount Received:* ₹${formattedTotal}\n` +
          `💰 *Received Via:* ${acc1?.name || 'Cash/Bank'}\n` +
          (voucher.instType ? `💳 *Instrument Type:* ${voucher.instType}${voucher.instNo ? ` (Inst/Ref No: ${voucher.instNo})` : ''}\n` : '') +
          (voucher.shortNarration ? `📌 *Short Narration:* ${voucher.shortNarration}\n` : '') +
          (voucher.longNarration ? `📝 *Long Narration:* ${voucher.longNarration}\n` : (voucher.partyName && voucher.partyName !== party ? `📝 *Remarks:* ${voucher.partyName}\n` : '')) +
          `━━━━━━━━━━━━━━━━━━━━━\n` +
          `🙏 Thank you for your payment!\n` +
          `📞 Contact: ${shopPhone}`;
      } else if (voucher.type === 'SALES_RETURN' || voucher.type === 'CREDIT_NOTE') {
        message = `🔄 *CREDIT NOTE (SALE RETURN) - ${shopName.toUpperCase()}*\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          `📋 *Credit Note No:* ${voucher.vchNo || 'Auto'}\\n` +
          `📅 *Date:* ${vDate}\\n` +
          `👤 *Customer:* ${party}\\n` +
          `💵 *Credit Amount:* ₹${formattedTotal}\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          (itemsList ? `📦 *ITEMS RETURNED:*\\n${itemsList}\\n━━━━━━━━━━━━━━━━━━━━━\\n` : '') +
          `📞 Contact: ${shopPhone}`;
      } else if (voucher.type === 'PURCHASE_RETURN' || voucher.type === 'DEBIT_NOTE') {
        message = `📦 *DEBIT NOTE (PURCHASE RETURN) - ${shopName.toUpperCase()}*\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          `📋 *Debit Note No:* ${voucher.vchNo || 'Auto'}\\n` +
          `📅 *Date:* ${vDate}\\n` +
          `👤 *Supplier:* ${party}\\n` +
          `💵 *Debit Amount:* ₹${formattedTotal}\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          (itemsList ? `📦 *ITEMS RETURNED:*\\n${itemsList}\\n━━━━━━━━━━━━━━━━━━━━━\\n` : '') +
          `📞 Contact: ${shopPhone}`;
      } else if (voucher.type === 'PURCHASE') {
        message = `📥 *PURCHASE BILL - ${shopName.toUpperCase()}*\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          `📋 *Bill No:* ${voucher.vchNo || 'Auto'}\\n` +
          `📅 *Date:* ${vDate}\\n` +
          `👤 *Supplier:* ${party}\\n` +
          `💵 *Bill Amount:* ₹${formattedTotal}\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          (itemsList ? `📦 *ITEMS PURCHASED:*\\n${itemsList}\\n━━━━━━━━━━━━━━━━━━━━━\\n` : '') +
          `📞 Contact: ${shopPhone}`;
      } else if (voucher.type === 'JOURNAL' || voucher.type === 'CONTRA') {
        message = `📑 *${voucher.type === 'CONTRA' ? 'CONTRA ENTRY' : 'JOURNAL ENTRY'} - ${shopName.toUpperCase()}*\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          `📋 *Voucher No:* ${voucher.vchNo || 'Auto'}\\n` +
          `📅 *Date:* ${vDate}\\n` +
          `💵 *Total Amount:* ₹${formattedTotal}\\n` +
          `🔺 *Debit (Dr):* ${acc1?.name || voucher.accountCode || 'Debit Account'}\\n` +
          `🔻 *Credit (Cr):* ${acc2?.name || voucher.accountCode2 || 'Credit Account'}\\n` +
          (voucher.partyName ? `📝 *Narration:* ${voucher.partyName}\\n` : '') +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          `📞 Contact: ${shopPhone}`;
      } else {
        message = `🧾 *TAX INVOICE / RECEIPT - ${shopName.toUpperCase()}*\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          `📋 *Voucher No:* ${voucher.vchNo || 'Auto'}\\n` +
          `📅 *Date:* ${vDate}\\n` +
          `👤 *Customer:* ${party}\\n` +
          `💵 *Total Amount:* ₹${formattedTotal}\\n` +
          `━━━━━━━━━━━━━━━━━━━━━\\n` +
          (itemsList ? `📦 *ITEMS PURCHASED:*\\n${itemsList}\\n━━━━━━━━━━━━━━━━━━━━━\\n` : '') +
          `🙏 Thank you for your business!\\n` +
          `📞 Contact: ${shopPhone}`;
      }
    }

    let dispatched = false;
    let isQueued = false;
    let pdfPath = null;
    let errors = [];

    try {
      const pdfRes = await pdfService.generateVoucherPdf(voucher.id);
      pdfPath = typeof pdfRes === 'string' ? pdfRes : (pdfRes?.pdfPath || null);
    } catch (pdfErr) {
      console.warn('[Voucher WhatsApp Share] PDF generation warning:', pdfErr.message);
    }

    const isConnected = whatsappService.status === 'CONNECTED' && !!whatsappService.client;

    for (const phone of uniquePhones) {
      try {
        if (isConnected) {
          if (pdfPath && fs.existsSync(pdfPath)) {
            await whatsappService.sendMediaMessage(phone, pdfPath, message, 'VOUCHER_DOCUMENT');
          } else {
            await whatsappService.sendMessage(phone, message, 'VOUCHER_RECEIPT');
          }
          dispatched = true;
        } else {
          await whatsappService.queueOfflineMessage({
            phone,
            message,
            mediaUrl: pdfPath || null,
            type: 'VOUCHER_DOCUMENT'
          });
          isQueued = true;
          dispatched = true;
        }
      } catch (waErr) {
        console.warn(`[Voucher WhatsApp Share] Direct send error for ${phone}, enqueuing internally:`, waErr.message);
        try {
          await whatsappService.queueOfflineMessage({
            phone,
            message,
            mediaUrl: pdfPath || null,
            type: 'VOUCHER_DOCUMENT'
          });
          isQueued = true;
          dispatched = true;
        } catch (qErr) {
          console.error(`[Voucher WhatsApp Share] Failed to enqueue internally for ${phone}:`, qErr.message);
          errors.push(`Failed for ${phone}: ${qErr.message}`);
        }
      }
    }

    return {
      success: true,
      dispatched,
      isQueued,
      hasPdf: !!pdfPath,
      message: isQueued
        ? `Voucher PDF queued in internal WhatsApp for ${uniquePhones.length} numbers. It will be sent automatically.`
        : `Voucher PDF dispatched successfully to ${uniquePhones.length} numbers via internal WhatsApp!`,
      errors: errors.length > 0 ? errors : undefined
    };
  }

  async getVoucherPdfPath(id, options = {}) {
    return await pdfService.generateVoucherPdf(id, options);
  }

  async getVoucherDetails(id) {
    let voucher = null;
    const voucherId = parseInt(id, 10);
    if (!isNaN(voucherId)) {
      voucher = await prisma.voucher.findUnique({
        where: { id: voucherId },
        include: { items: true, posSettlement: true, billSundries: true }
      });
    }
    if (!voucher && id) {
      voucher = await prisma.voucher.findFirst({
        where: { vchNo: String(id) },
        include: { items: true, posSettlement: true, billSundries: true }
      });
    }

    if (!voucher) throw new Error('Voucher not found');

    let accountMap = new Map();
    if (voucher.accountCode) {
      const acc = await prisma.account.findFirst({ where: { masterCode: voucher.accountCode } });
      if (acc) accountMap.set(acc.masterCode, acc);
    }
    if (voucher.accountCode2) {
      const acc2 = await prisma.account.findFirst({ where: { masterCode: voucher.accountCode2 } });
      if (acc2) accountMap.set(acc2.masterCode, acc2);
    }

    const party = resolveParty(voucher, accountMap);

    const itemCodes = (voucher.items || []).map(i => i.itemCode).filter(Boolean);
    let itemMap = new Map();
    if (itemCodes.length > 0) {
      const items = await prisma.item.findMany({
        where: {
          OR: [
            { itemCode: { in: itemCodes } },
            { name: { in: itemCodes } }
          ]
        }
      });
      items.forEach(i => {
        itemMap.set(i.itemCode, i);
        itemMap.set(i.name, i);
      });
    }

    const enrichedItems = (voucher.items || []).map(vi => {
      const itm = itemMap.get(vi.itemCode);
      const cleanName = itm ? itm.name : (vi.itemName || 'Item');
      return {
        ...vi,
        itemName: cleanName,
        name: cleanName,
        unit: itm ? (itm.unit || '') : '',
        manufacturer: itm ? (itm.mfgData || '') : '',
        mfgData: itm ? (itm.mfgData || '') : '',
        hsnCode: itm ? (itm.hsnCode || '') : '',
        gstRate: itm ? (itm.taxCategory || '') : '',
        taxCategory: itm ? (itm.taxCategory || '') : '',
        displayCode: itm ? (itm.mfgData || '') : ''
      };
    });

    const itemsSubtotal = enrichedItems.reduce((sum, i) => sum + (i.amount || 0), 0);
    const billSundryTotal = (voucher.totalAmt || 0) - itemsSubtotal;

    const sundryList = Array.isArray(voucher.billSundries) ? voucher.billSundries : [];
    const billSundry = {
      itemsSubtotal,
      billSundryTotal,
      hasSundry: sundryList.length > 0 || Math.abs(billSundryTotal) > 0.01,
      list: sundryList.map(s => ({
        code: s.sundryCode,
        name: s.name,
        rate: s.rate,
        amount: s.amount
      }))
    };

    let settlementDetails = null;
    if (voucher.posSettlement) {
      const pos = voucher.posSettlement;
      const totalSettled = (pos.cashAmt || 0) + (pos.chequeAmt || 0) + (pos.ccAmt1 || 0) + (pos.ccAmt2 || 0) + (pos.ccAmt3 || 0);
      
      const posAccCodes = [pos.cashAccCode, pos.chequeAccCode, pos.ccAccCode1, pos.ccAccCode2, pos.ccAccCode3].filter(Boolean);
      let posAccMap = new Map();
      if (posAccCodes.length > 0) {
        const posAccs = await prisma.account.findMany({ where: { masterCode: { in: posAccCodes } } });
        posAccMap = new Map(posAccs.map(a => [a.masterCode, a.name]));
      }

      settlementDetails = {
        totalSettled,
        unsettledAmount: Math.max(0, (voucher.totalAmt || 0) - totalSettled),
        methods: [
          { mode: 'Cash Payment', amount: pos.cashAmt, accountCode: pos.cashAccCode, accountName: posAccMap.get(pos.cashAccCode) || 'Cash Account' },
          { mode: 'Cheque / Bank Transfer', amount: pos.chequeAmt, accountCode: pos.chequeAccCode, accountName: posAccMap.get(pos.chequeAccCode) || 'Bank Account' },
          { mode: 'Card / UPI / Digital', amount: pos.ccAmt1, accountCode: pos.ccAccCode1, accountName: posAccMap.get(pos.ccAccCode1) || 'POS Account' },
          { mode: 'Card / UPI #2', amount: pos.ccAmt2, accountCode: pos.ccAccCode2, accountName: posAccMap.get(pos.ccAccCode2) || 'POS Account 2' },
          { mode: 'Card / UPI #3', amount: pos.ccAmt3, accountCode: pos.ccAccCode3, accountName: posAccMap.get(pos.ccAccCode3) || 'POS Account 3' }
        ].filter(m => (m.amount || 0) > 0)
      };
    }

    const FINANCIAL_TYPES = new Set(['PAYMENT', 'RECEIPT', 'JOURNAL', 'CONTRA']);
    const isFinancialType = FINANCIAL_TYPES.has(voucher.type) || (enrichedItems.length === 0 && ['CREDIT_NOTE', 'DEBIT_NOTE'].includes(voucher.type));
    
    let financialInfo = null;
    if (isFinancialType) {
      const acc1 = accountMap.get(voucher.accountCode) ||
        (voucher.accountCode ? await prisma.account.findFirst({ where: { masterCode: voucher.accountCode } }) : null);
      const acc2 = accountMap.get(voucher.accountCode2) ||
        (voucher.accountCode2 ? await prisma.account.findFirst({ where: { masterCode: voucher.accountCode2 } }) : null);

      const isCashOrBank = (a) => {
        if (!a) return false;
        const code = String(a.masterCode || '');
        const grp = String(a.parentGrp || '').toLowerCase();
        const nm = String(a.name || '').toLowerCase();
        return code === '1' || grp.includes('cash') || grp.includes('bank') || nm.includes('cash') || nm.includes('bank') || nm.includes('paytm');
      };

      let drAcc = acc1;
      let crAcc = acc2;

      if (voucher.type === 'RECEIPT') {
        if (isCashOrBank(acc2) && !isCashOrBank(acc1)) {
          drAcc = acc2;
          crAcc = acc1;
        } else if (!isCashOrBank(acc1) && isCashOrBank(acc2)) {
          drAcc = acc2;
          crAcc = acc1;
        } else {
          drAcc = acc1;
          crAcc = acc2;
        }
      } else if (voucher.type === 'PAYMENT') {
        if (isCashOrBank(acc1) && !isCashOrBank(acc2)) {
          crAcc = acc1;
          drAcc = acc2;
        } else {
          drAcc = acc1;
          crAcc = acc2;
        }
      }

      financialInfo = {
        voucherType: voucher.type,
        amount: voucher.totalAmt || 0,
        narration: voucher.partyName || '',
        shortNarration: voucher.shortNarration || '',
        longNarration: voucher.longNarration || '',
        instType: voucher.instType || '',
        instNo: voucher.instNo || '',
        refBillNo: voucher.refBillNo || '',
        refBillDate: voucher.refBillDate || '',
        refBillAmount: voucher.refBillAmount || null,
        drAccount: {
          code: drAcc?.masterCode || voucher.accountCode || null,
          name: drAcc?.name || voucher.accountCode || 'Debit Account',
          group: drAcc?.parentGrp || '',
          mobileNo: drAcc?.mobileNo || '',
          address: drAcc?.address || ''
        },
        crAccount: {
          code: crAcc?.masterCode || voucher.accountCode2 || null,
          name: crAcc?.name || voucher.accountCode2 || 'Credit Account',
          group: crAcc?.parentGrp || '',
          mobileNo: crAcc?.mobileNo || '',
          address: crAcc?.address || ''
        },
        flow: {
          from: crAcc?.name || 'Source Account',
          to: drAcc?.name || 'Destination Account',
          label: voucher.type === 'PAYMENT' ? 'Paid to' : voucher.type === 'RECEIPT' ? 'Received from' : voucher.type === 'CONTRA' ? 'Transfer to' : 'Debit to'
        },
        drAccountCode: drAcc?.masterCode || voucher.accountCode || null,
        drAccountName: drAcc?.name || voucher.accountCode || 'Debit Account',
        crAccountCode: crAcc?.masterCode || voucher.accountCode2 || null,
        crAccountName: crAcc?.name || voucher.accountCode2 || 'Credit Account',
      };
    }

    const resolvedMobile = party.mobileNo || financialInfo?.drAccount?.mobileNo || financialInfo?.crAccount?.mobileNo || '';

    return {
      ...voucher,
      partyName: party.name,
      mobileNo: resolvedMobile,
      address: party.address,
      items: enrichedItems,
      billSundry: billSundry,
      settlementDetails: settlementDetails,
      financialInfo: financialInfo,
      journalInfo: financialInfo, 
      isFinancial: isFinancialType
    };
  }
}

module.exports = new VoucherDashboardService();

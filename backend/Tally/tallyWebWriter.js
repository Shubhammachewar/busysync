'use strict';

const TallyClient = require('./tallyClient');
const outwardSyncService = require('../src/services/outwardSyncService');

function escXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toTallyDate(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function buildEnvelope({ reportName = 'Vouchers', companyName = '', bodyXml = '' }) {
  const companyTag = companyName
    ? `<STATICVARIABLES><SVCURRENTCOMPANY>${escXml(companyName)}</SVCURRENTCOMPANY></STATICVARIABLES>`
    : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>${escXml(reportName)}</REPORTNAME>
        ${companyTag}
      </REQUESTDESC>
      <REQUESTDATA>
        ${bodyXml}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

function parseTallyImportResponse(responseText) {
  const text = String(responseText || '');
  const lineErrMatch = text.match(/<LINEERROR>([\s\S]*?)<\/LINEERROR>/i);
  const errorsMatch = text.match(/<ERRORS>(\d+)<\/ERRORS>/i);
  const createdMatch = text.match(/<CREATED>(\d+)<\/CREATED>/i);
  const alteredMatch = text.match(/<ALTERED>(\d+)<\/ALTERED>/i);

  const errors = errorsMatch ? parseInt(errorsMatch[1], 10) : 0;
  const lineError = lineErrMatch ? lineErrMatch[1].trim() : null;
  const created = createdMatch ? parseInt(createdMatch[1], 10) : 0;
  const altered = alteredMatch ? parseInt(alteredMatch[1], 10) : 0;

  return {
    ok: errors === 0 && !lineError,
    created,
    altered,
    errors,
    lineError
  };
}

async function resolveCompanyContext(prisma, resolved, body = {}) {
  let companyId = resolved?.companyId || null;
  let companyCode = resolved?.companyCode || body?.companyCode || '';
  let companyName = '';
  let fyId = resolved?.financialYearId || (resolved?.companyFyIds?.[0] || null);

  if (companyId || companyCode) {
    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          ...(companyId ? [{ id: companyId }] : []),
          ...(companyCode ? [{ companyCode }] : [])
        ]
      },
      include: { financialYears: { orderBy: { startDate: 'desc' }, take: 1 } }
    }).catch(() => null);

    if (comp) {
      companyId = comp.id;
      companyCode = comp.companyCode;
      companyName = comp.name;
      if (!fyId && comp.financialYears?.[0]?.id) {
        fyId = comp.financialYears[0].id;
      }
    }
  }

  // Strip ' (Tally)' or similar UI suffixes if needed when matching Tally company name
  const cleanTallyCompanyName = String(body?.tallyCompanyName || companyName || '')
    .replace(/\s*\(Tally.*?\)$/i, '')
    .trim();

  return { companyId, companyCode, companyName: cleanTallyCompanyName, fyId };
}

async function pushOrQueueXml({ xml, entityType, action, companyCode, host, port }) {
  const client = new TallyClient({
    host: host || process.env.TALLY_HOST || '127.0.0.1',
    port: port || process.env.TALLY_PORT || 9000,
    timeout: 6000
  });

  try {
    const resp = await client.sendXml(xml, { timeout: 6000 });
    const parsed = parseTallyImportResponse(resp);
    if (parsed.ok) {
      return {
        pushed: true,
        queued: false,
        created: parsed.created,
        altered: parsed.altered,
        message: 'Live synced into TallyPrime (Port 9000).'
      };
    }

    // Tally rejected the payload (e.g. missing ledger or company mismatch) - queue for review
    const q = await outwardSyncService.enqueueOutward(entityType, action, xml, 'TALLY', companyCode);
    return {
      pushed: false,
      queued: Boolean(q?.success),
      queueId: q?.queueId || null,
      tallyError: parsed.lineError || `Tally returned ${parsed.errors} error(s)`,
      message: `Saved locally; TallyPrime notice: ${parsed.lineError || 'Queued for retry'}`
    };
  } catch (err) {
    const q = await outwardSyncService.enqueueOutward(entityType, action, xml, 'TALLY', companyCode);
    return {
      pushed: false,
      queued: Boolean(q?.success),
      queueId: q?.queueId || null,
      tallyError: err.code === 'ECONNREFUSED' ? 'TallyPrime Port 9000 offline' : err.message,
      message: 'Saved in BusySync & queued for TallyPrime (open Tally XML Server on Port 9000 & click Retry Queue).'
    };
  }
}

function buildLedgerXml({ name, parentGrp = 'Sundry Debtors', address = '', mobileNo = '', email = '', gstNo = '', openingBal = 0, isModify = false, oldName = '' }) {
  const targetName = isModify && oldName ? oldName : name;
  const action = isModify ? 'Alter' : 'Create';
  const addrTag = address ? `<ADDRESS.LIST TYPE="String"><ADDRESS>${escXml(address)}</ADDRESS></ADDRESS.LIST>` : '';
  return `<TALLYMESSAGE xmlns:UDF="TallyUDF">
    <LEDGER NAME="${escXml(targetName)}" ACTION="${action}">
      <NAME.LIST><NAME>${escXml(name)}</NAME></NAME.LIST>
      <PARENT>${escXml(parentGrp || 'Sundry Debtors')}</PARENT>
      ${addrTag}
      ${mobileNo ? `<LEDGERMOBILE>${escXml(mobileNo)}</LEDGERMOBILE>` : ''}
      ${email ? `<EMAIL>${escXml(email)}</EMAIL>` : ''}
      ${gstNo ? `<PARTYGSTIN>${escXml(gstNo)}</PARTYGSTIN>` : ''}
      <OPENINGBALANCE>${Number(openingBal || 0).toFixed(2)}</OPENINGBALANCE>
    </LEDGER>
  </TALLYMESSAGE>`;
}

function buildStockItemXml({ name, parentGrp = 'Primary', unit = 'Nos', hsnCode = '', salePrice = 0, purchasePrice = 0, openingStock = 0, isModify = false, oldName = '' }) {
  const targetName = isModify && oldName ? oldName : name;
  const action = isModify ? 'Alter' : 'Create';
  const today = toTallyDate(new Date());
  return `<TALLYMESSAGE xmlns:UDF="TallyUDF">
    <STOCKITEM NAME="${escXml(targetName)}" ACTION="${action}">
      <NAME.LIST><NAME>${escXml(name)}</NAME></NAME.LIST>
      <PARENT>${escXml(parentGrp || 'Primary')}</PARENT>
      <BASEUNITS>${escXml(unit || 'Nos')}</BASEUNITS>
      <GSTAPPLICABLE>&#4; Applicable</GSTAPPLICABLE>
      ${hsnCode ? `<HSNDETAILS.LIST><APPLICABLEFROM>${today}</APPLICABLEFROM><HSNCODE>${escXml(hsnCode)}</HSNCODE></HSNDETAILS.LIST>` : ''}
      ${Number(purchasePrice) > 0 ? `<STANDARDCOSTLIST.LIST><DATE>${today}</DATE><RATE>${Number(purchasePrice).toFixed(2)}/${escXml(unit || 'Nos')}</RATE></STANDARDCOSTLIST.LIST>` : ''}
      ${Number(salePrice) > 0 ? `<STANDARDPRICELIST.LIST><DATE>${today}</DATE><RATE>${Number(salePrice).toFixed(2)}/${escXml(unit || 'Nos')}</RATE></STANDARDPRICELIST.LIST>` : ''}
      ${!isModify && Number(openingStock) > 0 ? `<OPENINGBALANCE>${Number(openingStock)} ${escXml(unit || 'Nos')}</OPENINGBALANCE>` : ''}
    </STOCKITEM>
  </TALLYMESSAGE>`;
}

function buildVoucherXml({ tallyVchType, vchNo, date, partyName, counterLedger, amount, items = [], narration = '' }) {
  const tallyDate = toTallyDate(date);
  const cleanParty = String(partyName || 'Cash').trim();
  const cleanAmt = Math.abs(Number(amount) || 0);
  const isDebitParty = ['Sales', 'Debit Note', 'Payment'].includes(tallyVchType);
  const partySign = isDebitParty ? -cleanAmt : cleanAmt;
  const counterSign = -partySign;

  let ledgerEntriesXml = '';
  if (tallyVchType !== 'Stock Journal') {
    ledgerEntriesXml = `
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${escXml(cleanParty)}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>${isDebitParty ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
        <ISPARTYLEDGER>Yes</ISPARTYLEDGER>
        <AMOUNT>${partySign.toFixed(2)}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${escXml(counterLedger || (tallyVchType === 'Purchase' ? 'Purchase Accounts' : 'Sales Accounts'))}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>${isDebitParty ? 'No' : 'Yes'}</ISDEEMEDPOSITIVE>
        <AMOUNT>${counterSign.toFixed(2)}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>`;
  }

  const invEntriesXml = (items || []).map(it => {
    const qty = Math.abs(Number(it.qty || it.quantity || 0));
    const rate = Number(it.rate || it.price || 0);
    const amt = Math.abs(Number(it.amount || (qty * rate)));
    const unit = it.unit || it.mainUnit || 'Nos';
    const isOutward = ['Sales', 'Debit Note', 'Sales Order'].includes(tallyVchType);
    return `
      <ALLINVENTORYENTRIES.LIST>
        <STOCKITEMNAME>${escXml(it.itemName || it.name || '')}</STOCKITEMNAME>
        <ISDEEMEDPOSITIVE>${isOutward ? 'No' : 'Yes'}</ISDEEMEDPOSITIVE>
        <RATE>${rate.toFixed(2)}/${escXml(unit)}</RATE>
        <AMOUNT>${(isOutward ? amt : -amt).toFixed(2)}</AMOUNT>
        <ACTUALQTY>${qty} ${escXml(unit)}</ACTUALQTY>
        <BILLEDQTY>${qty} ${escXml(unit)}</BILLEDQTY>
      </ALLINVENTORYENTRIES.LIST>`;
  }).join('\n');

  return `<TALLYMESSAGE xmlns:UDF="TallyUDF">
    <VOUCHER VCHTYPE="${escXml(tallyVchType)}" ACTION="Create">
      <DATE>${tallyDate}</DATE>
      <VOUCHERTYPENAME>${escXml(tallyVchType)}</VOUCHERTYPENAME>
      <VOUCHERNUMBER>${escXml(vchNo)}</VOUCHERNUMBER>
      <PARTYLEDGERNAME>${escXml(cleanParty)}</PARTYLEDGERNAME>
      <NARRATION>${escXml(narration || '')}</NARRATION>
      ${ledgerEntriesXml}
      ${invEntriesXml}
    </VOUCHER>
  </TALLYMESSAGE>`;
}

const VOUCHER_TYPE_MAP = {
  SALES: { tallyType: 'Sales', dbType: 'SALES', prefix: 'SL', counterDefault: 'Sales Accounts' },
  PURCHASE: { tallyType: 'Purchase', dbType: 'PURCHASE', prefix: 'PR', counterDefault: 'Purchase Accounts' },
  SALES_RETURN: { tallyType: 'Credit Note', dbType: 'SALES_RETURN', prefix: 'CN', counterDefault: 'Sales Return' },
  PURCHASE_RETURN: { tallyType: 'Debit Note', dbType: 'PURCHASE_RETURN', prefix: 'DN', counterDefault: 'Purchase Return' },
  RECEIPT: { tallyType: 'Receipt', dbType: 'RECEIPT', prefix: 'RCP', counterDefault: 'Cash' },
  PAYMENT: { tallyType: 'Payment', dbType: 'PAYMENT', prefix: 'PAY', counterDefault: 'Cash' },
  CONTRA: { tallyType: 'Contra', dbType: 'CONTRA', prefix: 'CNT', counterDefault: 'Cash' },
  JOURNAL: { tallyType: 'Journal', dbType: 'JOURNAL', prefix: 'JRN', counterDefault: 'Suspense A/c' },
  STOCK_TRANSFER: { tallyType: 'Stock Journal', dbType: 'STOCK_TRANSFER', prefix: 'ST', counterDefault: '' },
  SALES_ORDER: { tallyType: 'Sales Order', dbType: 'SALES_ORDER', prefix: 'SO', counterDefault: 'Sales Accounts' }
};

async function handleSaveAccount({ mode = 'CREATE', body, resolved, prisma, io, recordAudit }) {
  const ctx = await resolveCompanyContext(prisma, resolved, body);
  const name = String(body.name || '').trim();
  if (!name) throw new Error('Account / Party Name is required');

  const isModify = mode === 'MODIFY';
  const masterCode = body.masterCode || body.accountCode || `TL_ACC_${Date.now().toString().slice(-6)}`;
  const xmlBody = buildLedgerXml({
    name,
    parentGrp: body.parentGrp || 'Sundry Debtors',
    address: body.address || '',
    mobileNo: body.mobileNo || '',
    email: body.email || '',
    gstNo: body.gstNo || '',
    openingBal: body.openingBal || 0,
    isModify,
    oldName: body.oldName || body.originalName || name
  });
  const xml = buildEnvelope({ reportName: 'All Masters', companyName: ctx.companyName, bodyXml: xmlBody });
  const tallyRes = await pushOrQueueXml({
    xml,
    entityType: 'LEDGER',
    action: isModify ? 'MODIFY' : 'CREATE',
    companyCode: ctx.companyCode
  });

  if (ctx.companyId) {
    const existing = await prisma.account.findFirst({
      where: { companyId: ctx.companyId, OR: [{ masterCode }, { name }] }
    }).catch(() => null);

    if (existing) {
      await prisma.account.update({
        where: { id: existing.id },
        data: {
          name,
          parentGrp: body.parentGrp || existing.parentGrp,
          address: body.address ?? existing.address,
          mobileNo: body.mobileNo ?? existing.mobileNo,
          email: body.email ?? existing.email,
          gstNo: body.gstNo ?? existing.gstNo
        }
      }).catch(() => {});
    } else {
      await prisma.account.create({
        data: {
          masterCode,
          name,
          parentGrp: body.parentGrp || 'Sundry Debtors',
          address: body.address || null,
          mobileNo: body.mobileNo || null,
          email: body.email || null,
          gstNo: body.gstNo || null,
          openingBal: Number(body.openingBal || 0),
          companyId: ctx.companyId
        }
      }).catch(() => {});
    }
  }

  recordAudit?.({
    action: isModify ? 'TALLY_LEDGER_MODIFIED' : 'TALLY_LEDGER_CREATED',
    vchType: 'Ledger',
    vchNo: name,
    details: tallyRes.message
  });
  io?.emit('data_updated', { source: 'TALLY_WEB', entity: 'ACCOUNT' });

  return {
    success: true,
    masterCode,
    tallyPushed: tallyRes.pushed,
    queued: tallyRes.queued,
    message: tallyRes.message
  };
}

async function handleSaveItem({ mode = 'CREATE', body, resolved, prisma, io, recordAudit }) {
  const ctx = await resolveCompanyContext(prisma, resolved, body);
  const name = String(body.name || body.itemName || '').trim();
  if (!name) throw new Error('Item Name is required');

  const isModify = mode === 'MODIFY' || mode === 'PRICE';
  const itemCode = body.itemCode || `TL_ITM_${Date.now().toString().slice(-6)}`;
  const xmlBody = buildStockItemXml({
    name,
    parentGrp: body.parentGrp || 'Primary',
    unit: body.mainUnit || body.unit || 'Nos',
    hsnCode: body.hsnCode || '',
    salePrice: body.salePrice || 0,
    purchasePrice: body.purchasePrice || 0,
    openingStock: body.openingStock || 0,
    isModify,
    oldName: body.oldName || body.originalName || name
  });
  const xml = buildEnvelope({ reportName: 'All Masters', companyName: ctx.companyName, bodyXml: xmlBody });
  const tallyRes = await pushOrQueueXml({
    xml,
    entityType: 'STOCKITEM',
    action: isModify ? 'MODIFY' : 'CREATE',
    companyCode: ctx.companyCode
  });

  if (ctx.companyId) {
    const existing = await prisma.item.findFirst({
      where: { companyId: ctx.companyId, OR: [{ itemCode }, { name }] }
    }).catch(() => null);

    if (existing) {
      await prisma.item.update({
        where: { id: existing.id },
        data: {
          name,
          parentGrp: body.parentGrp ?? existing.parentGrp,
          hsnCode: body.hsnCode ?? existing.hsnCode,
          mainUnit: body.mainUnit ?? existing.mainUnit,
          ...(body.salePrice !== undefined ? { salePrice: Number(body.salePrice) || 0 } : {}),
          ...(body.purchasePrice !== undefined ? { purchasePrice: Number(body.purchasePrice) || 0 } : {}),
          ...(body.mrp !== undefined ? { mrp: Number(body.mrp) || 0 } : {})
        }
      }).catch(() => {});
    } else {
      await prisma.item.create({
        data: {
          itemCode,
          name,
          parentGrp: body.parentGrp || 'Primary',
          hsnCode: body.hsnCode || null,
          mainUnit: body.mainUnit || 'Nos',
          salePrice: Number(body.salePrice || 0),
          purchasePrice: Number(body.purchasePrice || 0),
          mrp: Number(body.mrp || 0),
          openingStock: Number(body.openingStock || 0),
          closingStock: Number(body.openingStock || 0),
          companyId: ctx.companyId
        }
      }).catch(() => {});
    }
  }

  recordAudit?.({
    action: isModify ? 'TALLY_ITEM_MODIFIED' : 'TALLY_ITEM_CREATED',
    vchType: 'StockItem',
    vchNo: name,
    details: tallyRes.message
  });
  io?.emit('data_updated', { source: 'TALLY_WEB', entity: 'ITEM' });

  return {
    success: true,
    itemCode,
    tallyPushed: tallyRes.pushed,
    queued: tallyRes.queued,
    message: tallyRes.message
  };
}

async function handleCreateVoucher({ kind, body, resolved, prisma, io, recordAudit }) {
  const spec = VOUCHER_TYPE_MAP[kind] || VOUCHER_TYPE_MAP.SALES;
  const ctx = await resolveCompanyContext(prisma, resolved, body);

  const items = Array.isArray(body.items) ? body.items : [];
  const itemsTotal = items.reduce((s, it) => s + Number(it.amount || (Number(it.qty || it.quantity || 0) * Number(it.rate || it.price || 0))), 0);
  const amount = Number(body.totalAmt || body.amount || itemsTotal || 0);
  const vchNo = String(body.vchNo || `${spec.prefix}-${Date.now().toString().slice(-6)}`).trim();
  const partyName = String(body.partyName || body.debitAccount || body.creditAccount || 'Cash').trim();
  const counterLedger = body.counterLedger || body.debitAccount || body.creditAccount || body.expenseAccount || spec.counterDefault;

  const xmlBody = buildVoucherXml({
    tallyVchType: spec.tallyType,
    vchNo,
    date: body.date,
    partyName,
    counterLedger,
    amount,
    items,
    narration: body.narration || `${spec.tallyType} created via TallyOnWeb`
  });
  const xml = buildEnvelope({ reportName: 'Vouchers', companyName: ctx.companyName, bodyXml: xmlBody });
  const tallyRes = await pushOrQueueXml({
    xml,
    entityType: 'VOUCHER',
    action: 'CREATE',
    companyCode: ctx.companyCode
  });

  let createdVoucher = null;
  if (ctx.fyId) {
    const vchDate = body.date ? new Date(body.date) : new Date();
    const vchCode = `TL_${spec.prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    createdVoucher = await prisma.voucher.create({
      data: {
        vchCode,
        vchNo,
        type: spec.dbType,
        date: Number.isNaN(vchDate.getTime()) ? new Date() : vchDate,
        partyName,
        partyCode: body.partyCode || null,
        totalAmt: amount,
        narration: body.narration || `${spec.tallyType} via TallyOnWeb`,
        financialYearId: ctx.fyId,
        items: {
          create: items.map(it => ({
            itemCode: String(it.itemCode || it.code || 'ITEM'),
            itemName: String(it.itemName || it.name || 'Item'),
            qty: Number(it.qty || it.quantity || 0),
            unit: String(it.unit || it.mainUnit || 'Nos'),
            rate: Number(it.rate || it.price || 0),
            amount: Number(it.amount || (Number(it.qty || it.quantity || 0) * Number(it.rate || it.price || 0))),
            financialYearId: ctx.fyId
          }))
        }
      }
    }).catch(() => null);
  }

  recordAudit?.({
    voucherId: createdVoucher?.id,
    vchNo,
    vchType: spec.dbType,
    action: 'TALLY_VOUCHER_CREATED',
    details: tallyRes.message
  });
  io?.emit('data_updated', { source: 'TALLY_WEB', vchNo, type: spec.dbType });

  return {
    success: true,
    vchNo,
    voucherId: createdVoucher?.id || null,
    tallyPushed: tallyRes.pushed,
    queued: tallyRes.queued,
    tallyError: tallyRes.tallyError || null,
    message: `${spec.tallyType} #${vchNo}: ${tallyRes.message}`
  };
}

async function retryPendingTallyQueue(prisma, companyCode) {
  await outwardSyncService.ensureTables();
  const rows = await prisma.$queryRawUnsafe(
    `SELECT * FROM "OutwardSyncQueue" WHERE targetSystem = 'TALLY' AND status = 'PENDING' ${companyCode ? 'AND companyCode = ?' : ''} ORDER BY createdAt ASC LIMIT 50`,
    ...(companyCode ? [companyCode] : [])
  ).catch(() => []);

  const client = new TallyClient({ timeout: 6000 });
  let synced = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      const resp = await client.sendXml(row.payload, { timeout: 6000 });
      const parsed = parseTallyImportResponse(resp);
      if (parsed.ok) {
        await prisma.$executeRawUnsafe(
          `UPDATE "OutwardSyncQueue" SET status = 'SYNCED', updatedAt = CURRENT_TIMESTAMP WHERE id = ?`,
          row.id
        );
        synced++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }
  return { success: true, total: rows.length, synced, failed };
}

module.exports = {
  buildEnvelope,
  buildLedgerXml,
  buildStockItemXml,
  buildVoucherXml,
  parseTallyImportResponse,
  handleSaveAccount,
  handleSaveItem,
  handleCreateVoucher,
  retryPendingTallyQueue
};

/**
 * Processes Smart Messaging for newly synced VoucherItems.
 * 
 * If a SALES voucher contains items with configured 'smartMessage',
 * it schedules a WhatsApp message for the customer.
 */

async function processSmartMessagesForItems(itemInserts, voucherInserts, prisma) {
  // 1. Get all SALES vouchers from the batch
  const salesVouchers = voucherInserts.filter(v => v.type === 'SALES');
  if (salesVouchers.length === 0) return;

  const salesVchIds = new Set(salesVouchers.map(v => v.vchCode)); // wait, itemInserts use voucherId which is the DB id.
  // Wait, itemInserts has `voucherId`. voucherInserts has `vchCode`. 
  // We need the mapping. In syncEngine.js, they use vchIdMap!
  
  // Actually, passing `vchIdMap` and `salesVouchers` would be messy. 
  // Let's just do a DB query based on the newly inserted itemInserts' voucherIds.
  const uniqueVoucherIds = [...new Set(itemInserts.map(i => i.voucherId))];
  if (uniqueVoucherIds.length === 0) return;

  // 2. Fetch those vouchers from DB to ensure they are SALES and get customer details
  const dbVouchers = await prisma.voucher.findMany({
    where: { 
      id: { in: uniqueVoucherIds },
      type: 'SALES'
    }
  });

  if (dbVouchers.length === 0) return;
  const salesVoucherMap = new Map(dbVouchers.map(v => [v.id, v]));

  // 3. Filter itemInserts to only those belonging to these SALES vouchers
  const salesItems = itemInserts.filter(i => salesVoucherMap.has(i.voucherId));
  if (salesItems.length === 0) return;

  // 4. Fetch the actual items from DB to check for 'smartMessage'
  const uniqueItemCodes = [...new Set(salesItems.map(i => i.itemCode).filter(Boolean))];
  const dbItems = await prisma.item.findMany({
    where: { itemCode: { in: uniqueItemCodes }, smartMessage: { not: null } }
  });

  if (dbItems.length === 0) return;
  const itemsWithMessages = new Map(dbItems.map(i => [i.itemCode, i]));

  // 5. Create ScheduledMessages
  const messagesToSchedule = [];
  const now = new Date();
  const memoryLock = new Set(); // Prevent duplicates in the same sync batch

  for (const item of salesItems) {
    if (!item.itemCode) continue;
    const dbItem = itemsWithMessages.get(item.itemCode);
    if (!dbItem || !dbItem.smartMessage) continue;

    const voucher = salesVoucherMap.get(item.voucherId);
    if (!voucher || !voucher.mobileNo) continue;

    // Only process vouchers from TODAY (local system date)
    const vDate = new Date(voucher.date);
    if (
      vDate.getFullYear() !== now.getFullYear() ||
      vDate.getMonth() !== now.getMonth() ||
      vDate.getDate() !== now.getDate()
    ) {
      continue;
    }

    const uniqueKey = `${voucher.id}`;
    if (memoryLock.has(uniqueKey)) continue;

    // Check if ANY message was already scheduled for this specific customer AND item today.
    // We cannot rely on voucherId because syncEngine deletes and re-inserts vouchers, causing voucherId to change on every sync.
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const existing = await prisma.scheduledMessage.findFirst({
      where: {
        mobileNo: voucher.mobileNo,
        itemCode: dbItem.itemCode,
        createdAt: { gte: startOfDay }
      }
    });

    if (existing) continue;

    memoryLock.add(uniqueKey);

    let text = dbItem.smartMessage
      .replace(/{{customerName}}/g, voucher.partyName || 'Customer')
      .replace(/{{itemName}}/g, dbItem.name || 'your recent purchase');

    messagesToSchedule.push({
      voucherId: voucher.id,
      itemCode: dbItem.itemCode,
      accountCode: voucher.accountCode2 || voucher.accountCode,
      customerName: voucher.partyName,
      mobileNo: voucher.mobileNo,
      itemName: dbItem.name,
      scheduledDate: now,
      message: text,
      mediaUrl: dbItem.mediaUrl || null,
      status: 'PENDING'
    });
  }

  if (messagesToSchedule.length > 0) {
    await prisma.scheduledMessage.createMany({ data: messagesToSchedule });
    console.log(`[SmartMessaging] Scheduled ${messagesToSchedule.length} messages for newly synced sales.`);
  }
}

module.exports = { processSmartMessagesForItems };

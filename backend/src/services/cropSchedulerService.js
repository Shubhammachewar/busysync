const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function processCropSchedules(itemInserts, voucherInserts) {
  if (!itemInserts || itemInserts.length === 0) return;

  // 1. Get all active crop templates
  const templates = await prisma.cropTemplate.findMany({
    where: { isActive: true }
  });

  if (templates.length === 0) return;

  // Build a map of itemCode -> cropTemplateIds
  const itemToTemplates = new Map();
  templates.forEach(t => {
    if (t.triggerItemCodes) {
      const codes = t.triggerItemCodes.split(',').map(c => c.trim());
      codes.forEach(c => {
        if (!itemToTemplates.has(c)) {
          itemToTemplates.set(c, []);
        }
        itemToTemplates.get(c).push(t.id);
      });
    }
  });

  // 2. Map vouchers by ID for easy access
  const vchMap = new Map();
  voucherInserts.forEach(v => {
    if (v.type === 'SALES' || v.type === 'Sales') {
      vchMap.set(v.id, v);
    }
  });

  // 3. Check items in the inserts
  for (const item of itemInserts) {
    if (!item.itemCode) continue;

    const matchedTemplateIds = itemToTemplates.get(String(item.itemCode));
    if (matchedTemplateIds && matchedTemplateIds.length > 0) {
      const vch = vchMap.get(item.voucherId);
      if (vch && vch.mobileNo) {
        const phone = vch.mobileNo.trim();
        
        for (const tid of matchedTemplateIds) {
          // Check if already active in this crop
          const existing = await prisma.activeCropSchedule.findFirst({
            where: {
              cropTemplateId: tid,
              mobileNo: phone,
              status: 'ACTIVE'
            }
          });

          if (!existing) {
            await prisma.activeCropSchedule.create({
              data: {
                cropTemplateId: tid,
                customerName: vch.partyName || null,
                mobileNo: phone,
                startDate: new Date(),
                status: 'ACTIVE'
              }
            });
            console.log(`[CropScheduler] Auto-enrolled ${phone} into template ${tid}`);
          }
        }
      }
    }
  }
}

module.exports = {
  processCropSchedules
};

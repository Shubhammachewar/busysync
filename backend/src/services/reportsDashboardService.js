const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const pdfService = require('../services/pdfService');
const whatsappService = require('../services/whatsappService');
const fs = require('fs');

class ReportsDashboardService {
  async getGovernmentReport(query) {
    const { category, startDate, endDate, companyId } = query;

    const itemWhere = {};
    if (companyId) itemWhere.companyId = companyId;
    if (category && category !== 'ALL') {
      itemWhere.parentGrp = category;
    }

    const items = await prisma.item.findMany({
      where: itemWhere,
      orderBy: { name: 'asc' }
    });

    const voucherWhere = {};
    if (companyId) voucherWhere.financialYear = { companyId: companyId };

    const allVoucherItems = await prisma.voucherItem.findMany({
      where: Object.keys(voucherWhere).length > 0 ? { voucher: voucherWhere } : {},
      include: { voucher: true }
    });

    const sDate = startDate ? new Date(startDate) : null;
    const eDate = endDate ? new Date(endDate) : null;

    let grandOpening = 0;
    let grandPurchase = 0;
    let grandSale = 0;
    let grandClosing = 0;

    const rows = items.map((item, idx) => {
      const initialOp = Number(item.openingStock || 0);
      let opBal = initialOp;
      let purchaseQty = 0;
      let saleQty = 0;

      const itemVouchers = allVoucherItems.filter(vi => vi.itemCode === item.itemCode && vi.voucher);

      itemVouchers.forEach(vi => {
        const vDate = vi.voucher.date ? new Date(vi.voucher.date) : null;
        const type = vi.voucher.type;
        const qty = Number(vi.qty || 0);

        const isIn = ['PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN'].includes(type);
        const isOut = ['SALES', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE'].includes(type);

        if (sDate && vDate && vDate < sDate) {
          if (isIn) opBal += qty;
          else if (isOut) opBal -= qty;
        } else if ((!sDate || (vDate && vDate >= sDate)) && (!eDate || (vDate && vDate <= eDate))) {
          if (isIn) purchaseQty += qty;
          else if (isOut) saleQty += qty;
        }
      });

      const closingBal = opBal + purchaseQty - saleQty;

      grandOpening += opBal;
      grandPurchase += purchaseQty;
      grandSale += saleQty;
      grandClosing += closingBal;

      return {
        srNo: idx + 1,
        itemCode: item.itemCode,
        itemName: item.name,
        category: item.parentGrp || 'General',
        mfg: item.mfgData || '—',
        openingBalance: opBal,
        purchaseQty,
        saleQty,
        closingBal
      };
    });

    return {
      rows,
      totals: {
        totalOpening: grandOpening,
        totalPurchase: grandPurchase,
        totalSale: grandSale,
        totalClosing: grandClosing
      }
    };
  }
}

module.exports = new ReportsDashboardService();

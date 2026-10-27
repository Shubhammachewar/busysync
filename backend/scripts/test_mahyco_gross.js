const voucherDashboardService = require('../src/services/voucherDashboardService');

async function testMahyco() {
  const v = await voucherDashboardService.getVoucherDetails(21243872);
  console.log('Voucher Details:', v.vchNo);
  console.log('Items Subtotal:', v.billSundry.itemsSubtotal);
  console.log('Sundries:', v.billSundry.items);
  console.log('Total:', v.totalAmt);

  // Check discount
  const discountTotal = (v.billSundry.items || [])
    .filter(s => (s.name || '').toLowerCase().includes('discount') || ['1185', '1495'].includes(String(s.sundryCode || '')))
    .reduce((sum, s) => sum + Math.abs(Number(s.amount) || 0), 0);
  console.log('Discount Total:', discountTotal);

  const grossSubtotal = v.billSundry.itemsSubtotal + discountTotal;
  console.log('Gross Subtotal:', grossSubtotal);

  const grossItems = v.items.map(i => {
    const grossAmt = i.amount + (v.billSundry.itemsSubtotal > 0 ? (i.amount / v.billSundry.itemsSubtotal) * discountTotal : 0);
    const grossRate = i.qty ? grossAmt / i.qty : grossAmt;
    return {
      name: i.itemName,
      qty: i.qty,
      grossRate,
      grossAmt
    };
  });
  console.log('Gross Items:', grossItems);
}

testMahyco().catch(console.error).finally(() => process.exit(0));

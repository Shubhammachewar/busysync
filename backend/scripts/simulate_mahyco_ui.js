const voucherDashboardService = require('../src/services/voucherDashboardService');

async function test() {
  const data = await voucherDashboardService.getVoucherDetails(21243872);
  console.log('--- API OUTPUT ---');
  console.log('items:');
  console.log(data.items.map(i => ({ name: i.itemName, qty: i.qty, amount: i.amount })));
  console.log('billSundry:', data.billSundry);
  console.log('totalAmt:', data.totalAmt);

  // In frontend VoucherModal:
  const baseSum = data.items?.reduce((sum, item) => sum + (item.amount || 0), 0) || 0;
  const multiplier = baseSum > 0 && data.totalAmt > 0 ? data.totalAmt / baseSum : 1;
  const frontendItems = data.items.map(i => {
    const incAmount = (i.amount || 0) * multiplier;
    const incRate = i.qty ? incAmount / i.qty : incAmount;
    return { ...i, incAmount, incRate };
  });

  console.log('\n--- FRONTEND ITEMS TABLE ---');
  console.log(frontendItems.map(i => ({
    name: i.itemName,
    qty: i.qty,
    rate: i.incRate,
    amount: i.incAmount
  })));

  console.log('\n--- FRONTEND BILL SUNDRY CARD ---');
  console.log('Line Items Basic Subtotal:', data.billSundry.itemsSubtotal);
  console.log('Sundries:', data.billSundry.items);
}

test().catch(console.error).finally(() => process.exit(0));

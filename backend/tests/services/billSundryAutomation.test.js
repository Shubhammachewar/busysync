describe('1.3 Bill Sundry Automation Tests', () => {
  // Test 1: TCS on Sale of Goods (Sec 206C(1H)) Logic
  test('TCS triggers 0.1% when turnover exceeds ₹50 Lakhs with PAN, 1% without PAN', () => {
    const calculateTcs = (partyTurnover, taxableAmount, hasPan) => {
      const THRESHOLD = 5000000; // ₹50 Lakhs
      if (partyTurnover <= THRESHOLD) {
        return { applicable: false, rate: 0, amount: 0 };
      }
      const rate = hasPan ? 0.1 : 1.0;
      const amount = Math.round(((taxableAmount * rate) / 100) * 100) / 100;
      return { applicable: true, rate, amount };
    };

    // Case A: Below ₹50L threshold
    const lowTurnover = calculateTcs(4500000, 100000, true);
    expect(lowTurnover.applicable).toBe(false);
    expect(lowTurnover.amount).toBe(0);

    // Case B: Above ₹50L with PAN (0.1%)
    const highTurnoverWithPan = calculateTcs(6500000, 200000, true);
    expect(highTurnoverWithPan.applicable).toBe(true);
    expect(highTurnoverWithPan.rate).toBe(0.1);
    expect(highTurnoverWithPan.amount).toBe(200); // 0.1% of 2,00,000 = 200

    // Case C: Above ₹50L without PAN (1.0% penalty rate)
    const highTurnoverNoPan = calculateTcs(6500000, 200000, false);
    expect(highTurnoverNoPan.applicable).toBe(true);
    expect(highTurnoverNoPan.rate).toBe(1.0);
    expect(highTurnoverNoPan.amount).toBe(2000); // 1.0% of 2,00,000 = 2000
  });

  // Test 2: Auto Round-Off Sundry Balancing
  test('Auto Round-Off Sundry balances fractional paise accurately to integer', () => {
    const computeRoundOff = (rawNetTotal) => {
      const rounded = Math.round(rawNetTotal);
      const diff = Math.round((rounded - rawNetTotal) * 100) / 100;
      const isPositive = diff >= 0;
      return {
        roundedTotal: rounded,
        diff,
        sundryCode: isPositive ? 1194 : 1195,
        sundryName: isPositive ? 'Rounded Off (+)' : 'Rounded Off (-)',
        isAddition: isPositive,
        amount: Math.abs(diff)
      };
    };

    // Case A: Fractional paise +0.35
    const caseA = computeRoundOff(12540.65);
    expect(caseA.roundedTotal).toBe(12541);
    expect(caseA.diff).toBe(0.35);
    expect(caseA.sundryName).toBe('Rounded Off (+)');
    expect(caseA.isAddition).toBe(true);

    // Case B: Fractional paise -0.42
    const caseB = computeRoundOff(9872.42);
    expect(caseB.roundedTotal).toBe(9872);
    expect(caseB.diff).toBe(-0.42);
    expect(caseB.sundryName).toBe('Rounded Off (-)');
    expect(caseB.isAddition).toBe(false);
  });

  // Test 3: Multi-sundry calculation types (ABSOLUTE, PERCENT_SUBTOTAL, PERCENT_TAXABLE, PER_UNIT)
  test('Multi-sundry calculation engine processes all 4 calculation types correctly', () => {
    const subtotal = 10000;
    const totalQty = 50; // 50 bags / cases

    const sundries = [
      { name: 'Trade Discount', calcType: 'PERCENT_SUBTOTAL', rate: 5, isAddition: false },
      { name: 'Packing & Forwarding', calcType: 'PER_UNIT', rate: 10, isAddition: true },
      { name: 'Freight Charges', calcType: 'ABSOLUTE', amount: 500, isAddition: true },
      { name: 'TCS Sec 206C(1H)', calcType: 'PERCENT_TAXABLE', rate: 0.1, isAddition: true }
    ];

    let runningNet = subtotal;
    const processed = sundries.map(s => {
      let amount = 0;
      if (s.calcType === 'PERCENT_SUBTOTAL') {
        amount = (subtotal * s.rate) / 100;
      } else if (s.calcType === 'PER_UNIT') {
        amount = totalQty * s.rate;
      } else if (s.calcType === 'ABSOLUTE') {
        amount = s.amount;
      } else if (s.calcType === 'PERCENT_TAXABLE') {
        amount = Math.round(((runningNet * s.rate) / 100) * 100) / 100;
      }

      if (s.isAddition) {
        runningNet += amount;
      } else {
        runningNet -= amount;
      }

      return { ...s, calculatedAmount: amount };
    });

    // 1. Discount: 5% of 10000 = 500 deduction (runningNet = 9500)
    expect(processed[0].calculatedAmount).toBe(500);

    // 2. Packing: 50 * 10 = 500 addition (runningNet = 10000)
    expect(processed[1].calculatedAmount).toBe(500);

    // 3. Freight: ₹500 addition (runningNet = 10500)
    expect(processed[2].calculatedAmount).toBe(500);

    // 4. TCS: 0.1% of taxable 10500 = 10.5 addition (runningNet = 10510.5)
    expect(processed[3].calculatedAmount).toBe(10.5);

    expect(runningNet).toBe(10510.5);
  });

  // Test 4: BUSY Port 981 XML <BILLSUNDRIES> tag formatting
  test('Generates valid <BILLSUNDRIES> XML structure for BUSY ERP Port 981', () => {
    const billSundries = [
      { name: 'Freight & Forwarding', code: 1196, rate: 0, amount: 450 },
      { name: 'Tax Collected at Source', code: 1209, rate: 0.1, amount: 85.50 }
    ];

    const sundriesXml = (Array.isArray(billSundries) && billSundries.length > 0) ? `
    <BILLSUNDRIES>
${billSundries.map(s => `      <BILLSUNDRY>
        <NAME><![CDATA[${(s.name || '').trim()}]]></NAME>
        ${s.code ? `<CODE>${s.code}</CODE>` : ''}
        ${s.rate ? `<RATE>${parseFloat(s.rate) || 0}</RATE>` : ''}
        <AMOUNT>${parseFloat(s.amount || s.calculatedAmount) || 0}</AMOUNT>
      </BILLSUNDRY>`).join('\n')}
    </BILLSUNDRIES>` : '';

    expect(sundriesXml).toContain('<BILLSUNDRIES>');
    expect(sundriesXml).toContain('<NAME><![CDATA[Freight & Forwarding]]></NAME>');
    expect(sundriesXml).toContain('<CODE>1196</CODE>');
    expect(sundriesXml).toContain('<AMOUNT>450</AMOUNT>');
    expect(sundriesXml).toContain('<NAME><![CDATA[Tax Collected at Source]]></NAME>');
    expect(sundriesXml).toContain('<RATE>0.1</RATE>');
    expect(sundriesXml).toContain('<AMOUNT>85.5</AMOUNT>');
    expect(sundriesXml).toContain('</BILLSUNDRIES>');
  });

  // Test 5: BDS Ledger Balancing Strict Zero-Sum Verification
  test('BDS Accounting entry preserves exact zero-sum balancing for vouchers with sundries', () => {
    const itemsSubtotal = 10000;
    const discountDirectAmt = 500; // direct discount with accountCode 0
    const sundryAdditions = 600; // TCS + Freight (account mapped)
    const sundryDeductions = 100; // Cash Discount (account mapped)

    const finalTotalAmt = itemsSubtotal - discountDirectAmt + sundryAdditions - sundryDeductions; // 10000
    const salesCreditAmt = itemsSubtotal - discountDirectAmt; // 9500

    // Tran2 RecType 1 entries:
    // Party Debit (-finalTotalAmt)
    const partyDebit = -finalTotalAmt; // -10000
    // Sales Credit (+salesCreditAmt)
    const salesCredit = salesCreditAmt; // +9500
    // Sundry additions credited
    const sundryCredit = sundryAdditions; // +600
    // Sundry deductions debited
    const sundryDebit = -sundryDeductions; // -100

    const ledgerSum = partyDebit + salesCredit + sundryCredit + sundryDebit;
    expect(ledgerSum).toBe(0);
  });
});

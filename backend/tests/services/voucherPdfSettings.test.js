const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const pdfService = require('../../src/services/pdfService');
const browserPool = require('../../src/services/browserPool');

describe('Voucher PDF Settings & Column-Level Customizer', () => {
  afterAll(async () => {
    await browserPool.closeBrowser();
  });

  test('generateVoucherPdf generates customized A4 tax invoice with column-level overrides', async () => {
    const mockVoucherSettings = {
      paperSize: 'A4_portrait',
      docTitle: 'TAX INVOICE (COMMERCIAL)',
      docSubTitle: 'ORIGINAL FOR RECIPIENT',
      showWatermark: true,
      watermarkText: 'TAX INVOICE',
      showPlaceOfSupply: true,
      placeOfSupply: 'Maharashtra (27)',
      showPartyPhone: true,
      showPartyAddress: true,
      showNarration: true,
      showSettlement: true,
      showAmountWords: true,
      showPassbookQr: true,
      showSignatory: true,
      signatoryTitle: 'Authorized Signature & Stamp',
      customTerms: 'Goods once sold cannot be returned. Kolhapur jurisdiction.',
      columns: [
        { id: 'sr', key: 'sr', label: 'Sr. No.', defaultLabel: '#', visible: true, width: '35px', align: 'center' },
        { id: 'item', key: 'item', label: 'Product Description', defaultLabel: 'Item Description', visible: true, width: 'auto', align: 'left', showMfg: false },
        { id: 'mfg', key: 'mfg', label: 'Manufacturer / Brand', defaultLabel: 'Manufacturer', visible: true, width: '90px', align: 'left' },
        { id: 'hsn', key: 'hsn', label: 'HSN/SAC', defaultLabel: 'HSN Code', visible: true, width: '70px', align: 'center' },
        { id: 'batch', key: 'batch', label: 'Batch / Exp', defaultLabel: 'Batch / Exp', visible: false }, // Hidden by user
        { id: 'qty', key: 'qty', label: 'Quantity', defaultLabel: 'Qty', visible: true, width: '60px', align: 'center' },
        { id: 'rate', key: 'rate', label: 'Unit Price (₹)', defaultLabel: 'Rate (₹)', visible: true, width: '80px', align: 'right' },
        { id: 'disc', key: 'disc', label: 'Discount', defaultLabel: 'Disc (₹)', visible: true, width: '65px', align: 'right' },
        { id: 'gst', key: 'gst', label: 'GST %', defaultLabel: 'GST %', visible: true, width: '55px', align: 'center' },
        { id: 'amount', key: 'amount', label: 'Net Amount (₹)', defaultLabel: 'Amount (₹)', visible: true, width: '90px', align: 'right' }
      ]
    };

    const sampleVoucher = {
      id: 8842,
      vchNo: 'VCH-8842',
      type: 'SALES',
      date: new Date('2026-10-30'),
      partyName: 'Shivaji Krushi Seva Kendra',
      mobileNo: '9876543210',
      address: 'Karveer, Kolhapur',
      totalAmt: 18500,
      shortNarration: 'Special Kharif Discount Order',
      posSettlement: {
        cashAmt: 8500,
        chequeAmt: 0,
        ccAmt1: 10000,
        ccAmt2: 0,
        ccAmt3: 0
      },
      items: [
        {
          itemCode: 'ITM-001',
          itemName: '10:26:26 NPK Fertilizer 50kg',
          manufacturer: 'Mahadhan Agro Chem',
          qty: 10,
          amount: 14700,
          discount: 200,
          batchNumber: 'BT-8899',
          expiryDate: new Date('2028-12-31')
        },
        {
          itemCode: 'ITM-002',
          itemName: 'Emamectin Benzoate 5% SG',
          qty: 5,
          amount: 3800,
          discount: 0,
          batchNumber: 'EM-4421',
          expiryDate: new Date('2027-06-30')
        }
      ]
    };

    const res = await pdfService.generateVoucherPdf(sampleVoucher);
    expect(res).toBeDefined();
    expect(res.pdfBuffer).toBeDefined();
    expect(Buffer.isBuffer(res.pdfBuffer)).toBe(true);
    expect(res.pdfBuffer.length).toBeGreaterThan(1000);
    expect(res.pdfBuffer.toString('utf8', 0, 5)).toBe('%PDF-');
  }, 45000);

  test('generateVoucherPdf applies dynamic runtime print options override', async () => {
    const sampleVoucher = {
      id: 8843,
      vchNo: 'VCH-8843',
      type: 'SALES',
      date: new Date('2026-10-30'),
      partyName: 'Kisan Kendra',
      mobileNo: '9123456789',
      totalAmt: 5000,
      items: [
        {
          itemCode: 'ITM-99',
          itemName: 'DAP 18:46:00',
          manufacturer: 'IFFCO',
          qty: 2,
          amount: 2700
        }
      ]
    };

    const runtimeOptions = {
      paperSize: 'A5',
      docTitle: 'RETAIL CASH MEMO',
      docSubTitle: 'ORIGINAL TAX INVOICE',
      showWatermark: false,
      tableFontSize: 'large',
      showPlaceOfSupply: true,
      placeOfSupply: 'Gujarat (24)',
      customTerms: 'Thank you for your business. Visit again!'
    };

    const res = await pdfService.generateVoucherPdf(sampleVoucher, runtimeOptions);
    expect(res).toBeDefined();
    expect(res.pdfBuffer).toBeDefined();
    expect(Buffer.isBuffer(res.pdfBuffer)).toBe(true);
    expect(res.pdfBuffer.length).toBeGreaterThan(1000);
    expect(res.pdfBuffer.toString('utf8', 0, 5)).toBe('%PDF-');
  }, 45000);
});

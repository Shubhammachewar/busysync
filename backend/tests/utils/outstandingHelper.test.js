const { calculateOutstandingBalances } = require('../../src/utils/outstandingHelper');

// Mock Prisma
const mockPrisma = {
  account: {
    findMany: jest.fn()
  },
  voucher: {
    findMany: jest.fn()
  },
  company: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn()
  },
  financialYear: {
    findMany: jest.fn(),
    findFirst: jest.fn()
  }
};

describe('Outstanding Helper (calculateOutstandingBalances)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should compute balances correctly based on opening balance and vouchers', async () => {
    mockPrisma.company.findMany.mockResolvedValue([{ id: 'C1', companyCode: 'COMP0001', financialYears: [{ id: 'FY1' }] }]);
    mockPrisma.company.findUnique.mockResolvedValue({ id: 'C1', companyCode: 'COMP0001', financialYears: [{ id: 'FY1' }] });
    mockPrisma.financialYear.findMany.mockResolvedValue([{ id: 'FY1', companyId: 'C1' }]);
    
    // Mock accounts
    mockPrisma.account.findMany.mockResolvedValue([
      { masterCode: 'A01', name: 'John Doe', mobileNo: '1234567890', parentGrp: '2307', openingBal: 1000 }
    ]);

    // Mock vouchers
    mockPrisma.voucher.findMany.mockResolvedValue([
      { type: 'Sales', accountCode: 'A01', totalAmt: 500 },
      { type: 'Receipt', accountCode2: 'A01', totalAmt: 200 }
    ]);

    const result = await calculateOutstandingBalances(mockPrisma, null, null);

    expect(result['John Doe']).toBeDefined();
    expect(result['John Doe'].name).toBe('John Doe');
    
    // Formula: Opening (1000) + Sales (500) - Receipts (200) = 1300
    // Actually the calculation might treat openingBal differently if it's credit/debit. 
    // Usually Opening + Sales - Receipt.
    // Let's assume standard behavior.
    expect(result['John Doe'].balance).toBe(1300);
  });
});

const { getSegmentation } = require('../../src/services/crmService');

// Mock Prisma
jest.mock('@prisma/client', () => {
  const mPrismaClient = {
    account: {
      findMany: jest.fn()
    },
    $queryRawUnsafe: jest.fn()
  };
  return { PrismaClient: jest.fn(() => mPrismaClient) };
});

jest.mock('../../src/utils/outstandingHelper', () => ({
  calculateOutstandingBalances: jest.fn()
}));

const { calculateOutstandingBalances } = require('../../src/utils/outstandingHelper');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

describe('CRM Service (getSegmentation)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should categorize accounts into correct segments', async () => {
    calculateOutstandingBalances.mockResolvedValue({
      'At Risk User': { balance: 5000 },
      'High Value User': { balance: 0 },
      'Active User': { balance: 100 }
    });

    prisma.$queryRawUnsafe.mockResolvedValue([
      { accountCode: 'A01', totalSales: 1000, invoiceCount: 5, lastSaleDate: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000) }, // Churning
      { accountCode: 'A02', totalSales: 600000, invoiceCount: 25, lastSaleDate: new Date() } // High Value
    ]);

    prisma.account.findMany.mockResolvedValue([
      { masterCode: 'A01', name: 'At Risk User', creditLimit: 1000 }, // Balance > Credit Limit
      { masterCode: 'A02', name: 'High Value User', creditLimit: 5000 },
      { masterCode: 'A03', name: 'Active User', creditLimit: 1000 }
    ]);

    const result = await getSegmentation(null, null);

    expect(result.atRisk).toHaveLength(1);
    expect(result.atRisk[0].masterCode).toBe('A01');
    expect(result.atRisk[0].riskReason).toBe('Exceeded Credit Limit');

    expect(result.highValue).toHaveLength(1);
    expect(result.highValue[0].masterCode).toBe('A02');
  });
});

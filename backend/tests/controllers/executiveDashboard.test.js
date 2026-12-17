const executiveDashboardController = require('../../src/controllers/executiveDashboardController');
const executiveDashboardService = require('../../src/services/executiveDashboardService');

describe('Executive Dashboard Controller Tests', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('getExecutiveDashboard returns KPIs and monthly trend successfully', async () => {
    jest.spyOn(executiveDashboardService, 'getExecutiveDashboard').mockResolvedValueOnce({
      kpis: {
        totalSales: 2500000,
        totalPurchases: 1800000,
        grossProfit: 700000,
        totalOutstanding: 450000,
        totalPayable: 200000,
        cashInHand: 50000,
        inventoryValue: 300000,
        totalReceipts: 600000,
        totalPayments: 400000,
        totalBankBalance: 150000,
        totalLiquidity: 200000
      },
      monthlyTrend: [
        { name: 'Jan 26', sales: 1200000, purchases: 900000 },
        { name: 'Feb 26', sales: 1300000, purchases: 900000 }
      ]
    });

    const req = {
      query: { financialYearId: 'all' },
      resolved: { companyId: 'comp-1' }
    };

    let sentJson = null;
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn((data) => { sentJson = data; })
    };

    await executiveDashboardController.getExecutiveDashboard(req, res);

    expect(res.status).not.toHaveBeenCalledWith(500);
    expect(sentJson).toBeDefined();
    expect(sentJson.kpis.totalSales).toBe(2500000);
    expect(sentJson.kpis.totalPurchases).toBe(1800000);
    expect(sentJson.monthlyTrend.length).toBe(2);
  });

  test('getExecutiveHealth returns score and breakdown successfully', async () => {
    jest.spyOn(executiveDashboardService, 'getExecutiveHealth').mockResolvedValueOnce({
      totalScore: 78,
      breakdown: {
        receivables: { label: 'Receivables Health', score: 20, max: 25 },
        liquidity: { label: 'Cash Liquidity', score: 16, max: 20 },
        inventory: { label: 'Inventory Efficiency', score: 22, max: 25 }
      },
      interpretation: '🟡 Good — Strong fundamentals',
      financialSuggestions: [
        { id: 'collect_overdue', title: 'Collect Receivables' }
      ]
    });

    const req = {
      query: {},
      resolved: { companyId: 'comp-1' }
    };

    let sentJson = null;
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn((data) => { sentJson = data; })
    };

    await executiveDashboardController.getExecutiveHealth(req, res);

    expect(res.status).not.toHaveBeenCalledWith(500);
    expect(sentJson).toBeDefined();
    expect(sentJson.totalScore).toBe(78);
    expect(sentJson.breakdown.receivables.score).toBe(20);
  });
});


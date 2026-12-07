import { computeCycleMetrics, computeNetWorth } from '../domain/budgetEngine';
import {
  Account,
  Commitment,
  Investment,
  IouRecord,
  PaycheckCycle,
  Transaction,
} from '../db/schema';

const BASE_CYCLE: PaycheckCycle = {
  id: 1,
  title: 'Benchmark 30-Day Cycle',
  startDate: '2026-12-01',
  endDate: '2026-12-30',
  baseSalaryPaise: 10_000_000, // ₹1,00,000
  extraIncomePaise: 0,
  rolloverPaise: 0,
  status: 'ACTIVE',
  createdAt: '2026-12-01T09:00:00.000Z',
};

const BASE_ACCOUNTS: Account[] = [
  {
    id: 1,
    name: 'HDFC Savings',
    type: 'BANK',
    balancePaise: 10_000_000,
    creditLimitPaise: 0,
    billingDay: null,
    dueDay: null,
    lastFour: '4821',
    isArchived: 0,
  },
  {
    id: 2,
    name: 'HDFC Millennia CC',
    type: 'CREDIT_CARD',
    balancePaise: 2_200_000,
    creditLimitPaise: 15_000_000,
    billingDay: 20,
    dueDay: 8,
    lastFour: '9014',
    isArchived: 0,
  },
];

const BASE_COMMITMENTS: Commitment[] = [
  {
    id: 1,
    cycleId: 1,
    title: 'Previous Month CC Bill',
    type: 'CC_BILL',
    amountPaise: 2_200_000, // ₹22,000
    dueDate: '2026-12-08',
    status: 'PENDING',
    isRecurring: 1,
    linkedAccountId: 2,
    settledTransactionId: null,
    createdAt: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 2,
    cycleId: 1,
    title: 'Gas, Electricity & Mobile Bills',
    type: 'UTILITY',
    amountPaise: 450_000, // ₹4,500
    dueDate: '2026-12-06',
    status: 'PENDING',
    isRecurring: 1,
    linkedAccountId: 1,
    settledTransactionId: null,
    createdAt: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 3,
    cycleId: 1,
    title: 'Planned Monthly SIP',
    type: 'SIP',
    amountPaise: 2_500_000, // ₹25,000
    dueDate: '2026-12-10',
    status: 'PENDING',
    isRecurring: 1,
    linkedAccountId: 1,
    settledTransactionId: null,
    createdAt: '2026-12-01T09:00:00.000Z',
  },
];

const BASE_IOUS: IouRecord[] = [
  {
    id: 1,
    personName: 'Rohan',
    direction: 'OWED_BY_ME',
    reason: 'Trip split',
    totalAmountPaise: 500_000, // ₹5,000
    paidAmountPaise: 0,
    dueDate: '2026-12-07',
    includeInCycleId: 1,
    status: 'OPEN',
    createdAt: '2026-12-01T09:00:00.000Z',
  },
];

describe('T-003: Paycheck & Dynamic Daily Safe-to-Spend Math Engine', () => {
  it('EC-01: computes exact ₹1,00,000 benchmark pool (₹43,500) and ₹1,450/day limit on Day 1', () => {
    const metrics = computeCycleMetrics({
      cycle: BASE_CYCLE,
      commitments: BASE_COMMITMENTS,
      ious: BASE_IOUS,
      transactions: [],
      accounts: BASE_ACCOUNTS,
      referenceDate: '2026-12-01',
    });

    expect(metrics.totalIncomePaise).toBe(10_000_000);
    expect(metrics.totalCommitmentsPaise).toBe(5_650_000); // ₹56,500
    expect(metrics.trueSpendablePoolPaise).toBe(4_350_000); // ₹43,500
    expect(metrics.totalCycleDays).toBe(30);
    expect(metrics.remainingDaysInclusive).toBe(30);
    expect(metrics.initialDailyLimitPaise).toBe(145_000); // ₹1,450
    expect(metrics.todayBudgetLimitPaise).toBe(145_000);
    expect(metrics.todayRemainingPaise).toBe(145_000);
    expect(metrics.health).toBe('safe');
    expect(metrics.isOverCommitted).toBe(false);
  });

  it('EC-02: recalculates dynamically when ₹2,200 is spent on Blinkit on Day 2', () => {
    const blinkitTx: Transaction = {
      id: 10,
      cycleId: 1,
      accountId: 1,
      type: 'EXPENSE',
      amountPaise: 220_000, // ₹2,200
      category: 'Groceries',
      merchantName: 'Blinkit',
      note: 'Weekly groceries',
      transactionDate: '2026-12-02',
      source: 'MANUAL',
      dedupHash: null,
      isDiscretionary: 1,
      createdAt: '2026-12-02T11:00:00.000Z',
    };

    const metrics = computeCycleMetrics({
      cycle: BASE_CYCLE,
      commitments: BASE_COMMITMENTS,
      ious: BASE_IOUS,
      transactions: [blinkitTx],
      accounts: BASE_ACCOUNTS,
      referenceDate: '2026-12-02',
    });

    expect(metrics.elapsedDaysInclusive).toBe(2);
    expect(metrics.remainingDaysInclusive).toBe(29);
    // Start of Day 2 pool ₹43,500 / 29 days = ₹1,500 allowance for Day 2
    expect(metrics.todayBudgetLimitPaise).toBe(150_000);
    expect(metrics.discretionarySpentTodayPaise).toBe(220_000);
    expect(metrics.todayRemainingPaise).toBe(-70_000); // -₹700 overspent today
    expect(metrics.isTodayOverspent).toBe(true);
    expect(metrics.health).toBe('overspent');
    expect(metrics.remainingSpendablePoolPaise).toBe(4_130_000); // ₹41,300
    // Remaining 28 days tomorrow onward: floor(41,300 / 28) = ₹1,475/day
    expect(metrics.projectedTomorrowLimitPaise).toBe(147_500);
  });

  it('EC-03: enforces No Double-Counting when settling pre-committed ₹22,000 CC bill', () => {
    const paidCommitments: Commitment[] = BASE_COMMITMENTS.map((c) =>
      c.id === 1 ? { ...c, status: 'PAID', settledTransactionId: 99 } : c
    );
    const ccSettlementTx: Transaction = {
      id: 99,
      cycleId: 1,
      accountId: 1,
      type: 'COMMITMENT_PAYMENT',
      amountPaise: 2_200_000,
      category: 'Credit Card Bill',
      merchantName: 'Previous Month CC Bill',
      note: null,
      transactionDate: '2026-12-01',
      source: 'MANUAL',
      dedupHash: null,
      isDiscretionary: 0,
      createdAt: '2026-12-01T12:00:00.000Z',
    };

    const metrics = computeCycleMetrics({
      cycle: BASE_CYCLE,
      commitments: paidCommitments,
      ious: BASE_IOUS,
      transactions: [ccSettlementTx],
      accounts: BASE_ACCOUNTS,
      referenceDate: '2026-12-01',
    });

    expect(metrics.discretionarySpentTotalPaise).toBe(0);
    expect(metrics.remainingSpendablePoolPaise).toBe(4_350_000);
    expect(metrics.todayBudgetLimitPaise).toBe(145_000);
    expect(metrics.todayRemainingPaise).toBe(145_000);
  });

  it('EC-04: active-cycle credit card swipe deducts from pool immediately and tracks unbilled CC spend', () => {
    const ccSwipe: Transaction = {
      id: 11,
      cycleId: 1,
      accountId: 2, // HDFC Millennia CC
      type: 'EXPENSE',
      amountPaise: 300_000, // ₹3,000
      category: 'Shopping',
      merchantName: 'Amazon',
      note: 'Headphones',
      transactionDate: '2026-12-01',
      source: 'MANUAL',
      dedupHash: null,
      isDiscretionary: 1,
      createdAt: '2026-12-01T15:00:00.000Z',
    };

    const metrics = computeCycleMetrics({
      cycle: BASE_CYCLE,
      commitments: BASE_COMMITMENTS,
      ious: BASE_IOUS,
      transactions: [ccSwipe],
      accounts: BASE_ACCOUNTS,
      referenceDate: '2026-12-01',
    });

    expect(metrics.discretionarySpentTotalPaise).toBe(300_000);
    expect(metrics.remainingSpendablePoolPaise).toBe(4_050_000);
    expect(metrics.unbilledCreditCardSpendPaise).toBe(300_000);
    expect(metrics.merchantTotals[0]).toEqual({
      merchantName: 'Amazon',
      totalPaise: 300_000,
      count: 1,
    });
  });

  it('EC-05: handles final day of cycle cleanly without divide-by-zero', () => {
    const metrics = computeCycleMetrics({
      cycle: BASE_CYCLE,
      commitments: BASE_COMMITMENTS,
      ious: BASE_IOUS,
      transactions: [],
      accounts: BASE_ACCOUNTS,
      referenceDate: '2026-12-30',
    });

    expect(metrics.elapsedDaysInclusive).toBe(30);
    expect(metrics.remainingDaysInclusive).toBe(1);
    expect(metrics.daysUntilPayday).toBe(1);
    expect(metrics.todayBudgetLimitPaise).toBe(4_350_000);
    expect(metrics.projectedTomorrowLimitPaise).toBe(4_350_000);
  });

  it('EC-06: flags over-committed paycheck when obligations exceed income', () => {
    const hugeCommitment: Commitment = {
      ...BASE_COMMITMENTS[0]!,
      id: 99,
      amountPaise: 9_000_000, // ₹90,000 extra
    };

    const metrics = computeCycleMetrics({
      cycle: BASE_CYCLE,
      commitments: [...BASE_COMMITMENTS, hugeCommitment],
      ious: BASE_IOUS,
      transactions: [],
      accounts: BASE_ACCOUNTS,
      referenceDate: '2026-12-01',
    });

    expect(metrics.trueSpendablePoolPaise).toBeLessThan(0);
    expect(metrics.isOverCommitted).toBe(true);
    expect(metrics.todayBudgetLimitPaise).toBe(0);
    expect(metrics.health).toBe('overspent');
  });

  it('EC-08: partial IOU repayment keeps cycle ring-fencing accurate without double-counting', () => {
    const partialIou: IouRecord = {
      ...BASE_IOUS[0]!,
      paidAmountPaise: 200_000, // ₹2,000 paid out of ₹5,000
      status: 'PARTIAL',
    };
    const repayTx: Transaction = {
      id: 50,
      cycleId: 1,
      accountId: 1,
      type: 'IOU_SETTLEMENT',
      amountPaise: 200_000,
      category: 'IOU',
      merchantName: 'Rohan',
      note: 'Partial repay',
      transactionDate: '2026-12-03',
      source: 'MANUAL',
      dedupHash: null,
      isDiscretionary: 0,
      createdAt: '2026-12-03T10:00:00.000Z',
    };

    const metrics = computeCycleMetrics({
      cycle: BASE_CYCLE,
      commitments: BASE_COMMITMENTS,
      ious: [partialIou],
      transactions: [repayTx],
      accounts: BASE_ACCOUNTS,
      referenceDate: '2026-12-03',
    });

    expect(metrics.unpaidCommittedIousPaise).toBe(300_000); // ₹3,000 left unpaid
    expect(metrics.totalCommitmentsPaise).toBe(5_650_000); // full ₹56,500 ring-fenced
    expect(metrics.trueSpendablePoolPaise).toBe(4_350_000); // pool preserved
  });

  it('computes net worth accurately across liquid cash, investments, CC debt, and IOUs', () => {
    const sampleInvestments: Investment[] = [
      {
        id: 1,
        name: 'Parag Parikh Flexi Cap',
        assetClass: 'MUTUAL_FUND',
        schemeCode: '122639',
        units: 100,
        investedPaise: 1_000_000,
        currentValuePaise: 1_250_000,
        monthlySipPaise: 500_000,
        sipDay: 10,
        lastUpdated: '2026-12-01T09:00:00.000Z',
      },
    ];
    const sampleIous: IouRecord[] = [
      ...BASE_IOUS, // OWED_BY_ME ₹5,000
      {
        id: 2,
        personName: 'Ananya',
        direction: 'OWED_TO_ME',
        reason: 'Dinner',
        totalAmountPaise: 300_000, // ₹3,000
        paidAmountPaise: 100_000, // ₹1,000 received -> ₹2,000 receivable
        dueDate: null,
        includeInCycleId: null,
        status: 'PARTIAL',
        createdAt: '2026-12-01T09:00:00.000Z',
      },
    ];

    const nw = computeNetWorth({
      accounts: BASE_ACCOUNTS,
      investments: sampleInvestments,
      ious: sampleIous,
    });

    // Assets: Bank ₹1,00,000 + Inv ₹12,500 + Receivable IOU ₹2,000 = ₹1,14,500
    expect(nw.totalAssetsPaise).toBe(11_450_000);
    // Liabilities: CC ₹22,000 + Payable IOU ₹5,000 = ₹27,000
    expect(nw.totalLiabilitiesPaise).toBe(2_700_000);
    expect(nw.netWorthPaise).toBe(8_750_000);
  });
});

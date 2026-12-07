import {
  Account,
  Commitment,
  Investment,
  IouRecord,
  PaycheckCycle,
  Transaction,
} from '../db/schema';

export interface CycleMetricsInput {
  cycle: PaycheckCycle;
  commitments: Commitment[];
  ious: IouRecord[];
  transactions: Transaction[];
  accounts?: Account[];
  referenceDate: string; // YYYY-MM-DD
}

export interface MerchantTotal {
  merchantName: string;
  totalPaise: number;
  count: number;
}

export interface CategoryTotal {
  category: string;
  totalPaise: number;
  count: number;
}

export interface DailySpendSummary {
  date: string;
  discretionarySpentPaise: number;
  nonDiscretionaryPaise: number;
  targetLimitPaise: number;
  isWithinTarget: boolean;
  transactions: Transaction[];
}

export type SafeSpendHealth = 'safe' | 'caution' | 'overspent';

export interface CycleMetrics {
  baseSalaryPaise: number;
  extraIncomePaise: number;
  rolloverPaise: number;
  loggedIncomePaise: number;
  totalIncomePaise: number;

  committedBillsPaise: number;
  committedIousPaise: number;
  unpaidCommittedIousPaise: number;
  totalCommitmentsPaise: number;

  trueSpendablePoolPaise: number;
  discretionarySpentTotalPaise: number;
  discretionarySpentBeforeTodayPaise: number;
  discretionarySpentTodayPaise: number;
  remainingSpendablePoolPaise: number;

  totalCycleDays: number;
  elapsedDaysInclusive: number;
  remainingDaysInclusive: number;
  daysUntilPayday: number;

  initialDailyLimitPaise: number;
  todayBudgetLimitPaise: number;
  todayRemainingPaise: number;
  projectedTomorrowLimitPaise: number;

  health: SafeSpendHealth;
  isOverCommitted: boolean;
  isTodayOverspent: boolean;
  unbilledCreditCardSpendPaise: number;

  merchantTotals: MerchantTotal[];
  categoryTotals: CategoryTotal[];
  dailySummaries: DailySpendSummary[];
}

const MS_PER_DAY = 86_400_000;

export function extractIsoDate(dateOrTimestamp: string): string {
  return dateOrTimestamp.slice(0, 10);
}

export function parseIsoDateUtcMs(isoDate: string): number {
  const clean = extractIsoDate(isoDate);
  const parts = clean.split('-').map((p) => parseInt(p, 10));
  const year = parts[0] ?? 1970;
  const month = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  return Date.UTC(year, month, day);
}

export function diffDaysUtc(startIso: string, endIso: string): number {
  const startMs = parseIsoDateUtcMs(startIso);
  const endMs = parseIsoDateUtcMs(endIso);
  return Math.round((endMs - startMs) / MS_PER_DAY);
}

/**
 * Pure integer-paise financial math engine for PayCycle.
 * Zero floating-point arithmetic is used on monetary quantities.
 */
export function computeCycleMetrics(input: CycleMetricsInput): CycleMetrics {
  const { cycle, commitments, ious, transactions, accounts = [], referenceDate } = input;
  const refDate = extractIsoDate(referenceDate);

  // 1. Cycle day boundaries (UTC safe, inclusive)
  const totalCycleDays = Math.max(1, diffDaysUtc(cycle.startDate, cycle.endDate) + 1);
  const rawElapsed = diffDaysUtc(cycle.startDate, refDate) + 1;
  const elapsedDaysInclusive = Math.min(totalCycleDays, Math.max(1, rawElapsed));
  const remainingDaysInclusive = Math.max(1, totalCycleDays - elapsedDaysInclusive + 1);
  const daysUntilPayday = Math.max(0, diffDaysUtc(refDate, cycle.endDate) + 1);

  // 2. Income & Discretionary Refunds/Income logged in cycle
  const loggedIncomePaise = transactions
    .filter((t) => t.type === 'INCOME' && t.isDiscretionary === 1)
    .reduce((sum, t) => sum + t.amountPaise, 0);

  const totalIncomePaise =
    cycle.baseSalaryPaise +
    cycle.extraIncomePaise +
    cycle.rolloverPaise +
    loggedIncomePaise;

  // 3. Pre-committed obligations (Bills/SIPs + Friend IOUs toggled into this cycle)
  const committedBillsPaise = commitments
    .filter((c) => c.status !== 'SKIPPED')
    .reduce((sum, c) => sum + c.amountPaise, 0);

  const includedOwedIous = ious.filter(
    (i) => i.direction === 'OWED_BY_ME' && i.includeInCycleId === cycle.id
  );
  const committedIousPaise = includedOwedIous.reduce(
    (sum, i) => sum + i.totalAmountPaise,
    0
  );
  const unpaidCommittedIousPaise = includedOwedIous.reduce(
    (sum, i) => sum + Math.max(0, i.totalAmountPaise - i.paidAmountPaise),
    0
  );

  const totalCommitmentsPaise = committedBillsPaise + committedIousPaise;
  const trueSpendablePoolPaise = totalIncomePaise - totalCommitmentsPaise;
  const isOverCommitted = trueSpendablePoolPaise < 0;

  // 4. Discretionary Spend (excludes non-discretionary COMMITMENT_PAYMENT / SIP / included IOU settlements)
  let discretionarySpentTotalPaise = 0;
  let discretionarySpentBeforeTodayPaise = 0;
  let discretionarySpentTodayPaise = 0;

  const creditCardIds = new Set(
    accounts.filter((a) => a.type === 'CREDIT_CARD').map((a) => a.id)
  );
  let unbilledCreditCardSpendPaise = 0;

  const merchantMap = new Map<string, { totalPaise: number; count: number }>();
  const categoryMap = new Map<string, { totalPaise: number; count: number }>();
  const dateMap = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    const txDate = extractIsoDate(tx.transactionDate);
    const list = dateMap.get(txDate) ?? [];
    list.push(tx);
    dateMap.set(txDate, list);

    if (tx.isDiscretionary === 1 && tx.type !== 'INCOME') {
      discretionarySpentTotalPaise += tx.amountPaise;

      if (txDate < refDate) {
        discretionarySpentBeforeTodayPaise += tx.amountPaise;
      } else if (txDate === refDate) {
        discretionarySpentTodayPaise += tx.amountPaise;
      }

      if (tx.type === 'EXPENSE' && creditCardIds.has(tx.accountId)) {
        unbilledCreditCardSpendPaise += tx.amountPaise;
      }

      const mKey = tx.merchantName.trim() || 'Other';
      const mPrev = merchantMap.get(mKey) ?? { totalPaise: 0, count: 0 };
      merchantMap.set(mKey, {
        totalPaise: mPrev.totalPaise + tx.amountPaise,
        count: mPrev.count + 1,
      });

      const cKey = tx.category.trim() || 'Other';
      const cPrev = categoryMap.get(cKey) ?? { totalPaise: 0, count: 0 };
      categoryMap.set(cKey, {
        totalPaise: cPrev.totalPaise + tx.amountPaise,
        count: cPrev.count + 1,
      });
    }
  }

  const remainingSpendablePoolPaise =
    trueSpendablePoolPaise - discretionarySpentTotalPaise;

  // 5. Daily Safe-to-Spend calculations (integer floor division, zero-division proof)
  const initialDailyLimitPaise =
    trueSpendablePoolPaise > 0
      ? Math.floor(trueSpendablePoolPaise / totalCycleDays)
      : 0;

  const poolAtStartOfTodayPaise =
    trueSpendablePoolPaise - discretionarySpentBeforeTodayPaise;

  const todayBudgetLimitPaise =
    poolAtStartOfTodayPaise > 0
      ? Math.floor(poolAtStartOfTodayPaise / remainingDaysInclusive)
      : 0;

  const todayRemainingPaise = todayBudgetLimitPaise - discretionarySpentTodayPaise;
  const isTodayOverspent = todayRemainingPaise < 0 || isOverCommitted;

  const projectedTomorrowLimitPaise =
    remainingDaysInclusive > 1
      ? remainingSpendablePoolPaise > 0
        ? Math.floor(remainingSpendablePoolPaise / (remainingDaysInclusive - 1))
        : 0
      : Math.max(0, remainingSpendablePoolPaise);

  // 6. Health classification
  let health: SafeSpendHealth = 'safe';
  if (isOverCommitted || todayRemainingPaise < 0) {
    health = 'overspent';
  } else if (
    todayBudgetLimitPaise > 0 &&
    todayRemainingPaise * 100 <= todayBudgetLimitPaise * 25
  ) {
    health = 'caution';
  }

  // 7. Ranked rollups & daily summaries
  const merchantTotals: MerchantTotal[] = Array.from(merchantMap.entries())
    .map(([merchantName, stats]) => ({
      merchantName,
      totalPaise: stats.totalPaise,
      count: stats.count,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);

  const categoryTotals: CategoryTotal[] = Array.from(categoryMap.entries())
    .map(([category, stats]) => ({
      category,
      totalPaise: stats.totalPaise,
      count: stats.count,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);

  const sortedDates = Array.from(dateMap.keys()).sort((a, b) => (a < b ? 1 : -1));
  const dailySummaries: DailySpendSummary[] = sortedDates.map((date) => {
    const dayTxs = dateMap.get(date) ?? [];
    let discretionary = 0;
    let nonDiscretionary = 0;
    for (const t of dayTxs) {
      if (t.isDiscretionary === 1 && t.type !== 'INCOME') {
        discretionary += t.amountPaise;
      } else if (t.type !== 'INCOME') {
        nonDiscretionary += t.amountPaise;
      }
    }
    const targetLimitPaise =
      date === refDate ? todayBudgetLimitPaise : initialDailyLimitPaise;
    return {
      date,
      discretionarySpentPaise: discretionary,
      nonDiscretionaryPaise: nonDiscretionary,
      targetLimitPaise,
      isWithinTarget: discretionary <= targetLimitPaise,
      transactions: dayTxs,
    };
  });

  return {
    baseSalaryPaise: cycle.baseSalaryPaise,
    extraIncomePaise: cycle.extraIncomePaise,
    rolloverPaise: cycle.rolloverPaise,
    loggedIncomePaise,
    totalIncomePaise,
    committedBillsPaise,
    committedIousPaise,
    unpaidCommittedIousPaise,
    totalCommitmentsPaise,
    trueSpendablePoolPaise,
    discretionarySpentTotalPaise,
    discretionarySpentBeforeTodayPaise,
    discretionarySpentTodayPaise,
    remainingSpendablePoolPaise,
    totalCycleDays,
    elapsedDaysInclusive,
    remainingDaysInclusive,
    daysUntilPayday,
    initialDailyLimitPaise,
    todayBudgetLimitPaise,
    todayRemainingPaise,
    projectedTomorrowLimitPaise,
    health,
    isOverCommitted,
    isTodayOverspent,
    unbilledCreditCardSpendPaise,
    merchantTotals,
    categoryTotals,
    dailySummaries,
  };
}

export interface NetWorthSummary {
  totalInvestmentsPaise: number;
  totalInvestedCostPaise: number;
  totalLiquidCashPaise: number;
  totalReceivableIousPaise: number;
  totalAssetsPaise: number;
  totalCreditCardLiabilitiesPaise: number;
  totalPayableIousPaise: number;
  totalLiabilitiesPaise: number;
  netWorthPaise: number;
}

export function computeNetWorth(params: {
  accounts: Account[];
  investments: Investment[];
  ious: IouRecord[];
}): NetWorthSummary {
  let totalLiquidCashPaise = 0;
  let totalCreditCardLiabilitiesPaise = 0;

  for (const acc of params.accounts) {
    if (acc.isArchived) continue;
    if (acc.type === 'CREDIT_CARD') {
      totalCreditCardLiabilitiesPaise += Math.max(0, acc.balancePaise);
    } else {
      totalLiquidCashPaise += acc.balancePaise;
    }
  }

  let totalInvestmentsPaise = 0;
  let totalInvestedCostPaise = 0;
  for (const inv of params.investments) {
    totalInvestmentsPaise += inv.currentValuePaise;
    totalInvestedCostPaise += inv.investedPaise;
  }

  let totalReceivableIousPaise = 0;
  let totalPayableIousPaise = 0;
  for (const iou of params.ious) {
    const unpaid = Math.max(0, iou.totalAmountPaise - iou.paidAmountPaise);
    if (iou.direction === 'OWED_TO_ME') {
      totalReceivableIousPaise += unpaid;
    } else {
      totalPayableIousPaise += unpaid;
    }
  }

  const totalAssetsPaise =
    totalInvestmentsPaise + totalLiquidCashPaise + totalReceivableIousPaise;
  const totalLiabilitiesPaise =
    totalCreditCardLiabilitiesPaise + totalPayableIousPaise;
  const netWorthPaise = totalAssetsPaise - totalLiabilitiesPaise;

  return {
    totalInvestmentsPaise,
    totalInvestedCostPaise,
    totalLiquidCashPaise,
    totalReceivableIousPaise,
    totalAssetsPaise,
    totalCreditCardLiabilitiesPaise,
    totalPayableIousPaise,
    totalLiabilitiesPaise,
    netWorthPaise,
  };
}

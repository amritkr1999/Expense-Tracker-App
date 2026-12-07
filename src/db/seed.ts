import { PayCycleDb } from './client';
import {
  accounts,
  commitments,
  investments,
  ious,
  paycheckCycles,
  transactions,
} from './schema';

function addDaysIso(startIso: string, days: number): string {
  const [y, m, d] = startIso.split('-').map((n) => parseInt(n, 10));
  const date = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Seeds the database with the ₹1,00,000 Reference Benchmark Scenario
 * only if no paycheck cycles exist (unless forceReset = true).
 */
export function seedBenchmarkData(
  db: PayCycleDb,
  options: { startDate?: string; forceReset?: boolean } = {}
): { seeded: boolean; cycleId: number } {
  const existing = db.select().from(paycheckCycles).all();
  if (existing.length > 0 && !options.forceReset) {
    return { seeded: false, cycleId: existing[0]!.id };
  }

  const startDate = options.startDate ?? new Date().toISOString().slice(0, 10);
  // 30-day inclusive cycle: day 0 through day 29 = 30 days
  const endDate = addDaysIso(startDate, 29);
  const nowIso = `${startDate}T09:00:00.000Z`;

  return db.transaction((tx) => {
    if (options.forceReset) {
      tx.delete(transactions).run();
      tx.delete(commitments).run();
      tx.delete(ious).run();
      tx.delete(investments).run();
      tx.delete(paycheckCycles).run();
      tx.delete(accounts).run();
    }

    const cycleRes = tx
      .insert(paycheckCycles)
      .values({
        title: 'Monthly Paycheck Cycle',
        startDate,
        endDate,
        baseSalaryPaise: 10_000_000, // ₹1,00,000
        extraIncomePaise: 0,
        rolloverPaise: 0,
        status: 'ACTIVE',
        createdAt: nowIso,
      })
      .run();
    const cycleId = Number(cycleRes.lastInsertRowId);

    const bankRes = tx
      .insert(accounts)
      .values({
        name: 'HDFC Savings (UPI)',
        type: 'BANK',
        balancePaise: 10_000_000, // ₹1,00,000 salary credited
        creditLimitPaise: 0,
        lastFour: '4821',
        isArchived: 0,
      })
      .run();
    const bankAccountId = Number(bankRes.lastInsertRowId);

    const ccRes = tx
      .insert(accounts)
      .values({
        name: 'HDFC Millennia CC',
        type: 'CREDIT_CARD',
        balancePaise: 2_200_000, // ₹22,000 previous month statement due
        creditLimitPaise: 15_000_000, // ₹1,50,000 limit
        billingDay: 20,
        dueDay: 8,
        lastFour: '9014',
        isArchived: 0,
      })
      .run();
    const ccAccountId = Number(ccRes.lastInsertRowId);

    tx.insert(accounts)
      .values({
        name: 'Cash Wallet',
        type: 'CASH',
        balancePaise: 250_000, // ₹2,500
        creditLimitPaise: 0,
        isArchived: 0,
      })
      .run();

    // Benchmark Pre-Committed Obligations totaling ₹56,500:
    // ₹22,000 CC Bill + ₹4,500 Utilities + ₹5,000 Friend IOU + ₹25,000 SIP = ₹56,500
    // True Spendable Pool = ₹1,00,000 - ₹56,500 = ₹43,500 -> ₹1,450 / day (30 days)
    tx.insert(commitments)
      .values([
        {
          cycleId,
          title: 'Previous Month CC Bill (HDFC)',
          type: 'CC_BILL',
          amountPaise: 2_200_000, // ₹22,000
          dueDate: addDaysIso(startDate, 7),
          status: 'PENDING',
          isRecurring: 1,
          linkedAccountId: ccAccountId,
          settledTransactionId: null,
          createdAt: nowIso,
        },
        {
          cycleId,
          title: 'Gas, Electricity & Mobile/Wi-Fi',
          type: 'UTILITY',
          amountPaise: 450_000, // ₹4,500
          dueDate: addDaysIso(startDate, 5),
          status: 'PENDING',
          isRecurring: 1,
          linkedAccountId: bankAccountId,
          settledTransactionId: null,
          createdAt: nowIso,
        },
        {
          cycleId,
          title: 'Planned Monthly SIPs',
          type: 'SIP',
          amountPaise: 2_500_000, // ₹25,000
          dueDate: addDaysIso(startDate, 9),
          status: 'PENDING',
          isRecurring: 1,
          linkedAccountId: bankAccountId,
          settledTransactionId: null,
          createdAt: nowIso,
        },
      ])
      .run();

    // Friend IOU repayment (₹5,000) included in active paycheck cycle
    tx.insert(ious)
      .values([
        {
          personName: 'Rohan',
          direction: 'OWED_BY_ME',
          reason: 'Flight & stay split',
          totalAmountPaise: 500_000, // ₹5,000
          paidAmountPaise: 0,
          dueDate: addDaysIso(startDate, 6),
          includeInCycleId: cycleId,
          status: 'OPEN',
          createdAt: nowIso,
        },
        {
          personName: 'Ananya',
          direction: 'OWED_TO_ME',
          reason: 'Concert tickets',
          totalAmountPaise: 320_000, // ₹3,200
          paidAmountPaise: 0,
          dueDate: addDaysIso(startDate, 10),
          includeInCycleId: null,
          status: 'OPEN',
          createdAt: nowIso,
        },
      ])
      .run();

    // Sample Investment Holdings (with real AMFI scheme codes for Mutual Funds)
    tx.insert(investments)
      .values([
        {
          name: 'Parag Parikh Flexi Cap Direct Growth',
          assetClass: 'MUTUAL_FUND',
          schemeCode: '122639',
          units: 245.5,
          investedPaise: 1_800_000,
          currentValuePaise: 2_185_000,
          monthlySipPaise: 1_500_000,
          sipDay: 10,
          lastUpdated: nowIso,
        },
        {
          name: 'UTI Nifty 50 Index Direct Growth',
          assetClass: 'MUTUAL_FUND',
          schemeCode: '120716',
          units: 112.0,
          investedPaise: 1_500_000,
          currentValuePaise: 1_790_000,
          monthlySipPaise: 1_000_000,
          sipDay: 10,
          lastUpdated: nowIso,
        },
        {
          name: 'EPF & PPF Corpus',
          assetClass: 'EPF_PPF',
          schemeCode: null,
          units: 1,
          investedPaise: 3_200_000,
          currentValuePaise: 3_650_000,
          monthlySipPaise: 0,
          sipDay: null,
          lastUpdated: nowIso,
        },
        {
          name: 'Sovereign Gold Bond / Digital Gold',
          assetClass: 'GOLD',
          schemeCode: null,
          units: 10,
          investedPaise: 620_000,
          currentValuePaise: 760_000,
          monthlySipPaise: 0,
          sipDay: null,
          lastUpdated: nowIso,
        },
      ])
      .run();

    return { seeded: true, cycleId };
  });
}

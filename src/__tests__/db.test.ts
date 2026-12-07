import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { seedBenchmarkData } from '../db/seed';
import {
  deleteTransactionAtomic,
  loadAppSnapshot,
  logTransactionAtomic,
  markCommitmentPaidAtomic,
  recordIouRepaymentAtomic,
  saveCycleAndCommitmentsAtomic,
} from '../db/repositories/payCycleRepo';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

describe('T-002: SQLite Schema, Migrations, Benchmark Seed & Repositories', () => {
  afterEach(() => {
    resetDbInstance();
  });

  it('creates all 6 tables and seeds the ₹1,00,000 benchmark scenario', () => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);

    const seedRes = seedBenchmarkData(db, { startDate: '2026-12-01' });
    expect(seedRes.seeded).toBe(true);

    // Calling seed again without forceReset is idempotent
    const secondSeed = seedBenchmarkData(db, { startDate: '2026-12-01' });
    expect(secondSeed.seeded).toBe(false);

    const snapshot = loadAppSnapshot(db);
    expect(snapshot.activeCycle?.baseSalaryPaise).toBe(10_000_000);
    expect(snapshot.activeCycle?.startDate).toBe('2026-12-01');
    expect(snapshot.activeCycle?.endDate).toBe('2026-12-30');
    expect(snapshot.accounts).toHaveLength(3);
    expect(snapshot.commitments).toHaveLength(3);
    expect(snapshot.ious).toHaveLength(2);
    expect(snapshot.investments).toHaveLength(4);

    const totalCommitments = snapshot.commitments.reduce(
      (sum, c) => sum + c.amountPaise,
      0
    );
    expect(totalCommitments).toBe(5_150_000); // ₹22,000 + ₹4,500 + ₹25,000 = ₹51,500
    const includedIou = snapshot.ious.find(
      (i) => i.direction === 'OWED_BY_ME' && i.includeInCycleId === seedRes.cycleId
    );
    expect(includedIou?.totalAmountPaise).toBe(500_000); // + ₹5,000 = ₹56,500 total
  });

  it('logs discretionary transactions, enforces dedup_hash uniqueness, and reverses on delete', () => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    const { cycleId } = seedBenchmarkData(db, { startDate: '2026-12-01' });

    const snapshotBefore = loadAppSnapshot(db);
    const bankAcc = snapshotBefore.accounts.find((a) => a.type === 'BANK')!;
    const ccAcc = snapshotBefore.accounts.find((a) => a.type === 'CREDIT_CARD')!;

    // Bank UPI expense ₹2,200 on Blinkit with dedupHash
    const tx1 = logTransactionAtomic(db, {
      cycleId,
      accountId: bankAcc.id,
      type: 'EXPENSE',
      amountPaise: 220_000,
      category: 'Groceries',
      merchantName: 'Blinkit',
      transactionDate: '2026-12-02',
      source: 'AUTO_NOTIFICATION',
      dedupHash: 'dedup_blinkit_2200',
    });
    expect(tx1.inserted).toBe(true);
    expect(tx1.transaction.isDiscretionary).toBe(1);

    // Duplicate signal with identical dedupHash is rejected cleanly
    const txDup = logTransactionAtomic(db, {
      cycleId,
      accountId: bankAcc.id,
      type: 'EXPENSE',
      amountPaise: 220_000,
      category: 'Groceries',
      merchantName: 'Blinkit',
      transactionDate: '2026-12-02',
      source: 'AUTO_SMS',
      dedupHash: 'dedup_blinkit_2200',
    });
    expect(txDup.inserted).toBe(false);
    expect(txDup.transaction.id).toBe(tx1.transaction.id);

    // Credit card expense ₹3,000 increments CC outstanding debt balance
    const ccTx = logTransactionAtomic(db, {
      cycleId,
      accountId: ccAcc.id,
      type: 'EXPENSE',
      amountPaise: 300_000,
      category: 'Shopping',
      merchantName: 'Amazon',
      transactionDate: '2026-12-02',
    });
    expect(ccTx.inserted).toBe(true);

    const midSnap = loadAppSnapshot(db);
    expect(midSnap.accounts.find((a) => a.id === bankAcc.id)!.balancePaise).toBe(
      10_000_000 - 220_000
    );
    expect(midSnap.accounts.find((a) => a.id === ccAcc.id)!.balancePaise).toBe(
      2_200_000 + 300_000
    );

    // Deleting CC expense reverses balance accurately
    deleteTransactionAtomic(db, ccTx.transaction.id);
    const afterDelete = loadAppSnapshot(db);
    expect(afterDelete.accounts.find((a) => a.id === ccAcc.id)!.balancePaise).toBe(
      2_200_000
    );
  });

  it('settles pre-committed CC bill with isDiscretionary = 0 and updates both bank & CC balances', () => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    seedBenchmarkData(db, { startDate: '2026-12-01' });

    const snap = loadAppSnapshot(db);
    const bankAcc = snap.accounts.find((a) => a.type === 'BANK')!;
    const ccAcc = snap.accounts.find((a) => a.type === 'CREDIT_CARD')!;
    const ccCommitment = snap.commitments.find((c) => c.type === 'CC_BILL')!;

    const settledTx = markCommitmentPaidAtomic(
      db,
      ccCommitment.id,
      bankAcc.id,
      '2026-12-05'
    );
    expect(settledTx.type).toBe('COMMITMENT_PAYMENT');
    expect(settledTx.isDiscretionary).toBe(0);
    expect(settledTx.amountPaise).toBe(2_200_000);

    const updated = loadAppSnapshot(db);
    expect(updated.accounts.find((a) => a.id === bankAcc.id)!.balancePaise).toBe(
      10_000_000 - 2_200_000
    );
    expect(updated.accounts.find((a) => a.id === ccAcc.id)!.balancePaise).toBe(0);
    expect(updated.commitments.find((c) => c.id === ccCommitment.id)!.status).toBe(
      'PAID'
    );
  });

  it('handles partial IOU repayment and cycle setup atomically', () => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    const { cycleId } = seedBenchmarkData(db, { startDate: '2026-12-01' });

    const snap = loadAppSnapshot(db);
    const bankAcc = snap.accounts.find((a) => a.type === 'BANK')!;
    const rohanIou = snap.ious.find((i) => i.personName === 'Rohan')!;

    const updatedIou = recordIouRepaymentAtomic(db, {
      iouId: rohanIou.id,
      amountPaise: 200_000, // ₹2,000 partial repayment on ₹5,000
      accountId: bankAcc.id,
      cycleId,
      paymentDate: '2026-12-04',
    });

    expect(updatedIou.paidAmountPaise).toBe(200_000);
    expect(updatedIou.status).toBe('PARTIAL');

    const afterRepay = loadAppSnapshot(db);
    expect(afterRepay.accounts.find((a) => a.id === bankAcc.id)!.balancePaise).toBe(
      10_000_000 - 200_000
    );
    const iouTx = afterRepay.transactions.find((t) => t.type === 'IOU_SETTLEMENT');
    expect(iouTx?.isDiscretionary).toBe(0); // included in cycle, no double count

    // Creating a new cycle closes previous ACTIVE cycle atomically
    const newCycle = saveCycleAndCommitmentsAtomic(db, {
      title: 'January Cycle',
      startDate: '2027-01-01',
      endDate: '2027-01-30',
      baseSalaryPaise: 12_000_000,
      extraIncomePaise: 0,
      rolloverPaise: 0,
      commitments: [
        {
          title: 'Rent',
          type: 'RENT_EMI',
          amountPaise: 2_500_000,
          dueDate: '2027-01-05',
          isRecurring: 1,
          linkedAccountId: bankAcc.id,
        },
      ],
    });
    expect(newCycle.status).toBe('ACTIVE');
    const finalSnap = loadAppSnapshot(db);
    expect(finalSnap.cycles.find((c) => c.id === cycleId)!.status).toBe('CLOSED');
    expect(finalSnap.commitments).toHaveLength(1);
  });
});

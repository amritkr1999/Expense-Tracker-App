import { desc, eq } from 'drizzle-orm';
import { PayCycleDb } from '../client';
import {
  Account,
  Commitment,
  Investment,
  IouRecord,
  NewCommitment,
  NewInvestment,
  NewIouRecord,
  NewTransaction,
  PaycheckCycle,
  Transaction,
  accounts,
  commitments,
  investments,
  ious,
  paycheckCycles,
  transactions,
} from '../schema';

export interface AppSnapshot {
  cycles: PaycheckCycle[];
  activeCycle: PaycheckCycle | null;
  accounts: Account[];
  commitments: Commitment[];
  ious: IouRecord[];
  transactions: Transaction[];
  investments: Investment[];
}

export function loadAppSnapshot(db: PayCycleDb): AppSnapshot {
  const allCycles = db
    .select()
    .from(paycheckCycles)
    .orderBy(desc(paycheckCycles.id))
    .all();

  const activeCycle =
    allCycles.find((c) => c.status === 'ACTIVE') ?? allCycles[0] ?? null;

  const allAccounts = db.select().from(accounts).all();
  const cycleCommitments = activeCycle
    ? db
        .select()
        .from(commitments)
        .where(eq(commitments.cycleId, activeCycle.id))
        .all()
    : [];
  const allIous = db.select().from(ious).orderBy(desc(ious.id)).all();
  const cycleTransactions = activeCycle
    ? db
        .select()
        .from(transactions)
        .where(eq(transactions.cycleId, activeCycle.id))
        .orderBy(desc(transactions.transactionDate), desc(transactions.id))
        .all()
    : [];
  const allInvestments = db.select().from(investments).all();

  return {
    cycles: allCycles,
    activeCycle,
    accounts: allAccounts,
    commitments: cycleCommitments,
    ious: allIous,
    transactions: cycleTransactions,
    investments: allInvestments,
  };
}

export interface LogTransactionInput {
  cycleId: number;
  accountId: number;
  type: Transaction['type'];
  amountPaise: number;
  category: string;
  merchantName: string;
  note?: string | null;
  transactionDate: string;
  source?: Transaction['source'];
  dedupHash?: string | null;
  isDiscretionary?: number;
}

/**
 * Atomically logs a transaction and updates the linked account balance.
 * Returns `{ inserted: false, transaction: existing }` if `dedupHash` already exists.
 */
export function logTransactionAtomic(
  db: PayCycleDb,
  input: LogTransactionInput
): { inserted: boolean; transaction: Transaction } {
  const amount = Math.abs(Math.trunc(input.amountPaise));
  if (amount <= 0) {
    throw new Error('Transaction amount must be greater than zero paise');
  }

  return db.transaction((tx) => {
    if (input.dedupHash) {
      const existing = tx
        .select()
        .from(transactions)
        .where(eq(transactions.dedupHash, input.dedupHash))
        .get();
      if (existing) {
        return { inserted: false, transaction: existing };
      }
    }

    const account = tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, input.accountId))
      .get();
    if (!account) {
      throw new Error(`Account ${input.accountId} not found`);
    }

    const nowIso = new Date().toISOString();
    const isDiscretionary =
      input.isDiscretionary !== undefined
        ? input.isDiscretionary
        : input.type === 'EXPENSE'
        ? 1
        : 0;

    const payload: NewTransaction = {
      cycleId: input.cycleId,
      accountId: input.accountId,
      type: input.type,
      amountPaise: amount,
      category: input.category,
      merchantName: input.merchantName.trim() || 'General',
      note: input.note ?? null,
      transactionDate: input.transactionDate,
      source: input.source ?? 'MANUAL',
      dedupHash: input.dedupHash ?? null,
      isDiscretionary,
      createdAt: nowIso,
    };

    const res = tx.insert(transactions).values(payload).run();
    const insertedId = Number(res.lastInsertRowId);

    // Adjust account balance according to account type & transaction direction
    let delta = 0;
    if (account.type === 'CREDIT_CARD') {
      // For CREDIT_CARD, balancePaise stores outstanding owed debt (>= 0)
      if (input.type === 'EXPENSE') delta = amount;
      else if (input.type === 'INCOME' || input.type === 'COMMITMENT_PAYMENT') delta = -amount;
    } else {
      // BANK, WALLET, CASH: balancePaise is available balance
      if (input.type === 'INCOME') delta = amount;
      else if (
        input.type === 'EXPENSE' ||
        input.type === 'COMMITMENT_PAYMENT' ||
        input.type === 'INVESTMENT_SIP'
      ) {
        delta = -amount;
      }
    }

    if (delta !== 0) {
      const nextBalance =
        account.type === 'CREDIT_CARD'
          ? Math.max(0, account.balancePaise + delta)
          : account.balancePaise + delta;
      tx.update(accounts)
        .set({ balancePaise: nextBalance })
        .where(eq(accounts.id, account.id))
        .run();
    }

    const inserted = tx
      .select()
      .from(transactions)
      .where(eq(transactions.id, insertedId))
      .get()!;

    return { inserted: true, transaction: inserted };
  });
}

export function deleteTransactionAtomic(db: PayCycleDb, transactionId: number): void {
  db.transaction((tx) => {
    const existing = tx
      .select()
      .from(transactions)
      .where(eq(transactions.id, transactionId))
      .get();
    if (!existing) return;

    const account = tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, existing.accountId))
      .get();

    if (account) {
      let reverseDelta = 0;
      if (account.type === 'CREDIT_CARD') {
        if (existing.type === 'EXPENSE') reverseDelta = -existing.amountPaise;
        else if (existing.type === 'INCOME' || existing.type === 'COMMITMENT_PAYMENT') {
          reverseDelta = existing.amountPaise;
        }
      } else {
        if (existing.type === 'INCOME') reverseDelta = -existing.amountPaise;
        else if (
          existing.type === 'EXPENSE' ||
          existing.type === 'COMMITMENT_PAYMENT' ||
          existing.type === 'INVESTMENT_SIP'
        ) {
          reverseDelta = existing.amountPaise;
        }
      }
      if (reverseDelta !== 0) {
        const nextBalance =
          account.type === 'CREDIT_CARD'
            ? Math.max(0, account.balancePaise + reverseDelta)
            : account.balancePaise + reverseDelta;
        tx.update(accounts)
          .set({ balancePaise: nextBalance })
          .where(eq(accounts.id, account.id))
          .run();
      }
    }

    tx.delete(transactions).where(eq(transactions.id, transactionId)).run();
  });
}

export function updateTransactionAtomic(
  db: PayCycleDb,
  transactionId: number,
  updates: {
    merchantName?: string;
    category?: string;
    note?: string | null;
    source?: Transaction['source'];
  }
): void {
  db.update(transactions)
    .set(updates)
    .where(eq(transactions.id, transactionId))
    .run();
}

/**
 * Settles a pre-committed bill/SIP without double-counting from the daily spendable pool
 * (`isDiscretionary = 0`).
 */
export function markCommitmentPaidAtomic(
  db: PayCycleDb,
  commitmentId: number,
  payingAccountId: number,
  paymentDate: string
): Transaction {
  return db.transaction((tx) => {
    const item = tx
      .select()
      .from(commitments)
      .where(eq(commitments.id, commitmentId))
      .get();
    if (!item) throw new Error(`Commitment ${commitmentId} not found`);
    if (item.status === 'PAID' && item.settledTransactionId) {
      const existingTx = tx
        .select()
        .from(transactions)
        .where(eq(transactions.id, item.settledTransactionId))
        .get();
      if (existingTx) return existingTx;
    }

    const payingAccount = tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, payingAccountId))
      .get();
    if (!payingAccount) throw new Error(`Paying account ${payingAccountId} not found`);

    const nowIso = new Date().toISOString();
    const txType: Transaction['type'] =
      item.type === 'SIP' ? 'INVESTMENT_SIP' : 'COMMITMENT_PAYMENT';
    const category =
      item.type === 'CC_BILL'
        ? 'Credit Card Bill'
        : item.type === 'SIP'
        ? 'Investment'
        : item.type === 'UTILITY'
        ? 'Utilities'
        : 'Other';

    const res = tx
      .insert(transactions)
      .values({
        cycleId: item.cycleId,
        accountId: payingAccountId,
        type: txType,
        amountPaise: item.amountPaise,
        category,
        merchantName: item.title,
        note: `Pre-committed settlement (${item.type})`,
        transactionDate: paymentDate,
        source: 'MANUAL',
        dedupHash: null,
        isDiscretionary: 0,
        createdAt: nowIso,
      })
      .run();

    const settledTxId = Number(res.lastInsertRowId);

    // Deduct from paying bank/cash/wallet account
    if (payingAccount.type !== 'CREDIT_CARD') {
      tx.update(accounts)
        .set({ balancePaise: payingAccount.balancePaise - item.amountPaise })
        .where(eq(accounts.id, payingAccount.id))
        .run();
    }

    // If this is a CC_BILL with a linked CREDIT_CARD account, reduce CC outstanding debt
    if (item.type === 'CC_BILL' && item.linkedAccountId) {
      const linked = tx
        .select()
        .from(accounts)
        .where(eq(accounts.id, item.linkedAccountId))
        .get();
      if (linked && linked.type === 'CREDIT_CARD') {
        tx.update(accounts)
          .set({ balancePaise: Math.max(0, linked.balancePaise - item.amountPaise) })
          .where(eq(accounts.id, linked.id))
          .run();
      }
    }

    tx.update(commitments)
      .set({ status: 'PAID', settledTransactionId: settledTxId })
      .where(eq(commitments.id, commitmentId))
      .run();

    return tx
      .select()
      .from(transactions)
      .where(eq(transactions.id, settledTxId))
      .get()!;
  });
}

export function addCommitment(
  db: PayCycleDb,
  input: Omit<NewCommitment, 'id' | 'createdAt' | 'status' | 'settledTransactionId'>
): Commitment {
  const res = db
    .insert(commitments)
    .values({
      ...input,
      status: 'PENDING',
      settledTransactionId: null,
      createdAt: new Date().toISOString(),
    })
    .run();
  return db
    .select()
    .from(commitments)
    .where(eq(commitments.id, Number(res.lastInsertRowId)))
    .get()!;
}

export function deleteCommitment(db: PayCycleDb, commitmentId: number): void {
  db.delete(commitments).where(eq(commitments.id, commitmentId)).run();
}

export interface UpsertCycleInput {
  cycleId?: number;
  title: string;
  startDate: string;
  endDate: string;
  baseSalaryPaise: number;
  extraIncomePaise: number;
  rolloverPaise: number;
  commitments: {
    id?: number;
    title: string;
    type: Commitment['type'];
    amountPaise: number;
    dueDate: string;
    isRecurring: number;
    linkedAccountId?: number | null;
  }[];
}

export function saveCycleAndCommitmentsAtomic(
  db: PayCycleDb,
  input: UpsertCycleInput
): PaycheckCycle {
  const nowIso = new Date().toISOString();
  return db.transaction((tx) => {
    let targetCycleId = input.cycleId;

    if (targetCycleId) {
      tx.update(paycheckCycles)
        .set({
          title: input.title,
          startDate: input.startDate,
          endDate: input.endDate,
          baseSalaryPaise: Math.trunc(input.baseSalaryPaise),
          extraIncomePaise: Math.trunc(input.extraIncomePaise),
          rolloverPaise: Math.trunc(input.rolloverPaise),
          status: 'ACTIVE',
        })
        .where(eq(paycheckCycles.id, targetCycleId))
        .run();

      // Remove pending commitments not preserved in updated list
      const existing = tx
        .select()
        .from(commitments)
        .where(eq(commitments.cycleId, targetCycleId))
        .all();
      const keptIds = new Set(
        input.commitments.map((c) => c.id).filter((id): id is number => id !== undefined)
      );
      for (const old of existing) {
        if (!keptIds.has(old.id) && old.status !== 'PAID') {
          tx.delete(commitments).where(eq(commitments.id, old.id)).run();
        }
      }
    } else {
      // Close previously active cycles
      tx.update(paycheckCycles)
        .set({ status: 'CLOSED' })
        .where(eq(paycheckCycles.status, 'ACTIVE'))
        .run();

      const res = tx
        .insert(paycheckCycles)
        .values({
          title: input.title,
          startDate: input.startDate,
          endDate: input.endDate,
          baseSalaryPaise: Math.trunc(input.baseSalaryPaise),
          extraIncomePaise: Math.trunc(input.extraIncomePaise),
          rolloverPaise: Math.trunc(input.rolloverPaise),
          status: 'ACTIVE',
          createdAt: nowIso,
        })
        .run();
      targetCycleId = Number(res.lastInsertRowId);
    }

    for (const c of input.commitments) {
      if (c.id) {
        tx.update(commitments)
          .set({
            title: c.title,
            type: c.type,
            amountPaise: Math.trunc(c.amountPaise),
            dueDate: c.dueDate,
            isRecurring: c.isRecurring,
            linkedAccountId: c.linkedAccountId ?? null,
          })
          .where(eq(commitments.id, c.id))
          .run();
      } else {
        tx.insert(commitments)
          .values({
            cycleId: targetCycleId,
            title: c.title,
            type: c.type,
            amountPaise: Math.trunc(c.amountPaise),
            dueDate: c.dueDate,
            status: 'PENDING',
            isRecurring: c.isRecurring,
            linkedAccountId: c.linkedAccountId ?? null,
            settledTransactionId: null,
            createdAt: nowIso,
          })
          .run();
      }
    }

    return tx
      .select()
      .from(paycheckCycles)
      .where(eq(paycheckCycles.id, targetCycleId))
      .get()!;
  });
}

export function createIou(
  db: PayCycleDb,
  input: Omit<NewIouRecord, 'id' | 'paidAmountPaise' | 'status' | 'createdAt'>
): IouRecord {
  const res = db
    .insert(ious)
    .values({
      ...input,
      paidAmountPaise: 0,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    })
    .run();
  return db
    .select()
    .from(ious)
    .where(eq(ious.id, Number(res.lastInsertRowId)))
    .get()!;
}

export function toggleIouCycleInclusion(
  db: PayCycleDb,
  iouId: number,
  cycleId: number | null
): void {
  db.update(ious)
    .set({ includeInCycleId: cycleId })
    .where(eq(ious.id, iouId))
    .run();
}

export function recordIouRepaymentAtomic(
  db: PayCycleDb,
  params: {
    iouId: number;
    amountPaise: number;
    accountId: number;
    cycleId: number;
    paymentDate: string;
  }
): IouRecord {
  const repayAmount = Math.abs(Math.trunc(params.amountPaise));
  if (repayAmount <= 0) {
    throw new Error('Repayment amount must be positive');
  }

  return db.transaction((tx) => {
    const iou = tx.select().from(ious).where(eq(ious.id, params.iouId)).get();
    if (!iou) throw new Error(`IOU ${params.iouId} not found`);

    const remaining = Math.max(0, iou.totalAmountPaise - iou.paidAmountPaise);
    const applied = Math.min(repayAmount, remaining);
    const nextPaid = iou.paidAmountPaise + applied;
    const nextStatus: IouRecord['status'] =
      nextPaid >= iou.totalAmountPaise ? 'SETTLED' : nextPaid > 0 ? 'PARTIAL' : 'OPEN';

    tx.update(ious)
      .set({ paidAmountPaise: nextPaid, status: nextStatus })
      .where(eq(ious.id, iou.id))
      .run();

    const account = tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, params.accountId))
      .get();
    if (account && applied > 0) {
      if (account.type === 'CREDIT_CARD') {
        if (iou.direction === 'OWED_BY_ME') {
          tx.update(accounts)
            .set({ balancePaise: account.balancePaise + applied })
            .where(eq(accounts.id, account.id))
            .run();
        }
      } else {
        const delta = iou.direction === 'OWED_TO_ME' ? applied : -applied;
        tx.update(accounts)
          .set({ balancePaise: account.balancePaise + delta })
          .where(eq(accounts.id, account.id))
          .run();
      }

      // If OWED_BY_ME is already included in this cycle, it's already ring-fenced (isDiscretionary = 0)
      // If NOT included in cycle and OWED_BY_ME, paying from pocket reduces discretionary pool (isDiscretionary = 1)
      const isDiscretionary =
        iou.direction === 'OWED_BY_ME' && iou.includeInCycleId !== params.cycleId ? 1 : 0;

      tx.insert(transactions)
        .values({
          cycleId: params.cycleId,
          accountId: account.id,
          type: 'IOU_SETTLEMENT',
          amountPaise: applied,
          category: 'IOU',
          merchantName: iou.personName,
          note: `${iou.direction === 'OWED_BY_ME' ? 'Repaid' : 'Received from'} ${iou.personName}: ${iou.reason}`,
          transactionDate: params.paymentDate,
          source: 'MANUAL',
          dedupHash: null,
          isDiscretionary,
          createdAt: new Date().toISOString(),
        })
        .run();
    }

    return tx.select().from(ious).where(eq(ious.id, iou.id)).get()!;
  });
}

export function upsertInvestment(
  db: PayCycleDb,
  input: Omit<NewInvestment, 'id' | 'lastUpdated'> & { id?: number }
): Investment {
  const nowIso = new Date().toISOString();
  if (input.id) {
    db.update(investments)
      .set({
        name: input.name,
        assetClass: input.assetClass,
        schemeCode: input.schemeCode ?? null,
        units: input.units ?? 0,
        investedPaise: Math.trunc(input.investedPaise ?? 0),
        currentValuePaise: Math.trunc(input.currentValuePaise ?? 0),
        monthlySipPaise: Math.trunc(input.monthlySipPaise ?? 0),
        sipDay: input.sipDay ?? null,
        lastUpdated: nowIso,
      })
      .where(eq(investments.id, input.id))
      .run();
    return db
      .select()
      .from(investments)
      .where(eq(investments.id, input.id))
      .get()!;
  }

  const res = db
    .insert(investments)
    .values({
      name: input.name,
      assetClass: input.assetClass,
      schemeCode: input.schemeCode ?? null,
      units: input.units ?? 0,
      investedPaise: Math.trunc(input.investedPaise ?? 0),
      currentValuePaise: Math.trunc(input.currentValuePaise ?? 0),
      monthlySipPaise: Math.trunc(input.monthlySipPaise ?? 0),
      sipDay: input.sipDay ?? null,
      lastUpdated: nowIso,
    })
    .run();
  return db
    .select()
    .from(investments)
    .where(eq(investments.id, Number(res.lastInsertRowId)))
    .get()!;
}

export function deleteInvestment(db: PayCycleDb, id: number): void {
  db.delete(investments).where(eq(investments.id, id)).run();
}

export function applyAmfiNavUpdatesAtomic(
  db: PayCycleDb,
  updates: { id: number; currentValuePaise: number; lastUpdated: string }[]
): number {
  if (updates.length === 0) return 0;
  return db.transaction((tx) => {
    let count = 0;
    for (const u of updates) {
      tx.update(investments)
        .set({
          currentValuePaise: Math.trunc(u.currentValuePaise),
          lastUpdated: u.lastUpdated,
        })
        .where(eq(investments.id, u.id))
        .run();
      count++;
    }
    return count;
  });
}

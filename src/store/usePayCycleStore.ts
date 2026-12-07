import { create } from 'zustand';
import { getDb } from '../db/client';
import { runMigrations } from '../db/migrations';
import { seedBenchmarkData } from '../db/seed';
import {
  Account,
  Commitment,
  Investment,
  IouRecord,
  PaycheckCycle,
  Transaction,
} from '../db/schema';
import {
  LogTransactionInput,
  UpsertCycleInput,
  addCommitment,
  applyAmfiNavUpdatesAtomic,
  createIou,
  deleteCommitment,
  deleteInvestment,
  deleteTransactionAtomic,
  loadAppSnapshot,
  logTransactionAtomic,
  markCommitmentPaidAtomic,
  recordIouRepaymentAtomic,
  saveCycleAndCommitmentsAtomic,
  toggleIouCycleInclusion,
  updateTransactionAtomic,
  upsertInvestment,
} from '../db/repositories/payCycleRepo';
import {
  computeNavValuePaise,
  fetchAmfiNavMap,
} from '../domain/amfiSync';

interface PayCycleState {
  isInitialized: boolean;
  cycles: PaycheckCycle[];
  activeCycle: PaycheckCycle | null;
  accounts: Account[];
  commitments: Commitment[];
  ious: IouRecord[];
  transactions: Transaction[];
  investments: Investment[];
  referenceDate: string;
  lastAmfiSyncAt: string | null;

  initialize: () => void;
  refresh: () => void;
  resetToBenchmark: () => void;
  setReferenceDate: (isoDate: string) => void;
  setLastAmfiSyncAt: (isoTs: string) => void;

  logTransaction: (
    input: LogTransactionInput
  ) => { inserted: boolean; transaction: Transaction };
  updateTransaction: (
    id: number,
    updates: {
      merchantName?: string;
      category?: string;
      note?: string | null;
      source?: Transaction['source'];
    }
  ) => void;
  deleteTransaction: (id: number) => void;

  saveCycleAndCommitments: (input: UpsertCycleInput) => PaycheckCycle;
  addCycleCommitment: (
    input: Omit<
      Commitment,
      'id' | 'createdAt' | 'status' | 'settledTransactionId'
    >
  ) => Commitment;
  removeCommitment: (id: number) => void;
  markCommitmentPaid: (commitmentId: number, payingAccountId: number) => void;

  addIou: (
    input: Omit<IouRecord, 'id' | 'paidAmountPaise' | 'status' | 'createdAt'>
  ) => IouRecord;
  setIouIncludedInCycle: (iouId: number, include: boolean) => void;
  recordIouRepayment: (
    iouId: number,
    amountPaise: number,
    accountId: number
  ) => void;

  saveInvestment: (
    input: Omit<Investment, 'id' | 'lastUpdated'> & { id?: number }
  ) => Investment;
  removeInvestment: (id: number) => void;
  syncAmfiNavs: (fetcher?: typeof fetch) => Promise<number>;
  logSipContribution: (investmentId: number, accountId: number) => void;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const usePayCycleStore = create<PayCycleState>((set, get) => ({
  isInitialized: false,
  cycles: [],
  activeCycle: null,
  accounts: [],
  commitments: [],
  ious: [],
  transactions: [],
  investments: [],
  referenceDate: getTodayIso(),
  lastAmfiSyncAt: null,

  initialize: () => {
    const db = getDb();
    runMigrations(db);
    seedBenchmarkData(db, { startDate: getTodayIso() });
    const snapshot = loadAppSnapshot(db);
    set({ ...snapshot, isInitialized: true });
  },

  refresh: () => {
    const db = getDb();
    const snapshot = loadAppSnapshot(db);
    set({ ...snapshot });
  },

  resetToBenchmark: () => {
    const db = getDb();
    runMigrations(db);
    seedBenchmarkData(db, { startDate: getTodayIso(), forceReset: true });
    const snapshot = loadAppSnapshot(db);
    set({ ...snapshot, referenceDate: getTodayIso(), isInitialized: true });
  },

  setReferenceDate: (isoDate: string) => set({ referenceDate: isoDate }),
  setLastAmfiSyncAt: (isoTs: string) => set({ lastAmfiSyncAt: isoTs }),

  logTransaction: (input) => {
    const db = getDb();
    const result = logTransactionAtomic(db, input);
    get().refresh();
    return result;
  },

  updateTransaction: (id, updates) => {
    const db = getDb();
    updateTransactionAtomic(db, id, updates);
    get().refresh();
  },

  deleteTransaction: (id) => {
    const db = getDb();
    deleteTransactionAtomic(db, id);
    get().refresh();
  },

  saveCycleAndCommitments: (input) => {
    const db = getDb();
    const cycle = saveCycleAndCommitmentsAtomic(db, input);
    get().refresh();
    return cycle;
  },

  addCycleCommitment: (input) => {
    const db = getDb();
    const created = addCommitment(db, input);
    get().refresh();
    return created;
  },

  removeCommitment: (id) => {
    const db = getDb();
    deleteCommitment(db, id);
    get().refresh();
  },

  markCommitmentPaid: (commitmentId, payingAccountId) => {
    const db = getDb();
    markCommitmentPaidAtomic(db, commitmentId, payingAccountId, get().referenceDate);
    get().refresh();
  },

  addIou: (input) => {
    const db = getDb();
    const created = createIou(db, input);
    get().refresh();
    return created;
  },

  setIouIncludedInCycle: (iouId, include) => {
    const db = getDb();
    const activeId = get().activeCycle?.id ?? null;
    toggleIouCycleInclusion(db, iouId, include ? activeId : null);
    get().refresh();
  },

  recordIouRepayment: (iouId, amountPaise, accountId) => {
    const db = getDb();
    const activeId = get().activeCycle?.id;
    if (!activeId) return;
    recordIouRepaymentAtomic(db, {
      iouId,
      amountPaise,
      accountId,
      cycleId: activeId,
      paymentDate: get().referenceDate,
    });
    get().refresh();
  },

  saveInvestment: (input) => {
    const db = getDb();
    const saved = upsertInvestment(db, input);
    get().refresh();
    return saved;
  },

  removeInvestment: (id) => {
    const db = getDb();
    deleteInvestment(db, id);
    get().refresh();
  },

  syncAmfiNavs: async (fetcher = fetch) => {
    const navMap = await fetchAmfiNavMap(fetcher);
    const nowIso = new Date().toISOString();
    const holdings = get().investments;
    const updates: { id: number; currentValuePaise: number; lastUpdated: string }[] = [];

    for (const h of holdings) {
      if (!h.schemeCode) continue;
      const quote = navMap.get(h.schemeCode.trim());
      if (!quote || h.units <= 0) continue;
      const nextValue = computeNavValuePaise(h.units, quote.navTenThousandths);
      if (nextValue > 0) {
        updates.push({ id: h.id, currentValuePaise: nextValue, lastUpdated: nowIso });
      }
    }

    const db = getDb();
    const updatedCount = applyAmfiNavUpdatesAtomic(db, updates);
    set({ lastAmfiSyncAt: nowIso });
    get().refresh();
    return updatedCount;
  },

  logSipContribution: (investmentId, accountId) => {
    const state = get();
    const inv = state.investments.find((i) => i.id === investmentId);
    if (!inv || !state.activeCycle || inv.monthlySipPaise <= 0) return;

    const db = getDb();
    logTransactionAtomic(db, {
      cycleId: state.activeCycle.id,
      accountId,
      type: 'INVESTMENT_SIP',
      amountPaise: inv.monthlySipPaise,
      category: 'Investment',
      merchantName: inv.name,
      note: 'Monthly SIP Contribution',
      transactionDate: state.referenceDate,
      source: 'MANUAL',
      isDiscretionary: 0,
    });
    upsertInvestment(db, {
      ...inv,
      investedPaise: inv.investedPaise + inv.monthlySipPaise,
      currentValuePaise: inv.currentValuePaise + inv.monthlySipPaise,
    });
    get().refresh();
  },
}));

import { PayCycleDb } from '../db/client';
import {
  Account,
  Commitment,
  Investment,
  IouRecord,
  PaycheckCycle,
  Transaction,
  accounts,
  commitments,
  investments,
  ious,
  paycheckCycles,
  transactions,
} from '../db/schema';

export interface PayCycleBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  data: {
    paycheckCycles: PaycheckCycle[];
    accounts: Account[];
    commitments: Commitment[];
    ious: IouRecord[];
    transactions: Transaction[];
    investments: Investment[];
  };
}

export function exportDatabaseToJson(db: PayCycleDb): string {
  const payload: PayCycleBackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: {
      paycheckCycles: db.select().from(paycheckCycles).all(),
      accounts: db.select().from(accounts).all(),
      commitments: db.select().from(commitments).all(),
      ious: db.select().from(ious).all(),
      transactions: db.select().from(transactions).all(),
      investments: db.select().from(investments).all(),
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function validateBackupPayload(rawJson: string): PayCycleBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON syntax in backup file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup payload must be a JSON object.');
  }

  const obj = parsed as Partial<PayCycleBackupPayload>;
  if (obj.schemaVersion !== 1 || !obj.data || typeof obj.data !== 'object') {
    throw new Error('Unsupported or missing PayCycle backup schemaVersion.');
  }

  const requiredArrays: (keyof PayCycleBackupPayload['data'])[] = [
    'paycheckCycles',
    'accounts',
    'commitments',
    'ious',
    'transactions',
    'investments',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(obj.data[key])) {
      throw new Error(`Backup missing required table array: ${key}`);
    }
  }

  return obj as PayCycleBackupPayload;
}

export function restoreDatabaseFromJson(
  db: PayCycleDb,
  rawJson: string
): { restoredCounts: Record<string, number> } {
  const payload = validateBackupPayload(rawJson);
  const { data } = payload;

  return db.transaction((tx) => {
    tx.delete(transactions).run();
    tx.delete(commitments).run();
    tx.delete(ious).run();
    tx.delete(investments).run();
    tx.delete(paycheckCycles).run();
    tx.delete(accounts).run();

    if (data.paycheckCycles.length > 0) {
      tx.insert(paycheckCycles).values(data.paycheckCycles).run();
    }
    if (data.accounts.length > 0) {
      tx.insert(accounts).values(data.accounts).run();
    }
    if (data.commitments.length > 0) {
      tx.insert(commitments).values(data.commitments).run();
    }
    if (data.ious.length > 0) {
      tx.insert(ious).values(data.ious).run();
    }
    if (data.transactions.length > 0) {
      tx.insert(transactions).values(data.transactions).run();
    }
    if (data.investments.length > 0) {
      tx.insert(investments).values(data.investments).run();
    }

    return {
      restoredCounts: {
        paycheckCycles: data.paycheckCycles.length,
        accounts: data.accounts.length,
        commitments: data.commitments.length,
        ious: data.ious.length,
        transactions: data.transactions.length,
        investments: data.investments.length,
      },
    };
  });
}

function escapeCsvCell(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function exportTransactionsToCsv(
  txs: Transaction[],
  accountList: Account[]
): string {
  const accMap = new Map<number, string>();
  for (const a of accountList) accMap.set(a.id, a.name);

  const header = [
    'Date',
    'Type',
    'Merchant',
    'Category',
    'Account',
    'Amount (INR)',
    'Discretionary',
    'Source',
    'Note',
  ].join(',');

  const rows = txs.map((t) => {
    const rupees = (t.amountPaise / 100).toFixed(2);
    return [
      escapeCsvCell(t.transactionDate),
      escapeCsvCell(t.type),
      escapeCsvCell(t.merchantName),
      escapeCsvCell(t.category),
      escapeCsvCell(accMap.get(t.accountId) ?? 'Account'),
      rupees,
      t.isDiscretionary === 1 ? 'Yes' : 'No',
      escapeCsvCell(t.source),
      escapeCsvCell(t.note ?? ''),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}

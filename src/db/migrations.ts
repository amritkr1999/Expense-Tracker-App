import { PayCycleDb } from './client';

const MIGRATION_STATEMENTS: string[] = [
  `PRAGMA journal_mode = WAL;`,
  `PRAGMA foreign_keys = ON;`,
  `CREATE TABLE IF NOT EXISTS paycheck_cycles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    base_salary_paise INTEGER NOT NULL DEFAULT 0,
    extra_income_paise INTEGER NOT NULL DEFAULT 0,
    rollover_paise INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    created_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    balance_paise INTEGER NOT NULL DEFAULT 0,
    credit_limit_paise INTEGER NOT NULL DEFAULT 0,
    billing_day INTEGER,
    due_day INTEGER,
    last_four TEXT,
    is_archived INTEGER NOT NULL DEFAULT 0
  );`,
  `CREATE TABLE IF NOT EXISTS commitments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cycle_id INTEGER NOT NULL REFERENCES paycheck_cycles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    type TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    is_recurring INTEGER NOT NULL DEFAULT 0,
    linked_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
    settled_transaction_id INTEGER,
    created_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS ious (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person_name TEXT NOT NULL,
    direction TEXT NOT NULL,
    reason TEXT NOT NULL,
    total_amount_paise INTEGER NOT NULL,
    paid_amount_paise INTEGER NOT NULL DEFAULT 0,
    due_date TEXT,
    include_in_cycle_id INTEGER REFERENCES paycheck_cycles(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'OPEN',
    created_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cycle_id INTEGER NOT NULL REFERENCES paycheck_cycles(id) ON DELETE CASCADE,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    type TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    category TEXT NOT NULL,
    merchant_name TEXT NOT NULL,
    note TEXT,
    transaction_date TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'MANUAL',
    dedup_hash TEXT,
    is_discretionary INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_dedup_hash ON transactions(dedup_hash) WHERE dedup_hash IS NOT NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_cycle_date ON transactions(cycle_id, transaction_date);`,
  `CREATE TABLE IF NOT EXISTS investments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    asset_class TEXT NOT NULL,
    scheme_code TEXT,
    units REAL NOT NULL DEFAULT 0,
    invested_paise INTEGER NOT NULL DEFAULT 0,
    current_value_paise INTEGER NOT NULL DEFAULT 0,
    monthly_sip_paise INTEGER NOT NULL DEFAULT 0,
    sip_day INTEGER,
    last_updated TEXT NOT NULL
  );`,
];

export function runMigrations(db: PayCycleDb): void {
  for (const statement of MIGRATION_STATEMENTS) {
    db.$client.execSync(statement);
  }
}

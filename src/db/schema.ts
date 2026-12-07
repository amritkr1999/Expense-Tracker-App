import { integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const paycheckCycles = sqliteTable('paycheck_cycles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  baseSalaryPaise: integer('base_salary_paise').notNull().default(0),
  extraIncomePaise: integer('extra_income_paise').notNull().default(0),
  rolloverPaise: integer('rollover_paise').notNull().default(0),
  status: text('status', { enum: ['ACTIVE', 'CLOSED'] }).notNull().default('ACTIVE'),
  createdAt: text('created_at').notNull(),
});

export const accounts = sqliteTable('accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  type: text('type', { enum: ['BANK', 'CREDIT_CARD', 'WALLET', 'CASH'] }).notNull(),
  balancePaise: integer('balance_paise').notNull().default(0),
  creditLimitPaise: integer('credit_limit_paise').notNull().default(0),
  billingDay: integer('billing_day'),
  dueDay: integer('due_day'),
  lastFour: text('last_four'),
  isArchived: integer('is_archived').notNull().default(0),
});

export const commitments = sqliteTable('commitments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  cycleId: integer('cycle_id')
    .notNull()
    .references(() => paycheckCycles.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  type: text('type', {
    enum: ['CC_BILL', 'UTILITY', 'SIP', 'IOU_OWED', 'RENT_EMI', 'OTHER'],
  }).notNull(),
  amountPaise: integer('amount_paise').notNull(),
  dueDate: text('due_date').notNull(),
  status: text('status', { enum: ['PENDING', 'PAID', 'SKIPPED'] })
    .notNull()
    .default('PENDING'),
  isRecurring: integer('is_recurring').notNull().default(0),
  linkedAccountId: integer('linked_account_id').references(() => accounts.id, {
    onDelete: 'set null',
  }),
  settledTransactionId: integer('settled_transaction_id'),
  createdAt: text('created_at').notNull(),
});

export const ious = sqliteTable('ious', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  personName: text('person_name').notNull(),
  direction: text('direction', { enum: ['OWED_BY_ME', 'OWED_TO_ME'] }).notNull(),
  reason: text('reason').notNull(),
  totalAmountPaise: integer('total_amount_paise').notNull(),
  paidAmountPaise: integer('paid_amount_paise').notNull().default(0),
  dueDate: text('due_date'),
  includeInCycleId: integer('include_in_cycle_id').references(() => paycheckCycles.id, {
    onDelete: 'set null',
  }),
  status: text('status', { enum: ['OPEN', 'PARTIAL', 'SETTLED'] })
    .notNull()
    .default('OPEN'),
  createdAt: text('created_at').notNull(),
});

export const transactions = sqliteTable(
  'transactions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    cycleId: integer('cycle_id')
      .notNull()
      .references(() => paycheckCycles.id, { onDelete: 'cascade' }),
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    type: text('type', {
      enum: [
        'EXPENSE',
        'INCOME',
        'COMMITMENT_PAYMENT',
        'IOU_SETTLEMENT',
        'INVESTMENT_SIP',
        'TRANSFER',
      ],
    }).notNull(),
    amountPaise: integer('amount_paise').notNull(),
    category: text('category').notNull(),
    merchantName: text('merchant_name').notNull(),
    note: text('note'),
    transactionDate: text('transaction_date').notNull(),
    source: text('source', {
      enum: [
        'MANUAL',
        'AUTO_SMS',
        'AUTO_NOTIFICATION',
        'IOS_SHORTCUT',
        'CSV_IMPORT',
      ],
    })
      .notNull()
      .default('MANUAL'),
    dedupHash: text('dedup_hash'),
    isDiscretionary: integer('is_discretionary').notNull().default(1),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    dedupIdx: uniqueIndex('idx_transactions_dedup_hash').on(table.dedupHash),
  })
);

export const investments = sqliteTable('investments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  assetClass: text('asset_class', {
    enum: ['MUTUAL_FUND', 'STOCK', 'EPF_PPF', 'NPS', 'FD', 'GOLD', 'CASH'],
  }).notNull(),
  schemeCode: text('scheme_code'),
  units: real('units').notNull().default(0),
  investedPaise: integer('invested_paise').notNull().default(0),
  currentValuePaise: integer('current_value_paise').notNull().default(0),
  monthlySipPaise: integer('monthly_sip_paise').notNull().default(0),
  sipDay: integer('sip_day'),
  lastUpdated: text('last_updated').notNull(),
});

export type PaycheckCycle = typeof paycheckCycles.$inferSelect;
export type NewPaycheckCycle = typeof paycheckCycles.$inferInsert;

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;

export type Commitment = typeof commitments.$inferSelect;
export type NewCommitment = typeof commitments.$inferInsert;

export type IouRecord = typeof ious.$inferSelect;
export type NewIouRecord = typeof ious.$inferInsert;

export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;

export type Investment = typeof investments.$inferSelect;
export type NewInvestment = typeof investments.$inferInsert;

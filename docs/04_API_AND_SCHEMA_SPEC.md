# PayCycle — SQLite Schema & Domain Service Contracts

## 1. SQLite Configuration
- Engine: `expo-sqlite` (`paycycle.db`)
- Pragmas executed on startup:
  - `PRAGMA journal_mode = WAL;`
  - `PRAGMA foreign_keys = ON;`
- All monetary columns use SQLite `INTEGER` storing **paise** (`1 INR = 100 paise`).
- All dates use ISO-8601 strings (`YYYY-MM-DD` for calendar dates, `YYYY-MM-DDTHH:mm:ss.sssZ` for timestamps).

## 2. Relational Schema (`src/db/schema.ts`)

### 2.1 `paycheck_cycles`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | |
| `title` | `TEXT` | `NOT NULL` | e.g. `"December 2026 Cycle"` |
| `start_date` | `TEXT` | `NOT NULL` | `YYYY-MM-DD` |
| `end_date` | `TEXT` | `NOT NULL` | `YYYY-MM-DD` |
| `base_salary_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | e.g. `10000000` (`₹1,00,000`) |
| `extra_income_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | Bonus, freelance, refunds |
| `rollover_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | Carried forward from prior cycle |
| `status` | `TEXT` | `NOT NULL DEFAULT 'ACTIVE'` | `'ACTIVE' \| 'CLOSED'` |
| `created_at` | `TEXT` | `NOT NULL` | ISO timestamp |

### 2.2 `accounts`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | |
| `name` | `TEXT` | `NOT NULL` | e.g. `"HDFC Savings"`, `"HDFC Millennia CC"` |
| `type` | `TEXT` | `NOT NULL` | `'BANK' \| 'CREDIT_CARD' \| 'WALLET' \| 'CASH'` |
| `balance_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | For CC: negative or positive outstanding tracked cleanly; see rules |
| `credit_limit_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | Used for `CREDIT_CARD` utilization |
| `billing_day` | `INTEGER` | `NULLABLE` | `1..31` |
| `due_day` | `INTEGER` | `NULLABLE` | `1..31` |
| `last_four` | `TEXT` | `NULLABLE` | Last 4 digits for SMS/notification matching |
| `is_archived` | `INTEGER` | `NOT NULL DEFAULT 0` | `0 \| 1` |

> **Account Balance Convention:**
> - `BANK` / `WALLET` / `CASH`: `balance_paise` represents available cash balance (`+`). Spending decreases it; income increases it.
> - `CREDIT_CARD`: `balance_paise` represents **current owed balance** (`>= 0`, or tracked as negative liability in net worth). For clarity and consistency in `accounts`: for `CREDIT_CARD`, `balance_paise` stores the **outstanding debt in paise** (e.g., `2200000` for `₹22,000` bill owed); swiping the card increases `balance_paise`, and paying the CC bill decreases `balance_paise`. Net worth subtracts `CREDIT_CARD.balance_paise` as a liability.

### 2.3 `commitments`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | |
| `cycle_id` | `INTEGER` | `NOT NULL REFERENCES paycheck_cycles(id) ON DELETE CASCADE` | |
| `title` | `TEXT` | `NOT NULL` | e.g. `"HDFC CC Bill"` |
| `type` | `TEXT` | `NOT NULL` | `'CC_BILL' \| 'UTILITY' \| 'SIP' \| 'IOU_OWED' \| 'RENT_EMI' \| 'OTHER'` |
| `amount_paise` | `INTEGER` | `NOT NULL` | Integer paise |
| `due_date` | `TEXT` | `NOT NULL` | `YYYY-MM-DD` |
| `status` | `TEXT` | `NOT NULL DEFAULT 'PENDING'` | `'PENDING' \| 'PAID' \| 'SKIPPED'` |
| `is_recurring` | `INTEGER` | `NOT NULL DEFAULT 0` | `0 \| 1` |
| `linked_account_id` | `INTEGER` | `NULLABLE REFERENCES accounts(id)` | Target CC or bank account |
| `settled_transaction_id` | `INTEGER` | `NULLABLE` | Linked `transactions.id` when paid |
| `created_at` | `TEXT` | `NOT NULL` | ISO timestamp |

### 2.4 `ious`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | |
| `person_name` | `TEXT` | `NOT NULL` | e.g. `"Rohan"` |
| `direction` | `TEXT` | `NOT NULL` | `'OWED_BY_ME' \| 'OWED_TO_ME'` |
| `reason` | `TEXT` | `NOT NULL` | e.g. `"Goa trip split"` |
| `total_amount_paise` | `INTEGER` | `NOT NULL` | Original debt |
| `paid_amount_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | Cumulative settled amount |
| `due_date` | `TEXT` | `NULLABLE` | `YYYY-MM-DD` |
| `include_in_cycle_id` | `INTEGER` | `NULLABLE REFERENCES paycheck_cycles(id)` | If set & `OWED_BY_ME`, remaining unpaid deducts from cycle pool |
| `status` | `TEXT` | `NOT NULL DEFAULT 'OPEN'` | `'OPEN' \| 'PARTIAL' \| 'SETTLED'` |
| `created_at` | `TEXT` | `NOT NULL` | ISO timestamp |

### 2.5 `transactions`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | |
| `cycle_id` | `INTEGER` | `NOT NULL REFERENCES paycheck_cycles(id) ON DELETE CASCADE` | |
| `account_id` | `INTEGER` | `NOT NULL REFERENCES accounts(id)` | |
| `type` | `TEXT` | `NOT NULL` | `'EXPENSE' \| 'INCOME' \| 'COMMITMENT_PAYMENT' \| 'IOU_SETTLEMENT' \| 'INVESTMENT_SIP' \| 'TRANSFER'` |
| `amount_paise` | `INTEGER` | `NOT NULL` | Always positive integer paise |
| `category` | `TEXT` | `NOT NULL` | `'Groceries' \| 'Food & Dining' \| 'Shopping' \| 'Transport' \| 'Utilities' \| 'Credit Card Bill' \| 'Investment' \| 'IOU' \| 'Salary' \| 'Other'` |
| `merchant_name` | `TEXT` | `NOT NULL` | e.g. `"Blinkit"`, `"Amazon"`, `"Swiggy"` |
| `note` | `TEXT` | `NULLABLE` | Optional memo |
| `transaction_date` | `TEXT` | `NOT NULL` | ISO date/datetime string |
| `source` | `TEXT` | `NOT NULL DEFAULT 'MANUAL'` | `'MANUAL' \| 'AUTO_SMS' \| 'AUTO_NOTIFICATION' \| 'IOS_SHORTCUT' \| 'CSV_IMPORT'` |
| `dedup_hash` | `TEXT` | `NULLABLE` | Unique index where not null for 5-min deduplication |
| `is_discretionary` | `INTEGER` | `NOT NULL DEFAULT 1` | `1` deducts from daily pool; `0` does NOT double-count |
| `created_at` | `TEXT` | `NOT NULL` | ISO timestamp |

### 2.6 `investments`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | |
| `name` | `TEXT` | `NOT NULL` | e.g. `"Parag Parikh Flexi Cap Direct Growth"` |
| `asset_class` | `TEXT` | `NOT NULL` | `'MUTUAL_FUND' \| 'STOCK' \| 'EPF_PPF' \| 'NPS' \| 'FD' \| 'GOLD' \| 'CASH'` |
| `scheme_code` | `TEXT` | `NULLABLE` | AMFI scheme code (e.g. `"122639"`) |
| `units` | `REAL` | `NOT NULL DEFAULT 0` | Units held (float ok for unit count; NAV * units rounded to integer paise) |
| `invested_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | Cost basis in paise |
| `current_value_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | Market value in paise |
| `monthly_sip_paise` | `INTEGER` | `NOT NULL DEFAULT 0` | Planned monthly SIP |
| `sip_day` | `INTEGER` | `NULLABLE` | `1..31` |
| `last_updated` | `TEXT` | `NOT NULL` | ISO timestamp |

## 3. Domain Service Contracts

### 3.1 `budgetEngine.ts`
```ts
export interface CycleMetricsInput {
  cycle: PaycheckCycle;
  commitments: Commitment[];
  ious: IouRecord[];
  transactions: Transaction[];
  referenceDate: string; // YYYY-MM-DD
}

export interface CycleMetrics {
  totalIncomePaise: number;
  totalCommitmentsPaise: number;      // commitments + included OWED_BY_ME unpaid IOUs
  trueSpendablePoolPaise: number;     // totalIncome - totalCommitments
  discretionarySpentTotalPaise: number;
  discretionarySpentBeforeTodayPaise: number;
  discretionarySpentTodayPaise: number;
  remainingSpendablePoolPaise: number;
  totalCycleDays: number;
  elapsedDaysInclusive: number;       // 1..totalCycleDays
  remainingDaysInclusive: number;     // >= 1
  initialDailyLimitPaise: number;     // floor(trueSpendablePool / totalCycleDays)
  todayBudgetLimitPaise: number;      // floor((trueSpendablePool - spentBeforeToday) / remainingDaysInclusive)
  todayRemainingPaise: number;        // todayBudgetLimitPaise - spentToday
  projectedTomorrowLimitPaise: number;
  isOverCommitted: boolean;
  isTodayOverspent: boolean;
  unbilledCreditCardSpendPaise: number;
}
```

### 3.2 `indianParsers.ts`
```ts
export interface ParsedTransactionSignal {
  amountPaise: number;
  merchantName: string;
  paymentMode: 'UPI' | 'CREDIT_CARD' | 'BANK' | 'UNKNOWN';
  lastFour: string | null;
  category: string;
  direction: 'EXPENSE' | 'INCOME';
  dedupHash: string;
  rawText: string;
}
```
- `parseIndianFinancialText(text: string, timestampMs: number): ParsedTransactionSignal | null`
- `computeDedupHash(amountPaise: number, merchantName: string, timestampMs: number): string` (5-minute bucket: `Math.floor(timestampMs / 300_000)`).

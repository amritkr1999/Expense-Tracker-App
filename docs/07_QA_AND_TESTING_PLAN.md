# PayCycle — QA & Testing Plan

## 1. Testing Strategy
- **Unit Tests (Jest / ts-jest / jest-expo):** Pure TypeScript coverage of `budgetEngine.ts`, `currency.ts`, `indianParsers.ts`, `csvImporter.ts`, `deepLinkParser.ts`, `amfiSync.ts`, `backupService.ts`, and `pdfReport.ts`.
- **Integration Tests:** Repository + Zustand store integration using an in-memory/mocked `expo-sqlite` adapter verifying atomic operations, foreign-key integrity, and state synchronization.
- **Component Tests (`@testing-library/react-native`):** Verification of `CurrencyText`, `SafeSpendGauge`, Quick-Add interactions, and key tab screen renders.
- **Static Analysis:** `npx tsc --noEmit` in strict mode must pass with zero warnings/errors after every ticket.

## 2. Financial Edge-Case Test Matrix
| ID | Scenario | Expected Mathematical & State Behavior |
|---|---|---|
| `EC-01` | Benchmark Payday (`₹1,00,000`, 30 days, `₹56,500` commitments) | `True Spendable Pool = ₹43,500` (`4350000` paise); `Initial Daily Limit = ₹1,450/day` (`145000` paise) |
| `EC-02` | Overspending on Day 2 (`₹2,200` Blinkit spend, `₹0` Day 1) | Day 2 allowance `₹1,500`; `todayRemaining = -₹700`; `remainingPool = ₹41,300`; Day 3..30 limit `= ₹1,475/day` |
| `EC-03` | Settling Pre-Committed CC Bill (`₹22,000`, `COMMITMENT_PAYMENT`) | `is_discretionary = 0`; Bank balance `-₹22,000`; CC owed `-₹22,000`; `True Spendable Pool` & `Daily Limit` **unchanged** (no double-counting) |
| `EC-04` | Active-Cycle Credit Card Swipe (`₹3,000` Amazon on CC) | `is_discretionary = 1`; immediately deducts `₹3,000` from `True Spendable Pool`; increments CC outstanding & unbilled spend by `₹3,000` |
| `EC-05` | Final Day of Cycle (`remainingDays = 1`) | Daily Safe-to-Spend equals 100% of remaining pool; no divide-by-zero (`NaN` / `Infinity` forbidden) |
| `EC-06` | Over-Committed Paycheck (`commitments > salary`) | `True Spendable Pool < 0`, `isOverCommitted = true`, `todayBudgetLimitPaise = 0` (clamped safe display) |
| `EC-07` | Duplicate SMS + GPay Alert within 5 minutes | Same `amountPaise + normalizedMerchant + 5minBucket` produces identical `dedup_hash`; second insert skipped |
| `EC-08` | Partial IOU Repayment (`₹2,000` paid on `₹5,000` `OWED_BY_ME` included in cycle) | IOU status becomes `PARTIAL`, `paid_amount_paise = 200000`, remaining paycheck commitment drops from `₹5,000` to `₹3,000` without double-counting |
| `EC-09` | Zero-Paise & Large Crore Formatting | `formatInrPaise(0) === "₹0"`; `formatInrPaise(123456789) === "₹12,34,567.89"` (when `showPaise: true`) |
| `EC-10` | AMFI NAV Parsing & Floating-Point Immunity | `units: 123.456`, `NAV: "84.1234"` -> `navPaise = 8412` (or exact milli-paise scaled math `Math.round(123.456 * 84.1234 * 100)`) stored cleanly as integer paise |
| `EC-11` | JSON Backup & Corrupt Payload Guard | Malformed JSON or missing tables aborts restore before touching SQLite; valid backup restores exact row counts |

## 3. Quality Gates per Ticket
1. `npx tsc --noEmit` exits `0`.
2. `npm test` executes all suites with `0` failures and `0` skipped financial assertions.
3. No `TODO`, `FIXME`, or placeholder dummy handlers left in production code.

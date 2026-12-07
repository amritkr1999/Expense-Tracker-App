# PayCycle — Feature Tickets (`T-001` to `T-014`)

Each ticket follows the 5-role execution protocol (`HEAD ARCHITECT` -> `UI/UX DESIGNER` -> `BACKEND/DATA ENGINEER` -> `FRONTEND ENGINEER` -> `QA TESTER`) and requires passing `npm test` and `npx tsc --noEmit`.

---

### `T-001`: Project Scaffolding & `CurrencyText` (`en-IN` Paise Formatter)
- **Scope:** Initialize Expo SDK 52+ (Expo Router v4, TypeScript strict mode), NativeWind v4, Drizzle ORM, `expo-sqlite`, Zustand, `lucide-react-native`, Reanimated, Jest + `@testing-library/react-native`. Implement theme tokens (`src/theme/tokens.ts`), `src/utils/currency.ts`, and `src/components/CurrencyText.tsx`.
- **Acceptance Criteria:**
  - `npx tsc --noEmit` passes with zero errors.
  - `formatInrPaise(10000000)` returns `"₹1,00,000"` (and `showPaise` returns `"₹1,00,000.00"`).
  - Negative amounts render cleanly (e.g. `"-₹700"`).
  - Base 5-tab Expo Router skeleton mounts cleanly with Dark Mode default.
  - Jest unit tests pass for `currency.ts` and `CurrencyText`.

### `T-002`: SQLite Schema, Migrations & Benchmark Seed Data
- **Scope:** Create Drizzle schema (`src/db/schema.ts`), SQLite client with WAL mode (`src/db/client.ts`), idempotent migrations (`src/db/migrations.ts`), repositories (`src/db/repositories/*`), and seed helper (`src/db/seed.ts`) loaded with the `₹1,00,000` benchmark scenario (`₹22,000` CC bill, `₹4,500` utilities, `₹5,000` IOU, `₹25,000` SIP, `₹43,500` True Spendable Pool).
- **Acceptance Criteria:**
  - All 6 tables (`paycheck_cycles`, `accounts`, `commitments`, `ious`, `transactions`, `investments`) created with foreign keys and `dedup_hash` unique index.
  - Repository CRUD & atomic transaction helpers tested against an in-memory/mocked SQLite runner in Jest.

### `T-003`: Paycheck & Dynamic Daily Safe-to-Spend Math Engine
- **Scope:** Implement `src/domain/budgetEngine.ts` with pure integer-paise functions for True Spendable Pool, initial daily limit, dynamic recalculation on discretionary spend, no double-counting on `COMMITMENT_PAYMENT`, current-cycle Credit Card spend tracking, over-committed guard, final-day edge case (`remainingDays = 1`), IOU paycheck deduction inclusion, and daily ledger pass/fail summaries.
- **Acceptance Criteria:**
  - Benchmark `₹1,00,000` - `₹56,500` = `₹43,500` / 30 = `₹1,450/day`.
  - Day 2 `₹2,200` Blinkit spend recalculates remaining pool and tomorrow's limit accurately without floating-point drift.
  - Marking `₹22,000` CC bill paid (`is_discretionary = 0`) leaves spendable pool unchanged.
  - 100% branch coverage on edge cases in Jest.

### `T-004`: Paycheck & Pre-Commitment Setup Wizard (`/modals/cycle-setup.tsx`)
- **Scope:** Interactive wizard modal to create or edit an active paycheck cycle: dates, salary, extra income, rollover, and add/edit/remove pre-committed obligations (`CC_BILL`, `UTILITY`, `SIP`, `RENT_EMI`, `OTHER`) with live preview of `True Spendable Pool` and `Daily Safe-to-Spend`.
- **Acceptance Criteria:**
  - Saving writes cycle + commitments atomically to SQLite and refreshes Zustand store.
  - Over-commitment warning displays if commitments exceed income.

### `T-005`: Home Dashboard & Animated Safe-to-Spend Gauge (`/(tabs)/index.tsx`)
- **Scope:** Build `SafeSpendGauge` (Reanimated ring), Payday Countdown pill, Stacked Salary Allocation Bar, Urgent Bills/IOUs strip (with 1-tap Mark Paid), and Recent Orders feed.
- **Acceptance Criteria:**
  - Live data from Zustand + `budgetEngine.ts` renders `₹1,450 left today` on benchmark seed.
  - Tapping "Mark Paid" settles commitment with `is_discretionary = 0` and does not reduce Safe-to-Spend.

### `T-006`: 3-Tap Quick-Add Transaction Modal (`/modals/add-transaction.tsx`)
- **Scope:** Build custom numeric keypad, merchant quick-pills (`Blinkit`, `Amazon`, `Swiggy`, `Zomato`, `UPI`, `Fuel`), smart category auto-selection, account selector, Expense/Income toggle, and haptic feedback.
- **Acceptance Criteria:**
  - Logging `₹2,200` on `Blinkit` updates SQLite, adjusts account balance, and immediately recalculates dashboard Safe-to-Spend.
  - Zero float arithmetic on keypad input (`string` -> integer paise parser).

### `T-007`: Unified Transactions & Merchant Orders Screen (`/(tabs)/transactions.tsx`)
- **Scope:** Search bar, mode & category filter chips, Merchant Summary Chips (`Blinkit total`, `Amazon total`, etc.), daily grouped list with Daily Target pass/fail badges, delete/edit support, and auto-captured review queue banner.
- **Acceptance Criteria:**
  - Filtering by merchant, mode, or search query updates totals and list accurately.
  - Daily target badge reflects `budgetEngine` per-day status.

### `T-008`: Android Notification & SMS Auto-Parser Engine + Kotlin Bridge
- **Scope:** Build `src/domain/indianParsers.ts` (INR amounts, `Blinkit`, `Amazon`, `Swiggy`, `Zomato`, `Zepto`, UPI VPAs, last-4 digits, 5-min `dedup_hash`), `src/native/androidNotificationBridge.ts`, Kotlin `PayCycleNotificationListenerService.kt`, and Expo config plugin.
- **Acceptance Criteria:**
  - Regex parser accurately extracts amounts (`Rs. 1,249.50`, `INR 450`, `₹2,200`), merchants, and card last-4 across HDFC, ICICI, SBI, Axis, GPay, PhonePe, Blinkit, Swiggy, Amazon formats.
  - Duplicate SMS + GPay notifications within 5 minutes produce identical `dedup_hash` and are deduplicated.

### `T-009`: iOS Shortcuts Deep-Link (`paycycle://log`) & CSV Statement Importer
- **Scope:** Implement `src/domain/deepLinkParser.ts` + root deep-link listener for `paycycle://log?amount=...&merchant=...&mode=...`, and `src/domain/csvImporter.ts` + `/modals/import-statement.tsx` for Indian bank CSV imports with duplicate detection.
- **Acceptance Criteria:**
  - Parsing `paycycle://log?amount=450.50&merchant=Blinkit&mode=UPI` produces `45050` paise and logs once (deduplicated).
  - CSV importer parses multi-row bank statements, strips currency formatting, previews rows, and commits atomically.

### `T-010`: Commitments Hub — Pending Bills, Credit Card Tracker & Local Notifications
- **Scope:** Build `/(tabs)/commitments.tsx` (Pending Bills & Credit Cards tabs), 1-tap Mark Paid, add commitment modal/form, Credit Card unbilled vs. statement due tracker, and `src/domain/notificationScheduler.ts` using `expo-notifications`.
- **Acceptance Criteria:**
  - Swiping CC logs `is_discretionary = 1` and increments CC outstanding; paying CC bill (`COMMITMENT_PAYMENT`) decrements CC outstanding without double-counting spendable pool.
  - Local notification schedule builder generates valid triggers for due dates.

### `T-011`: Personal IOU & Friend Debt Ledger
- **Scope:** Add Friend IOUs segmented tab in `/(tabs)/commitments.tsx` supporting `OWED_BY_ME` and `OWED_TO_ME`, partial/full repayments, status transitions (`OPEN` -> `PARTIAL` -> `SETTLED`), and `"Deduct from current paycheck"` toggle.
- **Acceptance Criteria:**
  - Toggling `"Deduct from current paycheck"` ON for `₹5,000` `OWED_BY_ME` reduces active `True Spendable Pool` by `₹5,000`.
  - Recording a `₹2,000` partial repayment updates `paid_amount_paise = 200000`, status = `PARTIAL`, and adjusts remaining paycheck obligation to `₹3,000`.

### `T-012`: Investment Portfolio, Auto-SIPs & Free AMFI India NAV Sync
- **Scope:** Build `src/domain/amfiSync.ts` (`NAVAll.txt` parser & fetcher), `/(tabs)/investments.tsx` with Net Worth card, `react-native-gifted-charts` Asset Allocation donut, holding CRUD, and SIP logging.
- **Acceptance Criteria:**
  - AMFI parser extracts scheme codes & NAVs accurately from `NAVAll.txt` lines and computes `round(units * navPaise)` without float bugs.
  - Portfolio net worth = investments + liquid bank/wallet/cash - CC liabilities - unpaid IOUs owed.

### `T-013`: End-of-Cycle Summary Scorecard, PDF Export & Backup/Restore
- **Scope:** Build `src/domain/pdfReport.ts`, `src/domain/backupService.ts`, and `/(tabs)/summary.tsx` with Scorecard, Daily Pace vs. Limit bar chart, Category/Merchant breakdown, PDF export, CSV export, and JSON backup/restore.
- **Acceptance Criteria:**
  - Backup JSON contains schema version + all 6 tables; restore validates payload integrity and replaces/restores atomically.
  - PDF HTML generator renders `en-IN` tabular figures cleanly.

### `T-014`: Biometric App Lock, Settings Screen & Full Regression QA Sweep
- **Scope:** Build `/modals/settings.tsx` (Biometric lock toggle via `expo-local-authentication` + `expo-secure-store`, theme Dark/Light toggle, notification preferences, reset/re-seed benchmark data), wire App Lock overlay in `app/_layout.tsx`, and run full Jest + TypeScript regression sweep.
- **Acceptance Criteria:**
  - Enabling biometric lock gates app startup/foreground resume cleanly with fallback retry.
  - All unit, integration, and component tests pass (`npm test`) and `npx tsc --noEmit` exits 0.

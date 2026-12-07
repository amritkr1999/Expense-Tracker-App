# PayCycle — Knowledge Transfer, ADRs & Live Ticket Log

## 1. Architecture Decision Records (ADRs)

### ADR-001: Integer Paise Representation
- **Decision:** Store and compute all currency values exclusively in integer paise (`1 INR = 100 paise`).
- **Context:** JavaScript `Number` uses IEEE-754 double-precision floats where `0.1 + 0.2 !== 0.3`, causing subtle drift in daily allowances and multi-thousand-row reconciliations.
- **Consequence:** All DB columns, engine inputs/outputs, and parser results use integer paise; `Intl.NumberFormat('en-IN')` is invoked solely in UI formatters.

### ADR-002: Local-First `expo-sqlite` + WAL Mode + Drizzle ORM
- **Decision:** Use `expo-sqlite` with `WAL` mode enabled and Drizzle ORM schema definitions.
- **Context:** PayCycle promises zero cloud server costs and 100% offline privacy. WAL mode prevents write-lock contention when native notifications or AMFI sync write concurrently with UI reads.

### ADR-003: Non-Discretionary Commitment Settlement (`is_discretionary = 0`)
- **Decision:** Settling a pre-committed bill, SIP, or included IOU records a transaction with `is_discretionary = 0`.
- **Context:** Pre-commitments are already subtracted from total income on Day 1 to form the `True Spendable Pool`. Deducting them again on payment date would double-count them.

### ADR-004: 5-Minute Time-Bucket `dedup_hash`
- **Decision:** Deduplicate automated Android SMS/notification and iOS Shortcut signals using `amountPaise | normalizedMerchant | floor(timestampMs / 300000)`.
- **Context:** Indian users routinely receive both an SMS from their bank and a push notification from GPay/PhonePe/Blinkit within 10–90 seconds for a single purchase.

### ADR-005: Keyless AMFI India Public Feed for Mutual Funds
- **Decision:** Fetch `https://www.amfiindia.com/spages/NAVAll.txt` directly from client on user-triggered sync.
- **Context:** Provides official daily Indian mutual fund NAVs with zero API keys, rate-limit billing, or proxy servers.

## 2. Local Developer Runbook
```bash
# 1. Install dependencies
npm install

# 2. TypeScript strict check
npx tsc --noEmit

# 3. Run full Jest test suite
npm test

# 4. Start Metro / Expo dev server
npx expo start

# 5. Native Android build (includes Kotlin NotificationListenerService)
npx expo prebuild --platform android
npx expo run:android

# 6. Native iOS build (includes paycycle:// URL scheme)
npx expo prebuild --platform ios
npx expo run:ios
```

## 3. Live Ticket Implementation Log

| Ticket | Title | Status | Tests / Verification | Notes |
|---|---|---|---|---|
| `T-001` | Project Scaffolding & `CurrencyText` | `DONE` | `tsc --noEmit` (0), `currency.test.tsx` (7/7) | Expo 52, NativeWind v4, ThemeProvider, en-IN formatter |
| `T-002` | SQLite Schema, Migrations & Benchmark Seed | `DONE` | `tsc --noEmit` (0), `db.test.ts` (4/4) | 6 Drizzle tables, WAL mode, atomic repo ops, ₹1,00,000 benchmark seed |
| `T-003` | Paycheck & Safe-to-Spend Math Engine | `DONE` | `tsc --noEmit` (0), `budgetEngine.test.ts` (8/8) | Pure integer-paise engine, EC-01..EC-08, net worth, rollups |
| `T-004` | Paycheck & Pre-Commitment Setup Wizard | `DONE` | `tsc --noEmit` (0), `cycleSetup.test.tsx` (2/2) | Live Spendable Pool preview, over-commitment alert, atomic cycle save |
| `T-005` | Home Dashboard & Animated Safe-to-Spend Gauge | `DONE` | `tsc --noEmit` (0), `dashboard.test.tsx` (2/2) | SafeSpendGauge, StackedSalaryBar, 1-tap Mark Paid, Recent Orders |
| `T-006` | 3-Tap Quick-Add Transaction Modal | `DONE` | `tsc --noEmit` (0), `quickAdd.test.tsx` (1/1) | Numeric keypad, merchant quick-pills, haptics, atomic logging |
| `T-007` | Unified Transactions & Merchant Orders Screen | `DONE` | `tsc --noEmit` (0), `transactions.test.tsx` (2/2) | Search/mode/merchant filters, daily badges, auto-review queue |
| `T-008` | Android Notification/SMS Parser & Kotlin Bridge | `DONE` | `tsc --noEmit` (0), `indianParsers.test.ts` (4/4) | INR regex, merchant/last-4 extraction, 5-min dedup, Kotlin NLS + plugin |
| `T-009` | iOS Shortcuts Deep-Link & CSV Statement Importer | `DONE` | `tsc --noEmit` (0), `ingestion.test.ts` (2/2) | `paycycle://log` handler, RFC-4180 Indian CSV importer & modal |
| `T-010` | Commitments Hub (Bills, CC Tracker, Notifications) | `DONE` | `tsc --noEmit` (0), `commitments.test.tsx` (2/2) | Pending Bills, CC unbilled vs statement tracker, local due-date alerts |
| `T-011` | Personal IOU & Friend Debt Ledger | `DONE` | `tsc --noEmit` (0), `ious.test.tsx` (2/2) | Owed/Receivable IOUs, paycheck toggle, partial repayments |
| `T-012` | Investment Portfolio, Auto-SIPs & AMFI NAV Sync | `DONE` | `tsc --noEmit` (0), `investments.test.tsx` (2/2) | Net worth card, allocation donut, AMFI NAVAll.txt sync, SIP logging |
| `T-013` | End-of-Cycle Summary, PDF Export & Backup/Restore | `DONE` | `tsc --noEmit` (0), `backupAndReport.test.tsx` (3/3) | Scorecard, daily pace bar chart, PDF report, JSON/CSV backup & restore |
| `T-014` | Biometric Lock, Settings & Full Regression QA | `DONE` | `tsc --noEmit` (0), all 14 suites (43/43) | `expo-local-authentication` lock gate, Settings modal, 0 TODOs |

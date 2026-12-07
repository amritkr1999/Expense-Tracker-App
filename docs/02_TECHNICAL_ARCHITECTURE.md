# PayCycle — Technical Architecture

## 1. Architectural Principles
1. **Local-First & Zero Backend Cost:** All state lives in a local SQLite database on the user's device. No cloud server, authentication backend, or paid API keys are required.
2. **Strict Integer Paise Arithmetic:** Monetary quantities are never stored or computed as IEEE-754 floats. Every amount is an integer representing paise (`₹1.00 = 100`). Formatting via `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` happens strictly at the presentation boundary (`CurrencyText`).
3. **Pure Functional Domain Core:** `src/domain/budgetEngine.ts` and parsers are pure, side-effect-free TypeScript modules tested exhaustively with Jest before UI integration.
4. **Atomic Persistence:** Multi-table mutations (e.g., settling a commitment, logging an IOU repayment, restoring backups) execute inside SQLite transactions (`db.transaction(...)`).

## 2. Technology Stack
| Layer | Technology | Rationale |
|---|---|---|
| Framework | React Native + Expo SDK 52+ | Single TypeScript codebase for iOS & Android |
| Navigation | Expo Router v4 (File-based) | Typed routes, deep-link `paycycle://` support, modal sheets |
| Language | TypeScript (Strict Mode) | Compile-time safety across schema, domain, and UI |
| Styling | NativeWind v4 (Tailwind CSS) | Consistent design tokens, dark/light mode support |
| Local Database | `expo-sqlite` (WAL mode) + Drizzle ORM | Typed relational SQLite queries, migrations, atomic transactions |
| State Management | Zustand | Lightweight reactive store synced with SQLite repositories |
| Animations & Icons | React Native Reanimated + `lucide-react-native` | Smooth 60fps ring gauge & clean vector iconography |
| Charts | `react-native-gifted-charts` | Donut charts & daily pace bar charts |
| Security | `expo-local-authentication` + `expo-secure-store` | Biometric lock & secure preference flags |
| Notifications | `expo-notifications` | Local due-date reminders for bills, CC due dates, IOUs |
| Export | `expo-print` + `expo-sharing` + `expo-file-system` | PDF reports and JSON/CSV backup & restore |
| Testing | Jest + `@testing-library/react-native` | Fast Node-runnable domain & component tests |

## 3. Directory Structure
```text
app/
  _layout.tsx                 # Root Stack, Theme/DB init, Biometric Lock Gate, Deep-link listener
  (tabs)/
    _layout.tsx               # 5-tab bar + central Quick-Add FAB trigger
    index.tsx                 # Home Dashboard & Safe-to-Spend Gauge
    transactions.tsx          # Unified Orders, Ledger & Auto-Capture Review Queue
    commitments.tsx           # Bills, Credit Cards & Friend IOUs Hub
    investments.tsx           # Net Worth, Asset Allocation & AMFI Sync
    summary.tsx               # End-of-Cycle Scorecard, PDF & Backup/Restore
  modals/
    add-transaction.tsx       # 3-Tap Quick-Add Modal
    cycle-setup.tsx           # Paycheck & Pre-Commitment Setup Wizard
    import-statement.tsx      # CSV/Bank Statement & Shortcuts Importer
    settings.tsx              # Biometric Lock, Theme, Notifications & Benchmark Seed
src/
  db/
    client.ts                 # expo-sqlite + Drizzle client (WAL mode enabled)
    schema.ts                 # Drizzle SQLite table definitions
    migrations.ts             # Idempotent DDL bootstrap & schema versioning
    seed.ts                   # ₹1,00,000 Benchmark Dataset & empty-state helpers
    repositories/             # Typed repository modules per entity
  domain/
    budgetEngine.ts           # Pure Safe-to-Spend, Cycle Pool, Daily Pace & CC math
    indianParsers.ts          # INR SMS/Notification regex parser + 5-min dedup_hash
    csvImporter.ts            # Indian bank CSV parser (HDFC, ICICI, SBI, Axis, generic)
    amfiSync.ts               # AMFI India NAVAll.txt parser & portfolio valuation
    backupService.ts          # Full JSON/CSV export & schema-validated restore
    pdfReport.ts              # HTML-to-PDF summary report builder
  native/
    androidNotificationBridge.ts  # JS bridge to native Android NotificationListenerService
    android/                  # Kotlin NotificationListenerService source & Expo config plugin
  store/
    usePayCycleStore.ts       # Central Zustand store orchestrating DB reads/writes
  theme/
    tokens.ts                 # Color palette, typography, spacing tokens (Dark & Light)
  components/
    CurrencyText.tsx          # en-IN tabular-nums INR formatter
    SafeSpendGauge.tsx        # Reanimated circular progress ring
    ...
```

## 4. Native Ingestion Architecture

### 4.1 Android Auto-Capture (`NotificationListenerService` + Regex Engine)
- **Native Layer:** A Kotlin `PayCycleNotificationListenerService` extending `android.service.notification.NotificationListenerService` listens for notifications from Indian banks, UPI apps (`com.google.android.apps.nbu.paisa.user`, `com.phonepe.app`, `net.one97.paytm`), and merchant apps (`com.grofers.customerapp` Blinkit, `in.amazon.mShop.android.shopping`, `in.swiggy.android`, `com.application.zomato`).
- **Config Plugin:** Custom Expo config plugin registers the service and `BIND_NOTIFICATION_LISTENER_SERVICE` permission in `AndroidManifest.xml` for EAS / local prebuild (`npx expo prebuild`).
- **Deduplication (`dedup_hash`):** Bank SMS and UPI app notifications often fire within seconds for the same payment. The parser computes:
  `dedup_hash = sha256/fnv1a("${amountPaise}|${normalizedMerchant}|${Math.floor(timestampMs / 300000)}")`
  Duplicate hashes within a 5-minute bucket are silently ignored or merged, preventing duplicate ledger entries.
- **Review Queue:** Auto-captured transactions can land with `source = 'AUTO_NOTIFICATION'` or `'AUTO_SMS'` and appear in a review banner on the Ledger screen for 1-tap confirm/edit.

### 4.2 iOS Ingestion (Apple Shortcuts Deep-Link + CSV Importer)
- **URL Scheme:** `paycycle://log?amount=450&merchant=Blinkit&mode=UPI&category=Groceries&note=Milk`
  - Registered in `app.json` (`"scheme": "paycycle"`).
  - Handles integer rupees or decimal rupees (`450.50` -> `45050` paise), validates inputs, runs `dedup_hash` check, logs transaction, and routes to Dashboard/Ledger with toast confirmation.
- **CSV / Statement Importer:** Reads `.csv` files picked via `expo-document-picker`, maps Indian bank columns (`Narration`/`Description`, `Withdrawal Amt`/`Debit`, `Deposit Amt`/`Credit`, `Date`), detects merchant keywords (`BLINKIT`, `AMZN`, `SWIGGY`, `ZOMATO`, `UPI`), and imports selected rows atomically.

## 5. Free AMFI Mutual Fund NAV Sync
- Fetches plain-text semicolon-delimited data from `https://www.amfiindia.com/spages/NAVAll.txt`.
- Parses `Scheme Code;ISIN Div Payout/ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date`.
- Matches stored `investments.scheme_code`, recalculates `current_value_paise = Math.round(units * navPaise)` using integer-safe decimal parsing (`navStringToPaise`), and updates SQLite in one transaction.

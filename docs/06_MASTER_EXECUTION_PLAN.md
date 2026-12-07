# PayCycle — Master Execution Plan

## 1. 5-Phase Delivery Roadmap

| Phase | Name | Tickets | Core Outcome |
|---|---|---|---|
| **Phase 1** | Foundation & Domain Core | `T-001`, `T-002`, `T-003` | Expo Router app shell, paise currency formatter, Drizzle SQLite schema + `₹1,00,000` seed, pure Safe-to-Spend math engine with full Jest coverage |
| **Phase 2** | Core Daily Budgeting Loop | `T-004`, `T-005`, `T-006`, `T-007` | Paycheck setup wizard, Home Dashboard with animated gauge, 3-tap Quick-Add modal, Unified Orders & Ledger |
| **Phase 3** | Automated Ingestion | `T-008`, `T-009` | Android Kotlin `NotificationListenerService` + regex parser & 5-min dedup, iOS `paycycle://log` Shortcuts deep-link & CSV importer |
| **Phase 4** | Obligations & Wealth | `T-010`, `T-011`, `T-012` | Commitments Hub (bills, CC tracker, local reminders), Friend IOU ledger with paycheck toggle, Investment portfolio + AMFI NAV sync |
| **Phase 5** | Reporting, Security & QA | `T-013`, `T-014` | End-of-cycle scorecard, PDF export, JSON/CSV backup & restore, biometric app lock, Settings & full regression sweep |

## 2. Multi-Role Gate Protocol (Enforced Per Ticket)
Every ticket from `T-001` through `T-014` must pass through all 5 gates in order:
1. **[HEAD ARCHITECT]:** Verify SQLite schema alignment, integer paise discipline, Zustand store boundaries, and 100% offline capability.
2. **[UI/UX DESIGNER]:** Verify theme token consistency (Dark `#0B0F17` / Light `#F8FAFC`), `tabular-nums`, `en-IN` INR formatting, and thumb-friendly mobile layout.
3. **[BACKEND / DATA ENGINEER]:** Implement repositories, atomic DB transactions, domain math, and native/parser logic.
4. **[FRONTEND ENGINEER]:** Build modular React Native screens/modals/components with zero `TODO` stubs.
5. **[QA TESTER]:** Author and run Jest tests (`npm test`) + strict TypeScript check (`npx tsc --noEmit`) before updating `docs/08_KNOWLEDGE_TRANSFER.md`.

## 3. Free Device Build Targets (Zero Paid Cloud Infra)
- **Android Local APK / Dev Build:**
  - `npx expo prebuild --platform android`
  - `cd android && ./gradlew assembleRelease` (or `npx expo run:android`) — compiles the Kotlin `PayCycleNotificationListenerService` directly into a free sideloadable APK.
- **iOS Simulator / Local Xcode Build:**
  - `npx expo prebuild --platform ios`
  - `npx expo run:ios` via free local Xcode toolchain (with Apple Shortcuts `paycycle://log` URL scheme registered in `Info.plist`).
- **Expo Go Quick Preview (JS/UI features without custom native Android NotificationListener):**
  - `npx expo start`

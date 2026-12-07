# PayCycle — Product Requirements Document (PRD)

## 1. Executive Summary
**PayCycle** is a local-first, cross-platform (iOS & Android) personal finance application engineered for Indian salaried and freelance users (INR `₹`). Unlike conventional expense trackers that evaluate budgets retroactively at month-end, PayCycle performs **proactive paycheck-cycle budgeting**: the moment salary lands, all pre-committed obligations (prior credit card statements, utility bills, planned SIPs, and friend IOU repayments) are ring-fenced upfront. The remaining **True Spendable Pool** is dynamically divided across the remaining days in the paycheck cycle to produce a live, self-adjusting **Daily Safe-to-Spend Limit**.

## 2. Problem Statement
Standard budgeting apps fail Indian earners in four ways:
1. **The "Day 1 Mirage":** Seeing `₹1,00,000` in a bank account on payday creates a false sense of wealth when `₹56,500` is already owed to last month's credit card bill, utilities, SIPs, and friends.
2. **Retroactive Guilt vs. Proactive Guardrails:** Knowing you overspent after the month ends doesn't help decide whether a `₹2,200` Blinkit cart on Day 2 is affordable.
3. **Credit Card Bill Shock & Double Counting:** Paying off last month's credit card bill is settling an old obligation, not new discretionary spending—yet naive trackers either double-count it or ignore current-cycle card swipes until next month.
4. **Fragmented Tracking Across Indian Rails:** Spending happens across UPI (GPay/PhonePe/Paytm), Blinkit, Amazon, Swiggy, Zomato, and credit cards, while mutual fund wealth sits in AMFI-tracked folios and informal friend debts live in WhatsApp chats.

## 3. Core Product Vision & Financial Math

### 3.1 Reference Benchmark Scenario (`₹1,00,000` Paycheck, 30-Day Cycle)
| Line Item | Amount (INR) | Amount (Paise) | Classification |
|---|---:|---:|---|
| Monthly Salary Credited | `₹1,00,000` | `10,000,000` | Cycle Income (`base_salary_paise`) |
| Previous Month Credit Card Bill | `₹22,000` | `2,200,000` | Pre-Committed (`CC_BILL`) |
| Gas / Electricity / Mobile / Wi-Fi | `₹4,500` | `450,000` | Pre-Committed (`UTILITY`) |
| Friend IOU Repayment (Included in Cycle) | `₹5,000` | `500,000` | Pre-Committed (`IOU_OWED`) |
| Planned Monthly SIP Investments | `₹25,000` | `2,500,000` | Pre-Committed (`SIP`) |
| **Total Pre-Committed Obligations** | **`₹56,500`** | **`5,650,000`** | Deducted on Payday |
| **True Spendable Pool** | **`₹43,500`** | **`4,350,000`** | `100,000 - 56,500` |
| **Initial Daily Safe-to-Spend Limit** | **`₹1,450 / day`** | **`145,000 / day`** | `43,500 / 30 days` |

### 3.2 Dynamic Recalculation Rules
1. **Discretionary Spend Impact (`is_discretionary = 1`):**
   - Suppose on **Day 2** (with 29 days remaining including today, or after Day 1 had `₹0` spent -> Wait: let's define exact day-index semantics cleanly in `budgetEngine.ts`):
     - On Day $d$ ($1 \le d \le N$), `remainingDays = max(1, totalDays - elapsedCompletedDays)` where on Day 1 (`elapsedCompletedDays = 0`), `remainingDays = N` (30).
     - `remainingPool = trueSpendablePool - totalDiscretionarySpentBeforeToday - spentToday`
     - `todayBudgetAvailable = max(0, floor((trueSpendablePool - totalDiscretionarySpentBeforeToday) / remainingDays))`
     - `todayRemaining = todayBudgetAvailable - spentToday`
     - `projectedDailyLimitFromTomorrow = remainingDays > 1 ? floor(remainingPool / (remainingDays - 1)) : remainingPool`
   - Example: Spending `₹2,200` on Blinkit on Day 2 (after `₹0` on Day 1):
     - Start of Day 2: `remainingPoolBeforeToday = ₹43,500`, `remainingDays = 29`, `todayAllowance = ₹1,500`.
     - After `₹2,200` Blinkit spend: `remainingPool = ₹41,300`, `todayRemaining = -₹700` (overspent today by `₹700`), and over the remaining 28 days tomorrow onward the daily limit smoothly adjusts to `floor(41,300 / 28) = ₹1,475/day`.
2. **No Double-Counting Rule (`is_discretionary = 0`):**
   - Marking a pre-committed bill (e.g., `₹22,000` CC bill) as **Paid** creates a `COMMITMENT_PAYMENT` transaction with `is_discretionary = 0`.
   - It updates account balances (e.g., bank account decreases by `₹22,000`, CC outstanding decreases by `₹22,000`) **without** deducting again from the `True Spendable Pool`.
3. **Current-Cycle Credit Card Spend (`is_discretionary = 1`):**
   - Swiping a credit card during the active cycle **immediately** deducts from the active cycle's `True Spendable Pool` (preventing next month's bill shock) and increments unbilled CC spend for the next statement.
4. **Over-Commitment Guard:**
   - If pre-committed obligations exceed total income (`base_salary + extra_income + rollover`), `True Spendable Pool` goes negative (`deficit`), surfaced via a high-visibility Rose warning state and `₹0 / day` safe-to-spend alert.
5. **Final Day of Cycle:**
   - When `remainingDays = 1`, the daily safe-to-spend limit equals `100%` of the remaining spendable pool (never dividing by zero).

## 4. Target User Personas
- **Aarav (27, Software Engineer, Bengaluru):** Earns `₹1,00,000/mo`, uses HDFC Credit Card + GPay/UPI + Blinkit + Amazon + Zerodha/Groww SIPs, splits dinners with flatmates.
- **Priya (31, Product Designer, Mumbai):** Wants zero cloud bank-credential sharing; prefers local-first SQLite privacy, quick 3-tap logging, iOS Shortcuts automation, and CSV import.

## 5. Functional Requirements
- **FR-1 Paycheck Cycle Management:** Create/edit cycles, configure salary, extra income, rollover, and pre-committed items (CC bill, Utilities, SIP, Friend IOU, Rent/EMI, Other).
- **FR-2 Daily Safe-to-Spend Gauge & Dashboard:** Payday countdown, animated ring gauge, stacked salary allocation bar, urgent bills/IOUs strip, recent orders feed.
- **FR-3 3-Tap Quick-Add:** Numeric keypad, quick merchant chips (`Blinkit`, `Amazon`, `Swiggy`, `Zomato`, `UPI`, `Fuel`), category & account selectors, haptic confirmation.
- **FR-4 Unified Orders & Ledger:** Search, mode filters (`UPI`, `CREDIT_CARD`, `CASH`, `BANK_TRANSFER`), category filter, merchant spend summary chips, daily pass/fail target badges, auto-captured review queue.
- **FR-5 Platform Ingestion:**
  - Android: Kotlin `NotificationListenerService` + SMS/notification regex parser with 5-minute `dedup_hash`.
  - iOS: `paycycle://log` URL scheme for Apple Shortcuts + CSV/Excel bank statement importer.
- **FR-6 Commitments Hub:** Segmented view for Pending Bills (one-tap Mark Paid), Credit Cards (current statement vs. unbilled cycle spend), and Local Due-Date Notifications.
- **FR-7 Personal IOU Ledger:** Track `OWED_BY_ME` and `OWED_TO_ME`, record partial/full repayments, toggle `"Deduct from current paycheck"` to adjust pre-committed obligations live.
- **FR-8 Investment Portfolio & AMFI NAV Sync:** Net worth summary, asset allocation donut chart (Mutual Funds, Stocks, EPF/PPF, NPS, FD, Gold, Cash), SIP auto-logging, free AMFI India `NAVAll.txt` live price sync.
- **FR-9 Summary, PDF & Backup/Restore:** End-of-cycle scorecard, daily pace bar chart, category/merchant breakdown, `expo-print` PDF export, full JSON/CSV backup & restore.
- **FR-10 Biometric Security & Settings:** FaceID/Fingerprint app lock via `expo-local-authentication`, dark/light theme switcher, data reset/seed benchmark controls.

## 6. Non-Functional Requirements
- **Zero Cloud Cost & Offline-First:** 100% functional offline on iOS & Android (`expo-sqlite` WAL mode); only optional outbound network call is AMFI India's public `NAVAll.txt` endpoint.
- **Financial Precision:** Integer paise everywhere (`1 INR = 100 paise`); zero floating-point rounding drift.
- **Performance:** Dashboard calculations `< 10ms` for up to 5,000 transactions; 60fps Reanimated animations.
- **Privacy:** Sensitive settings/lock preferences stored via `expo-secure-store`; zero third-party analytics SDKs.

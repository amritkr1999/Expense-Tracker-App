# PayCycle — Frontend & UX Specification

## 1. Visual Identity & Design Tokens
PayCycle uses a calm, high-contrast FinTech palette designed for instant financial clarity without visual clutter. **Dark Mode** is the default experience, with full **Light Mode** parity.

### 1.1 Color Tokens (`src/theme/tokens.ts`)
| Token | Dark Mode | Light Mode | Semantic Role |
|---|---|---|---|
| `bgCanvas` | `#0B0F17` | `#F8FAFC` | Root screen canvas |
| `bgCard` | `#131A26` | `#FFFFFF` | Primary cards, sheets, tiles |
| `bgElevated` | `#1A2333` | `#F1F5F9` | Inputs, chips, segmented controls |
| `border` | `#243044` | `#E2E8F0` | Subtle 1px structural dividers |
| `textPrimary` | `#F8FAFC` | `#0F172A` | Headings, primary amounts |
| `textSecondary` | `#94A3B8` | `#475569` | Labels, metadata, dates |
| `textMuted` | `#64748B` | `#94A3B8` | Hints, inactive icons |
| `emerald` | `#10B981` | `#059669` | Safe-to-spend, positive net worth, paid |
| `amber` | `#F59E0B` | `#D97706` | Caution (>80% daily limit), pending due |
| `rose` | `#EF4444` | `#DC2626` | Overspent, overdue bills, owed debt |
| `cobalt` | `#3B82F6` | `#2563EB` | Brand accent, SIPs, primary CTAs |

### 1.2 Typography & Indian Number Formatting
- **Tabular Figures (`tabular-nums`):** Every monetary figure, percentage, and countdown uses `fontVariant: ['tabular-nums']` so columns of `₹` numbers align vertically.
- **Indian Grouping (`en-IN`):** `CurrencyText` formats integer paise using `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits, maximumFractionDigits })` — e.g. `10000000` paise -> `₹1,00,000` (or `₹1,00,000.00` when `showPaise` is enabled).
- **Compact Mode Option:** Large summary metrics optionally support compact Indian notation (`₹1.00L`, `₹1.25Cr`) while preserving exact `₹` tooltips/subtitles.

## 2. Navigation Architecture
5 Bottom Tabs + Central Quick-Add Action + 4 Modal Sheets:
1. **Home (`/(tabs)/index.tsx`)** — Dashboard
2. **Orders (`/(tabs)/transactions.tsx`)** — Unified Ledger & Orders
3. **Commitments (`/(tabs)/commitments.tsx`)** — Bills, Credit Cards & Friend IOUs
4. **Portfolio (`/(tabs)/investments.tsx`)** — Investments & Net Worth
5. **Summary (`/(tabs)/summary.tsx`)** — Cycle Scorecard & Backup
- **Center Floating/Prominent `+` Action:** Opens `/modals/add-transaction.tsx` in 1 tap from any tab.
- **Secondary Modals:** `/modals/cycle-setup.tsx`, `/modals/import-statement.tsx`, `/modals/settings.tsx`.

## 3. Screen-by-Screen UX Specification

### 3.1 Dashboard (`/(tabs)/index.tsx`)
- **Top Header:** Active cycle title (`December Paycheck`), **Payday Countdown Pill** (`18 days to payday`), and quick icons for Cycle Setup & Settings.
- **Hero Animated Circular Gauge (`SafeSpendGauge`):**
  - Displays **Today's Safe-to-Spend** (e.g., `₹1,450 left today` or `Overspent ₹700 today`).
  - Color shifts dynamically: Emerald (`>= 25%` remaining), Amber (`0% - 25%` remaining), Rose (`< 0` overspent).
  - Sub-caption shows `Daily Target: ₹1,450 • Tomorrow's projected: ₹1,475/day`.
- **Stacked Salary Allocation Bar:**
  - Single horizontal stacked bar decomposing `₹1,00,000` into **Pre-Committed (`₹56,500`)**, **Discretionary Spent (`₹X`)**, and **Spendable Remaining (`₹Y`)**.
- **Urgent Bills & IOUs Strip:**
  - Horizontal cards for upcoming commitments/IOUs due within 7 days with a 1-tap `"Mark Paid"` button.
- **Recent Orders Feed:**
  - Last 5 transactions with merchant badges (`Blinkit`, `Amazon`, `Swiggy`, `UPI`) and `"View All"` link to Orders tab.

### 3.2 Orders & Ledger (`/(tabs)/transactions.tsx`)
- **Auto-Capture Review Banner (if items pending review):** Shows newly parsed Android SMS/Notification or iOS Shortcut logs with quick Confirm / Edit / Dismiss actions.
- **Search & Filter Row:** Live search by merchant/note; horizontal filter chips for payment mode (`All`, `UPI`, `Credit Card`, `Cash`, `Bank`) and categories.
- **Merchant Summary Chips:** Quick rollups for top merchants in the active cycle (e.g., `Blinkit: ₹3,450`, `Amazon: ₹4,200`, `Swiggy: ₹1,890`).
- **Daily Grouped List:** Sections grouped by date with a **Daily Target Badge** (`Under ₹1,450 ✓` in Emerald vs. `Over by ₹750` in Rose).

### 3.3 Bills, Cards & IOUs (`/(tabs)/commitments.tsx`)
- **Segmented Control:** `Pending Bills` | `Credit Cards` | `Friend IOUs`
- **Pending Bills:**
  - Lists all pre-committed items (`CC_BILL`, `UTILITY`, `SIP`, `RENT_EMI`, `IOU_OWED`, `OTHER`) with status badge (`PENDING`, `PAID`), due date, and 1-tap **"Mark Paid"** (executes non-discretionary settlement without double-counting).
  - "+ Add Commitment" inline form/sheet.
- **Credit Cards:**
  - Shows each Credit Card account with **Previous Statement Due** (pre-committed) vs. **Current Cycle Unbilled Spend** (already deducted from active spendable pool) + utilization progress bar vs. `credit_limit_paise`.
- **Friend IOUs:**
  - Sub-toggle: `Money I Owe` (`OWED_BY_ME`) / `Money Owed to Me` (`OWED_TO_ME`).
  - Progress bar (`paid_amount_paise / total_amount_paise`), **"Record Repayment"** modal/inline input (supports partial repayments), and **"Deduct from current paycheck"** switch (immediately updates `True Spendable Pool` & `Daily Safe-to-Spend`).

### 3.4 Portfolio & Net Worth (`/(tabs)/investments.tsx`)
- **Net Worth Hero Card:** Total Assets (Investments + Liquid Bank/Cash) minus Liabilities (CC Unpaid + IOUs Owed) = Net Worth.
- **Asset Allocation Donut Chart:** Built with `react-native-gifted-charts` showing Mutual Funds, Stocks, EPF/PPF, NPS, FD, Gold, Cash.
- **Holdings & SIP List:** Shows invested vs. current value, absolute & % gain/loss, AMFI scheme code, and SIP day badge with 1-tap "Log SIP Now".
- **"Sync AMFI NAV" Button:** Fetches live AMFI `NAVAll.txt`, updates Mutual Fund valuations, and displays last-synced timestamp.

### 3.5 Cycle Summary & Backup (`/(tabs)/summary.tsx`)
- **End-of-Cycle Scorecard:** Grade/status badge (`On Track`, `Saved ₹X above commitment`, or `Deficit`), Total Income, Pre-Committed Settled, Discretionary Spent, Net Savings Rate.
- **Daily Pace vs. Limit Bar Chart:** `react-native-gifted-charts` bar chart comparing actual daily discretionary spend against the cycle's daily limit line.
- **Category & Merchant Breakdown:** Ranked bars for top spend categories and merchants.
- **Export & Backup Actions:**
  - **Export PDF Report** (`expo-print` + `expo-sharing`)
  - **Export JSON Full Backup** / **Restore JSON Backup**
  - **Export Transactions CSV**

### 3.6 3-Tap Quick-Add Modal (`/modals/add-transaction.tsx`)
- **Tap 1 (Amount):** Large centered `₹` display with custom responsive numeric keypad (auto-focused, zero keyboard layout jumps).
- **Tap 2 (Merchant / Category):** One-tap merchant pills (`Blinkit`, `Amazon`, `Swiggy`, `Zomato`, `UPI`, `Fuel`, `Metro`, `Custom`) that smartly pre-select the matching category.
- **Tap 3 (Account & Log):** Horizontal account pills (`HDFC Bank (UPI)`, `HDFC Millennia CC`, `Cash`) + prominent **"Log Expense"** / **"Log Income"** button with `expo-haptics` tactile feedback.

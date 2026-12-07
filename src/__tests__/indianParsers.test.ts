import {
  computeDedupHash,
  parseIndianFinancialText,
} from '../domain/indianParsers';
import { ingestNativeNotificationPayload } from '../native/androidNotificationBridge';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

describe('T-008: Indian SMS/Notification Regex Parser & 5-Min Deduplication', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('parses HDFC Bank UPI SMS for Blinkit with exact paise and last-4 digits', () => {
    const sms =
      'Amt Sent Rs.2,200.50 From HDFC Bank A/C *4821 To blinkit@icici On 02-12-26 Ref 433102991.';
    const parsed = parseIndianFinancialText(sms, 1_764_660_000_000);
    expect(parsed).not.toBeNull();
    expect(parsed?.amountPaise).toBe(220_050);
    expect(parsed?.merchantName).toBe('Blinkit');
    expect(parsed?.category).toBe('Groceries');
    expect(parsed?.paymentMode).toBe('UPI');
    expect(parsed?.lastFour).toBe('4821');
    expect(parsed?.direction).toBe('EXPENSE');
  });

  it('parses HDFC Credit Card swipe on Amazon', () => {
    const sms =
      'INR 3,499.00 spent on HDFC Bank Credit Card ending 9014 at AMAZON PAY INDIA on 02-12-2026.';
    const parsed = parseIndianFinancialText(sms, 1_764_660_000_000);
    expect(parsed).not.toBeNull();
    expect(parsed?.amountPaise).toBe(349_900);
    expect(parsed?.merchantName).toBe('Amazon');
    expect(parsed?.paymentMode).toBe('CREDIT_CARD');
    expect(parsed?.lastFour).toBe('9014');
    expect(parsed?.category).toBe('Shopping');
  });

  it('ignores OTPs and bill due-date reminder alerts', () => {
    expect(
      parseIndianFinancialText('Your OTP for Rs. 2,200 Blinkit txn is 492811. Do not share.')
    ).toBeNull();
    expect(
      parseIndianFinancialText('Due date reminder: Your HDFC Credit Card bill of Rs. 22,000 is due soon.')
    ).toBeNull();
  });

  it('EC-07: deduplicates bank SMS + Google Pay notification within the same 5-minute bucket', () => {
    const t0 = 1_764_660_000_000; // aligned 5-min window
    const t1 = t0 + 45_000; // 45 seconds later

    const bankSmsHash = computeDedupHash(125_000, 'Swiggy', t0);
    const gpayHash = computeDedupHash(125_000, 'Swiggy', t1);
    expect(bankSmsHash).toBe(gpayHash);

    const first = ingestNativeNotificationPayload({
      packageName: 'com.google.android.apps.messaging',
      title: 'HDFC Bank',
      text: 'Rs.1,250.00 debited from A/c *4821 via UPI to Swiggy',
      timestampMs: t0,
      source: 'AUTO_SMS',
    });
    expect(first.ingested).toBe(true);

    const second = ingestNativeNotificationPayload({
      packageName: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      text: 'Paid ₹1,250 to Swiggy via UPI',
      timestampMs: t1,
      source: 'AUTO_NOTIFICATION',
    });
    expect(second.ingested).toBe(false);
    expect(second.reason).toBe('DEDUPLICATED');

    expect(usePayCycleStore.getState().transactions).toHaveLength(1);
  });
});

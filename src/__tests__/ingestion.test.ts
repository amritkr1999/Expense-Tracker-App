import {
  handlePayCycleDeepLink,
  parsePayCycleDeepLink,
} from '../domain/deepLinkParser';
import { parseBankCsvStatement } from '../domain/csvImporter';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

describe('T-009: iOS Shortcuts Deep-Link & CSV Bank Statement Importer', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('parses and logs paycycle://log Apple Shortcuts URL with exact paise and deduplication', () => {
    const t0 = 1_764_660_000_000;
    const url = 'paycycle://log?amount=450.50&merchant=Blinkit&mode=UPI&note=Milk';
    const parsed = parsePayCycleDeepLink(url, t0);
    expect(parsed?.amountPaise).toBe(45_050);
    expect(parsed?.merchantName).toBe('Blinkit');
    expect(parsed?.category).toBe('Groceries');

    const first = handlePayCycleDeepLink(url, t0);
    expect(first.logged).toBe(true);

    // Triggering the same shortcut twice within 5 mins deduplicates cleanly
    const second = handlePayCycleDeepLink(url, t0 + 10_000);
    expect(second.logged).toBe(false);
    expect(second.reason).toBe('DEDUPLICATED');
  });

  it('parses Indian bank CSV with quoted comma amounts and DD/MM/YYYY dates', () => {
    const csv = [
      'Date,Narration,Withdrawal Amt.,Deposit Amt.',
      '02/12/2026,UPI-BLINKIT GROCERY,1450.00,',
      '03/12/2026,AMAZON PAY INDIA,"2,499.50",',
      '04/12/2026,FREELANCE REFUND,,5000.00',
    ].join('\n');

    const rows = parseBankCsvStatement(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      transactionDate: '2026-12-02',
      merchantName: 'Blinkit',
      category: 'Groceries',
      amountPaise: 145_000,
      type: 'EXPENSE',
    });
    expect(rows[1]).toMatchObject({
      transactionDate: '2026-12-03',
      merchantName: 'Amazon',
      amountPaise: 249_950,
      type: 'EXPENSE',
    });
    expect(rows[2]).toMatchObject({
      transactionDate: '2026-12-04',
      amountPaise: 500_000,
      type: 'INCOME',
    });
  });
});

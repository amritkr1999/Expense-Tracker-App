import React from 'react';
import { render } from '@testing-library/react-native';
import SummaryScreen from '../../app/(tabs)/summary';
import { ThemeProvider } from '../theme/ThemeProvider';
import { getDb, setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import {
  exportDatabaseToJson,
  exportTransactionsToCsv,
  restoreDatabaseFromJson,
  validateBackupPayload,
} from '../domain/backupService';
import { buildCycleSummaryHtml } from '../domain/pdfReport';
import { computeCycleMetrics } from '../domain/budgetEngine';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(() => Promise.resolve({ uri: 'file://mock.pdf' })),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  shareAsync: jest.fn(() => Promise.resolve()),
}));

describe('T-013: Cycle Summary Scorecard, PDF Report & Backup/Restore', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('EC-11: exports JSON backup, rejects corrupt payload, and restores cleanly', () => {
    const state = usePayCycleStore.getState();
    const bank = state.accounts.find((a) => a.type === 'BANK')!;
    state.logTransaction({
      cycleId: state.activeCycle!.id,
      accountId: bank.id,
      type: 'EXPENSE',
      amountPaise: 145_000,
      category: 'Groceries',
      merchantName: 'Blinkit',
      transactionDate: state.referenceDate,
    });

    const db = getDb();
    const backupJson = exportDatabaseToJson(db);

    // Corrupt payload guard
    expect(() => validateBackupPayload('{bad json')).toThrow();
    expect(() =>
      validateBackupPayload(JSON.stringify({ schemaVersion: 99, data: {} }))
    ).toThrow();

    // Wipe via reset & restore from earlier backup
    usePayCycleStore.getState().resetToBenchmark();
    expect(usePayCycleStore.getState().transactions).toHaveLength(0);

    const restored = restoreDatabaseFromJson(db, backupJson);
    expect(restored.restoredCounts.transactions).toBe(1);
    usePayCycleStore.getState().refresh();
    expect(usePayCycleStore.getState().transactions).toHaveLength(1);
    expect(usePayCycleStore.getState().transactions[0]?.merchantName).toBe('Blinkit');
  });

  it('generates PDF summary HTML and CSV ledger with exact INR values', () => {
    const state = usePayCycleStore.getState();
    const bank = state.accounts.find((a) => a.type === 'BANK')!;
    state.logTransaction({
      cycleId: state.activeCycle!.id,
      accountId: bank.id,
      type: 'EXPENSE',
      amountPaise: 220_000,
      category: 'Groceries',
      merchantName: 'Blinkit',
      transactionDate: state.referenceDate,
    });

    const latest = usePayCycleStore.getState();
    const metrics = computeCycleMetrics({
      cycle: latest.activeCycle!,
      commitments: latest.commitments,
      ious: latest.ious,
      transactions: latest.transactions,
      accounts: latest.accounts,
      referenceDate: latest.referenceDate,
    });

    const html = buildCycleSummaryHtml({
      cycle: latest.activeCycle!,
      metrics,
      commitments: latest.commitments,
      transactions: latest.transactions,
    });
    expect(html).toContain('PayCycle Financial Summary');
    expect(html).toContain('₹1,00,000');
    expect(html).toContain('Blinkit');

    const csv = exportTransactionsToCsv(latest.transactions, latest.accounts);
    expect(csv).toContain('Blinkit,Groceries,HDFC Savings (UPI),2200.00');
  });

  it('renders SummaryScreen Scorecard with savings rate and action tiles', () => {
    const { getByText } = render(
      <ThemeProvider initialMode="dark">
        <SummaryScreen />
      </ThemeProvider>
    );

    expect(getByText('Cycle Scorecard')).toBeTruthy();
    expect(getByText(/On Track/)).toBeTruthy();
    expect(getByText('Export PDF Report')).toBeTruthy();
    expect(getByText('Backup JSON')).toBeTruthy();
  });
});

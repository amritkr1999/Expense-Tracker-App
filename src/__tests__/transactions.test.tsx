import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import TransactionsScreen from '../../app/(tabs)/transactions';
import { ThemeProvider } from '../theme/ThemeProvider';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

describe('T-007: Unified Transactions & Merchant Orders Screen', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();

    const state = usePayCycleStore.getState();
    const bankAcc = state.accounts.find((a) => a.type === 'BANK')!;
    const ccAcc = state.accounts.find((a) => a.type === 'CREDIT_CARD')!;

    state.logTransaction({
      cycleId: state.activeCycle!.id,
      accountId: bankAcc.id,
      type: 'EXPENSE',
      amountPaise: 220_000, // ₹2,200 (over ₹1,450 daily limit)
      category: 'Groceries',
      merchantName: 'Blinkit',
      transactionDate: state.referenceDate,
      source: 'AUTO_NOTIFICATION',
    });

    state.logTransaction({
      cycleId: state.activeCycle!.id,
      accountId: ccAcc.id,
      type: 'EXPENSE',
      amountPaise: 90_000, // ₹900
      category: 'Shopping',
      merchantName: 'Amazon',
      transactionDate: '2026-12-01',
      source: 'MANUAL',
    });
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('displays merchant summary chips, auto-captured review queue, and daily target badges', () => {
    const { getByText, getAllByText } = render(
      <ThemeProvider initialMode="dark">
        <TransactionsScreen />
      </ThemeProvider>
    );

    expect(getByText('Auto-Captured Review Queue (1)')).toBeTruthy();
    expect(getAllByText('Blinkit').length).toBeGreaterThanOrEqual(1);
    expect(getAllByText('Amazon').length).toBeGreaterThanOrEqual(1);
    expect(getByText(/Over Daily Limit/)).toBeTruthy();
  });

  it('filters by search query and confirms auto-captured transaction', () => {
    const { getByPlaceholderText, getByLabelText, queryByText } = render(
      <ThemeProvider initialMode="dark">
        <TransactionsScreen />
      </ThemeProvider>
    );

    fireEvent.changeText(
      getByPlaceholderText('Search Blinkit, Amazon, UPI, notes...'),
      'Amazon'
    );
    expect(queryByText('Groceries • HDFC Savings (UPI)')).toBeNull();

    const autoTx = usePayCycleStore
      .getState()
      .transactions.find((t) => t.source === 'AUTO_NOTIFICATION')!;
    fireEvent.press(getByLabelText(`Confirm Auto ${autoTx.id}`));

    expect(
      usePayCycleStore.getState().transactions.find((t) => t.id === autoTx.id)
        ?.source
    ).toBe('MANUAL');
  });
});

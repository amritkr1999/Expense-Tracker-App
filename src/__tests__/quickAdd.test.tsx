import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import AddTransactionModal from '../../app/modals/add-transaction';
import { ThemeProvider } from '../theme/ThemeProvider';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import { computeCycleMetrics } from '../domain/budgetEngine';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    canGoBack: () => true,
    replace: jest.fn(),
  }),
}));

describe('T-006: 3-Tap Quick-Add Transaction Modal', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
    mockBack.mockClear();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('logs ₹2,200 Blinkit expense via numeric keypad and updates Safe-to-Spend pool', () => {
    const { getByLabelText, getByText } = render(
      <ThemeProvider initialMode="dark">
        <AddTransactionModal />
      </ThemeProvider>
    );

    fireEvent.press(getByLabelText('Key 2'));
    fireEvent.press(getByLabelText('Key 2'));
    fireEvent.press(getByLabelText('Key 0'));
    fireEvent.press(getByLabelText('Key 0'));
    expect(getByText('₹2,200')).toBeTruthy();

    fireEvent.press(getByText('Blinkit'));
    fireEvent.press(getByLabelText('Log Transaction'));

    expect(mockBack).toHaveBeenCalled();
    const state = usePayCycleStore.getState();
    expect(state.transactions).toHaveLength(1);
    expect(state.transactions[0]?.merchantName).toBe('Blinkit');
    expect(state.transactions[0]?.amountPaise).toBe(220_000);

    const metrics = computeCycleMetrics({
      cycle: state.activeCycle!,
      commitments: state.commitments,
      ious: state.ious,
      transactions: state.transactions,
      accounts: state.accounts,
      referenceDate: state.referenceDate,
    });
    expect(metrics.remainingSpendablePoolPaise).toBe(4_130_000); // ₹43,500 - ₹2,200
  });
});

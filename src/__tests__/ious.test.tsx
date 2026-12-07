import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import CommitmentsScreen from '../../app/(tabs)/commitments';
import { ThemeProvider } from '../theme/ThemeProvider';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import { computeCycleMetrics } from '../domain/budgetEngine';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

describe('T-011: Personal IOU & Friend Debt Ledger', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('toggles paycheck inclusion ON/OFF and adjusts True Spendable Pool accurately', () => {
    const { getByText, getByLabelText } = render(
      <ThemeProvider initialMode="dark">
        <CommitmentsScreen />
      </ThemeProvider>
    );

    fireEvent.press(getByText('Friend IOUs'));
    expect(getByText('Rohan')).toBeTruthy();

    // Toggle Rohan (₹5,000) OFF from current paycheck -> pool rises from ₹43,500 to ₹48,500
    const toggle = getByLabelText('Deduct from current paycheck Rohan');
    fireEvent(toggle, 'valueChange', false);

    const stateAfterOff = usePayCycleStore.getState();
    const metricsOff = computeCycleMetrics({
      cycle: stateAfterOff.activeCycle!,
      commitments: stateAfterOff.commitments,
      ious: stateAfterOff.ious,
      transactions: stateAfterOff.transactions,
      accounts: stateAfterOff.accounts,
      referenceDate: stateAfterOff.referenceDate,
    });
    expect(metricsOff.trueSpendablePoolPaise).toBe(4_850_000);

    // Toggle back ON -> pool returns to ₹43,500
    fireEvent(
      getByLabelText('Deduct from current paycheck Rohan'),
      'valueChange',
      true
    );
    const stateAfterOn = usePayCycleStore.getState();
    const metricsOn = computeCycleMetrics({
      cycle: stateAfterOn.activeCycle!,
      commitments: stateAfterOn.commitments,
      ious: stateAfterOn.ious,
      transactions: stateAfterOn.transactions,
      accounts: stateAfterOn.accounts,
      referenceDate: stateAfterOn.referenceDate,
    });
    expect(metricsOn.trueSpendablePoolPaise).toBe(4_350_000);
  });

  it('records partial repayment of ₹2,000 on ₹5,000 IOU', () => {
    const { getByText, getByLabelText, getByPlaceholderText } = render(
      <ThemeProvider initialMode="dark">
        <CommitmentsScreen />
      </ThemeProvider>
    );

    fireEvent.press(getByText('Friend IOUs'));
    fireEvent.press(getByLabelText('Record Repayment Rohan'));
    fireEvent.changeText(getByPlaceholderText('₹ Max 5000'), '2000');
    fireEvent.press(getByLabelText('Confirm Repayment Rohan'));

    const rohan = usePayCycleStore
      .getState()
      .ious.find((i) => i.personName === 'Rohan')!;
    expect(rohan.paidAmountPaise).toBe(200_000);
    expect(rohan.status).toBe('PARTIAL');
    expect(getByText('₹3,000')).toBeTruthy();
  });
});

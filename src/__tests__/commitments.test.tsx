import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import CommitmentsScreen from '../../app/(tabs)/commitments';
import { ThemeProvider } from '../theme/ThemeProvider';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import { buildDueReminderItems } from '../domain/notificationScheduler';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

describe('T-010: Commitments Hub, Credit Card Tracker & Local Notifications', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('settles a bill via Mark Paid and displays current-cycle CC unbilled spend', () => {
    const state = usePayCycleStore.getState();
    const ccAcc = state.accounts.find((a) => a.type === 'CREDIT_CARD')!;
    state.logTransaction({
      cycleId: state.activeCycle!.id,
      accountId: ccAcc.id,
      type: 'EXPENSE',
      amountPaise: 300_000, // ₹3,000 active CC swipe
      category: 'Shopping',
      merchantName: 'Amazon',
      transactionDate: state.referenceDate,
    });

    const { getByLabelText, getByText } = render(
      <ThemeProvider initialMode="dark">
        <CommitmentsScreen />
      </ThemeProvider>
    );

    fireEvent.press(getByLabelText('Hub Mark Paid Gas, Electricity & Mobile/Wi-Fi'));
    expect(getByText('Paid (No Double-Count)')).toBeTruthy();

    fireEvent.press(getByText('Credit Cards'));
    expect(getByText('HDFC Millennia CC')).toBeTruthy();
    expect(getByText('₹25,000')).toBeTruthy(); // ₹22,000 prev + ₹3,000 unbilled
    expect(getByText('₹3,000')).toBeTruthy();
  });

  it('generates local due-date reminder payloads for pending commitments and open IOUs', () => {
    const state = usePayCycleStore.getState();
    const firstDue = state.commitments[0]!.dueDate;
    const beforeDueMs = new Date(`${firstDue}T00:00:00`).getTime() - 2 * 86_400_000;

    const reminders = buildDueReminderItems({
      commitments: state.commitments,
      ious: state.ious,
      nowMs: beforeDueMs,
    });

    expect(reminders.length).toBeGreaterThanOrEqual(4);
    expect(reminders.some((r) => r.title.includes('Bill Due Today'))).toBe(true);
    expect(reminders.some((r) => r.title.includes('IOU Reminder'))).toBe(true);
  });
});

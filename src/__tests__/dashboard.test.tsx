import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import DashboardScreen from '../../app/(tabs)/index';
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

describe('T-005: Home Dashboard & Safe-to-Spend Gauge', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('renders ₹1,450 left today and ₹43,500 spendable pool on benchmark Day 1', () => {
    const { getAllByText, getByText } = render(
      <ThemeProvider initialMode="dark">
        <DashboardScreen />
      </ThemeProvider>
    );

    expect(getAllByText('₹1,450').length).toBeGreaterThanOrEqual(2);
    expect(getAllByText('₹43,500').length).toBeGreaterThanOrEqual(1);
    expect(getByText('30 days to payday')).toBeTruthy();
  });

  it('settles pre-committed CC bill via Mark Paid without reducing Daily Safe-to-Spend', () => {
    const { getByLabelText, getAllByText } = render(
      <ThemeProvider initialMode="dark">
        <DashboardScreen />
      </ThemeProvider>
    );

    fireEvent.press(getByLabelText('Mark Paid Previous Month CC Bill (HDFC)'));

    // Safe-to-Spend remains ₹1,450 (no double-counting)
    expect(getAllByText('₹1,450').length).toBeGreaterThanOrEqual(2);
    const settled = usePayCycleStore
      .getState()
      .commitments.find((c) => c.type === 'CC_BILL');
    expect(settled?.status).toBe('PAID');
  });
});

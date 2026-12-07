import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import CycleSetupModal from '../../app/modals/cycle-setup';
import { ThemeProvider } from '../theme/ThemeProvider';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    canGoBack: () => true,
    replace: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
}));

describe('T-004: Paycheck & Pre-Commitment Setup Wizard', () => {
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

  it('displays live benchmark Spendable Pool (₹43,500) and Daily Limit (₹1,450)', () => {
    const { getByText } = render(
      <ThemeProvider initialMode="dark">
        <CycleSetupModal />
      </ThemeProvider>
    );

    expect(getByText('₹43,500')).toBeTruthy();
    expect(getByText('₹1,450')).toBeTruthy();
  });

  it('adds a new pre-commitment, updates live preview, and persists atomically on Save', () => {
    const { getByPlaceholderText, getByLabelText, getByText } = render(
      <ThemeProvider initialMode="dark">
        <CycleSetupModal />
      </ThemeProvider>
    );

    fireEvent.changeText(
      getByPlaceholderText('Title (e.g. Wi-Fi Bill)'),
      'Gym Membership'
    );
    fireEvent.changeText(getByPlaceholderText('₹ Amount'), '3000');
    fireEvent.press(getByLabelText('Add Pre-Commitment'));

    // Pool drops from ₹43,500 to ₹40,500; Daily drops from ₹1,450 to ₹1,350
    expect(getByText('₹40,500')).toBeTruthy();
    expect(getByText('₹1,350')).toBeTruthy();

    fireEvent.press(getByLabelText('Save Cycle'));
    expect(mockBack).toHaveBeenCalled();

    const updatedCommitments = usePayCycleStore.getState().commitments;
    expect(updatedCommitments.some((c) => c.title === 'Gym Membership')).toBe(true);
  });
});

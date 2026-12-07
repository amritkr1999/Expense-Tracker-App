import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import SettingsModal from '../../app/modals/settings';
import { ThemeProvider } from '../theme/ThemeProvider';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import {
  authenticateWithBiometrics,
  isBiometricLockEnabled,
  loadSavedThemeMode,
  setBiometricLockEnabled,
} from '../domain/securityService';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
}));

describe('T-014: Biometric App Lock & Settings Screen', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('persists biometric lock state and authenticates cleanly', async () => {
    await setBiometricLockEnabled(true);
    expect(await isBiometricLockEnabled()).toBe(true);
    expect(await authenticateWithBiometrics()).toBe(true);

    await setBiometricLockEnabled(false);
    expect(await isBiometricLockEnabled()).toBe(false);
  });

  it('renders SettingsModal and toggles Dark Mode and Biometric Lock', async () => {
    const { getByLabelText, getByText } = render(
      <ThemeProvider initialMode="dark">
        <SettingsModal />
      </ThemeProvider>
    );

    expect(getByText('Settings & Security')).toBeTruthy();

    fireEvent(getByLabelText('Toggle Dark Mode'), 'valueChange', false);
    await waitFor(async () => {
      expect(await loadSavedThemeMode()).toBe('light');
    });

    fireEvent(getByLabelText('Toggle Biometric Lock'), 'valueChange', true);
    await waitFor(async () => {
      expect(await isBiometricLockEnabled()).toBe(true);
    });
  });
});

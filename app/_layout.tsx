import '../global.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Lock } from 'lucide-react-native';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';
import { usePayCycleStore } from '../src/store/usePayCycleStore';
import { startAndroidNotificationBridge } from '../src/native/androidNotificationBridge';
import { handlePayCycleDeepLink } from '../src/domain/deepLinkParser';
import {
  authenticateWithBiometrics,
  isBiometricLockEnabled,
  loadSavedThemeMode,
} from '../src/domain/securityService';

function RootNavigator() {
  const { mode, palette, setMode } = useTheme();
  const initialize = usePayCycleStore((s) => s.initialize);
  const [isLocked, setIsLocked] = useState(false);
  const appStateRef = useRef(AppState.currentState);

  const attemptUnlock = useCallback(async () => {
    const enabled = await isBiometricLockEnabled();
    if (!enabled) {
      setIsLocked(false);
      return;
    }
    setIsLocked(true);
    const ok = await authenticateWithBiometrics();
    if (ok) {
      setIsLocked(false);
    }
  }, []);

  useEffect(() => {
    initialize();
    const stopBridge = startAndroidNotificationBridge();

    void loadSavedThemeMode().then((savedMode) => setMode(savedMode));
    void attemptUnlock();

    void Linking.getInitialURL().then((url) => {
      if (url) handlePayCycleDeepLink(url);
    });
    const linkSub = Linking.addEventListener('url', ({ url }) => {
      handlePayCycleDeepLink(url);
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextState === 'active'
      ) {
        void attemptUnlock();
      }
      appStateRef.current = nextState;
    });

    return () => {
      stopBridge();
      linkSub.remove();
      appStateSub.remove();
    };
  }, [initialize, setMode, attemptUnlock]);

  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bgCanvas },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="modals/add-transaction"
          options={{ presentation: 'modal', headerShown: false }}
        />
        <Stack.Screen
          name="modals/cycle-setup"
          options={{ presentation: 'modal', headerShown: false }}
        />
        <Stack.Screen
          name="modals/import-statement"
          options={{ presentation: 'modal', headerShown: false }}
        />
        <Stack.Screen
          name="modals/settings"
          options={{ presentation: 'modal', headerShown: false }}
        />
      </Stack>

      {isLocked && (
        <View
          style={[
            styles.lockOverlay,
            { backgroundColor: palette.bgCanvas },
          ]}
        >
          <View
            style={[
              styles.lockBadge,
              { backgroundColor: palette.cobaltSoft },
            ]}
          >
            <Lock color={palette.cobalt} size={32} />
          </View>
          <Text
            style={{
              color: palette.textPrimary,
              fontSize: 22,
              fontWeight: '800',
              marginTop: 16,
            }}
          >
            PayCycle Locked
          </Text>
          <Text
            style={{
              color: palette.textSecondary,
              fontSize: 13,
              marginTop: 6,
              marginBottom: 24,
            }}
          >
            Authenticate to view your financial ledger
          </Text>
          <Pressable
            accessibilityLabel="Unlock PayCycle"
            onPress={() => void attemptUnlock()}
            style={[styles.unlockBtn, { backgroundColor: palette.cobalt }]}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
              Unlock with Biometrics
            </Text>
          </Pressable>
        </View>
      )}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider initialMode="dark">
        <RootNavigator />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 100,
  },
  lockBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockBtn: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
  },
});

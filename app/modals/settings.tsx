import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Bell,
  FileSpreadsheet,
  Moon,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import {
  canUseBiometrics,
  isBiometricLockEnabled,
  saveThemeMode,
  setBiometricLockEnabled,
} from '../../src/domain/securityService';
import { syncLocalDueNotifications } from '../../src/domain/notificationScheduler';
import { getNativeNotificationModule } from '../../src/native/androidNotificationBridge';

export default function SettingsModal() {
  const router = useRouter();
  const { mode, palette, setMode } = useTheme();
  const { commitments, ious, resetToBenchmark } = usePayCycleStore();

  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const [enabled, supported] = await Promise.all([
        isBiometricLockEnabled(),
        canUseBiometrics(),
      ]);
      setBiometricEnabled(enabled);
      setBiometricSupported(supported);
    })();
  }, []);

  const handleToggleTheme = (isDark: boolean) => {
    const next = isDark ? 'dark' : 'light';
    setMode(next);
    void saveThemeMode(next);
  };

  const handleToggleBiometric = async (next: boolean) => {
    if (next && !biometricSupported) {
      Alert.alert(
        'Biometrics Unavailable',
        'No Face ID or Fingerprint enrolled on this device.'
      );
      return;
    }
    await setBiometricLockEnabled(next);
    setBiometricEnabled(next);
    setFeedback(
      next
        ? 'Biometric App Lock enabled.'
        : 'Biometric App Lock disabled.'
    );
  };

  const handleResetBenchmark = () => {
    Alert.alert(
      'Reset to Benchmark Dataset?',
      'This replaces current data with the ₹1,00,000 benchmark scenario.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            resetToBenchmark();
            setFeedback('Restored ₹1,00,000 benchmark dataset.');
          },
        },
      ]
    );
  };

  const handleAndroidNotificationSettings = async () => {
    const mod = getNativeNotificationModule();
    if (!mod?.openNotificationListenerSettings) {
      Alert.alert(
        'Android Only',
        'NotificationListenerService runs on native Android dev/release builds.'
      );
      return;
    }
    await mod.openNotificationListenerSettings();
  };

  const handleSyncNotifications = async () => {
    const res = await syncLocalDueNotifications({ commitments, ious });
    setFeedback(
      res.granted
        ? `Scheduled ${res.scheduledCount} due-date notification(s).`
        : 'Notification permission denied.'
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      <View
        style={[
          styles.header,
          { backgroundColor: palette.bgCard, borderBottomColor: palette.border },
        ]}
      >
        <Pressable
          accessibilityLabel="Close Settings"
          onPress={() => router.back()}
          style={{ padding: 6 }}
        >
          <X color={palette.textSecondary} size={22} />
        </Pressable>
        <Text style={{ color: palette.textPrimary, fontSize: 16, fontWeight: '700' }}>
          Settings & Security
        </Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {feedback ? (
          <Text style={{ color: palette.emerald, fontSize: 12, fontWeight: '600' }}>
            {feedback}
          </Text>
        ) : null}

        {/* Appearance */}
        <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
          APPEARANCE
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              {mode === 'dark' ? (
                <Moon color={palette.cobalt} size={18} />
              ) : (
                <Sun color={palette.amber} size={18} />
              )}
              <View>
                <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
                  Dark Mode
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                  Calm high-contrast FinTech theme
                </Text>
              </View>
            </View>
            <Switch
              accessibilityLabel="Toggle Dark Mode"
              value={mode === 'dark'}
              onValueChange={handleToggleTheme}
            />
          </View>
        </View>

        {/* Security */}
        <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
          PRIVACY & SECURITY
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <ShieldCheck color={palette.emerald} size={18} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
                  Biometric App Lock
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                  Require Face ID / Fingerprint to open PayCycle
                </Text>
              </View>
            </View>
            <Switch
              accessibilityLabel="Toggle Biometric Lock"
              value={biometricEnabled}
              onValueChange={handleToggleBiometric}
            />
          </View>
        </View>

        {/* Ingestion & Notifications */}
        <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
          AUTOMATION & ALERTS
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <Pressable
            onPress={() => router.push('/modals/import-statement')}
            style={[styles.navRow, { borderBottomColor: palette.border }]}
          >
            <FileSpreadsheet color={palette.cobalt} size={18} />
            <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '600', flex: 1 }}>
              CSV Importer & iOS Shortcuts Guide
            </Text>
          </Pressable>

          {Platform.OS === 'android' && (
            <Pressable
              onPress={handleAndroidNotificationSettings}
              style={[styles.navRow, { borderBottomColor: palette.border }]}
            >
              <Smartphone color={palette.emerald} size={18} />
              <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '600', flex: 1 }}>
                Android Notification Listener Permission
              </Text>
            </Pressable>
          )}

          <Pressable
            accessibilityLabel="Sync Due Reminders"
            onPress={handleSyncNotifications}
            style={styles.navRowNoBorder}
          >
            <Bell color={palette.amber} size={18} />
            <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '600', flex: 1 }}>
              Schedule Local Due-Date Reminders
            </Text>
          </Pressable>
        </View>

        {/* Data Management */}
        <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
          DATA & BENCHMARK
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <Pressable
            accessibilityLabel="Reset Benchmark Data"
            onPress={handleResetBenchmark}
            style={styles.navRowNoBorder}
          >
            <RotateCcw color={palette.rose} size={18} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.rose, fontSize: 14, fontWeight: '700' }}>
                Reset to ₹1,00,000 Benchmark Dataset
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Restores default cycle, commitments, IOUs & sample SIPs
              </Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 40,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginTop: 6,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  navRowNoBorder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
});

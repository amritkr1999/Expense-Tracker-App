import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BarChart } from 'react-native-gifted-charts';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import {
  Award,
  Download,
  FileText,
  PlusCircle,
  RotateCcw,
  Share2,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import { computeCycleMetrics } from '../../src/domain/budgetEngine';
import { CurrencyText } from '../../src/components/CurrencyText';
import { getDb } from '../../src/db/client';
import {
  exportDatabaseToJson,
  exportTransactionsToCsv,
  restoreDatabaseFromJson,
} from '../../src/domain/backupService';
import { buildCycleSummaryHtml } from '../../src/domain/pdfReport';

export default function SummaryScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const {
    activeCycle,
    accounts,
    commitments,
    ious,
    transactions,
    referenceDate,
    refresh,
  } = usePayCycleStore();

  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const metrics = useMemo(() => {
    if (!activeCycle) return null;
    return computeCycleMetrics({
      cycle: activeCycle,
      commitments,
      ious,
      transactions,
      accounts,
      referenceDate,
    });
  }, [activeCycle, commitments, ious, transactions, accounts, referenceDate]);

  const sipCommittedPaise = useMemo(
    () =>
      commitments
        .filter((c) => c.type === 'SIP' && c.status !== 'SKIPPED')
        .reduce((sum, c) => sum + c.amountPaise, 0),
    [commitments]
  );

  const barData = useMemo(() => {
    if (!metrics) return [];
    const recentDays = [...metrics.dailySummaries].slice(0, 7).reverse();
    return recentDays.map((d) => ({
      value: Math.round(d.discretionarySpentPaise / 100),
      label: d.date.slice(5),
      frontColor: d.isWithinTarget ? palette.emerald : palette.rose,
    }));
  }, [metrics, palette]);

  const handleExportPdf = async () => {
    if (!activeCycle || !metrics) return;
    try {
      const html = buildCycleSummaryHtml({
        cycle: activeCycle,
        metrics,
        commitments,
        transactions,
      });
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Share PayCycle Summary PDF',
        });
      }
      setStatusMessage('PDF report generated successfully.');
    } catch {
      Alert.alert('PDF Export Error', 'Unable to generate PDF on this device.');
    }
  };

  const handleExportJson = async () => {
    try {
      const db = getDb();
      const json = exportDatabaseToJson(db);
      const path = `${FileSystem.cacheDirectory ?? ''}paycycle-backup-${referenceDate}.json`;
      await FileSystem.writeAsStringAsync(path, json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, {
          mimeType: 'application/json',
          dialogTitle: 'Export PayCycle Backup JSON',
        });
      }
      setStatusMessage('Full JSON backup exported.');
    } catch {
      Alert.alert('Backup Error', 'Unable to export JSON backup.');
    }
  };

  const handleRestoreJson = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const db = getDb();
      const restored = restoreDatabaseFromJson(db, content);
      refresh();
      setStatusMessage(
        `Restored ${restored.restoredCounts.transactions ?? 0} transactions & ${restored.restoredCounts.paycheckCycles ?? 0} cycle(s).`
      );
    } catch (err) {
      Alert.alert(
        'Restore Failed',
        err instanceof Error ? err.message : 'Invalid backup file.'
      );
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = exportTransactionsToCsv(transactions, accounts);
      const path = `${FileSystem.cacheDirectory ?? ''}paycycle-ledger-${referenceDate}.csv`;
      await FileSystem.writeAsStringAsync(path, csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, {
          mimeType: 'text/csv',
          dialogTitle: 'Export Transactions CSV',
        });
      }
      setStatusMessage('Transactions CSV exported.');
    } catch {
      Alert.alert('CSV Error', 'Unable to export CSV.');
    }
  };

  if (!activeCycle || !metrics) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
        <View style={{ padding: 20 }}>
          <Text style={{ color: palette.textPrimary, fontSize: 18 }}>
            No active cycle found.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const effectiveSavingsPaise =
    sipCommittedPaise + Math.max(0, metrics.remainingSpendablePoolPaise);
  const savingsRatePct =
    metrics.totalIncomePaise > 0
      ? Math.round((effectiveSavingsPaise / metrics.totalIncomePaise) * 100)
      : 0;

  const scorecardStatus =
    metrics.remainingSpendablePoolPaise >= 0 ? 'On Track' : 'Over Budget';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      <View style={styles.header}>
        <Text style={{ color: palette.textPrimary, fontSize: 20, fontWeight: '800' }}>
          Cycle Summary & Backup
        </Text>
        <Pressable
          accessibilityLabel="Start Next Paycheck Cycle"
          onPress={() => router.push('/modals/cycle-setup?mode=new')}
          style={[styles.newCycleBtn, { backgroundColor: palette.cobaltSoft }]}
        >
          <PlusCircle color={palette.cobalt} size={15} />
          <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '700' }}>
            New Cycle
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {statusMessage ? (
          <Text style={{ color: palette.emerald, fontSize: 12, fontWeight: '600' }}>
            {statusMessage}
          </Text>
        ) : null}

        {/* End-of-Cycle Scorecard */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <View style={styles.scoreHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Award
                color={
                  metrics.remainingSpendablePoolPaise >= 0
                    ? palette.emerald
                    : palette.rose
                }
                size={20}
              />
              <Text style={{ color: palette.textPrimary, fontSize: 16, fontWeight: '800' }}>
                Cycle Scorecard
              </Text>
            </View>
            <View
              style={[
                styles.badge,
                {
                  backgroundColor:
                    metrics.remainingSpendablePoolPaise >= 0
                      ? palette.emeraldSoft
                      : palette.roseSoft,
                },
              ]}
            >
              <Text
                style={{
                  color:
                    metrics.remainingSpendablePoolPaise >= 0
                      ? palette.emerald
                      : palette.rose,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                {scorecardStatus} ({savingsRatePct}% saved)
              </Text>
            </View>
          </View>

          <View style={styles.metricsGrid}>
            <View style={styles.metricCell}>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Total Income
              </Text>
              <CurrencyText
                paise={metrics.totalIncomePaise}
                style={{ fontSize: 15, fontWeight: '700', marginTop: 2 }}
              />
            </View>
            <View style={styles.metricCell}>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Pre-Committed
              </Text>
              <CurrencyText
                paise={metrics.totalCommitmentsPaise}
                tone="cobalt"
                style={{ fontSize: 15, fontWeight: '700', marginTop: 2 }}
              />
            </View>
            <View style={styles.metricCell}>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Discretionary Spent
              </Text>
              <CurrencyText
                paise={metrics.discretionarySpentTotalPaise}
                tone="amber"
                style={{ fontSize: 15, fontWeight: '700', marginTop: 2 }}
              />
            </View>
            <View style={styles.metricCell}>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Remaining Pool
              </Text>
              <CurrencyText
                paise={metrics.remainingSpendablePoolPaise}
                tone={
                  metrics.remainingSpendablePoolPaise >= 0 ? 'emerald' : 'rose'
                }
                style={{ fontSize: 15, fontWeight: '700', marginTop: 2 }}
              />
            </View>
          </View>
        </View>

        {/* Daily Pace Bar Chart */}
        {barData.length > 0 && (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.bgCard, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
              Daily Pace vs. Limit (₹{Math.round(metrics.initialDailyLimitPaise / 100)}/day)
            </Text>
            <BarChart
              data={barData}
              barWidth={24}
              spacing={16}
              roundedTop
              xAxisThickness={1}
              yAxisThickness={0}
              xAxisColor={palette.border}
              yAxisTextStyle={{ color: palette.textMuted, fontSize: 10 }}
              xAxisLabelTextStyle={{ color: palette.textMuted, fontSize: 10 }}
              noOfSections={3}
              height={140}
              showReferenceLine1
              referenceLine1Position={Math.round(
                metrics.initialDailyLimitPaise / 100
              )}
              referenceLine1Config={{
                color: palette.cobalt,
                dashWidth: 4,
                dashGap: 4,
              }}
            />
          </View>
        )}

        {/* Top Categories */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
            Category Breakdown
          </Text>
          {metrics.categoryTotals.length === 0 ? (
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              No discretionary categories recorded yet.
            </Text>
          ) : (
            metrics.categoryTotals.map((cat) => {
              const pct =
                metrics.discretionarySpentTotalPaise > 0
                  ? Math.round(
                      (cat.totalPaise / metrics.discretionarySpentTotalPaise) * 100
                    )
                  : 0;
              return (
                <View key={cat.category} style={{ gap: 4 }}>
                  <View style={styles.catRow}>
                    <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '600' }}>
                      {cat.category} ({cat.count})
                    </Text>
                    <CurrencyText
                      paise={cat.totalPaise}
                      style={{ fontSize: 13, fontWeight: '700' }}
                    />
                  </View>
                  <View
                    style={[
                      styles.progressTrack,
                      { backgroundColor: palette.bgElevated },
                    ]}
                  >
                    <View
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        backgroundColor: palette.cobalt,
                      }}
                    />
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* Export & Backup Actions */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
            Reports & Local Backup
          </Text>

          <View style={styles.actionsGrid}>
            <Pressable
              accessibilityLabel="Export PDF Report"
              onPress={handleExportPdf}
              style={[
                styles.actionTile,
                { backgroundColor: palette.bgElevated, borderColor: palette.border },
              ]}
            >
              <FileText color={palette.rose} size={18} />
              <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                Export PDF Report
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Export CSV Ledger"
              onPress={handleExportCsv}
              style={[
                styles.actionTile,
                { backgroundColor: palette.bgElevated, borderColor: palette.border },
              ]}
            >
              <Share2 color={palette.amber} size={18} />
              <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                Export CSV Ledger
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Export JSON Backup"
              onPress={handleExportJson}
              style={[
                styles.actionTile,
                { backgroundColor: palette.bgElevated, borderColor: palette.border },
              ]}
            >
              <Download color={palette.cobalt} size={18} />
              <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                Backup JSON
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Restore JSON Backup"
              onPress={handleRestoreJson}
              style={[
                styles.actionTile,
                { backgroundColor: palette.bgElevated, borderColor: palette.border },
              ]}
            >
              <RotateCcw color={palette.emerald} size={18} />
              <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                Restore JSON
              </Text>
            </Pressable>
          </View>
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
    paddingTop: 12,
    paddingBottom: 8,
  },
  newCycleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 96,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  scoreHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricCell: {
    width: '46%',
  },
  catRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionTile: {
    width: '48%',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

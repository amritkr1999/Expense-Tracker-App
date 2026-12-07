import React, { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Settings,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import { computeCycleMetrics } from '../../src/domain/budgetEngine';
import { SafeSpendGauge } from '../../src/components/SafeSpendGauge';
import { StackedSalaryBar } from '../../src/components/StackedSalaryBar';
import { CurrencyText } from '../../src/components/CurrencyText';

export default function DashboardScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const {
    activeCycle,
    commitments,
    ious,
    transactions,
    accounts,
    referenceDate,
    markCommitmentPaid,
  } = usePayCycleStore();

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

  const pendingCommitments = useMemo(
    () => commitments.filter((c) => c.status === 'PENDING'),
    [commitments]
  );

  const primaryBankAccount = useMemo(
    () => accounts.find((a) => a.type === 'BANK' && !a.isArchived) ?? accounts[0],
    [accounts]
  );

  const recentTransactions = useMemo(
    () => transactions.slice(0, 5),
    [transactions]
  );

  if (!activeCycle || !metrics) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
        <View style={styles.emptyWrap}>
          <Text style={{ color: palette.textPrimary, fontSize: 18, fontWeight: '700' }}>
            Welcome to PayCycle
          </Text>
          <Pressable
            onPress={() => router.push('/modals/cycle-setup?mode=new')}
            style={[styles.setupBtn, { backgroundColor: palette.cobalt }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
              Set Up Paycheck Cycle
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header Bar */}
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.textPrimary, fontSize: 20, fontWeight: '800' }}>
              {activeCycle.title}
            </Text>
            <View style={[styles.countdownPill, { backgroundColor: palette.cobaltSoft }]}>
              <Calendar color={palette.cobalt} size={13} />
              <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '700' }}>
                {metrics.daysUntilPayday} days to payday
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityLabel="Configure Paycheck Cycle"
              onPress={() => router.push('/modals/cycle-setup')}
              style={[
                styles.headerIconBtn,
                { backgroundColor: palette.bgCard, borderColor: palette.border },
              ]}
            >
              <SlidersHorizontal color={palette.textSecondary} size={18} />
            </Pressable>
            <Pressable
              accessibilityLabel="Open Settings"
              onPress={() => router.push('/modals/settings')}
              style={[
                styles.headerIconBtn,
                { backgroundColor: palette.bgCard, borderColor: palette.border },
              ]}
            >
              <Settings color={palette.textSecondary} size={18} />
            </Pressable>
          </View>
        </View>

        {/* Animated Safe-to-Spend Gauge */}
        <SafeSpendGauge
          todayRemainingPaise={metrics.todayRemainingPaise}
          todayBudgetLimitPaise={metrics.todayBudgetLimitPaise}
          projectedTomorrowLimitPaise={metrics.projectedTomorrowLimitPaise}
          remainingPoolPaise={metrics.remainingSpendablePoolPaise}
          health={metrics.health}
          isOverCommitted={metrics.isOverCommitted}
        />

        {/* Stacked Salary Allocation Bar */}
        <StackedSalaryBar
          totalIncomePaise={metrics.totalIncomePaise}
          totalCommitmentsPaise={metrics.totalCommitmentsPaise}
          discretionarySpentPaise={metrics.discretionarySpentTotalPaise}
          remainingPoolPaise={metrics.remainingSpendablePoolPaise}
        />

        {/* Current Cycle Unbilled Credit Card Alert */}
        {metrics.unbilledCreditCardSpendPaise > 0 && (
          <View
            style={[
              styles.ccStrip,
              { backgroundColor: palette.bgCard, borderColor: palette.border },
            ]}
          >
            <CreditCard color={palette.amber} size={18} />
            <Text style={{ color: palette.textSecondary, fontSize: 13, flex: 1 }}>
              Current-cycle CC spend (deducted from pool)
            </Text>
            <CurrencyText
              paise={metrics.unbilledCreditCardSpendPaise}
              tone="amber"
              style={{ fontSize: 14, fontWeight: '700' }}
            />
          </View>
        )}

        {/* Urgent Pre-Committed Bills Strip */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            PENDING COMMITMENTS ({pendingCommitments.length})
          </Text>
          <Pressable onPress={() => router.push('/(tabs)/commitments')}>
            <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '600' }}>
              Manage All
            </Text>
          </Pressable>
        </View>

        {pendingCommitments.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: palette.bgCard, borderColor: palette.border },
            ]}
          >
            <CheckCircle2 color={palette.emerald} size={18} />
            <Text style={{ color: palette.textSecondary, fontSize: 13 }}>
              All pre-committed bills for this cycle are settled!
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {pendingCommitments.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.billCard,
                  { backgroundColor: palette.bgCard, borderColor: palette.border },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    color: palette.textPrimary,
                    fontSize: 13,
                    fontWeight: '700',
                  }}
                >
                  {item.title}
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}>
                  Due {item.dueDate}
                </Text>
                <CurrencyText
                  paise={item.amountPaise}
                  style={{ fontSize: 17, fontWeight: '800', marginVertical: 8 }}
                />
                <Pressable
                  accessibilityLabel={`Mark Paid ${item.title}`}
                  onPress={() => {
                    if (primaryBankAccount) {
                      markCommitmentPaid(item.id, primaryBankAccount.id);
                    }
                  }}
                  style={[
                    styles.markPaidBtn,
                    { backgroundColor: palette.emeraldSoft },
                  ]}
                >
                  <Text
                    style={{
                      color: palette.emerald,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    Mark Paid
                  </Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        )}

        {/* Recent Orders Feed */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            RECENT ORDERS & ACTIVITY
          </Text>
          <Pressable
            onPress={() => router.push('/(tabs)/transactions')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '600' }}>
              View All
            </Text>
            <ArrowRight color={palette.cobalt} size={13} />
          </Pressable>
        </View>

        <View
          style={[
            styles.cardList,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          {recentTransactions.length === 0 ? (
            <Text style={{ color: palette.textMuted, fontSize: 13, padding: 14 }}>
              No orders logged yet. Tap + to log Blinkit, Amazon, Swiggy, or UPI spend.
            </Text>
          ) : (
            recentTransactions.map((tx, idx) => (
              <View
                key={tx.id}
                style={[
                  styles.txRow,
                  idx < recentTransactions.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: palette.border,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: palette.textPrimary,
                      fontSize: 14,
                      fontWeight: '700',
                    }}
                  >
                    {tx.merchantName}
                  </Text>
                  <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}>
                    {tx.category} • {tx.transactionDate.slice(0, 10)}
                    {tx.isDiscretionary === 0 ? ' • Pre-Committed' : ''}
                  </Text>
                </View>
                <CurrencyText
                  paise={tx.type === 'INCOME' ? tx.amountPaise : -tx.amountPaise}
                  showPlusSign={tx.type === 'INCOME'}
                  tone={tx.type === 'INCOME' ? 'emerald' : 'default'}
                  style={{ fontSize: 15, fontWeight: '700' }}
                />
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 96,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  setupBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countdownPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 6,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ccStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  billCard: {
    width: 170,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  markPaidBtn: {
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  cardList: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});

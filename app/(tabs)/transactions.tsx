import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Check,
  FileSpreadsheet,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import { computeCycleMetrics, extractIsoDate } from '../../src/domain/budgetEngine';
import { CurrencyText } from '../../src/components/CurrencyText';

type ModeFilter = 'ALL' | 'BANK' | 'CREDIT_CARD' | 'CASH';

export default function TransactionsScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const {
    activeCycle,
    accounts,
    commitments,
    ious,
    transactions,
    referenceDate,
    deleteTransaction,
    updateTransaction,
  } = usePayCycleStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<ModeFilter>('ALL');
  const [selectedMerchant, setSelectedMerchant] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const accountMap = useMemo(() => {
    const map = new Map<number, (typeof accounts)[number]>();
    for (const acc of accounts) map.set(acc.id, acc);
    return map;
  }, [accounts]);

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

  const autoCapturedQueue = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.source === 'AUTO_NOTIFICATION' ||
          t.source === 'AUTO_SMS' ||
          t.source === 'IOS_SHORTCUT'
      ),
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (modeFilter !== 'ALL') {
        const acc = accountMap.get(tx.accountId);
        if (!acc || acc.type !== modeFilter) return false;
      }
      if (selectedMerchant && tx.merchantName !== selectedMerchant) {
        return false;
      }
      if (selectedCategory && tx.category !== selectedCategory) {
        return false;
      }
      if (q) {
        const matches =
          tx.merchantName.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          (tx.note ?? '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [
    transactions,
    modeFilter,
    selectedMerchant,
    selectedCategory,
    searchQuery,
    accountMap,
  ]);

  const dailyGroups = useMemo(() => {
    const byDate = new Map<string, typeof filteredTransactions>();
    for (const tx of filteredTransactions) {
      const dateKey = extractIsoDate(tx.transactionDate);
      const arr = byDate.get(dateKey) ?? [];
      arr.push(tx);
      byDate.set(dateKey, arr);
    }

    const dailyLimit = metrics?.initialDailyLimitPaise ?? 0;
    const todayLimit = metrics?.todayBudgetLimitPaise ?? dailyLimit;

    return Array.from(byDate.entries())
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([date, list]) => {
        const discretionarySpent = list
          .filter((t) => t.isDiscretionary === 1 && t.type !== 'INCOME')
          .reduce((sum, t) => sum + t.amountPaise, 0);
        const limitForDay = date === referenceDate ? todayLimit : dailyLimit;
        return {
          date,
          list,
          discretionarySpent,
          limitForDay,
          isWithinTarget: discretionarySpent <= limitForDay,
        };
      });
  }, [filteredTransactions, metrics, referenceDate]);

  const categoriesPresent = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) set.add(tx.category);
    return Array.from(set);
  }, [transactions]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={{ color: palette.textPrimary, fontSize: 20, fontWeight: '800' }}>
            Orders & Ledger
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 12 }}>
            {filteredTransactions.length} entries in cycle
          </Text>
        </View>
        <Pressable
          accessibilityLabel="Import Statement CSV"
          onPress={() => router.push('/modals/import-statement')}
          style={[
            styles.importBtn,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <FileSpreadsheet color={palette.cobalt} size={16} />
          <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '700' }}>
            Import CSV
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Auto-Captured Review Queue */}
        {autoCapturedQueue.length > 0 && (
          <View
            style={[
              styles.reviewBanner,
              {
                backgroundColor: palette.cobaltSoft,
                borderColor: palette.cobalt,
              },
            ]}
          >
            <View style={styles.reviewHeader}>
              <Sparkles color={palette.cobalt} size={16} />
              <Text
                style={{
                  color: palette.cobalt,
                  fontSize: 13,
                  fontWeight: '700',
                  flex: 1,
                }}
              >
                Auto-Captured Review Queue ({autoCapturedQueue.length})
              </Text>
            </View>
            {autoCapturedQueue.slice(0, 3).map((item) => (
              <View
                key={item.id}
                style={[
                  styles.reviewRow,
                  { borderTopColor: palette.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: palette.textPrimary,
                      fontSize: 13,
                      fontWeight: '700',
                    }}
                  >
                    {item.merchantName} • {item.source}
                  </Text>
                  <CurrencyText
                    paise={item.amountPaise}
                    tone="amber"
                    style={{ fontSize: 12, fontWeight: '700' }}
                  />
                </View>
                <Pressable
                  accessibilityLabel={`Confirm Auto ${item.id}`}
                  onPress={() => updateTransaction(item.id, { source: 'MANUAL' })}
                  style={[
                    styles.reviewAction,
                    { backgroundColor: palette.emeraldSoft },
                  ]}
                >
                  <Check color={palette.emerald} size={15} />
                </Pressable>
                <Pressable
                  accessibilityLabel={`Dismiss Auto ${item.id}`}
                  onPress={() => deleteTransaction(item.id)}
                  style={[
                    styles.reviewAction,
                    { backgroundColor: palette.roseSoft },
                  ]}
                >
                  <Trash2 color={palette.rose} size={15} />
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* Search Input */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <Search color={palette.textMuted} size={17} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search Blinkit, Amazon, UPI, notes..."
            placeholderTextColor={palette.textMuted}
            style={{ flex: 1, color: palette.textPrimary, fontSize: 14 }}
          />
        </View>

        {/* Payment Mode Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {(
            [
              { key: 'ALL', label: 'All Modes' },
              { key: 'BANK', label: 'UPI / Bank' },
              { key: 'CREDIT_CARD', label: 'Credit Card' },
              { key: 'CASH', label: 'Cash' },
            ] as { key: ModeFilter; label: string }[]
          ).map((m) => {
            const active = modeFilter === m.key;
            return (
              <Pressable
                key={m.key}
                onPress={() => setModeFilter(m.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.cobaltSoft : palette.bgCard,
                    borderColor: active ? palette.cobalt : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.cobalt : palette.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Merchant Summary Chips */}
        {metrics && metrics.merchantTotals.length > 0 && (
          <View>
            <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>
              MERCHANT TOTALS
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, marginTop: 6 }}
            >
              {metrics.merchantTotals.map((m) => {
                const active = selectedMerchant === m.merchantName;
                return (
                  <Pressable
                    key={m.merchantName}
                    onPress={() =>
                      setSelectedMerchant(active ? null : m.merchantName)
                    }
                    style={[
                      styles.merchantChip,
                      {
                        backgroundColor: active
                          ? palette.emeraldSoft
                          : palette.bgCard,
                        borderColor: active ? palette.emerald : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? palette.emerald : palette.textPrimary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {m.merchantName}
                    </Text>
                    <CurrencyText
                      paise={m.totalPaise}
                      tone={active ? 'emerald' : 'secondary'}
                      style={{ fontSize: 12, fontWeight: '700' }}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Category Filter Chips */}
        {categoriesPresent.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {categoriesPresent.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setSelectedCategory(active ? null : cat)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active
                        ? palette.amberSoft
                        : palette.bgElevated,
                      borderColor: active ? palette.amber : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? palette.amber : palette.textSecondary,
                      fontSize: 11,
                      fontWeight: '600',
                    }}
                  >
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* Daily Grouped Ledger */}
        {dailyGroups.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: palette.bgCard, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.textMuted, fontSize: 14 }}>
              No matching transactions found.
            </Text>
          </View>
        ) : (
          dailyGroups.map((group) => (
            <View
              key={group.date}
              style={[
                styles.dayCard,
                { backgroundColor: palette.bgCard, borderColor: palette.border },
              ]}
            >
              <View
                style={[styles.dayHeader, { borderBottomColor: palette.border }]}
              >
                <Text
                  style={{
                    color: palette.textPrimary,
                    fontSize: 13,
                    fontWeight: '700',
                  }}
                >
                  {group.date}
                </Text>
                <View
                  style={[
                    styles.targetBadge,
                    {
                      backgroundColor: group.isWithinTarget
                        ? palette.emeraldSoft
                        : palette.roseSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: group.isWithinTarget
                        ? palette.emerald
                        : palette.rose,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    {group.isWithinTarget ? 'Within Target' : 'Over Daily Limit'}
                    {' • '}
                    <CurrencyText
                      paise={group.discretionarySpent}
                      tone={group.isWithinTarget ? 'emerald' : 'rose'}
                      style={{ fontSize: 11, fontWeight: '700' }}
                    />
                  </Text>
                </View>
              </View>

              {group.list.map((tx, idx) => {
                const acc = accountMap.get(tx.accountId);
                return (
                  <View
                    key={tx.id}
                    style={[
                      styles.txRow,
                      idx < group.list.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: palette.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text
                        style={{
                          color: palette.textPrimary,
                          fontSize: 14,
                          fontWeight: '700',
                        }}
                      >
                        {tx.merchantName}
                      </Text>
                      <Text
                        style={{
                          color: palette.textMuted,
                          fontSize: 11,
                          marginTop: 2,
                        }}
                      >
                        {tx.category} • {acc?.name ?? 'Account'}
                        {tx.isDiscretionary === 0 ? ' • Ring-fenced' : ''}
                      </Text>
                      {tx.note ? (
                        <Text
                          style={{
                            color: palette.textSecondary,
                            fontSize: 11,
                            marginTop: 2,
                          }}
                        >
                          {tx.note}
                        </Text>
                      ) : null}
                    </View>

                    <CurrencyText
                      paise={
                        tx.type === 'INCOME' ? tx.amountPaise : -tx.amountPaise
                      }
                      showPlusSign={tx.type === 'INCOME'}
                      tone={tx.type === 'INCOME' ? 'emerald' : 'default'}
                      style={{ fontSize: 14, fontWeight: '700', marginRight: 8 }}
                    />

                    <Pressable
                      accessibilityLabel={`Delete transaction ${tx.id}`}
                      onPress={() => deleteTransaction(tx.id)}
                      style={{ padding: 6 }}
                    >
                      <Trash2 color={palette.textMuted} size={15} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))
        )}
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
    paddingBottom: 10,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 96,
  },
  reviewBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  reviewAction: {
    padding: 8,
    borderRadius: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  merchantChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  emptyCard: {
    padding: 24,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  dayCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  targetBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});

import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertTriangle,
  Check,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import { Commitment } from '../../src/db/schema';
import { computeCycleMetrics } from '../../src/domain/budgetEngine';
import { CurrencyText } from '../../src/components/CurrencyText';
import {
  paiseToRupeeInput,
  parseRupeeInputToPaise,
} from '../../src/utils/currency';

const COMMITMENT_TYPES: { key: Commitment['type']; label: string }[] = [
  { key: 'CC_BILL', label: 'CC Bill' },
  { key: 'UTILITY', label: 'Utilities' },
  { key: 'SIP', label: 'SIP' },
  { key: 'RENT_EMI', label: 'Rent/EMI' },
  { key: 'OTHER', label: 'Other' },
];

interface DraftCommitment {
  localKey: string;
  id?: number;
  title: string;
  type: Commitment['type'];
  amountText: string;
  dueDate: string;
  isRecurring: number;
  linkedAccountId: number | null;
}

function defaultDates(): { start: string; end: string } {
  const start = new Date().toISOString().slice(0, 10);
  const d = new Date(`${start}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 29);
  return { start, end: d.toISOString().slice(0, 10) };
}

export default function CycleSetupModal() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const isNewCycle = params.mode === 'new';

  const { palette } = useTheme();
  const {
    activeCycle,
    commitments,
    ious,
    accounts,
    referenceDate,
    saveCycleAndCommitments,
  } = usePayCycleStore();

  const defaults = defaultDates();
  const initialCycle = !isNewCycle ? activeCycle : null;

  const [title, setTitle] = useState(
    initialCycle?.title ?? 'Monthly Paycheck Cycle'
  );
  const [startDate, setStartDate] = useState(
    initialCycle?.startDate ?? defaults.start
  );
  const [endDate, setEndDate] = useState(
    initialCycle?.endDate ?? defaults.end
  );
  const [salaryText, setSalaryText] = useState(
    initialCycle ? paiseToRupeeInput(initialCycle.baseSalaryPaise) : '100000'
  );
  const [extraText, setExtraText] = useState(
    initialCycle ? paiseToRupeeInput(initialCycle.extraIncomePaise) : ''
  );
  const [rolloverText, setRolloverText] = useState(
    initialCycle ? paiseToRupeeInput(initialCycle.rolloverPaise) : ''
  );

  const [draftCommitments, setDraftCommitments] = useState<DraftCommitment[]>(
    () => {
      if (!isNewCycle && commitments.length > 0) {
        return commitments.map((c) => ({
          localKey: `c_${c.id}`,
          id: c.id,
          title: c.title,
          type: c.type,
          amountText: paiseToRupeeInput(c.amountPaise),
          dueDate: c.dueDate,
          isRecurring: c.isRecurring,
          linkedAccountId: c.linkedAccountId,
        }));
      }
      // Pre-fill recurring templates when starting a new cycle
      return commitments
        .filter((c) => c.isRecurring === 1)
        .map((c, idx) => ({
          localKey: `rec_${idx}_${Date.now()}`,
          title: c.title,
          type: c.type,
          amountText: paiseToRupeeInput(c.amountPaise),
          dueDate: defaults.start,
          isRecurring: 1,
          linkedAccountId: c.linkedAccountId,
        }));
    }
  );

  // Inline new commitment draft
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newType, setNewType] = useState<Commitment['type']>('UTILITY');

  const previewMetrics = useMemo(() => {
    const baseSalaryPaise = parseRupeeInputToPaise(salaryText);
    const extraIncomePaise = parseRupeeInputToPaise(extraText);
    const rolloverPaise = parseRupeeInputToPaise(rolloverText);

    const simulatedCycle = {
      id: initialCycle?.id ?? -1,
      title,
      startDate,
      endDate,
      baseSalaryPaise,
      extraIncomePaise,
      rolloverPaise,
      status: 'ACTIVE' as const,
      createdAt: '',
    };

    const simulatedCommitments: Commitment[] = draftCommitments.map((d, i) => ({
      id: d.id ?? i + 1,
      cycleId: simulatedCycle.id,
      title: d.title,
      type: d.type,
      amountPaise: parseRupeeInputToPaise(d.amountText),
      dueDate: d.dueDate,
      status: 'PENDING',
      isRecurring: d.isRecurring,
      linkedAccountId: d.linkedAccountId,
      settledTransactionId: null,
      createdAt: '',
    }));

    return computeCycleMetrics({
      cycle: simulatedCycle,
      commitments: simulatedCommitments,
      ious: initialCycle ? ious : [],
      transactions: [],
      accounts,
      referenceDate: startDate,
    });
  }, [
    salaryText,
    extraText,
    rolloverText,
    title,
    startDate,
    endDate,
    draftCommitments,
    initialCycle,
    ious,
    accounts,
  ]);

  const handleAddDraftCommitment = () => {
    const amountPaise = parseRupeeInputToPaise(newAmount);
    if (!newTitle.trim() || amountPaise <= 0) {
      Alert.alert('Missing Details', 'Enter a bill title and positive amount.');
      return;
    }
    const ccAcc = accounts.find((a) => a.type === 'CREDIT_CARD');
    const bankAcc = accounts.find((a) => a.type === 'BANK');
    setDraftCommitments((prev) => [
      ...prev,
      {
        localKey: `new_${Date.now()}_${Math.random()}`,
        title: newTitle.trim(),
        type: newType,
        amountText: paiseToRupeeInput(amountPaise),
        dueDate: startDate,
        isRecurring: 1,
        linkedAccountId:
          newType === 'CC_BILL' ? ccAcc?.id ?? null : bankAcc?.id ?? null,
      },
    ]);
    setNewTitle('');
    setNewAmount('');
  };

  const handleRemoveDraft = (localKey: string) => {
    setDraftCommitments((prev) => prev.filter((item) => item.localKey !== localKey));
  };

  const handleSave = () => {
    const baseSalaryPaise = parseRupeeInputToPaise(salaryText);
    if (baseSalaryPaise <= 0) {
      Alert.alert('Invalid Salary', 'Base salary must be greater than ₹0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      Alert.alert('Invalid Dates', 'Use YYYY-MM-DD format for cycle start and end.');
      return;
    }

    saveCycleAndCommitments({
      cycleId: initialCycle?.id,
      title: title.trim() || 'Paycheck Cycle',
      startDate,
      endDate,
      baseSalaryPaise,
      extraIncomePaise: parseRupeeInputToPaise(extraText),
      rolloverPaise: parseRupeeInputToPaise(rolloverText),
      commitments: draftCommitments
        .filter((d) => parseRupeeInputToPaise(d.amountText) > 0)
        .map((d) => ({
          id: d.id,
          title: d.title.trim() || 'Commitment',
          type: d.type,
          amountPaise: parseRupeeInputToPaise(d.amountText),
          dueDate: d.dueDate || startDate,
          isRecurring: d.isRecurring,
          linkedAccountId: d.linkedAccountId,
        })),
    });

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: palette.border, backgroundColor: palette.bgCard },
        ]}
      >
        <Pressable
          accessibilityLabel="Close Cycle Setup"
          onPress={() => router.back()}
          style={styles.iconBtn}
        >
          <X color={palette.textSecondary} size={22} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          {isNewCycle ? 'New Paycheck Cycle' : 'Paycheck & Pre-Commitments'}
        </Text>
        <Pressable
          accessibilityLabel="Save Cycle"
          onPress={handleSave}
          style={[styles.saveBtn, { backgroundColor: palette.cobalt }]}
        >
          <Check color="#FFFFFF" size={16} />
          <Text style={styles.saveBtnText}>Save</Text>
        </Pressable>
      </View>

      {/* Live Preview Card */}
      <View
        style={[
          styles.previewBanner,
          {
            backgroundColor: previewMetrics.isOverCommitted
              ? palette.roseSoft
              : palette.bgCard,
            borderColor: previewMetrics.isOverCommitted
              ? palette.rose
              : palette.border,
          },
        ]}
      >
        <View style={styles.previewRow}>
          <View>
            <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
              True Spendable Pool ({previewMetrics.totalCycleDays} days)
            </Text>
            <CurrencyText
              paise={previewMetrics.trueSpendablePoolPaise}
              tone={previewMetrics.isOverCommitted ? 'rose' : 'emerald'}
              style={{ fontSize: 22, fontWeight: '800', marginTop: 2 }}
            />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
              Initial Daily Limit
            </Text>
            <CurrencyText
              paise={previewMetrics.initialDailyLimitPaise}
              tone={previewMetrics.isOverCommitted ? 'rose' : 'default'}
              style={{ fontSize: 20, fontWeight: '700', marginTop: 2 }}
            />
          </View>
        </View>
        {previewMetrics.isOverCommitted ? (
          <View style={styles.warningRow}>
            <AlertTriangle color={palette.rose} size={15} />
            <Text style={{ color: palette.rose, fontSize: 12, fontWeight: '600' }}>
              Commitments exceed income! Reduce obligations or add rollover.
            </Text>
          </View>
        ) : (
          <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 6 }}>
            Income {paiseToRupeeInput(previewMetrics.totalIncomePaise) ? '' : ''}
            <CurrencyText paise={previewMetrics.totalIncomePaise} tone="secondary" style={{ fontSize: 12 }} />
            {'  •  '}Pre-Committed{' '}
            <CurrencyText paise={previewMetrics.totalCommitmentsPaise} tone="amber" style={{ fontSize: 12 }} />
          </Text>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Paycheck Details */}
        <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
          PAYCHECK DETAILS
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.label, { color: palette.textSecondary }]}>
            Cycle Title
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. December Paycheck"
            placeholderTextColor={palette.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: palette.bgElevated,
                color: palette.textPrimary,
                borderColor: palette.border,
              },
            ]}
          />

          <View style={styles.rowGap}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                Start Date (YYYY-MM-DD)
              </Text>
              <TextInput
                value={startDate}
                onChangeText={setStartDate}
                placeholder="2026-12-01"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.bgElevated,
                    color: palette.textPrimary,
                    borderColor: palette.border,
                  },
                ]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                End Date (YYYY-MM-DD)
              </Text>
              <TextInput
                value={endDate}
                onChangeText={setEndDate}
                placeholder="2026-12-30"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.bgElevated,
                    color: palette.textPrimary,
                    borderColor: palette.border,
                  },
                ]}
              />
            </View>
          </View>

          <Text style={[styles.label, { color: palette.textSecondary }]}>
            Base Salary (₹)
          </Text>
          <TextInput
            value={salaryText}
            onChangeText={setSalaryText}
            keyboardType="decimal-pad"
            placeholder="100000"
            placeholderTextColor={palette.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: palette.bgElevated,
                color: palette.textPrimary,
                borderColor: palette.border,
              },
            ]}
          />

          <View style={styles.rowGap}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                Extra Income / Bonus (₹)
              </Text>
              <TextInput
                value={extraText}
                onChangeText={setExtraText}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.bgElevated,
                    color: palette.textPrimary,
                    borderColor: palette.border,
                  },
                ]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                Rollover Surplus (₹)
              </Text>
              <TextInput
                value={rolloverText}
                onChangeText={setRolloverText}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.bgElevated,
                    color: palette.textPrimary,
                    borderColor: palette.border,
                  },
                ]}
              />
            </View>
          </View>
        </View>

        {/* Pre-Committed Obligations */}
        <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
          PRE-COMMITTED OBLIGATIONS ({draftCommitments.length})
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          {draftCommitments.map((item) => (
            <View
              key={item.localKey}
              style={[
                styles.commitmentRow,
                { borderBottomColor: palette.border },
              ]}
            >
              <View style={{ flex: 1, marginRight: 10 }}>
                <TextInput
                  value={item.title}
                  onChangeText={(txt) =>
                    setDraftCommitments((prev) =>
                      prev.map((p) =>
                        p.localKey === item.localKey ? { ...p, title: txt } : p
                      )
                    )
                  }
                  style={{
                    color: palette.textPrimary,
                    fontSize: 14,
                    fontWeight: '600',
                    paddingVertical: 2,
                  }}
                />
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                  {item.type} • Due {item.dueDate}
                </Text>
              </View>
              <TextInput
                value={item.amountText}
                onChangeText={(txt) =>
                  setDraftCommitments((prev) =>
                    prev.map((p) =>
                      p.localKey === item.localKey ? { ...p, amountText: txt } : p
                    )
                  )
                }
                keyboardType="decimal-pad"
                style={[
                  styles.inlineAmountInput,
                  {
                    backgroundColor: palette.bgElevated,
                    color: palette.textPrimary,
                    borderColor: palette.border,
                  },
                ]}
              />
              <Pressable
                accessibilityLabel={`Remove ${item.title}`}
                onPress={() => handleRemoveDraft(item.localKey)}
                style={{ padding: 8, marginLeft: 4 }}
              >
                <Trash2 color={palette.rose} size={18} />
              </Pressable>
            </View>
          ))}

          {/* Add New Pre-Commitment Form */}
          <Text
            style={[
              styles.label,
              { color: palette.textSecondary, marginTop: 12 },
            ]}
          >
            Add Pre-Committed Bill / SIP
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 8 }}
          >
            {COMMITMENT_TYPES.map((t) => {
              const selected = newType === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setNewType(t.key)}
                  style={[
                    styles.typeChip,
                    {
                      backgroundColor: selected
                        ? palette.cobaltSoft
                        : palette.bgElevated,
                      borderColor: selected ? palette.cobalt : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selected ? palette.cobalt : palette.textSecondary,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.rowGap}>
            <TextInput
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="Title (e.g. Wi-Fi Bill)"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                {
                  flex: 1.4,
                  backgroundColor: palette.bgElevated,
                  color: palette.textPrimary,
                  borderColor: palette.border,
                },
              ]}
            />
            <TextInput
              value={newAmount}
              onChangeText={setNewAmount}
              keyboardType="decimal-pad"
              placeholder="₹ Amount"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: palette.bgElevated,
                  color: palette.textPrimary,
                  borderColor: palette.border,
                },
              ]}
            />
          </View>

          <Pressable
            accessibilityLabel="Add Pre-Commitment"
            onPress={handleAddDraftCommitment}
            style={[
              styles.addBtn,
              {
                backgroundColor: palette.bgElevated,
                borderColor: palette.cobalt,
              },
            ]}
          >
            <Plus color={palette.cobalt} size={16} />
            <Text style={{ color: palette.cobalt, fontWeight: '700', fontSize: 13 }}>
              Add to Pre-Commitments
            </Text>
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
  iconBtn: { padding: 6 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  previewBanner: {
    margin: 16,
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 8,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 6,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 8,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  commitmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  inlineAmountInput: {
    width: 96,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 8,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 4,
  },
});

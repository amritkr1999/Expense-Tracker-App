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
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Delete, X } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import { parseRupeeInputToPaise } from '../../src/utils/currency';
import { CurrencyText } from '../../src/components/CurrencyText';

interface MerchantPreset {
  name: string;
  category: string;
}

const MERCHANT_PRESETS: MerchantPreset[] = [
  { name: 'Blinkit', category: 'Groceries' },
  { name: 'Amazon', category: 'Shopping' },
  { name: 'Swiggy', category: 'Food & Dining' },
  { name: 'Zomato', category: 'Food & Dining' },
  { name: 'Zepto', category: 'Groceries' },
  { name: 'UPI Transfer', category: 'Other' },
  { name: 'Fuel', category: 'Transport' },
  { name: 'Metro / Cab', category: 'Transport' },
];

const CATEGORIES = [
  'Groceries',
  'Food & Dining',
  'Shopping',
  'Transport',
  'Utilities',
  'Other',
  'Salary',
];

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'];

export default function AddTransactionModal() {
  const router = useRouter();
  const { palette } = useTheme();
  const { activeCycle, accounts, referenceDate, logTransaction } =
    usePayCycleStore();

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.isArchived),
    [accounts]
  );

  const [txType, setTxType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [amountRaw, setAmountRaw] = useState('');
  const [merchantName, setMerchantName] = useState('Blinkit');
  const [customMerchant, setCustomMerchant] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [selectedAccountId, setSelectedAccountId] = useState<number>(
    activeAccounts[0]?.id ?? 1
  );
  const [note, setNote] = useState('');

  const amountPaise = useMemo(
    () => parseRupeeInputToPaise(amountRaw),
    [amountRaw]
  );

  const handleKeyPress = (key: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (key === 'BACK') {
      setAmountRaw((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '.') {
      setAmountRaw((prev) => {
        if (prev.includes('.')) return prev;
        return prev === '' ? '0.' : `${prev}.`;
      });
      return;
    }
    setAmountRaw((prev) => {
      if (prev.includes('.')) {
        const [, decimals = ''] = prev.split('.');
        if (decimals.length >= 2) return prev;
      }
      if (prev === '0') return key;
      if (prev.length >= 9) return prev;
      return `${prev}${key}`;
    });
  };

  const handleSelectPreset = (preset: MerchantPreset) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMerchantName(preset.name);
    setCustomMerchant('');
    setCategory(preset.category);
  };

  const handleSubmit = () => {
    if (!activeCycle) {
      Alert.alert('No Active Cycle', 'Please create a paycheck cycle first.');
      return;
    }
    if (amountPaise <= 0) {
      Alert.alert('Enter Amount', 'Tap an amount greater than ₹0.');
      return;
    }
    const targetAccountId = selectedAccountId || activeAccounts[0]?.id;
    if (!targetAccountId) {
      Alert.alert('No Account', 'No active account found.');
      return;
    }

    const finalMerchant = customMerchant.trim() || merchantName;
    logTransaction({
      cycleId: activeCycle.id,
      accountId: targetAccountId,
      type: txType,
      amountPaise,
      category: txType === 'INCOME' && category === 'Groceries' ? 'Salary' : category,
      merchantName: finalMerchant,
      note: note.trim() || null,
      transactionDate: referenceDate,
      source: 'MANUAL',
      isDiscretionary: 1,
    });

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Close Quick Add"
          onPress={() => router.back()}
          style={styles.closeBtn}
        >
          <X color={palette.textSecondary} size={22} />
        </Pressable>

        <View
          style={[
            styles.modeToggle,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <Pressable
            onPress={() => setTxType('EXPENSE')}
            style={[
              styles.modePill,
              txType === 'EXPENSE' && { backgroundColor: palette.roseSoft },
            ]}
          >
            <Text
              style={{
                color: txType === 'EXPENSE' ? palette.rose : palette.textSecondary,
                fontSize: 13,
                fontWeight: '700',
              }}
            >
              Expense
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setTxType('INCOME');
              setCategory('Salary');
              setMerchantName('Extra Income');
            }}
            style={[
              styles.modePill,
              txType === 'INCOME' && { backgroundColor: palette.emeraldSoft },
            ]}
          >
            <Text
              style={{
                color: txType === 'INCOME' ? palette.emerald : palette.textSecondary,
                fontSize: 13,
                fontWeight: '700',
              }}
            >
              Income
            </Text>
          </Pressable>
        </View>

        <View style={{ width: 34 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody}>
        {/* Amount Display */}
        <View style={styles.amountBox}>
          <Text style={{ color: palette.textMuted, fontSize: 12 }}>
            {txType === 'EXPENSE' ? 'Amount Spent' : 'Amount Received'}
          </Text>
          <CurrencyText
            paise={amountPaise}
            showPaise={amountRaw.includes('.')}
            tone={txType === 'INCOME' ? 'emerald' : 'default'}
            style={styles.amountText}
          />
        </View>

        {/* Tap 2: Merchant Quick-Pills */}
        <Text style={[styles.label, { color: palette.textSecondary }]}>
          MERCHANT / SOURCE
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
        >
          {MERCHANT_PRESETS.map((preset) => {
            const selected =
              customMerchant === '' && merchantName === preset.name;
            return (
              <Pressable
                key={preset.name}
                onPress={() => handleSelectPreset(preset)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? palette.cobaltSoft
                      : palette.bgCard,
                    borderColor: selected ? palette.cobalt : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selected ? palette.cobalt : palette.textPrimary,
                    fontSize: 13,
                    fontWeight: '600',
                  }}
                >
                  {preset.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.inputsRow}>
          <TextInput
            value={customMerchant}
            onChangeText={setCustomMerchant}
            placeholder="Or type custom merchant..."
            placeholderTextColor={palette.textMuted}
            style={[
              styles.textInput,
              {
                flex: 1,
                backgroundColor: palette.bgCard,
                color: palette.textPrimary,
                borderColor: palette.border,
              },
            ]}
          />
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Note (optional)"
            placeholderTextColor={palette.textMuted}
            style={[
              styles.textInput,
              {
                flex: 1,
                backgroundColor: palette.bgCard,
                color: palette.textPrimary,
                borderColor: palette.border,
              },
            ]}
          />
        </View>

        {/* Category Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
        >
          {CATEGORIES.map((cat) => {
            const selected = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: selected
                      ? palette.emeraldSoft
                      : palette.bgElevated,
                    borderColor: selected ? palette.emerald : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selected ? palette.emerald : palette.textSecondary,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Tap 3: Payment Account Pills */}
        <Text style={[styles.label, { color: palette.textSecondary, marginTop: 6 }]}>
          ACCOUNT / MODE
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
        >
          {activeAccounts.map((acc) => {
            const selected = selectedAccountId === acc.id;
            return (
              <Pressable
                key={acc.id}
                onPress={() => setSelectedAccountId(acc.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? palette.cobaltSoft
                      : palette.bgCard,
                    borderColor: selected ? palette.cobalt : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selected ? palette.cobalt : palette.textPrimary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {acc.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </ScrollView>

      {/* Numeric Keypad + CTA */}
      <View
        style={[
          styles.keypadContainer,
          { backgroundColor: palette.bgCard, borderTopColor: palette.border },
        ]}
      >
        <View style={styles.keypadGrid}>
          {KEYPAD_KEYS.map((key) => (
            <Pressable
              key={key}
              accessibilityLabel={`Key ${key}`}
              onPress={() => handleKeyPress(key)}
              style={({ pressed }) => [
                styles.keypadBtn,
                {
                  backgroundColor: pressed
                    ? palette.bgElevated
                    : 'transparent',
                },
              ]}
            >
              {key === 'BACK' ? (
                <Delete color={palette.textSecondary} size={22} />
              ) : (
                <Text
                  style={{
                    color: palette.textPrimary,
                    fontSize: 22,
                    fontWeight: '600',
                  }}
                >
                  {key}
                </Text>
              )}
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityLabel="Log Transaction"
          onPress={handleSubmit}
          style={[
            styles.submitBtn,
            {
              backgroundColor:
                txType === 'INCOME' ? palette.emerald : palette.cobalt,
              opacity: amountPaise > 0 ? 1 : 0.6,
            },
          ]}
        >
          <Text style={styles.submitBtnText}>
            {txType === 'EXPENSE' ? 'Log Expense' : 'Log Income'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  closeBtn: { padding: 6 },
  modeToggle: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  modePill: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 9,
  },
  scrollBody: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  amountBox: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  amountText: {
    fontSize: 42,
    fontWeight: '800',
    marginTop: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  smallChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  textInput: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  keypadContainer: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  keypadGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  keypadBtn: {
    width: '33.3333%',
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  submitBtn: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});

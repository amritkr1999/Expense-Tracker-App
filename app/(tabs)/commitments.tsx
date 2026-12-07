import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BellRing,
  CheckCircle2,
  CreditCard,
  Plus,
  Trash2,
  Users,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import { Commitment, IouRecord } from '../../src/db/schema';
import { CurrencyText } from '../../src/components/CurrencyText';
import {
  paiseToRupeeInput,
  parseRupeeInputToPaise,
} from '../../src/utils/currency';
import { syncLocalDueNotifications } from '../../src/domain/notificationScheduler';

type HubTab = 'BILLS' | 'CARDS' | 'IOUS';

export default function CommitmentsScreen() {
  const { palette } = useTheme();
  const {
    activeCycle,
    accounts,
    commitments,
    ious,
    transactions,
    addCycleCommitment,
    removeCommitment,
    markCommitmentPaid,
    addIou,
    setIouIncludedInCycle,
    recordIouRepayment,
  } = usePayCycleStore();

  const [activeTab, setActiveTab] = useState<HubTab>('BILLS');
  const [showAddBill, setShowAddBill] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billType, setBillType] = useState<Commitment['type']>('UTILITY');
  const [billDueDate, setBillDueDate] = useState(
    activeCycle?.startDate ?? new Date().toISOString().slice(0, 10)
  );
  const [reminderStatus, setReminderStatus] = useState<string | null>(null);

  // Friend IOUs state
  const [iouDirectionFilter, setIouDirectionFilter] =
    useState<IouRecord['direction']>('OWED_BY_ME');
  const [showAddIou, setShowAddIou] = useState(false);
  const [iouPerson, setIouPerson] = useState('');
  const [iouReason, setIouReason] = useState('');
  const [iouAmount, setIouAmount] = useState('');
  const [iouIncludeInCycle, setIouIncludeInCycle] = useState(true);
  const [repayingIouId, setRepayingIouId] = useState<number | null>(null);
  const [repayAmountText, setRepayAmountText] = useState('');

  const primaryBankAccount = useMemo(
    () => accounts.find((a) => a.type === 'BANK' && !a.isArchived) ?? accounts[0],
    [accounts]
  );

  const creditCards = useMemo(
    () => accounts.filter((a) => a.type === 'CREDIT_CARD' && !a.isArchived),
    [accounts]
  );

  const handleAddBill = () => {
    if (!activeCycle) return;
    const amountPaise = parseRupeeInputToPaise(billAmount);
    if (!billTitle.trim() || amountPaise <= 0) {
      Alert.alert('Invalid Bill', 'Provide a title and positive amount.');
      return;
    }
    addCycleCommitment({
      cycleId: activeCycle.id,
      title: billTitle.trim(),
      type: billType,
      amountPaise,
      dueDate: billDueDate || activeCycle.startDate,
      isRecurring: 1,
      linkedAccountId: primaryBankAccount?.id ?? null,
    });
    setBillTitle('');
    setBillAmount('');
    setShowAddBill(false);
  };

  const handleSyncReminders = async () => {
    const res = await syncLocalDueNotifications({ commitments, ious });
    if (!res.granted) {
      setReminderStatus('Notification permission not granted on device.');
      return;
    }
    setReminderStatus(`Scheduled ${res.scheduledCount} due-date alert(s).`);
  };

  const filteredIous = useMemo(
    () => ious.filter((i) => i.direction === iouDirectionFilter),
    [ious, iouDirectionFilter]
  );

  const handleAddIou = () => {
    const amountPaise = parseRupeeInputToPaise(iouAmount);
    if (!iouPerson.trim() || amountPaise <= 0) {
      Alert.alert('Invalid IOU', 'Enter friend name and positive amount.');
      return;
    }
    addIou({
      personName: iouPerson.trim(),
      direction: iouDirectionFilter,
      reason: iouReason.trim() || 'Shared expense',
      totalAmountPaise: amountPaise,
      dueDate: activeCycle?.endDate ?? null,
      includeInCycleId:
        iouDirectionFilter === 'OWED_BY_ME' && iouIncludeInCycle
          ? activeCycle?.id ?? null
          : null,
    });
    setIouPerson('');
    setIouReason('');
    setIouAmount('');
    setShowAddIou(false);
  };

  const handleConfirmRepayment = (iou: IouRecord) => {
    const amt = parseRupeeInputToPaise(repayAmountText);
    if (amt <= 0 || !primaryBankAccount) {
      Alert.alert('Invalid Amount', 'Enter a positive repayment amount.');
      return;
    }
    recordIouRepayment(iou.id, amt, primaryBankAccount.id);
    setRepayingIouId(null);
    setRepayAmountText('');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      <View style={styles.header}>
        <Text style={{ color: palette.textPrimary, fontSize: 20, fontWeight: '800' }}>
          Bills, Cards & IOUs
        </Text>
        <Pressable
          accessibilityLabel="Sync Due Notifications"
          onPress={handleSyncReminders}
          style={[
            styles.bellBtn,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <BellRing color={palette.cobalt} size={16} />
          <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '700' }}>
            Alerts
          </Text>
        </Pressable>
      </View>

      {reminderStatus ? (
        <Text
          style={{
            color: palette.emerald,
            fontSize: 12,
            paddingHorizontal: 16,
            marginBottom: 6,
          }}
        >
          {reminderStatus}
        </Text>
      ) : null}

      {/* Segmented Control */}
      <View
        style={[
          styles.segmented,
          { backgroundColor: palette.bgCard, borderColor: palette.border },
        ]}
      >
        {(
          [
            { key: 'BILLS', label: 'Pending Bills' },
            { key: 'CARDS', label: 'Credit Cards' },
            { key: 'IOUS', label: 'Friend IOUs' },
          ] as { key: HubTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[
                styles.segBtn,
                active && { backgroundColor: palette.cobalt },
              ]}
            >
              <Text
                style={{
                  color: active ? '#FFFFFF' : palette.textSecondary,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {activeTab === 'BILLS' && (
          <>
            <View style={styles.subHeader}>
              <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
                PRE-COMMITTED OBLIGATIONS ({commitments.length})
              </Text>
              <Pressable
                accessibilityLabel="Toggle Add Bill Form"
                onPress={() => setShowAddBill((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Plus color={palette.cobalt} size={15} />
                <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '700' }}>
                  Add Bill
                </Text>
              </Pressable>
            </View>

            {showAddBill && (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.bgCard, borderColor: palette.border },
                ]}
              >
                <TextInput
                  value={billTitle}
                  onChangeText={setBillTitle}
                  placeholder="Bill title (e.g. Wi-Fi, Rent)"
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
                  <TextInput
                    value={billAmount}
                    onChangeText={setBillAmount}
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
                  <TextInput
                    value={billDueDate}
                    onChangeText={setBillDueDate}
                    placeholder="YYYY-MM-DD"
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
                <View style={styles.rowGap}>
                  {(['UTILITY', 'CC_BILL', 'SIP', 'RENT_EMI'] as Commitment['type'][]).map(
                    (t) => (
                      <Pressable
                        key={t}
                        onPress={() => setBillType(t)}
                        style={[
                          styles.typePill,
                          {
                            backgroundColor:
                              billType === t
                                ? palette.cobaltSoft
                                : palette.bgElevated,
                            borderColor:
                              billType === t ? palette.cobalt : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color:
                              billType === t
                                ? palette.cobalt
                                : palette.textSecondary,
                            fontSize: 11,
                            fontWeight: '700',
                          }}
                        >
                          {t}
                        </Text>
                      </Pressable>
                    )
                  )}
                </View>
                <Pressable
                  accessibilityLabel="Save New Bill"
                  onPress={handleAddBill}
                  style={[styles.primaryBtn, { backgroundColor: palette.cobalt }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                    Save Commitment
                  </Text>
                </Pressable>
              </View>
            )}

            {commitments.map((item) => {
              const isPaid = item.status === 'PAID';
              return (
                <View
                  key={item.id}
                  style={[
                    styles.card,
                    { backgroundColor: palette.bgCard, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.billTop}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          color: palette.textPrimary,
                          fontSize: 15,
                          fontWeight: '700',
                        }}
                      >
                        {item.title}
                      </Text>
                      <Text
                        style={{
                          color: palette.textMuted,
                          fontSize: 12,
                          marginTop: 2,
                        }}
                      >
                        {item.type} • Due {item.dueDate}
                      </Text>
                    </View>
                    <CurrencyText
                      paise={item.amountPaise}
                      tone={isPaid ? 'emerald' : 'default'}
                      style={{ fontSize: 17, fontWeight: '800' }}
                    />
                  </View>

                  <View style={styles.billActions}>
                    {isPaid ? (
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: palette.emeraldSoft },
                        ]}
                      >
                        <CheckCircle2 color={palette.emerald} size={14} />
                        <Text
                          style={{
                            color: palette.emerald,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          Paid (No Double-Count)
                        </Text>
                      </View>
                    ) : (
                      <Pressable
                        accessibilityLabel={`Hub Mark Paid ${item.title}`}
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
                    )}

                    <Pressable
                      accessibilityLabel={`Delete Commitment ${item.title}`}
                      onPress={() => removeCommitment(item.id)}
                      style={{ padding: 6 }}
                    >
                      <Trash2 color={palette.textMuted} size={16} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </>
        )}

        {activeTab === 'CARDS' && (
          <>
            {creditCards.length === 0 ? (
              <Text style={{ color: palette.textMuted, fontSize: 14 }}>
                No credit cards configured.
              </Text>
            ) : (
              creditCards.map((card) => {
                const unbilled = transactions
                  .filter(
                    (t) =>
                      t.accountId === card.id &&
                      t.type === 'EXPENSE' &&
                      t.isDiscretionary === 1
                  )
                  .reduce((sum, t) => sum + t.amountPaise, 0);
                const prevDue = Math.max(0, card.balancePaise - unbilled);
                const utilPct =
                  card.creditLimitPaise > 0
                    ? Math.min(
                        100,
                        Math.round((card.balancePaise / card.creditLimitPaise) * 100)
                      )
                    : 0;

                return (
                  <View
                    key={card.id}
                    style={[
                      styles.card,
                      { backgroundColor: palette.bgCard, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.billTop}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <CreditCard color={palette.cobalt} size={20} />
                        <View>
                          <Text
                            style={{
                              color: palette.textPrimary,
                              fontSize: 15,
                              fontWeight: '700',
                            }}
                          >
                            {card.name}
                          </Text>
                          <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                            Ending {card.lastFour ?? 'XXXX'} • Due Day {card.dueDay ?? '—'}
                          </Text>
                        </View>
                      </View>
                      <CurrencyText
                        paise={card.balancePaise}
                        tone={card.balancePaise > 0 ? 'amber' : 'emerald'}
                        style={{ fontSize: 17, fontWeight: '800' }}
                      />
                    </View>

                    <View
                      style={[
                        styles.utilTrack,
                        { backgroundColor: palette.bgElevated },
                      ]}
                    >
                      <View
                        style={{
                          width: `${utilPct}%`,
                          height: '100%',
                          backgroundColor:
                            utilPct > 70
                              ? palette.rose
                              : utilPct > 30
                              ? palette.amber
                              : palette.emerald,
                        }}
                      />
                    </View>

                    <View style={styles.ccBreakdown}>
                      <View>
                        <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                          Prev Statement Due
                        </Text>
                        <CurrencyText
                          paise={prevDue}
                          style={{ fontSize: 13, fontWeight: '700', marginTop: 2 }}
                        />
                      </View>
                      <View>
                        <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                          Current Cycle Unbilled
                        </Text>
                        <CurrencyText
                          paise={unbilled}
                          tone="cobalt"
                          style={{ fontSize: 13, fontWeight: '700', marginTop: 2 }}
                        />
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                          Limit ({utilPct}%)
                        </Text>
                        <CurrencyText
                          paise={card.creditLimitPaise}
                          tone="secondary"
                          style={{ fontSize: 13, fontWeight: '700', marginTop: 2 }}
                        />
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}

        {activeTab === 'IOUS' && (
          <>
            <View style={styles.subHeader}>
              <View style={styles.rowGap}>
                <Pressable
                  onPress={() => setIouDirectionFilter('OWED_BY_ME')}
                  style={[
                    styles.typePill,
                    {
                      backgroundColor:
                        iouDirectionFilter === 'OWED_BY_ME'
                          ? palette.roseSoft
                          : palette.bgCard,
                      borderColor:
                        iouDirectionFilter === 'OWED_BY_ME'
                          ? palette.rose
                          : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color:
                        iouDirectionFilter === 'OWED_BY_ME'
                          ? palette.rose
                          : palette.textSecondary,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    Money I Owe
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setIouDirectionFilter('OWED_TO_ME')}
                  style={[
                    styles.typePill,
                    {
                      backgroundColor:
                        iouDirectionFilter === 'OWED_TO_ME'
                          ? palette.emeraldSoft
                          : palette.bgCard,
                      borderColor:
                        iouDirectionFilter === 'OWED_TO_ME'
                          ? palette.emerald
                          : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color:
                        iouDirectionFilter === 'OWED_TO_ME'
                          ? palette.emerald
                          : palette.textSecondary,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    Owed to Me
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityLabel="Toggle Add IOU Form"
                onPress={() => setShowAddIou((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Plus color={palette.cobalt} size={15} />
                <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '700' }}>
                  Add IOU
                </Text>
              </Pressable>
            </View>

            {showAddIou && (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.bgCard, borderColor: palette.border },
                ]}
              >
                <TextInput
                  value={iouPerson}
                  onChangeText={setIouPerson}
                  placeholder="Friend's name (e.g. Kabir)"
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
                  <TextInput
                    value={iouAmount}
                    onChangeText={setIouAmount}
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
                  <TextInput
                    value={iouReason}
                    onChangeText={setIouReason}
                    placeholder="Reason (e.g. Dinner)"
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
                </View>

                {iouDirectionFilter === 'OWED_BY_ME' && (
                  <View style={styles.switchRow}>
                    <Text style={{ color: palette.textSecondary, fontSize: 12, flex: 1 }}>
                      Deduct from current paycheck pool
                    </Text>
                    <Switch
                      value={iouIncludeInCycle}
                      onValueChange={setIouIncludeInCycle}
                    />
                  </View>
                )}

                <Pressable
                  accessibilityLabel="Save New IOU"
                  onPress={handleAddIou}
                  style={[styles.primaryBtn, { backgroundColor: palette.cobalt }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                    Save Friend IOU
                  </Text>
                </Pressable>
              </View>
            )}

            {filteredIous.map((iou) => {
              const remaining = Math.max(
                0,
                iou.totalAmountPaise - iou.paidAmountPaise
              );
              const progressPct =
                iou.totalAmountPaise > 0
                  ? Math.min(
                      100,
                      Math.round((iou.paidAmountPaise / iou.totalAmountPaise) * 100)
                    )
                  : 0;
              const isIncluded =
                activeCycle !== null && iou.includeInCycleId === activeCycle.id;

              return (
                <View
                  key={iou.id}
                  style={[
                    styles.card,
                    { backgroundColor: palette.bgCard, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.billTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <Users color={palette.cobalt} size={18} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            color: palette.textPrimary,
                            fontSize: 15,
                            fontWeight: '700',
                          }}
                        >
                          {iou.personName}
                        </Text>
                        <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                          {iou.reason} • {iou.status}
                        </Text>
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <CurrencyText
                        paise={remaining}
                        tone={
                          iou.status === 'SETTLED'
                            ? 'emerald'
                            : iou.direction === 'OWED_BY_ME'
                            ? 'rose'
                            : 'cobalt'
                        }
                        style={{ fontSize: 16, fontWeight: '800' }}
                      />
                      <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                        of{' '}
                        <CurrencyText
                          paise={iou.totalAmountPaise}
                          tone="muted"
                          style={{ fontSize: 11 }}
                        />
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.utilTrack,
                      { backgroundColor: palette.bgElevated },
                    ]}
                  >
                    <View
                      style={{
                        width: `${progressPct}%`,
                        height: '100%',
                        backgroundColor: palette.emerald,
                      }}
                    />
                  </View>

                  {iou.direction === 'OWED_BY_ME' && iou.status !== 'SETTLED' && (
                    <View style={styles.switchRow}>
                      <Text style={{ color: palette.textSecondary, fontSize: 12, flex: 1 }}>
                        Deduct from current paycheck
                      </Text>
                      <Switch
                        accessibilityLabel={`Deduct from current paycheck ${iou.personName}`}
                        value={isIncluded}
                        onValueChange={(val) =>
                          setIouIncludedInCycle(iou.id, val)
                        }
                      />
                    </View>
                  )}

                  {iou.status !== 'SETTLED' && (
                    <>
                      {repayingIouId === iou.id ? (
                        <View style={styles.rowGap}>
                          <TextInput
                            value={repayAmountText}
                            onChangeText={setRepayAmountText}
                            keyboardType="decimal-pad"
                            placeholder={`₹ Max ${paiseToRupeeInput(remaining)}`}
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
                          <Pressable
                            accessibilityLabel={`Confirm Repayment ${iou.personName}`}
                            onPress={() => handleConfirmRepayment(iou)}
                            style={[
                              styles.markPaidBtn,
                              {
                                backgroundColor: palette.emerald,
                                justifyContent: 'center',
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: '#FFFFFF',
                                fontSize: 12,
                                fontWeight: '700',
                              }}
                            >
                              Apply
                            </Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable
                          accessibilityLabel={`Record Repayment ${iou.personName}`}
                          onPress={() => {
                            setRepayingIouId(iou.id);
                            setRepayAmountText(paiseToRupeeInput(remaining));
                          }}
                          style={[
                            styles.markPaidBtn,
                            {
                              backgroundColor: palette.cobaltSoft,
                              alignSelf: 'flex-start',
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: palette.cobalt,
                              fontSize: 12,
                              fontWeight: '700',
                            }}
                          >
                            Record Repayment
                          </Text>
                        </Pressable>
                      )}
                    </>
                  )}
                </View>
              );
            })}
          </>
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
    paddingBottom: 8,
  },
  bellBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  segmented: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 96,
  },
  subHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  typePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  primaryBtn: {
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  billTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  billActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  markPaidBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  utilTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  ccBreakdown: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});

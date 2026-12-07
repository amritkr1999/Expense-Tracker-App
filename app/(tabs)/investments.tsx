import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PieChart } from 'react-native-gifted-charts';
import {
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import { computeNetWorth } from '../../src/domain/budgetEngine';
import { Investment } from '../../src/db/schema';
import { CurrencyText } from '../../src/components/CurrencyText';
import { parseRupeeInputToPaise } from '../../src/utils/currency';

const ASSET_COLORS: Record<Investment['assetClass'], string> = {
  MUTUAL_FUND: '#3B82F6',
  STOCK: '#10B981',
  EPF_PPF: '#8B5CF6',
  NPS: '#06B6D4',
  FD: '#F59E0B',
  GOLD: '#EAB308',
  CASH: '#64748B',
};

const ASSET_LABELS: Record<Investment['assetClass'], string> = {
  MUTUAL_FUND: 'Mutual Funds',
  STOCK: 'Stocks',
  EPF_PPF: 'EPF / PPF',
  NPS: 'NPS',
  FD: 'Fixed Deposit',
  GOLD: 'Gold / SGB',
  CASH: 'Liquid Cash',
};

export default function InvestmentsScreen() {
  const { palette } = useTheme();
  const {
    accounts,
    investments,
    ious,
    lastAmfiSyncAt,
    syncAmfiNavs,
    saveInvestment,
    removeInvestment,
    logSipContribution,
  } = usePayCycleStore();

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [assetClass, setAssetClass] =
    useState<Investment['assetClass']>('MUTUAL_FUND');
  const [schemeCode, setSchemeCode] = useState('');
  const [unitsText, setUnitsText] = useState('');
  const [investedText, setInvestedText] = useState('');
  const [currentText, setCurrentText] = useState('');
  const [sipText, setSipText] = useState('');

  const netWorth = useMemo(
    () => computeNetWorth({ accounts, investments, ious }),
    [accounts, investments, ious]
  );

  const primaryBank = useMemo(
    () => accounts.find((a) => a.type === 'BANK' && !a.isArchived) ?? accounts[0],
    [accounts]
  );

  const allocationData = useMemo(() => {
    const grouped = new Map<Investment['assetClass'], number>();
    for (const inv of investments) {
      grouped.set(
        inv.assetClass,
        (grouped.get(inv.assetClass) ?? 0) + Math.max(0, inv.currentValuePaise)
      );
    }
    if (netWorth.totalLiquidCashPaise > 0) {
      grouped.set(
        'CASH',
        (grouped.get('CASH') ?? 0) + netWorth.totalLiquidCashPaise
      );
    }

    const total = Array.from(grouped.values()).reduce((s, v) => s + v, 0);
    return Array.from(grouped.entries())
      .filter(([, val]) => val > 0)
      .map(([cls, val]) => ({
        assetClass: cls,
        label: ASSET_LABELS[cls],
        value: val,
        color: ASSET_COLORS[cls],
        pct: total > 0 ? Math.round((val / total) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [investments, netWorth.totalLiquidCashPaise]);

  const handleSyncAmfi = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const updated = await syncAmfiNavs();
      setSyncMessage(`Synced ${updated} Mutual Fund holding(s) from AMFI India.`);
    } catch {
      setSyncMessage('Offline or AMFI feed unavailable right now.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAddHolding = () => {
    const investedPaise = parseRupeeInputToPaise(investedText);
    const currentValuePaise = parseRupeeInputToPaise(currentText || investedText);
    if (!name.trim() || currentValuePaise <= 0) {
      Alert.alert('Missing Fields', 'Enter holding name and current value.');
      return;
    }
    saveInvestment({
      name: name.trim(),
      assetClass,
      schemeCode: schemeCode.trim() || null,
      units: parseFloat(unitsText) || 0,
      investedPaise,
      currentValuePaise,
      monthlySipPaise: parseRupeeInputToPaise(sipText),
      sipDay: sipText ? 10 : null,
    });
    setName('');
    setSchemeCode('');
    setUnitsText('');
    setInvestedText('');
    setCurrentText('');
    setSipText('');
    setShowAddForm(false);
  };

  const totalGainPaise =
    netWorth.totalInvestmentsPaise - netWorth.totalInvestedCostPaise;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      <View style={styles.header}>
        <Text style={{ color: palette.textPrimary, fontSize: 20, fontWeight: '800' }}>
          Portfolio & Net Worth
        </Text>
        <Pressable
          accessibilityLabel="Sync AMFI NAV"
          disabled={isSyncing}
          onPress={handleSyncAmfi}
          style={[
            styles.syncBtn,
            { backgroundColor: palette.cobaltSoft, borderColor: palette.cobalt },
          ]}
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color={palette.cobalt} />
          ) : (
            <RefreshCw color={palette.cobalt} size={14} />
          )}
          <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '700' }}>
            Sync AMFI NAV
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {syncMessage ? (
          <Text style={{ color: palette.emerald, fontSize: 12 }}>
            {syncMessage}
          </Text>
        ) : lastAmfiSyncAt ? (
          <Text style={{ color: palette.textMuted, fontSize: 11 }}>
            Last AMFI NAV sync: {lastAmfiSyncAt.slice(0, 16).replace('T', ' ')}
          </Text>
        ) : null}

        {/* Net Worth Hero Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '600' }}>
            Total Net Worth
          </Text>
          <CurrencyText
            paise={netWorth.netWorthPaise}
            tone={netWorth.netWorthPaise >= 0 ? 'emerald' : 'rose'}
            style={{ fontSize: 32, fontWeight: '800' }}
          />
          <View style={[styles.nwGrid, { borderTopColor: palette.border }]}>
            <View>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Investments
              </Text>
              <CurrencyText
                paise={netWorth.totalInvestmentsPaise}
                style={{ fontSize: 14, fontWeight: '700', marginTop: 2 }}
              />
            </View>
            <View>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Liquid Cash
              </Text>
              <CurrencyText
                paise={netWorth.totalLiquidCashPaise}
                tone="cobalt"
                style={{ fontSize: 14, fontWeight: '700', marginTop: 2 }}
              />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Liabilities
              </Text>
              <CurrencyText
                paise={netWorth.totalLiabilitiesPaise}
                tone="rose"
                style={{ fontSize: 14, fontWeight: '700', marginTop: 2 }}
              />
            </View>
          </View>
          <View style={styles.gainRow}>
            <TrendingUp
              color={totalGainPaise >= 0 ? palette.emerald : palette.rose}
              size={14}
            />
            <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
              Portfolio P&L:{' '}
              <CurrencyText
                paise={totalGainPaise}
                showPlusSign
                tone={totalGainPaise >= 0 ? 'emerald' : 'rose'}
                style={{ fontSize: 12, fontWeight: '700' }}
              />
            </Text>
          </View>
        </View>

        {/* Asset Allocation Donut */}
        {allocationData.length > 0 && (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.bgCard, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
              Asset Allocation
            </Text>
            <View style={styles.donutRow}>
              <PieChart
                donut
                radius={68}
                innerRadius={44}
                innerCircleColor={palette.bgCard}
                data={allocationData.map((d) => ({
                  value: d.value,
                  color: d.color,
                }))}
                centerLabelComponent={() => (
                  <Text
                    style={{
                      color: palette.textSecondary,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    Assets
                  </Text>
                )}
              />
              <View style={{ flex: 1, gap: 6 }}>
                {allocationData.map((item) => (
                  <View key={item.assetClass} style={styles.legendLine}>
                    <View
                      style={[styles.dot, { backgroundColor: item.color }]}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: palette.textSecondary,
                        fontSize: 12,
                        flex: 1,
                      }}
                    >
                      {item.label}
                    </Text>
                    <Text
                      style={{
                        color: palette.textPrimary,
                        fontSize: 12,
                        fontWeight: '700',
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {item.pct}%
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* Holdings Section */}
        <View style={styles.subHeader}>
          <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
            HOLDINGS & SIPS ({investments.length})
          </Text>
          <Pressable
            accessibilityLabel="Toggle Add Holding Form"
            onPress={() => setShowAddForm((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Plus color={palette.cobalt} size={15} />
            <Text style={{ color: palette.cobalt, fontSize: 12, fontWeight: '700' }}>
              Add Holding
            </Text>
          </Pressable>
        </View>

        {showAddForm && (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.bgCard, borderColor: palette.border },
            ]}
          >
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Fund / Asset Name"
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
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {(Object.keys(ASSET_LABELS) as Investment['assetClass'][]).map(
                (cls) => (
                  <Pressable
                    key={cls}
                    onPress={() => setAssetClass(cls)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          assetClass === cls
                            ? palette.cobaltSoft
                            : palette.bgElevated,
                        borderColor:
                          assetClass === cls ? palette.cobalt : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          assetClass === cls
                            ? palette.cobalt
                            : palette.textSecondary,
                        fontSize: 11,
                        fontWeight: '700',
                      }}
                    >
                      {ASSET_LABELS[cls]}
                    </Text>
                  </Pressable>
                )
              )}
            </ScrollView>
            <View style={styles.rowGap}>
              <TextInput
                value={schemeCode}
                onChangeText={setSchemeCode}
                placeholder="AMFI Code (opt)"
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
                value={unitsText}
                onChangeText={setUnitsText}
                keyboardType="decimal-pad"
                placeholder="Units"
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
              <TextInput
                value={investedText}
                onChangeText={setInvestedText}
                keyboardType="decimal-pad"
                placeholder="₹ Invested"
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
                value={currentText}
                onChangeText={setCurrentText}
                keyboardType="decimal-pad"
                placeholder="₹ Current Value"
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
            <TextInput
              value={sipText}
              onChangeText={setSipText}
              keyboardType="decimal-pad"
              placeholder="₹ Monthly SIP (optional)"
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
            <Pressable
              accessibilityLabel="Save Holding"
              onPress={handleAddHolding}
              style={[styles.primaryBtn, { backgroundColor: palette.cobalt }]}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                Save Holding
              </Text>
            </Pressable>
          </View>
        )}

        {investments.map((inv) => {
          const pnl = inv.currentValuePaise - inv.investedPaise;
          return (
            <View
              key={inv.id}
              style={[
                styles.card,
                { backgroundColor: palette.bgCard, borderColor: palette.border },
              ]}
            >
              <View style={styles.holdingTop}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text
                    style={{
                      color: palette.textPrimary,
                      fontSize: 14,
                      fontWeight: '700',
                    }}
                  >
                    {inv.name}
                  </Text>
                  <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}>
                    {ASSET_LABELS[inv.assetClass]}
                    {inv.schemeCode ? ` • AMFI #${inv.schemeCode}` : ''}
                    {inv.units > 0 && inv.assetClass === 'MUTUAL_FUND'
                      ? ` • ${inv.units} units`
                      : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <CurrencyText
                    paise={inv.currentValuePaise}
                    style={{ fontSize: 16, fontWeight: '800' }}
                  />
                  <CurrencyText
                    paise={pnl}
                    showPlusSign
                    tone={pnl >= 0 ? 'emerald' : 'rose'}
                    style={{ fontSize: 11, fontWeight: '700', marginTop: 2 }}
                  />
                </View>
              </View>

              <View style={styles.holdingActions}>
                {inv.monthlySipPaise > 0 && primaryBank ? (
                  <Pressable
                    accessibilityLabel={`Log SIP ${inv.name}`}
                    onPress={() => logSipContribution(inv.id, primaryBank.id)}
                    style={[
                      styles.sipBtn,
                      { backgroundColor: palette.emeraldSoft },
                    ]}
                  >
                    <Text
                      style={{
                        color: palette.emerald,
                        fontSize: 11,
                        fontWeight: '700',
                      }}
                    >
                      Log SIP (
                      <CurrencyText
                        paise={inv.monthlySipPaise}
                        tone="emerald"
                        style={{ fontSize: 11, fontWeight: '700' }}
                      />
                      )
                    </Text>
                  </Pressable>
                ) : (
                  <View />
                )}

                <Pressable
                  accessibilityLabel={`Delete Holding ${inv.name}`}
                  onPress={() => removeInvestment(inv.id)}
                  style={{ padding: 6 }}
                >
                  <Trash2 color={palette.textMuted} size={15} />
                </Pressable>
              </View>
            </View>
          );
        })}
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
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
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
    gap: 10,
  },
  nwGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
  },
  gainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  donutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 4,
  },
  legendLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  subHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  primaryBtn: {
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  holdingTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  holdingActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
});

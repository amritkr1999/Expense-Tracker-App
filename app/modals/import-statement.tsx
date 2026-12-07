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
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Check, FileSpreadsheet, Link2, Upload, X } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';
import { usePayCycleStore } from '../../src/store/usePayCycleStore';
import { parseBankCsvStatement, ParsedCsvRow } from '../../src/domain/csvImporter';
import { CurrencyText } from '../../src/components/CurrencyText';

const SAMPLE_CSV = `Date,Narration,Withdrawal Amt.,Deposit Amt.
02/12/2026,UPI-BLINKIT GROCERY,1450.00,
03/12/2026,AMAZON PAY INDIA,"2,499.50",
04/12/2026,SWIGGY ORDER 9912,480,`;

export default function ImportStatementModal() {
  const router = useRouter();
  const { palette } = useTheme();
  const { activeCycle, accounts, logTransaction } = usePayCycleStore();

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.isArchived),
    [accounts]
  );

  const [selectedAccountId, setSelectedAccountId] = useState<number>(
    activeAccounts[0]?.id ?? 1
  );
  const [csvText, setCsvText] = useState('');
  const [selectedRows, setSelectedRows] = useState<Record<number, boolean>>({});

  const parsedRows: ParsedCsvRow[] = useMemo(
    () => parseBankCsvStatement(csvText),
    [csvText]
  );

  const handlePickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
      setCsvText(content);
      const rows = parseBankCsvStatement(content);
      const nextMap: Record<number, boolean> = {};
      for (const r of rows) nextMap[r.rowIndex] = true;
      setSelectedRows(nextMap);
    } catch {
      Alert.alert('Read Error', 'Could not read the selected CSV file.');
    }
  };

  const handleLoadSample = () => {
    setCsvText(SAMPLE_CSV);
    const rows = parseBankCsvStatement(SAMPLE_CSV);
    const nextMap: Record<number, boolean> = {};
    for (const r of rows) nextMap[r.rowIndex] = true;
    setSelectedRows(nextMap);
  };

  const toggleRow = (rowIndex: number) => {
    setSelectedRows((prev) => ({
      ...prev,
      [rowIndex]: !(prev[rowIndex] ?? true),
    }));
  };

  const handleImport = () => {
    if (!activeCycle) {
      Alert.alert('No Active Cycle', 'Set up a paycheck cycle first.');
      return;
    }
    const targetAccId = selectedAccountId || activeAccounts[0]?.id;
    if (!targetAccId) return;

    let importedCount = 0;
    let skippedDupes = 0;
    for (const row of parsedRows) {
      if (selectedRows[row.rowIndex] === false) continue;
      const res = logTransaction({
        cycleId: activeCycle.id,
        accountId: targetAccId,
        type: row.type,
        amountPaise: row.amountPaise,
        category: row.category,
        merchantName: row.merchantName,
        note: row.note,
        transactionDate: row.transactionDate,
        source: 'CSV_IMPORT',
        dedupHash: row.dedupHash,
        isDiscretionary: 1,
      });
      if (res.inserted) importedCount++;
      else skippedDupes++;
    }

    Alert.alert(
      'Import Complete',
      `Imported ${importedCount} transactions (${skippedDupes} duplicates skipped).`
    );
    if (router.canGoBack()) {
      router.back();
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      <View
        style={[
          styles.header,
          { backgroundColor: palette.bgCard, borderBottomColor: palette.border },
        ]}
      >
        <Pressable onPress={() => router.back()} style={{ padding: 6 }}>
          <X color={palette.textSecondary} size={22} />
        </Pressable>
        <Text style={{ color: palette.textPrimary, fontSize: 16, fontWeight: '700' }}>
          CSV Import & iOS Shortcuts
        </Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* iOS Shortcuts Deep Link Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bgCard, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowTitle}>
            <Link2 color={palette.cobalt} size={17} />
            <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
              iOS Apple Shortcuts Deep-Link
            </Text>
          </View>
          <Text style={{ color: palette.textSecondary, fontSize: 12, marginTop: 6 }}>
            Trigger automatic logging from Apple Pay, SMS automations, or UPI widgets using:
          </Text>
          <View
            style={[
              styles.codeBox,
              { backgroundColor: palette.bgElevated, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.emerald, fontSize: 12, fontWeight: '600' }}>
              paycycle://log?amount=450&merchant=Blinkit&mode=UPI
            </Text>
          </View>
        </View>

        {/* Account Selector */}
        <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
          TARGET ACCOUNT FOR CSV IMPORT
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {activeAccounts.map((acc) => {
            const active = selectedAccountId === acc.id;
            return (
              <Pressable
                key={acc.id}
                onPress={() => setSelectedAccountId(acc.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.cobaltSoft : palette.bgCard,
                    borderColor: active ? palette.cobalt : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.cobalt : palette.textPrimary,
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

        {/* Pick File / Load Sample */}
        <View style={styles.actionsRow}>
          <Pressable
            accessibilityLabel="Pick CSV File"
            onPress={handlePickFile}
            style={[styles.actionBtn, { backgroundColor: palette.cobalt }]}
          >
            <Upload color="#FFFFFF" size={16} />
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
              Pick Bank CSV
            </Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Load Sample CSV"
            onPress={handleLoadSample}
            style={[
              styles.actionBtn,
              { backgroundColor: palette.bgCard, borderColor: palette.border, borderWidth: 1 },
            ]}
          >
            <FileSpreadsheet color={palette.textSecondary} size={16} />
            <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700' }}>
              Load Sample
            </Text>
          </Pressable>
        </View>

        <TextInput
          value={csvText}
          onChangeText={setCsvText}
          multiline
          placeholder="Or paste HDFC / ICICI / SBI CSV rows here..."
          placeholderTextColor={palette.textMuted}
          style={[
            styles.csvInput,
            {
              backgroundColor: palette.bgCard,
              color: palette.textPrimary,
              borderColor: palette.border,
            },
          ]}
        />

        {/* Preview Parsed Rows */}
        {parsedRows.length > 0 && (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.bgCard, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700', marginBottom: 8 }}>
              Preview ({parsedRows.length} rows detected)
            </Text>
            {parsedRows.map((row) => {
              const checked = selectedRows[row.rowIndex] !== false;
              return (
                <Pressable
                  key={row.rowIndex}
                  onPress={() => toggleRow(row.rowIndex)}
                  style={[styles.previewRow, { borderTopColor: palette.border }]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: checked ? palette.cobalt : palette.textMuted,
                        backgroundColor: checked ? palette.cobalt : 'transparent',
                      },
                    ]}
                  >
                    {checked && <Check color="#FFFFFF" size={12} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700' }}>
                      {row.merchantName}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                      {row.transactionDate} • {row.category}
                    </Text>
                  </View>
                  <CurrencyText
                    paise={row.type === 'INCOME' ? row.amountPaise : -row.amountPaise}
                    tone={row.type === 'INCOME' ? 'emerald' : 'default'}
                    style={{ fontSize: 13, fontWeight: '700' }}
                  />
                </Pressable>
              );
            })}

            <Pressable
              accessibilityLabel="Confirm CSV Import"
              onPress={handleImport}
              style={[styles.importCta, { backgroundColor: palette.emerald }]}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
                Import Selected Rows
              </Text>
            </Pressable>
          </View>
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
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 40,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  rowTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  codeBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginTop: 4,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  csvInput: {
    minHeight: 96,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 12,
    textAlignVertical: 'top',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importCta: {
    marginTop: 12,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
});

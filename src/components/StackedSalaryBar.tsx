import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { CurrencyText } from './CurrencyText';

export interface StackedSalaryBarProps {
  totalIncomePaise: number;
  totalCommitmentsPaise: number;
  discretionarySpentPaise: number;
  remainingPoolPaise: number;
}

export const StackedSalaryBar: React.FC<StackedSalaryBarProps> = ({
  totalIncomePaise,
  totalCommitmentsPaise,
  discretionarySpentPaise,
  remainingPoolPaise,
}) => {
  const { palette } = useTheme();
  const safeIncome = Math.max(1, totalIncomePaise);
  const safeRemaining = Math.max(0, remainingPoolPaise);

  const commitPct = Math.min(
    100,
    Math.round((Math.max(0, totalCommitmentsPaise) / safeIncome) * 100)
  );
  const spentPct = Math.min(
    100 - commitPct,
    Math.round((Math.max(0, discretionarySpentPaise) / safeIncome) * 100)
  );
  const remainPct = Math.max(0, 100 - commitPct - spentPct);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.bgCard, borderColor: palette.border },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '600' }}>
          Paycheck Allocation
        </Text>
        <CurrencyText
          paise={totalIncomePaise}
          style={{ fontSize: 13, fontWeight: '700' }}
        />
      </View>

      <View style={[styles.barTrack, { backgroundColor: palette.bgElevated }]}>
        {commitPct > 0 && (
          <View
            style={{
              width: `${commitPct}%`,
              backgroundColor: palette.cobalt,
              height: '100%',
            }}
          />
        )}
        {spentPct > 0 && (
          <View
            style={{
              width: `${spentPct}%`,
              backgroundColor: palette.amber,
              height: '100%',
            }}
          />
        )}
        {remainPct > 0 && (
          <View
            style={{
              width: `${remainPct}%`,
              backgroundColor: palette.emerald,
              height: '100%',
            }}
          />
        )}
      </View>

      <View style={styles.legendGrid}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: palette.cobalt }]} />
          <View>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>
              Pre-Committed
            </Text>
            <CurrencyText
              paise={totalCommitmentsPaise}
              style={{ fontSize: 12, fontWeight: '700' }}
            />
          </View>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: palette.amber }]} />
          <View>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>
              Spent
            </Text>
            <CurrencyText
              paise={discretionarySpentPaise}
              style={{ fontSize: 12, fontWeight: '700' }}
            />
          </View>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: palette.emerald }]} />
          <View>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>
              Spendable
            </Text>
            <CurrencyText
              paise={safeRemaining}
              tone={remainingPoolPaise < 0 ? 'rose' : 'emerald'}
              style={{ fontSize: 12, fontWeight: '700' }}
            />
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  barTrack: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  legendGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});

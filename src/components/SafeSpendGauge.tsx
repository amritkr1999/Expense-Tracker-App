import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeProvider';
import { CurrencyText } from './CurrencyText';
import { SafeSpendHealth } from '../domain/budgetEngine';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface SafeSpendGaugeProps {
  todayRemainingPaise: number;
  todayBudgetLimitPaise: number;
  projectedTomorrowLimitPaise: number;
  remainingPoolPaise: number;
  health: SafeSpendHealth;
  isOverCommitted: boolean;
}

export const SafeSpendGauge: React.FC<SafeSpendGaugeProps> = ({
  todayRemainingPaise,
  todayBudgetLimitPaise,
  projectedTomorrowLimitPaise,
  remainingPoolPaise,
  health,
  isOverCommitted,
}) => {
  const { palette } = useTheme();
  const size = 212;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const targetRatio =
    todayBudgetLimitPaise > 0
      ? Math.max(0, Math.min(1, todayRemainingPaise / todayBudgetLimitPaise))
      : 0;

  const progress = useSharedValue(targetRatio);

  useEffect(() => {
    progress.value = withTiming(targetRatio, { duration: 600 });
  }, [targetRatio, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  const accentColor =
    health === 'overspent'
      ? palette.rose
      : health === 'caution'
      ? palette.amber
      : palette.emerald;

  const statusLabel = isOverCommitted
    ? 'Over-Committed Cycle'
    : todayRemainingPaise < 0
    ? 'Overspent Today'
    : health === 'caution'
    ? 'Caution: Low Today'
    : 'Safe to Spend Today';

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.bgCard, borderColor: palette.border },
      ]}
    >
      <View style={styles.gaugeWrapper}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={palette.bgElevated}
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={accentColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="transparent"
            strokeDasharray={circumference}
            animatedProps={animatedProps}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={styles.centerContent}>
          <Text style={[styles.statusPill, { color: accentColor }]}>
            {statusLabel}
          </Text>
          <CurrencyText
            paise={todayRemainingPaise}
            tone={
              health === 'overspent'
                ? 'rose'
                : health === 'caution'
                ? 'amber'
                : 'emerald'
            }
            style={styles.heroAmount}
          />
          <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 4 }}>
            of{' '}
            <CurrencyText
              paise={todayBudgetLimitPaise}
              tone="secondary"
              style={{ fontSize: 12, fontWeight: '600' }}
            />{' '}
            today
          </Text>
        </View>
      </View>

      <View style={[styles.footerRow, { borderTopColor: palette.border }]}>
        <View style={styles.footerItem}>
          <Text style={{ color: palette.textMuted, fontSize: 11 }}>
            Remaining Pool
          </Text>
          <CurrencyText
            paise={remainingPoolPaise}
            tone={remainingPoolPaise < 0 ? 'rose' : 'default'}
            style={{ fontSize: 15, fontWeight: '700', marginTop: 2 }}
          />
        </View>
        <View style={[styles.divider, { backgroundColor: palette.border }]} />
        <View style={[styles.footerItem, { alignItems: 'flex-end' }]}>
          <Text style={{ color: palette.textMuted, fontSize: 11 }}>
            Tomorrow’s Pace
          </Text>
          <CurrencyText
            paise={projectedTomorrowLimitPaise}
            tone="cobalt"
            style={{ fontSize: 15, fontWeight: '700', marginTop: 2 }}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  gaugeWrapper: {
    width: 212,
    height: 212,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  centerContent: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  statusPill: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: '800',
  },
  footerRow: {
    flexDirection: 'row',
    width: '100%',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 10,
    alignItems: 'center',
  },
  footerItem: {
    flex: 1,
  },
  divider: {
    width: 1,
    height: 28,
    marginHorizontal: 12,
  },
});

import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';
import { formatInrPaise, FormatInrOptions } from '../utils/currency';
import { useTheme } from '../theme/ThemeProvider';

export type CurrencyTone =
  | 'default'
  | 'secondary'
  | 'muted'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cobalt'
  | 'auto';

export interface CurrencyTextProps extends TextProps, FormatInrOptions {
  /** Integer amount in paise (`1 INR = 100 paise`) */
  paise: number;
  /** Semantic color tone; `'auto'` maps >0 to emerald and <0 to rose */
  tone?: CurrencyTone;
}

export const CurrencyText: React.FC<CurrencyTextProps> = ({
  paise,
  showPaise,
  showPlusSign,
  compact,
  tone = 'default',
  style,
  ...rest
}) => {
  const { palette } = useTheme();
  const formatted = formatInrPaise(paise, { showPaise, showPlusSign, compact });

  let color = palette.textPrimary;
  if (tone === 'secondary') color = palette.textSecondary;
  else if (tone === 'muted') color = palette.textMuted;
  else if (tone === 'emerald') color = palette.emerald;
  else if (tone === 'amber') color = palette.amber;
  else if (tone === 'rose') color = palette.rose;
  else if (tone === 'cobalt') color = palette.cobalt;
  else if (tone === 'auto') {
    if (paise > 0) color = palette.emerald;
    else if (paise < 0) color = palette.rose;
  }

  return (
    <Text
      style={[styles.tabular, { color }, style]}
      {...rest}
    >
      {formatted}
    </Text>
  );
};

const styles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});

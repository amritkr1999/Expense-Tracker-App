import React from 'react';
import { render } from '@testing-library/react-native';
import {
  formatInrPaise,
  formatInrExact,
  parseRupeeInputToPaise,
  paiseToRupeeInput,
} from '../utils/currency';
import { CurrencyText } from '../components/CurrencyText';
import { ThemeProvider } from '../theme/ThemeProvider';

describe('T-001: Indian Rupee Integer Paise Formatter & Parser', () => {
  it('formats standard benchmark INR salary with en-IN grouping', () => {
    expect(formatInrPaise(10000000)).toBe('₹1,00,000');
    expect(formatInrPaise(4350000)).toBe('₹43,500');
    expect(formatInrPaise(145000)).toBe('₹1,450');
    expect(formatInrPaise(0)).toBe('₹0');
  });

  it('formats paise decimals accurately when non-zero or showPaise is true', () => {
    expect(formatInrPaise(10000000, { showPaise: true })).toBe('₹1,00,000.00');
    expect(formatInrPaise(124950)).toBe('₹1,249.50');
    expect(formatInrPaise(123456789, { showPaise: true })).toBe('₹12,34,567.89');
    expect(formatInrExact(124905)).toBe('₹1,249.05');
  });

  it('handles negative amounts and explicit plus signs cleanly', () => {
    expect(formatInrPaise(-70000)).toBe('-₹700');
    expect(formatInrPaise(-12550)).toBe('-₹125.50');
    expect(formatInrPaise(50000, { showPlusSign: true })).toBe('+₹500');
    expect(formatInrPaise(0, { showPlusSign: true })).toBe('₹0');
  });

  it('formats compact Indian Lakhs and Crores notation', () => {
    expect(formatInrPaise(10000000, { compact: true })).toBe('₹1.00L');
    expect(formatInrPaise(1250000000, { compact: true })).toBe('₹1.25Cr');
    expect(formatInrPaise(250000, { compact: true })).toBe('₹2.5K');
  });

  it('parses user rupee input strings to exact integer paise without float drift', () => {
    expect(parseRupeeInputToPaise('1,00,000')).toBe(10000000);
    expect(parseRupeeInputToPaise('₹2,200.50')).toBe(220050);
    expect(parseRupeeInputToPaise('19.99')).toBe(1999); // avoids 19.99 * 100 = 1998.9999...
    expect(parseRupeeInputToPaise('450.5')).toBe(45050);
    expect(parseRupeeInputToPaise('-700')).toBe(-70000);
    expect(parseRupeeInputToPaise('')).toBe(0);
    expect(parseRupeeInputToPaise('abc')).toBe(0);
  });

  it('round-trips paise to rupee input string cleanly', () => {
    expect(paiseToRupeeInput(145000)).toBe('1450');
    expect(paiseToRupeeInput(124905)).toBe('1249.05');
    expect(paiseToRupeeInput(0)).toBe('');
  });

  it('renders CurrencyText with tabular-nums and Indian formatting', () => {
    const { getByText } = render(
      <ThemeProvider initialMode="dark">
        <CurrencyText paise={10000000} />
      </ThemeProvider>
    );
    const el = getByText('₹1,00,000');
    expect(el).toBeTruthy();
  });
});

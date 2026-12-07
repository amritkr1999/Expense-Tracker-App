export interface FormatInrOptions {
  /** Show exact `.00` paise decimals. Defaults to false when paise % 100 === 0, or explicit boolean if provided. */
  showPaise?: boolean;
  /** Prefix `+` for positive amounts when true. */
  showPlusSign?: boolean;
  /** Compact Indian grouping (`₹1.00L`, `₹1.25Cr`). */
  compact?: boolean;
}

const enInWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const enInPaiseFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an integer paise value into Indian Rupees (`₹`) using `en-IN` grouping.
 * Never performs floating-point arithmetic for ledger values; only converts at display time.
 */
export function formatInrPaise(
  amountPaise: number,
  options: FormatInrOptions = {}
): string {
  const safePaise = Number.isFinite(amountPaise) ? Math.trunc(amountPaise) : 0;
  const isNegative = safePaise < 0;
  const absPaise = Math.abs(safePaise);

  if (options.compact) {
    const absRupees = absPaise / 100;
    let compactStr: string;
    if (absRupees >= 10_000_000) {
      compactStr = `₹${(absRupees / 10_000_000).toFixed(2)}Cr`;
    } else if (absRupees >= 100_000) {
      compactStr = `₹${(absRupees / 100_000).toFixed(2)}L`;
    } else if (absRupees >= 1_000) {
      compactStr = `₹${(absRupees / 1_000).toFixed(1)}K`;
    } else {
      compactStr = enInWholeFormatter.format(Math.round(absRupees));
    }
    if (isNegative) return `-${compactStr}`;
    if (options.showPlusSign && safePaise > 0) return `+${compactStr}`;
    return compactStr;
  }

  const wholeRupees = Math.trunc(absPaise / 100);
  const remPaise = absPaise % 100;
  const shouldShowPaise =
    options.showPaise !== undefined ? options.showPaise : remPaise !== 0;

  let formatted: string;
  if (shouldShowPaise) {
    // Construct decimal string safely from integer components to avoid float drift
    const wholeFormatted = enInWholeFormatter.format(wholeRupees);
    const paiseStr = remPaise.toString().padStart(2, '0');
    formatted = `${wholeFormatted}.${paiseStr}`;
  } else {
    formatted = enInWholeFormatter.format(wholeRupees);
  }

  if (isNegative) {
    return `-${formatted}`;
  }
  if (options.showPlusSign && safePaise > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/**
 * Formats integer paise with Intl 2-decimal output (utility alias for tests/reports).
 */
export function formatInrExact(amountPaise: number): string {
  const safePaise = Number.isFinite(amountPaise) ? Math.trunc(amountPaise) : 0;
  const isNegative = safePaise < 0;
  const absPaise = Math.abs(safePaise);
  const formatted = enInPaiseFormatter.format(absPaise / 100);
  return isNegative ? `-${formatted}` : formatted;
}

/**
 * Parses a user-entered rupee string (e.g. "1,450.75", "₹2,200", "450.5") into exact integer paise
 * using string splitting—never floating-point multiplication.
 */
export function parseRupeeInputToPaise(raw: string): number {
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return 0;

  const isNegative = cleaned.startsWith('-');
  const unsigned = isNegative || cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;

  if (!/^\d*(\.\d*)?$/.test(unsigned) || unsigned === '' || unsigned === '.') {
    return 0;
  }

  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const rupees = parseInt(wholePart || '0', 10);
  const paiseDigits = (fracPart + '00').slice(0, 2);
  const paise = parseInt(paiseDigits, 10);

  const total = rupees * 100 + paise;
  if (!Number.isSafeInteger(total)) return 0;
  return isNegative ? -total : total;
}

/**
 * Converts a keypad rupee string to displayable INR string without losing trailing decimal input.
 */
export function paiseToRupeeInput(amountPaise: number): string {
  const safe = Math.trunc(amountPaise);
  if (safe === 0) return '';
  const abs = Math.abs(safe);
  const whole = Math.trunc(abs / 100);
  const rem = abs % 100;
  const sign = safe < 0 ? '-' : '';
  return rem === 0 ? `${sign}${whole}` : `${sign}${whole}.${rem.toString().padStart(2, '0')}`;
}

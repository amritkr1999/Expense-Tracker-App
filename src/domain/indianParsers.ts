import { parseRupeeInputToPaise } from '../utils/currency';

export type ParsedPaymentMode = 'UPI' | 'CREDIT_CARD' | 'BANK' | 'UNKNOWN';

export interface ParsedTransactionSignal {
  amountPaise: number;
  merchantName: string;
  paymentMode: ParsedPaymentMode;
  lastFour: string | null;
  category: string;
  direction: 'EXPENSE' | 'INCOME';
  dedupHash: string;
  rawText: string;
}

const KNOWN_MERCHANTS: { pattern: RegExp; name: string; category: string }[] = [
  { pattern: /\bblinkit\b|\bgrofers\b/i, name: 'Blinkit', category: 'Groceries' },
  { pattern: /\bzepto\b/i, name: 'Zepto', category: 'Groceries' },
  { pattern: /\bbigbasket\b|\bbbnow\b/i, name: 'BigBasket', category: 'Groceries' },
  { pattern: /\binstamart\b/i, name: 'Swiggy Instamart', category: 'Groceries' },
  { pattern: /\bswiggy\b/i, name: 'Swiggy', category: 'Food & Dining' },
  { pattern: /\bzomato\b/i, name: 'Zomato', category: 'Food & Dining' },
  { pattern: /\bamazon\b|\bamzn\b/i, name: 'Amazon', category: 'Shopping' },
  { pattern: /\bflipkart\b/i, name: 'Flipkart', category: 'Shopping' },
  { pattern: /\bmyntra\b/i, name: 'Myntra', category: 'Shopping' },
  { pattern: /\buber\b/i, name: 'Uber', category: 'Transport' },
  { pattern: /\bola\b/i, name: 'Ola', category: 'Transport' },
  { pattern: /\brapido\b/i, name: 'Rapido', category: 'Transport' },
  { pattern: /\bindianoil\b|\bbpcl\b|\bhp\s?petrol\b|\bshell\b/i, name: 'Fuel', category: 'Transport' },
  { pattern: /\bairtel\b|\bjio\b|\bact\s?fibernet\b|\bbescom\b|\btata\s?power\b/i, name: 'Utilities', category: 'Utilities' },
];

const IGNORE_PATTERN = /\b(otp|one time password|verification code|due date reminder|bill generated|statement ready|upcoming)\b/i;
const DEBIT_PATTERN = /\b(debited|spent|paid|sent|charged|purchase|txn of|withdrawn|payment of)\b/i;
const CREDIT_PATTERN = /\b(credited|received|refund|cashback|deposited)\b/i;
const AMOUNT_PATTERN = /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i;
const LAST_FOUR_PATTERN = /(?:x{1,4}|\*{1,4}|ending\s*(?:with\s*)?|card\s*(?:no\.?\s*)?|a\/c\s*(?:no\.?\s*)?)\s*(\d{4})\b/i;
const AT_MERCHANT_PATTERN = /\b(?:at|to|towards|merchant)\s+([A-Za-z0-9][A-Za-z0-9 &._-]{1,30}?)(?=\s+(?:on|via|ref|upi|avl|bal|using|from|$)|[.,;]|$)/i;
const VPA_PATTERN = /\b([a-z0-9._-]+)@[a-z]+\b/i;

export function normalizeMerchantKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Computes a deterministic 5-minute time-bucket hash (`amount + merchant + 5m bucket`)
 * so duplicate bank SMS and UPI app alerts for the same payment collapse cleanly.
 */
export function computeDedupHash(
  amountPaise: number,
  merchantName: string,
  timestampMs: number
): string {
  const bucket = Math.floor(timestampMs / 300_000);
  const key = `${Math.trunc(amountPaise)}|${normalizeMerchantKey(merchantName)}|${bucket}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `dd_${(hash >>> 0).toString(16).padStart(8, '0')}_${bucket}`;
}

function detectPaymentMode(text: string): ParsedPaymentMode {
  if (/\bcredit\s*card\b|\bcc\b|\bmillennia\b|\bregalia\b/i.test(text)) {
    return 'CREDIT_CARD';
  }
  if (/\bupi\b|\bgpay\b|\bphonepe\b|\bpaytm\b|\bvpa\b|@/i.test(text)) {
    return 'UPI';
  }
  if (/\ba\/c\b|\baccount\b|\bdebit\s*card\b|\bneft\b|\bimps\b/i.test(text)) {
    return 'BANK';
  }
  return 'UNKNOWN';
}

function detectMerchantAndCategory(text: string): {
  merchantName: string;
  category: string;
} {
  for (const known of KNOWN_MERCHANTS) {
    if (known.pattern.test(text)) {
      return { merchantName: known.name, category: known.category };
    }
  }

  const vpaMatch = text.match(VPA_PATTERN);
  if (vpaMatch?.[1]) {
    const cleanVpa = vpaMatch[1].replace(/[._-]+/g, ' ').trim();
    for (const known of KNOWN_MERCHANTS) {
      if (known.pattern.test(cleanVpa)) {
        return { merchantName: known.name, category: known.category };
      }
    }
    const titled = cleanVpa.replace(/\b\w/g, (c) => c.toUpperCase());
    return { merchantName: titled || 'UPI Merchant', category: 'Other' };
  }

  const atMatch = text.match(AT_MERCHANT_PATTERN);
  if (atMatch?.[1]) {
    const raw = atMatch[1].trim();
    if (!/^(upi|hdfc|icici|sbi|axis|kotak|your|bank)$/i.test(raw)) {
      return { merchantName: raw, category: 'Other' };
    }
  }

  return { merchantName: 'UPI / Card Payment', category: 'Other' };
}

/**
 * Parses Indian bank SMS, GPay, PhonePe, Blinkit, Swiggy, and Amazon push notifications.
 * Returns `null` for OTPs, promotional messages, or non-transactional alerts.
 */
export function parseIndianFinancialText(
  rawText: string,
  timestampMs: number = Date.now()
): ParsedTransactionSignal | null {
  const text = rawText.trim();
  if (!text || IGNORE_PATTERN.test(text)) {
    return null;
  }

  const isDebit = DEBIT_PATTERN.test(text);
  const isCredit = CREDIT_PATTERN.test(text);
  if (!isDebit && !isCredit) {
    return null;
  }

  const amountMatch = text.match(AMOUNT_PATTERN);
  if (!amountMatch?.[1]) {
    return null;
  }

  const amountPaise = parseRupeeInputToPaise(amountMatch[1]);
  if (amountPaise <= 0) {
    return null;
  }

  const direction: 'EXPENSE' | 'INCOME' =
    isDebit && !/credited\s+back|refund/i.test(text)
      ? 'EXPENSE'
      : isCredit && !isDebit
      ? 'INCOME'
      : 'EXPENSE';

  const paymentMode = detectPaymentMode(text);
  const lastFourMatch = text.match(LAST_FOUR_PATTERN);
  const lastFour = lastFourMatch?.[1] ?? null;
  const { merchantName, category } = detectMerchantAndCategory(text);
  const dedupHash = computeDedupHash(amountPaise, merchantName, timestampMs);

  return {
    amountPaise,
    merchantName,
    paymentMode,
    lastFour,
    category: direction === 'INCOME' ? 'Salary' : category,
    direction,
    dedupHash,
    rawText: text,
  };
}

import { parseRupeeInputToPaise } from '../utils/currency';
import { computeDedupHash } from './indianParsers';

export interface ParsedCsvRow {
  rowIndex: number;
  transactionDate: string; // YYYY-MM-DD
  merchantName: string;
  category: string;
  type: 'EXPENSE' | 'INCOME';
  amountPaise: number;
  note: string;
  dedupHash: string;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function normalizeIndianDate(raw: string): string {
  const clean = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    return clean.slice(0, 10);
  }
  const dmy = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1]!.padStart(2, '0');
    const month = dmy[2]!.padStart(2, '0');
    let year = dmy[3]!;
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function inferMerchantAndCategory(narration: string): {
  merchantName: string;
  category: string;
} {
  const text = narration.trim();
  const lower = text.toLowerCase();

  if (lower.includes('blinkit') || lower.includes('grofers')) {
    return { merchantName: 'Blinkit', category: 'Groceries' };
  }
  if (lower.includes('zepto')) {
    return { merchantName: 'Zepto', category: 'Groceries' };
  }
  if (lower.includes('swiggy')) {
    return { merchantName: 'Swiggy', category: 'Food & Dining' };
  }
  if (lower.includes('zomato')) {
    return { merchantName: 'Zomato', category: 'Food & Dining' };
  }
  if (lower.includes('amazon') || lower.includes('amzn')) {
    return { merchantName: 'Amazon', category: 'Shopping' };
  }
  if (lower.includes('flipkart')) {
    return { merchantName: 'Flipkart', category: 'Shopping' };
  }
  if (lower.includes('uber') || lower.includes('ola')) {
    return { merchantName: lower.includes('uber') ? 'Uber' : 'Ola', category: 'Transport' };
  }
  if (lower.includes('upi')) {
    // e.g. UPI-ROHAN-8821@OKICICI -> Rohan
    const parts = text.split(/[-/]/).filter(Boolean);
    const candidate = parts.find(
      (p) => !/^upi$/i.test(p) && !/^\d+$/.test(p) && p.length > 2
    );
    return {
      merchantName: candidate ? candidate.slice(0, 28) : 'UPI Payment',
      category: 'Other',
    };
  }
  return {
    merchantName: text.slice(0, 32) || 'Bank Entry',
    category: 'Other',
  };
}

/**
 * Parses Indian bank/credit-card CSV statements (HDFC, ICICI, SBI, Axis, generic).
 */
export function parseBankCsvStatement(csvContent: string): ParsedCsvRow[] {
  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date'));
  const descIdx = headers.findIndex(
    (h) =>
      h.includes('narration') ||
      h.includes('description') ||
      h.includes('particular') ||
      h.includes('merchant') ||
      h.includes('remark')
  );
  const debitIdx = headers.findIndex(
    (h) => h.includes('withdrawal') || h.includes('debit') || h.includes('dr')
  );
  const creditIdx = headers.findIndex(
    (h) => h.includes('deposit') || h.includes('credit') || h.includes('cr')
  );
  const amountIdx = headers.findIndex((h) => h === 'amount' || h.includes('amt'));

  if (dateIdx < 0 && descIdx < 0) return [];

  const parsedRows: ParsedCsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]!);
    const rawDate = cols[dateIdx >= 0 ? dateIdx : 0] ?? '';
    const narration = cols[descIdx >= 0 ? descIdx : 1] ?? '';

    let amountPaise = 0;
    let type: 'EXPENSE' | 'INCOME' = 'EXPENSE';

    if (debitIdx >= 0 || creditIdx >= 0) {
      const debitVal = debitIdx >= 0 ? parseRupeeInputToPaise(cols[debitIdx] ?? '') : 0;
      const creditVal = creditIdx >= 0 ? parseRupeeInputToPaise(cols[creditIdx] ?? '') : 0;
      if (debitVal > 0) {
        amountPaise = debitVal;
        type = 'EXPENSE';
      } else if (creditVal > 0) {
        amountPaise = creditVal;
        type = 'INCOME';
      }
    } else if (amountIdx >= 0) {
      const signed = parseRupeeInputToPaise(cols[amountIdx] ?? '');
      if (signed < 0) {
        amountPaise = Math.abs(signed);
        type = 'EXPENSE';
      } else if (signed > 0) {
        amountPaise = signed;
        type = 'EXPENSE';
      }
    }

    if (amountPaise <= 0) continue;

    const transactionDate = normalizeIndianDate(rawDate);
    const { merchantName, category } = inferMerchantAndCategory(narration);
    const tsMs = Date.parse(`${transactionDate}T12:00:00.000Z`) || Date.now();
    // Include row index salt when date-only timestamps collide on identical same-day orders
    const dedupHash = `${computeDedupHash(amountPaise, `${merchantName}_${narration.slice(0, 12)}`, tsMs)}_${i}`;

    parsedRows.push({
      rowIndex: i,
      transactionDate,
      merchantName,
      category: type === 'INCOME' ? 'Salary' : category,
      type,
      amountPaise,
      note: narration,
      dedupHash,
    });
  }

  return parsedRows;
}

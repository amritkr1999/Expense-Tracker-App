import { parseRupeeInputToPaise } from '../utils/currency';
import { computeDedupHash } from './indianParsers';
import { usePayCycleStore } from '../store/usePayCycleStore';

export interface DeepLinkLogPayload {
  amountPaise: number;
  merchantName: string;
  mode: 'UPI' | 'CREDIT_CARD' | 'CASH' | 'BANK';
  category: string;
  note: string | null;
  dedupHash: string;
}

function inferCategoryFromMerchant(merchant: string): string {
  const lower = merchant.toLowerCase();
  if (/blinkit|zepto|bigbasket|instamart|grocer/.test(lower)) return 'Groceries';
  if (/swiggy|zomato|cafe|restaurant|food/.test(lower)) return 'Food & Dining';
  if (/amazon|flipkart|myntra|shop/.test(lower)) return 'Shopping';
  if (/uber|ola|rapido|fuel|metro|petrol/.test(lower)) return 'Transport';
  if (/airtel|jio|wifi|gas|electric|bescom/.test(lower)) return 'Utilities';
  return 'Other';
}

export function parsePayCycleDeepLink(
  url: string,
  timestampMs: number = Date.now()
): DeepLinkLogPayload | null {
  try {
    const trimmed = url.trim();
    if (!trimmed.toLowerCase().startsWith('paycycle://')) return null;

    const queryIndex = trimmed.indexOf('?');
    const pathPart = (queryIndex >= 0 ? trimmed.slice(11, queryIndex) : trimmed.slice(11)).replace(/^\/+|\/+$/g, '');
    if (pathPart !== 'log') return null;

    const queryStr = queryIndex >= 0 ? trimmed.slice(queryIndex + 1) : '';
    const params = new URLSearchParams(queryStr);

    const amountStr = params.get('amount') ?? '';
    const amountPaise = parseRupeeInputToPaise(amountStr);
    if (amountPaise <= 0) return null;

    const merchantName = (params.get('merchant') ?? 'Shortcuts Payment').trim() || 'Shortcuts Payment';
    const rawMode = (params.get('mode') ?? 'UPI').toUpperCase();
    const mode: DeepLinkLogPayload['mode'] =
      rawMode === 'CREDIT_CARD' || rawMode === 'CC'
        ? 'CREDIT_CARD'
        : rawMode === 'CASH'
        ? 'CASH'
        : rawMode === 'BANK'
        ? 'BANK'
        : 'UPI';

    const category =
      params.get('category')?.trim() || inferCategoryFromMerchant(merchantName);
    const note = params.get('note')?.trim() || null;
    const dedupHash = computeDedupHash(amountPaise, merchantName, timestampMs);

    return {
      amountPaise,
      merchantName,
      mode,
      category,
      note,
      dedupHash,
    };
  } catch {
    return null;
  }
}

export function handlePayCycleDeepLink(
  url: string,
  timestampMs: number = Date.now()
): { logged: boolean; reason?: string } {
  const parsed = parsePayCycleDeepLink(url, timestampMs);
  if (!parsed) return { logged: false, reason: 'INVALID_DEEP_LINK' };

  const store = usePayCycleStore.getState();
  if (!store.activeCycle) return { logged: false, reason: 'NO_ACTIVE_CYCLE' };

  const targetAccount =
    parsed.mode === 'CREDIT_CARD'
      ? store.accounts.find((a) => a.type === 'CREDIT_CARD' && !a.isArchived)
      : parsed.mode === 'CASH'
      ? store.accounts.find((a) => a.type === 'CASH' && !a.isArchived)
      : store.accounts.find((a) => a.type === 'BANK' && !a.isArchived);

  const account = targetAccount ?? store.accounts[0];
  if (!account) return { logged: false, reason: 'NO_ACCOUNT' };

  const res = store.logTransaction({
    cycleId: store.activeCycle.id,
    accountId: account.id,
    type: 'EXPENSE',
    amountPaise: parsed.amountPaise,
    category: parsed.category,
    merchantName: parsed.merchantName,
    note: parsed.note ?? 'Logged via iOS Shortcut',
    transactionDate: new Date(timestampMs).toISOString().slice(0, 10),
    source: 'IOS_SHORTCUT',
    dedupHash: parsed.dedupHash,
    isDiscretionary: 1,
  });

  return {
    logged: res.inserted,
    reason: res.inserted ? undefined : 'DEDUPLICATED',
  };
}

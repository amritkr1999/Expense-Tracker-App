import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { Account } from '../db/schema';
import {
  ParsedTransactionSignal,
  parseIndianFinancialText,
} from '../domain/indianParsers';
import { usePayCycleStore } from '../store/usePayCycleStore';

export interface NativeNotificationPayload {
  packageName: string;
  title?: string;
  text: string;
  timestampMs: number;
  source?: 'AUTO_NOTIFICATION' | 'AUTO_SMS';
}

interface PayCycleNotificationNativeModule {
  isNotificationListenerEnabled?: () => Promise<boolean>;
  openNotificationListenerSettings?: () => Promise<void>;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
}

export function matchAccountForSignal(
  accounts: Account[],
  signal: ParsedTransactionSignal
): Account | undefined {
  const active = accounts.filter((a) => !a.isArchived);
  if (signal.lastFour) {
    const byLastFour = active.find((a) => a.lastFour === signal.lastFour);
    if (byLastFour) return byLastFour;
  }
  if (signal.paymentMode === 'CREDIT_CARD') {
    return active.find((a) => a.type === 'CREDIT_CARD') ?? active[0];
  }
  return active.find((a) => a.type === 'BANK') ?? active[0];
}

export function ingestNativeNotificationPayload(
  payload: NativeNotificationPayload
): { ingested: boolean; reason?: string } {
  const combined = [payload.title, payload.text].filter(Boolean).join(' ');
  const parsed = parseIndianFinancialText(combined, payload.timestampMs);
  if (!parsed) {
    return { ingested: false, reason: 'IGNORED_NON_TRANSACTION' };
  }

  const store = usePayCycleStore.getState();
  if (!store.activeCycle) {
    return { ingested: false, reason: 'NO_ACTIVE_CYCLE' };
  }

  const account = matchAccountForSignal(store.accounts, parsed);
  if (!account) {
    return { ingested: false, reason: 'NO_MATCHING_ACCOUNT' };
  }

  const txDate = new Date(payload.timestampMs).toISOString().slice(0, 10);
  const res = store.logTransaction({
    cycleId: store.activeCycle.id,
    accountId: account.id,
    type: parsed.direction,
    amountPaise: parsed.amountPaise,
    category: parsed.category,
    merchantName: parsed.merchantName,
    note: `Auto-captured (${payload.packageName})`,
    transactionDate: txDate,
    source: payload.source ?? 'AUTO_NOTIFICATION',
    dedupHash: parsed.dedupHash,
    isDiscretionary: 1,
  });

  return {
    ingested: res.inserted,
    reason: res.inserted ? undefined : 'DEDUPLICATED',
  };
}

export function getNativeNotificationModule(): PayCycleNotificationNativeModule | null {
  if (Platform.OS !== 'android') return null;
  return (
    (NativeModules.PayCycleNotificationModule as
      | PayCycleNotificationNativeModule
      | undefined) ?? null
  );
}

export function startAndroidNotificationBridge(): () => void {
  const mod = getNativeNotificationModule();
  if (!mod) return () => {};

  const emitter = new NativeEventEmitter(
    NativeModules.PayCycleNotificationModule
  );
  const sub = emitter.addListener(
    'onPayCycleFinancialNotification',
    (payload: NativeNotificationPayload) => {
      ingestNativeNotificationPayload(payload);
    }
  );

  return () => {
    sub.remove();
  };
}

import {
  computeNavValuePaise,
  parseAmfiNavText,
  parseNavToTenThousandths,
} from '../domain/amfiSync';
import { setDbClientForTesting, resetDbInstance } from '../db/client';
import { runMigrations } from '../db/migrations';
import { usePayCycleStore } from '../store/usePayCycleStore';
import { createInMemoryExpoSqliteClient } from './helpers/inMemorySqlite';

const SAMPLE_AMFI_FEED = [
  'Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date',
  '122639;INF879O01027;-;Parag Parikh Flexi Cap Fund - Direct Plan - Growth;92.5000;05-Dec-2026',
  '120716;INF789F01XA0;-;UTI Nifty 50 Index Fund - Direct Plan - Growth;175.2500;05-Dec-2026',
].join('\n');

describe('T-012: Investment Portfolio, SIPs & AMFI NAV Sync', () => {
  beforeEach(() => {
    const client = createInMemoryExpoSqliteClient();
    const db = setDbClientForTesting(client);
    runMigrations(db);
    usePayCycleStore.getState().resetToBenchmark();
  });

  afterEach(() => {
    resetDbInstance();
  });

  it('EC-10: parses AMFI NAVAll.txt feed and computes integer paise valuation without float drift', () => {
    expect(parseNavToTenThousandths('84.1234')).toBe(841234);
    expect(computeNavValuePaise(123.456, 841234)).toBe(1038554); // 123.456 * 84.1234 * 100 = 1038553.86 -> 1038554

    const navMap = parseAmfiNavText(SAMPLE_AMFI_FEED);
    expect(navMap.get('122639')?.navTenThousandths).toBe(925_000); // ₹92.50
    expect(navMap.get('120716')?.navTenThousandths).toBe(1_752_500); // ₹175.25
  });

  it('syncs Mutual Fund holdings from AMFI feed and logs SIP without double-counting spendable pool', async () => {
    const mockFetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        text: () => Promise.resolve(SAMPLE_AMFI_FEED),
      } as unknown as Response)
    );

    const updatedCount = await usePayCycleStore.getState().syncAmfiNavs(mockFetch);
    expect(updatedCount).toBe(2);

    const ppf = usePayCycleStore
      .getState()
      .investments.find((i) => i.schemeCode === '122639')!;
    // 245.5 units * ₹92.50 = ₹22,708.75 -> 2,270,875 paise
    expect(ppf.currentValuePaise).toBe(2_270_875);

    const bank = usePayCycleStore
      .getState()
      .accounts.find((a) => a.type === 'BANK')!;
    usePayCycleStore.getState().logSipContribution(ppf.id, bank.id);

    const sipTx = usePayCycleStore
      .getState()
      .transactions.find((t) => t.type === 'INVESTMENT_SIP');
    expect(sipTx?.isDiscretionary).toBe(0);
    expect(sipTx?.amountPaise).toBe(1_500_000);
  });
});

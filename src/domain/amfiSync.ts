export const AMFI_NAV_URL = 'https://www.amfiindia.com/spages/NAVAll.txt';

export interface AmfiNavQuote {
  schemeCode: string;
  schemeName: string;
  navRaw: string;
  /** Integer 1/10000th of a Rupee (e.g. "84.1234" -> 841234) */
  navTenThousandths: number;
  date: string;
}

/**
 * Parses a decimal NAV string (up to 4 decimal places) into exact integer 10,000ths of a Rupee.
 */
export function parseNavToTenThousandths(navStr: string): number {
  const cleaned = navStr.trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return 0;
  const [whole = '0', frac = ''] = cleaned.split('.');
  const frac4 = (frac + '0000').slice(0, 4);
  return parseInt(whole, 10) * 10_000 + parseInt(frac4, 10);
}

/**
 * Computes holding market value in integer paise from `units` and `navTenThousandths`.
 * 1 Rupee = 100 paise = 10,000 ten-thousandths -> divide by 100 to convert ten-thousandths to paise.
 */
export function computeNavValuePaise(
  units: number,
  navTenThousandths: number
): number {
  if (!Number.isFinite(units) || units <= 0 || navTenThousandths <= 0) return 0;
  return Math.round((units * navTenThousandths) / 100);
}

/**
 * Parses AMFI India's semicolon-delimited NAVAll.txt feed.
 * Line format: Scheme Code;ISIN Div Payout;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date
 */
export function parseAmfiNavText(text: string): Map<string, AmfiNavQuote> {
  const map = new Map<string, AmfiNavQuote>();
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    if (!line || !line.includes(';')) continue;
    const cols = line.split(';');
    if (cols.length < 6) continue;

    const schemeCode = cols[0]!.trim();
    if (!/^\d+$/.test(schemeCode)) continue;

    const schemeName = cols[3]!.trim();
    const navRaw = cols[4]!.trim();
    const date = cols[5]!.trim();
    const navTenThousandths = parseNavToTenThousandths(navRaw);
    if (navTenThousandths <= 0) continue;

    map.set(schemeCode, {
      schemeCode,
      schemeName,
      navRaw,
      navTenThousandths,
      date,
    });
  }

  return map;
}

export async function fetchAmfiNavMap(
  fetcher: typeof fetch = fetch
): Promise<Map<string, AmfiNavQuote>> {
  const response = await fetcher(AMFI_NAV_URL);
  if (!response.ok) {
    throw new Error(`AMFI feed returned HTTP ${response.status}`);
  }
  const text = await response.text();
  return parseAmfiNavText(text);
}

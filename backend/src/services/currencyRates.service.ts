/**
 * WMPC Currency Rates — reference FX service for marketplace display.
 *
 * Serves the NGN-based reference rate table used by the sourcing/B2B
 * homepages' currency selectors. `getCurrencyRates()` is the single seam:
 * swap the REFERENCE table for a provider adapter (e.g. Open Exchange Rates,
 * Fixer, CBN) without touching consumers. Rates are display-only — every
 * authoritative money movement still runs in NGN through the WMPC payment
 * and settlement engines.
 */

export interface CurrencyRateDef {
  code: string;
  symbol: string;
  label: string;
  /** Value of 1 NGN expressed in this currency. */
  perNgn: number;
}

/** NGN-base reference rates (display only). */
export const REFERENCE_CURRENCY_RATES: CurrencyRateDef[] = [
  { code: 'NGN', symbol: '₦', label: 'Nigerian Naira', perNgn: 1 },
  { code: 'USD', symbol: '$', label: 'US Dollar', perNgn: 1 / 1550 },
  { code: 'GBP', symbol: '£', label: 'British Pound', perNgn: 1 / 1980 },
  { code: 'EUR', symbol: '€', label: 'Euro', perNgn: 1 / 1700 },
  { code: 'CAD', symbol: 'CA$', label: 'Canadian Dollar', perNgn: 1 / 1120 },
  { code: 'AUD', symbol: 'A$', label: 'Australian Dollar', perNgn: 1 / 1010 },
  { code: 'CHF', symbol: 'CHF', label: 'Swiss Franc', perNgn: 1 / 1760 },
  { code: 'GHS', symbol: 'GH₵', label: 'Ghanaian Cedi', perNgn: 1 / 108 },
  { code: 'KES', symbol: 'KSh', label: 'Kenyan Shilling', perNgn: 1 / 12 },
  { code: 'ZAR', symbol: 'R', label: 'South African Rand', perNgn: 1 / 82 },
  { code: 'EGP', symbol: 'E£', label: 'Egyptian Pound', perNgn: 1 / 32 },
  { code: 'XOF', symbol: 'CFA', label: 'West African CFA Franc', perNgn: 1 / 2.6 },
  { code: 'XAF', symbol: 'FCFA', label: 'Central African CFA Franc', perNgn: 1 / 2.6 },
  { code: 'MAD', symbol: 'د.م.', label: 'Moroccan Dirham', perNgn: 1 / 156 },
  { code: 'TZS', symbol: 'TSh', label: 'Tanzanian Shilling', perNgn: 1 / 0.6 },
  { code: 'UGX', symbol: 'USh', label: 'Ugandan Shilling', perNgn: 1 / 0.42 },
  { code: 'RWF', symbol: 'FRw', label: 'Rwandan Franc', perNgn: 1 / 1.15 },
  { code: 'ETB', symbol: 'Br', label: 'Ethiopian Birr', perNgn: 1 / 13 },
  { code: 'AED', symbol: 'د.إ', label: 'UAE Dirham', perNgn: 1 / 422 },
  { code: 'SAR', symbol: '﷼', label: 'Saudi Riyal', perNgn: 1 / 413 },
  { code: 'CNY', symbol: '¥', label: 'Chinese Yuan', perNgn: 1 / 215 },
  { code: 'JPY', symbol: '¥', label: 'Japanese Yen', perNgn: 1 / 10.3 },
  { code: 'INR', symbol: '₹', label: 'Indian Rupee', perNgn: 1 / 18.5 },
  { code: 'BRL', symbol: 'R$', label: 'Brazilian Real', perNgn: 1 / 275 },
  { code: 'TRY', symbol: '₺', label: 'Turkish Lira', perNgn: 1 / 45 },
  { code: 'SGD', symbol: 'S$', label: 'Singapore Dollar', perNgn: 1 / 1150 },
];

let cache: { rates: CurrencyRateDef[]; updatedAt: string } | null = null;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Return the current rate table. Cached in-memory for an hour; the REFERENCE
 * source is replaced by a provider-backed adapter at this single seam.
 */
export async function getCurrencyRates(): Promise<{ base: string; source: string; updatedAt: string; rates: CurrencyRateDef[] }> {
  if (cache && Date.now() - new Date(cache.updatedAt).getTime() < CACHE_TTL_MS) {
    return { base: 'NGN', source: 'REFERENCE', updatedAt: cache.updatedAt, rates: cache.rates };
  }
  cache = { rates: REFERENCE_CURRENCY_RATES, updatedAt: new Date().toISOString() };
  return { base: 'NGN', source: 'REFERENCE', updatedAt: cache.updatedAt, rates: cache.rates };
}

/** Convert an NGN amount into the target currency (display only). */
export async function convertCurrency(amount: number, to: string, from = 'NGN'): Promise<{ amount: number; from: string; to: string; value: number }> {
  if (!Number.isFinite(amount) || amount < 0) {
    const err = new Error('amount must be a non-negative number') as Error & { statusCode?: number; code?: string };
    err.statusCode = 400; err.code = 'INVALID_INPUT';
    throw err;
  }
  const { rates } = await getCurrencyRates();
  const target = rates.find((rate) => rate.code === to.toUpperCase());
  if (!target) {
    const err = new Error(`Unsupported currency: ${to}`) as Error & { statusCode?: number; code?: string };
    err.statusCode = 400; err.code = 'INVALID_INPUT';
    throw err;
  }
  if (from.toUpperCase() !== 'NGN') {
    // Cross-currency conversion passes through the NGN base.
    const source = rates.find((rate) => rate.code === from.toUpperCase());
    if (!source) {
      const err = new Error(`Unsupported currency: ${from}`) as Error & { statusCode?: number; code?: string };
      err.statusCode = 400; err.code = 'INVALID_INPUT';
      throw err;
    }
    const ngn = amount / source.perNgn;
    return { amount, from: from.toUpperCase(), to: target.code, value: roundCurrency(ngn * target.perNgn) };
  }
  return { amount, from: 'NGN', to: target.code, value: roundCurrency(amount * target.perNgn) };
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

'use client';

/**
 * Lightweight user marketplace preferences (currency + language) stored in
 * localStorage. Prices display via `formatMoney`, which reads a LIVE rate
 * table: on first use the app fetches WMPC's reference rates from
 * GET /currency/rates (cached in localStorage for an hour) and falls back to
 * the static demo table when the API is unreachable. Money movement always
 * stays in NGN on the authoritative backend — these rates are display-only.
 */

export interface CurrencyDef {
  code: string;
  symbol: string;
  label: string;
}

export const CURRENCIES: CurrencyDef[] = [
  { code: 'NGN', symbol: '₦', label: 'Nigerian Naira' },
  { code: 'USD', symbol: '$', label: 'US Dollar' },
  { code: 'GBP', symbol: '£', label: 'British Pound' },
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'GHS', symbol: 'GH₵', label: 'Ghanaian Cedi' },
  { code: 'KES', symbol: 'KSh', label: 'Kenyan Shilling' },
  { code: 'ZAR', symbol: 'R', label: 'South African Rand' },
  { code: 'AED', symbol: 'د.إ', label: 'UAE Dirham' },
  { code: 'CNY', symbol: '¥', label: 'Chinese Yuan' },
];

/** Demo FX fallback: value of 1 NGN expressed in each currency. */
const FX_RATES: Record<string, number> = {
  NGN: 1, USD: 1 / 1550, GBP: 1 / 1980, EUR: 1 / 1700, GHS: 1 / 108,
  KES: 1 / 12, ZAR: 1 / 82, AED: 1 / 422, CNY: 1 / 215,
};

/** Live rate table (seeded with the fallback; replaced by the backend fetch). */
const LIVE_RATES: Record<string, number> = { ...FX_RATES };

const RATES_CACHE_KEY = 'wmpc:currency-rates';
const RATES_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
let ratesPromise: Promise<void> | null = null;

/**
 * Load WMPC's reference rates from GET /currency/rates (cached 1h, falls back
 * to the static table). Called once from the sourcing/B2B headers; safe to
 * call repeatedly. After the fetch, consumers re-render via the
 * `wmpc:prefs-changed` event.
 */
export function initCurrencyRates(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (ratesPromise) return ratesPromise;
  ratesPromise = (async () => {
    try {
      const cachedRaw = window.localStorage.getItem(RATES_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as { fetchedAt: string; rates: Array<{ code: string; perNgn: number }> };
        if (Date.now() - new Date(cached.fetchedAt).getTime() < RATES_CACHE_TTL_MS) {
          for (const entry of cached.rates) LIVE_RATES[entry.code] = entry.perNgn;
          return;
        }
      }
      const { default: api } = await import('@/lib/api');
      const res = await api.get('/currency/rates');
      const rates: Array<{ code: string; perNgn: number }> = res.data?.data?.rates ?? [];
      if (rates.length) {
        for (const entry of rates) {
          if (typeof entry.code === 'string' && typeof entry.perNgn === 'number' && entry.perNgn > 0) {
            LIVE_RATES[entry.code] = entry.perNgn;
          }
        }
        window.localStorage.setItem(RATES_CACHE_KEY, JSON.stringify({ fetchedAt: new Date().toISOString(), rates }));
        window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
      }
    } catch {
      /* keep the fallback table */
    }
  })();
  return ratesPromise;
}

export const LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Português' },
  { code: 'ar', label: 'العربية' },
  { code: 'zh', label: '中文' },
  { code: 'ha', label: 'Hausa' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ig', label: 'Igbo' },
];

export function loadCurrency(): string {
  if (typeof window === 'undefined') return 'NGN';
  return window.localStorage.getItem('wmpc:currency') || 'NGN';
}

export function saveCurrency(code: string) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem('wmpc:currency', code);
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

export function loadLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  return window.localStorage.getItem('wmpc:lang') || 'en';
}

export function saveLanguage(code: string) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem('wmpc:lang', code);
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

/** Format a NGN amount in the selected currency using the LIVE rate table. */
export function formatMoney(ngnAmount: number, currencyCode: string = loadCurrency()): string {
  const rate = LIVE_RATES[currencyCode] ?? FX_RATES.NGN;
  const value = ngnAmount * rate;
  const def = CURRENCIES.find(currency => currency.code === currencyCode) ?? CURRENCIES[0];
  try {
    return `${def.symbol}${new Intl.NumberFormat('en-NG', { maximumFractionDigits: value < 100 ? 2 : 0 }).format(value)}`;
  } catch {
    return `${def.symbol}${value.toLocaleString()}`;
  }
}

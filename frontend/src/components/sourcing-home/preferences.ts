'use client';

import { detectBrowserLocale } from '@/lib/localeDetection';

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
  { code: 'CAD', symbol: 'CA$', label: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', label: 'Australian Dollar' },
  { code: 'CHF', symbol: 'CHF', label: 'Swiss Franc' },
  { code: 'GHS', symbol: 'GH₵', label: 'Ghanaian Cedi' },
  { code: 'KES', symbol: 'KSh', label: 'Kenyan Shilling' },
  { code: 'ZAR', symbol: 'R', label: 'South African Rand' },
  { code: 'EGP', symbol: 'E£', label: 'Egyptian Pound' },
  { code: 'XOF', symbol: 'CFA', label: 'West African CFA Franc' },
  { code: 'XAF', symbol: 'FCFA', label: 'Central African CFA Franc' },
  { code: 'MAD', symbol: 'د.م.', label: 'Moroccan Dirham' },
  { code: 'TZS', symbol: 'TSh', label: 'Tanzanian Shilling' },
  { code: 'UGX', symbol: 'USh', label: 'Ugandan Shilling' },
  { code: 'RWF', symbol: 'FRw', label: 'Rwandan Franc' },
  { code: 'ETB', symbol: 'Br', label: 'Ethiopian Birr' },
  { code: 'AED', symbol: 'د.إ', label: 'UAE Dirham' },
  { code: 'SAR', symbol: '﷼', label: 'Saudi Riyal' },
  { code: 'CNY', symbol: '¥', label: 'Chinese Yuan' },
  { code: 'JPY', symbol: '¥', label: 'Japanese Yen' },
  { code: 'INR', symbol: '₹', label: 'Indian Rupee' },
  { code: 'BRL', symbol: 'R$', label: 'Brazilian Real' },
  { code: 'TRY', symbol: '₺', label: 'Turkish Lira' },
  { code: 'SGD', symbol: 'S$', label: 'Singapore Dollar' },
];

/** Demo FX fallback: value of 1 NGN expressed in each currency. */
const FX_RATES: Record<string, number> = {
  NGN: 1, USD: 1 / 1550, GBP: 1 / 1980, EUR: 1 / 1700, CAD: 1 / 1120,
  AUD: 1 / 1010, CHF: 1 / 1760, GHS: 1 / 108, KES: 1 / 12, ZAR: 1 / 82,
  EGP: 1 / 32, XOF: 1 / 2.6, XAF: 1 / 2.6, MAD: 1 / 156, TZS: 1 / 0.6,
  UGX: 1 / 0.42, RWF: 1 / 1.15, ETB: 1 / 13, AED: 1 / 422, SAR: 1 / 413,
  CNY: 1 / 215, JPY: 1 / 10.3, INR: 1 / 18.5, BRL: 1 / 275, TRY: 1 / 45,
  SGD: 1 / 1150,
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
  { code: 'de', label: 'Deutsch' },
  { code: 'it', label: 'Italiano' },
  { code: 'nl', label: 'Nederlands' },
  { code: 'ru', label: 'Русский' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'ar', label: 'العربية' },
  { code: 'ur', label: 'اردو' },
  { code: 'fa', label: 'فارسی' },
  { code: 'he', label: 'עברית' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'zh', label: '中文' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'ha', label: 'Hausa' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ig', label: 'Igbo' },
  { code: 'pcm', label: 'Naija Pidgin' },
  { code: 'sw', label: 'Kiswahili' },
  { code: 'am', label: 'አማርኛ' },
  { code: 'zu', label: 'isiZulu' },
  { code: 'xh', label: 'isiXhosa' },
  { code: 'af', label: 'Afrikaans' },
  { code: 'so', label: 'Soomaali' },
  { code: 'rw', label: 'Kinyarwanda' },
  { code: 'tw', label: 'Twi (Akan)' },
  { code: 'wo', label: 'Wolof' },
];

export function loadCurrency(): string {
  if (typeof window === 'undefined') return 'NGN';
  return window.localStorage.getItem('wmpc:currency') || window.localStorage.getItem('wmpc_display_currency') || 'NGN';
}

/** True once the shopper has chosen a currency (a manual choice always wins). */
export function hasSavedCurrency(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.localStorage.getItem('wmpc:currency') || window.localStorage.getItem('wmpc_display_currency'),
  );
}

/** Records whether the current values came from auto-detection or a manual pick. */
const PREFERENCE_SOURCE_KEY = 'wmpc:locale-source';
let applyingDetectedPreferences = false;

function markManualChoice() {
  if (typeof window === 'undefined' || applyingDetectedPreferences) return;
  window.localStorage.setItem(PREFERENCE_SOURCE_KEY, 'manual');
}

/** True while both values simply follow what the browser reports. */
export function isFollowingDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(PREFERENCE_SOURCE_KEY) === 'auto';
}

export function saveCurrency(code: string) {
  if (typeof window === 'undefined') return;
  markManualChoice();
  window.localStorage.setItem('wmpc:currency', code);
  window.localStorage.setItem('wmpc_display_currency', code);
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

export function loadLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  return window.localStorage.getItem('wmpc:lang') || window.localStorage.getItem('wmpc_display_language') || 'en';
}

/** True once the shopper has chosen a language (a manual choice always wins). */
export function hasSavedLanguage(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.localStorage.getItem('wmpc:lang') || window.localStorage.getItem('wmpc_display_language'),
  );
}

export function saveLanguage(code: string) {
  if (typeof window === 'undefined') return;
  markManualChoice();
  window.localStorage.setItem('wmpc:lang', code);
  window.localStorage.setItem('wmpc_display_language', code);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code;
    document.documentElement.dir = ['ar', 'ur', 'fa', 'he'].includes(code.toLowerCase()) ? 'rtl' : 'ltr';
  }
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

/**
 * First-visit personalisation: when the shopper has not chosen a language or
 * currency yet, adopt the browser's preferred ones (`detectBrowserLocale`).
 * A stored manual choice is never overwritten; passing `{ force: true }`
 * re-detects and replaces both (the "use device settings" action).
 *
 * Returns what was applied so the UI can confirm it.
 */
export function applyDetectedPreferences(options: { force?: boolean } = {}): {
  language: string;
  currency: string;
  languageApplied: boolean;
  currencyApplied: boolean;
} {
  if (typeof window === 'undefined') {
    return { language: 'en', currency: 'NGN', languageApplied: false, currencyApplied: false };
  }
  const detected = detectBrowserLocale();
  const languageApplied = options.force === true || !hasSavedLanguage();
  const currencyApplied = options.force === true || !hasSavedCurrency();
  applyingDetectedPreferences = true;
  try {
    if (languageApplied) saveLanguage(detected.language);
    if (currencyApplied) saveCurrency(detected.currency);
  } finally {
    applyingDetectedPreferences = false;
  }
  if (languageApplied || currencyApplied) {
    window.localStorage.setItem(PREFERENCE_SOURCE_KEY, 'auto');
  }
  return {
    language: languageApplied ? detected.language : loadLanguage(),
    currency: currencyApplied ? detected.currency : loadCurrency(),
    languageApplied,
    currencyApplied,
  };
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

// ---------------------------------------------------------------------------
// Multi-currency listing prices — ORIGINAL + converted display.
//
// Every screen that shows a listing price must use `formatListingPrice`, so
// the original seller price and any conversion indicator are rendered the
// same way everywhere (cards, detail, cart, dashboards, reporting). The
// seller's original amount is never rounded away or replaced by a converted
// value; conversions are display-only and never affect checkout amounts.
// ---------------------------------------------------------------------------

/** Snapshot shape returned by the listing-prices API (strings — decimal-safe). */
export interface ListingPriceSnapshot {
  originalAmount: string | number;
  originalCurrency: string;
  convertedAmount?: string | number | null;
  convertedCurrency?: string | null;
  conversionStatus?: 'CONVERTED' | 'SAME_CURRENCY' | 'UNAVAILABLE' | string;
  exchangeRate?: string | number | null;
  rateProvider?: string | null;
}

export interface ListingPriceDisplay {
  /** Seller's original price, formatted in its own currency — always shown. */
  original: string;
  /**
   * Converted equivalent in the viewer's currency when it differs from the
   * original — either the server-recorded conversion (audited, exact) or the
   * display-only table conversion. Null when unavailable or unnecessary.
   */
  converted: string | null;
  /** 'original' | 'converted' | 'approx' | 'unavailable' — for the UI badge. */
  indicator: 'original' | 'converted' | 'approx' | 'unavailable';
  originalCurrency: string;
}

/** Format an amount in an arbitrary currency with its symbol. */
export function formatAmountIn(
  amount: string | number,
  code: string,
): string {
  const numeric = Number(amount);
  const def = CURRENCIES.find((c) => c.code === code);
  const symbol = def?.symbol ?? code;
  if (!Number.isFinite(numeric)) return `${symbol}${amount}`;
  try {
    return `${symbol}${numeric.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
  } catch {
    return `${symbol}${numeric.toLocaleString()}`;
  }
}

/**
 * Display a listing price for the viewer's display-currency preference
 * without ever losing the original. Uses the SERVER-recorded conversion when
 * it matches the viewer's currency; otherwise converts with the shared
 * display-only rate table (the same one `formatMoney` uses — consistent
 * across every screen). Missing/stale conversions report "unavailable" —
 * never an invented rate.
 */
export function formatListingPrice(
  price: ListingPriceSnapshot,
  displayCurrency: string = loadCurrency(),
): ListingPriceDisplay {
  const original = formatAmountIn(price.originalAmount, price.originalCurrency);
  const originalCurrency = price.originalCurrency;
  if (displayCurrency === originalCurrency) {
    return { original, converted: null, indicator: 'original', originalCurrency };
  }
  if (
    price.convertedAmount != null &&
    price.convertedCurrency === displayCurrency &&
    price.conversionStatus === 'CONVERTED'
  ) {
    return {
      original,
      converted: formatAmountIn(price.convertedAmount, displayCurrency),
      indicator: 'converted',
      originalCurrency,
    };
  }
  if (price.conversionStatus === 'UNAVAILABLE' && price.convertedCurrency === displayCurrency) {
    return { original, converted: null, indicator: 'unavailable', originalCurrency };
  }
  // Viewer wants a currency the record didn't convert to: display-only table.
  const fromRate = LIVE_RATES[originalCurrency];
  const toRate = LIVE_RATES[displayCurrency];
  if (fromRate && toRate && fromRate > 0) {
    const value = (Number(price.originalAmount) / fromRate) * toRate;
    return {
      original,
      converted: formatAmountIn(value.toFixed(2), displayCurrency),
      indicator: 'approx',
      originalCurrency,
    };
  }
  return { original, converted: null, indicator: 'unavailable', originalCurrency };
}

/** One-line label: "₦30,989 (≈ $20)" — safe for lists and tables. */
export function formatListingPriceLabel(
  price: ListingPriceSnapshot,
  displayCurrency: string = loadCurrency(),
): string {
  const view = formatListingPrice(price, displayCurrency);
  return view.converted ? `${view.original} (≈ ${view.converted})` : view.original;
}

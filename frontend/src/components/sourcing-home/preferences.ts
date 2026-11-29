'use client';

import { preferenceStorage } from '@/lib/browserStorage';

import { detectBrowserLocale } from '@/lib/localeDetection';
import {
  clearManualSelection,
  loadManualSelection,
  saveManualSelection,
} from '@/lib/displayCurrency/preferences';

function formattingLocale(): string {
  if (typeof window === 'undefined') return 'en-US';
  const country = preferenceStorage.getItem('wmpc:market-country') || 'NG';
  try { return new Intl.Locale(loadLanguage(), { region: country }).toString(); } catch { return 'en-US'; }
}

/**
 * Lightweight user marketplace preferences (currency + language) stored in
 * localStorage. The existing rate feed is reference-only and is not used to
 * produce prices. Money movement stays on the authoritative backend.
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

/**
 * Historically this module kept a client-side NGN -> foreign table (seeded with
 * hardcoded demo rates and refreshed from `GET /currency/rates`) and
 * `formatNaira` multiplied prices by it. That was a frontend-only conversion
 * backed by a stale table, so it is gone: display prices now come from the
 * server (`POST /api/v1/localization/prices`) and are rendered by
 * `<LocalizedPrice />`, which always shows the seller's original amount next
 * to the converted one.
 *
 * The hook stays so existing call sites keep compiling; it does nothing.
 */
export function initCurrencyRates(): Promise<void> {
  return Promise.resolve();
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
  return (
    preferenceStorage.getItem('wmpc:display-currency') ||
    preferenceStorage.getItem('wmpc:currency') ||
    preferenceStorage.getItem('wmpc_display_currency') ||
    'NGN'
  );
}

/** True once the shopper has chosen a currency (a manual choice always wins). */
export function hasSavedCurrency(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    preferenceStorage.getItem('wmpc:currency') || preferenceStorage.getItem('wmpc_display_currency'),
  );
}

/** Records whether the current values came from auto-detection or a manual pick. */
const PREFERENCE_SOURCE_KEY = 'wmpc:locale-source';
let applyingDetectedPreferences = false;

function markManualChoice() {
  if (typeof window === 'undefined' || applyingDetectedPreferences) return;
  preferenceStorage.setItem(PREFERENCE_SOURCE_KEY, 'manual');
}

/** True while both values simply follow what the browser reports. */
export function isFollowingDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return preferenceStorage.getItem(PREFERENCE_SOURCE_KEY) === 'auto';
}

export function saveCurrency(code: string) {
  if (typeof window === 'undefined') return;
  markManualChoice();
  preferenceStorage.setItem('wmpc:currency', code);
  preferenceStorage.setItem('wmpc_display_currency', code);
  // An explicit pick by the visitor is a manual display-currency choice; the
  // localization layer records it (and keeps the country they are shopping
  // from) so the server resolves the rate. Automatic detection never lands
  // here, so it can never masquerade as a manual override.
  if (!applyingDetectedPreferences) {
    // `saveManualSelection` emits `wmpc:prefs-changed` itself, so listeners
    // still hear one announcement per change.
    saveManualSelection({ country: loadManualSelection()?.country ?? null, currency: code });
    return;
  }
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

export function loadLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  return preferenceStorage.getItem('wmpc:lang') || preferenceStorage.getItem('wmpc_display_language') || 'en';
}

/** True once the shopper has chosen a language (a manual choice always wins). */
export function hasSavedLanguage(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    preferenceStorage.getItem('wmpc:lang') || preferenceStorage.getItem('wmpc_display_language'),
  );
}

export function saveLanguage(code: string) {
  if (typeof window === 'undefined') return;
  markManualChoice();
  preferenceStorage.setItem('wmpc:lang', code);
  preferenceStorage.setItem('wmpc_display_language', code);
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
    if (currencyApplied) {
      saveCurrency(detected.currency);
      // The server detects the visitor's country from the request (IP, CDN geo
      // header, Accept-Language) and is more accurate than the browser locale.
      // Detecting automatically therefore clears any pinned choice instead of
      // writing one.
      clearManualSelection();
    }
  } finally {
    applyingDetectedPreferences = false;
  }
  if (languageApplied || currencyApplied) {
    preferenceStorage.setItem(PREFERENCE_SOURCE_KEY, 'auto');
  }
  return {
    language: languageApplied ? detected.language : loadLanguage(),
    currency: currencyApplied ? detected.currency : loadCurrency(),
    languageApplied,
    currencyApplied,
  };
}

/** Format the authoritative NGN amount. The existing rate feed is a static
 * reference table, not a fresh FX quote, so it must not produce a price. */
export function formatMoney(ngnAmount: number, _currencyCode: string = loadCurrency()): string {
  return formatAmountIn(ngnAmount, 'NGN');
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
   * original — only a server-recorded conversion. Null when unavailable or
   * unnecessary.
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
    return new Intl.NumberFormat(formattingLocale(), { style: 'currency', currency: code }).format(numeric);
  } catch {
    return `${symbol}${numeric.toLocaleString()}`;
  }
}

/**
 * Display a listing price for the viewer's display-currency preference
 * without ever losing the original. Uses the SERVER-recorded conversion when
 * it matches the viewer's currency. Missing conversions report "unavailable" —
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
  // A reference table has no trustworthy market timestamp. Do not invent a conversion.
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

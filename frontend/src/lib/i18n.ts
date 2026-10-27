// Session 5 — Multi-currency & language switcher (Step 45).
//
// This is the UI-layer preference store + display formatting for Session 5.
// The full multi-currency/FX engine and unlimited-language i18n/l10n system
// are owned by Localization & Global Commerce (Step 143, Session 15); this
// layer stores the user's chosen display currency/language client-side and
// formats amounts accordingly, ready for that engine to plug into.

export interface DisplayCurrency {
  code: string;
  symbol: string;
  name: string;
  // Indicative FX rate from NGN (the platform base currency). The real engine
  // (Step 143) replaces these with live/cached rates; until then we show an
  // approximate conversion clearly labelled as indicative.
  rateFromNgn: number;
}

export const DISPLAY_CURRENCIES: DisplayCurrency[] = [
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', rateFromNgn: 1 },
  { code: 'USD', symbol: '$', name: 'US Dollar', rateFromNgn: 1 / 1550 },
  { code: 'GBP', symbol: '£', name: 'British Pound', rateFromNgn: 1 / 1980 },
  { code: 'EUR', symbol: '€', name: 'Euro', rateFromNgn: 1 / 1700 },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', rateFromNgn: 1 / 1120 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', rateFromNgn: 1 / 1010 },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', rateFromNgn: 1 / 1760 },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi', rateFromNgn: 1 / 108 },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', rateFromNgn: 1 / 12 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', rateFromNgn: 1 / 82 },
  { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound', rateFromNgn: 1 / 32 },
  { code: 'XOF', symbol: 'CFA', name: 'West African CFA Franc', rateFromNgn: 1 / 2.6 },
  { code: 'XAF', symbol: 'FCFA', name: 'Central African CFA Franc', rateFromNgn: 1 / 2.6 },
  { code: 'MAD', symbol: 'د.م.', name: 'Moroccan Dirham', rateFromNgn: 1 / 156 },
  { code: 'TZS', symbol: 'TSh', name: 'Tanzanian Shilling', rateFromNgn: 1 / 0.6 },
  { code: 'UGX', symbol: 'USh', name: 'Ugandan Shilling', rateFromNgn: 1 / 0.42 },
  { code: 'RWF', symbol: 'FRw', name: 'Rwandan Franc', rateFromNgn: 1 / 1.15 },
  { code: 'ETB', symbol: 'Br', name: 'Ethiopian Birr', rateFromNgn: 1 / 13 },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', rateFromNgn: 1 / 422 },
  { code: 'SAR', symbol: '﷼', name: 'Saudi Riyal', rateFromNgn: 1 / 413 },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', rateFromNgn: 1 / 215 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', rateFromNgn: 1 / 10.3 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', rateFromNgn: 1 / 18.5 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', rateFromNgn: 1 / 275 },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', rateFromNgn: 1 / 45 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', rateFromNgn: 1 / 1150 },
];

export const DISPLAY_LANGUAGES = [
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
] as const;

const CURRENCY_KEY = 'wmpc_display_currency';
const LEGACY_CURRENCY_KEY = 'wmpc:currency';
const LANG_KEY = 'wmpc_display_language';
const LEGACY_LANG_KEY = 'wmpc:lang';
const PREFERENCE_SOURCE_KEY = 'wmpc:locale-source';

export function isFollowingDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(PREFERENCE_SOURCE_KEY) === 'auto';
}

function markManualChoice() {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PREFERENCE_SOURCE_KEY, 'manual');
}

export function getDisplayCurrency(): DisplayCurrency {
  if (typeof window === 'undefined') return DISPLAY_CURRENCIES[0];
  const code = window.localStorage.getItem(CURRENCY_KEY) || window.localStorage.getItem(LEGACY_CURRENCY_KEY);
  return DISPLAY_CURRENCIES.find((c) => c.code === code) ?? DISPLAY_CURRENCIES[0];
}

export function setDisplayCurrency(code: string): void {
  if (typeof window === 'undefined') return;
  markManualChoice();
  window.localStorage.setItem(CURRENCY_KEY, code);
  window.localStorage.setItem(LEGACY_CURRENCY_KEY, code);
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

/** Reset to whatever detectBrowserLocale reports ("Use device settings"). */
export function resetDisplayToDevice(): void {
  if (typeof window === 'undefined') return;
  // Lazy import to avoid pulling the detection module into SSR bundles.
  import('@/lib/localeDetection').then(({ detectBrowserLocale }) => {
    const { currency, language } = detectBrowserLocale();
    window.localStorage.setItem(CURRENCY_KEY, currency);
    window.localStorage.setItem(LEGACY_CURRENCY_KEY, currency);
    window.localStorage.setItem(LANG_KEY, language);
    window.localStorage.setItem(LEGACY_LANG_KEY, language);
    window.localStorage.setItem(PREFERENCE_SOURCE_KEY, 'auto');
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = ['ar', 'ur', 'fa', 'he'].includes(language.toLowerCase()) ? 'rtl' : 'ltr';
    }
    window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
  });
}

export function getDisplayLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  return window.localStorage.getItem(LANG_KEY) || window.localStorage.getItem(LEGACY_LANG_KEY) || 'en';
}

export function setDisplayLanguage(code: string): void {
  if (typeof window === 'undefined') return;
  markManualChoice();
  window.localStorage.setItem(LANG_KEY, code);
  window.localStorage.setItem(LEGACY_LANG_KEY, code);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code;
    document.documentElement.dir = ['ar', 'ur', 'fa', 'he'].includes(code.toLowerCase()) ? 'rtl' : 'ltr';
  }
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

/**
 * Convert an NGN amount to the display currency and format it. Pure
 * (unit-testable). The full FX engine (Step 143) swaps the rate source only.
 */
export function convertAndFormat(
  ngnAmount: number,
  currency: DisplayCurrency = getDisplayCurrency()
): string {
  const converted = ngnAmount * currency.rateFromNgn;
  const rounded = Math.round(converted * 100) / 100;
  const formatted = rounded.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency.symbol}${formatted}`;
}

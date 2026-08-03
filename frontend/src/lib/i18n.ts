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
  { code: 'USD', symbol: '$', name: 'US Dollar', rateFromNgn: 1 / 1500 },
  { code: 'GHS', symbol: '₵', name: 'Ghanaian Cedi', rateFromNgn: 1 / 120 },
  { code: 'GBP', symbol: '£', name: 'British Pound', rateFromNgn: 1 / 1900 },
  { code: 'EUR', symbol: '€', name: 'Euro', rateFromNgn: 1 / 1600 },
];

export const DISPLAY_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ha', label: 'Hausa' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ig', label: 'Igbo' },
  { code: 'fr', label: 'Français' },
] as const;

const CURRENCY_KEY = 'wmpc_display_currency';
const LANG_KEY = 'wmpc_display_language';

export function getDisplayCurrency(): DisplayCurrency {
  if (typeof window === 'undefined') return DISPLAY_CURRENCIES[0];
  const code = window.localStorage.getItem(CURRENCY_KEY);
  return DISPLAY_CURRENCIES.find((c) => c.code === code) ?? DISPLAY_CURRENCIES[0];
}

export function setDisplayCurrency(code: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CURRENCY_KEY, code);
}

export function getDisplayLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  return window.localStorage.getItem(LANG_KEY) || 'en';
}

export function setDisplayLanguage(code: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LANG_KEY, code);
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

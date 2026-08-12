'use client';

/**
 * Lightweight user marketplace preferences (currency + language) stored in
 * localStorage. Price conversion uses static demo reference rates so the UI
 * works end-to-end today; the seam for live FX is `FX_RATES` — replace with
 * a backend-served rates endpoint without touching the components.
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

/** Demo FX seam: value of 1 NGN expressed in each currency. */
const FX_RATES: Record<string, number> = {
  NGN: 1, USD: 1 / 1550, GBP: 1 / 1980, EUR: 1 / 1700, GHS: 1 / 108,
  KES: 1 / 12, ZAR: 1 / 82, AED: 1 / 422, CNY: 1 / 215,
};

export const LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'ar', label: 'العربية' },
  { code: 'pt', label: 'Português' },
  { code: 'es', label: 'Español' },
  { code: 'zh', label: '中文' },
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

/** Format a NGN amount in the selected currency (demo rates; backend FX seam pending). */
export function formatMoney(ngnAmount: number, currencyCode: string = loadCurrency()): string {
  const rate = FX_RATES[currencyCode] ?? FX_RATES.NGN;
  const value = ngnAmount * rate;
  const def = CURRENCIES.find(currency => currency.code === currencyCode) ?? CURRENCIES[0];
  try {
    return `${def.symbol}${new Intl.NumberFormat('en-NG', { maximumFractionDigits: value < 100 ? 2 : 0 }).format(value)}`;
  } catch {
    return `${def.symbol}${value.toLocaleString()}`;
  }
}

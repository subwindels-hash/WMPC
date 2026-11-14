'use client';

import { detectBrowserCountry, PLATFORM_COUNTRY } from '@/lib/countryDetection';
import { detectLanguage } from '@/lib/localeDetection';
import { getMarketProfile } from '@/lib/marketLocalization';
import { hasSavedLanguage, loadLanguage, saveCurrency, saveLanguage } from '@/components/sourcing-home/preferences';

const COUNTRY_KEY = 'wmpc:market-country';
const COUNTRY_SOURCE_KEY = 'wmpc:market-country-source';
let selectionVersion = 0;

export function loadMarketCountry(): string {
  if (typeof window === 'undefined') return PLATFORM_COUNTRY;
  const stored = window.localStorage.getItem(COUNTRY_KEY);
  return (stored && getMarketProfile(stored)?.code) || getMarketProfile(detectBrowserCountry())?.code || PLATFORM_COUNTRY;
}

function applyCountry(code: string, manual: boolean, announce = true) {
  const profile = getMarketProfile(code);
  if (!profile || typeof window === 'undefined') return;
  window.localStorage.setItem(COUNTRY_KEY, profile.code);
  window.localStorage.setItem(COUNTRY_SOURCE_KEY, manual ? 'manual' : 'auto');
  const preserveCurrency = !manual && window.localStorage.getItem('wmpc:locale-source') === 'manual';
  if (!preserveCurrency && profile.currency) {
    if (announce) {
      saveCurrency(profile.currency);
    } else {
      // Quiet persist: the caller makes the single `wmpc:prefs-changed`
      // announcement (a manual language choice always survives; the keys are
      // the same ones saveCurrency would write).
      window.localStorage.setItem('wmpc:currency', profile.currency);
      window.localStorage.setItem('wmpc_display_currency', profile.currency);
    }
  }
  // A language the shopper chose manually always wins over the market default
  // — switching country must not silently translate the page back.
  if (!hasSavedLanguage()) {
    const preferred = detectLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
    saveLanguage(!manual && profile.languages.includes(preferred) ? preferred : profile.language);
  }
  if (!manual && !preserveCurrency) window.localStorage.setItem('wmpc:locale-source', 'auto');
  if (announce) window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

/** `announce: false` persists without emitting — the caller owns the announcement. */
export function selectMarketCountry(code: string, announce = true) { selectionVersion += 1; applyCountry(code, true, announce); }

/** Resolve host country first, with browser signals as a fallback. Manual choice wins
 * even if it was made while the asynchronous request was in flight. */
export async function detectMarketCountry(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!force && window.localStorage.getItem(COUNTRY_SOURCE_KEY) === 'manual') return;
  const version = selectionVersion;
  let code: string | null = null;
  try {
    const response = await fetch('/api/localization/country', { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      if (typeof data.country === 'string' && getMarketProfile(data.country)) code = data.country.toUpperCase();
    }
  } catch { /* hosting has no geo signal */ }
  if (version !== selectionVersion || (!force && window.localStorage.getItem(COUNTRY_SOURCE_KEY) === 'manual') ||
      (force && window.localStorage.getItem('wmpc:locale-source') === 'manual')) return;
  code = code || detectBrowserCountry();
  if (!getMarketProfile(code)) code = PLATFORM_COUNTRY;
  // Preserve existing independent language/currency choices on upgrade. A
  // country previously selected automatically can follow a later geo signal.
  const hasLegacyManual = !window.localStorage.getItem(COUNTRY_SOURCE_KEY) &&
    window.localStorage.getItem('wmpc:locale-source') === 'manual';
  if (hasLegacyManual && !force) {
    window.localStorage.setItem(COUNTRY_KEY, getMarketProfile(code)?.code || PLATFORM_COUNTRY);
    window.localStorage.setItem(COUNTRY_SOURCE_KEY, 'auto');
    window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
    return;
  }
  if (force) window.localStorage.removeItem('wmpc:locale-source');
  applyCountry(code, false);
}

export function marketLocale(): string {
  const country = loadMarketCountry();
  const language = loadLanguage();
  try { return new Intl.Locale(language, { region: country }).toString(); } catch { return 'en-US'; }
}

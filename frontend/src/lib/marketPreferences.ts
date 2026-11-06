'use client';

import { detectBrowserCountry, PLATFORM_COUNTRY } from '@/lib/countryDetection';
import { detectLanguage } from '@/lib/localeDetection';
import { getMarketProfile } from '@/lib/marketLocalization';
import { loadLanguage, saveCurrency, saveLanguage } from '@/components/sourcing-home/preferences';

const COUNTRY_KEY = 'wmpc:market-country';
const COUNTRY_SOURCE_KEY = 'wmpc:market-country-source';
let selectionVersion = 0;

export function loadMarketCountry(): string {
  if (typeof window === 'undefined') return PLATFORM_COUNTRY;
  const stored = window.localStorage.getItem(COUNTRY_KEY);
  return (stored && getMarketProfile(stored)?.code) || getMarketProfile(detectBrowserCountry())?.code || PLATFORM_COUNTRY;
}

function applyCountry(code: string, manual: boolean) {
  const profile = getMarketProfile(code);
  if (!profile || typeof window === 'undefined') return;
  window.localStorage.setItem(COUNTRY_KEY, profile.code);
  window.localStorage.setItem(COUNTRY_SOURCE_KEY, manual ? 'manual' : 'auto');
  const preservePreferences = !manual && window.localStorage.getItem('wmpc:locale-source') === 'manual';
  if (!preservePreferences) {
    if (profile.currency) saveCurrency(profile.currency);
    const preferred = detectLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
    saveLanguage(!manual && profile.languages.includes(preferred) ? preferred : profile.language);
    if (!manual) window.localStorage.setItem('wmpc:locale-source', 'auto');
  }
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

export function selectMarketCountry(code: string) { selectionVersion += 1; applyCountry(code, true); }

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
  try { return new Intl.Locale(language, { region: country }).toString(); } catch { return 'en-NG'; }
}

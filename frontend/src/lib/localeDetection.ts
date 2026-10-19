/**
 * Locale auto-detection.
 *
 * A shopper's first visit should already speak their language and price in
 * their currency. Both are inferred from signals the browser exposes — no
 * cookies, no IP lookup, nothing that leaves the device:
 *
 *   1. language  ← `navigator.languages` (most preferred first), matched on the
 *                  base subtag against the languages WMPC actually ships
 *                  (`DISPLAY_LANGUAGES`). `fr-CA` → fr, `pt-BR` → pt, `zh-TW` → zh.
 *   2. currency  ← the region subtag of those same tags (`en-NG` → NGN,
 *                  `fr-SN` → XOF), then the IANA time zone, then the platform
 *                  base currency.
 *
 * Everything here is pure: the caller decides whether to persist the result
 * (a manual choice always wins — see `hasSavedLanguage`/`hasSavedCurrency`).
 */

import { DISPLAY_CURRENCIES, DISPLAY_LANGUAGES } from '@/lib/i18n';

export const SUPPORTED_LANGUAGE_CODES: readonly string[] = DISPLAY_LANGUAGES.map((language) => language.code);
export const SUPPORTED_CURRENCY_CODES: readonly string[] = DISPLAY_CURRENCIES.map((currency) => currency.code);

/** Platform base currency, used when nothing can be inferred. */
export const PLATFORM_CURRENCY = 'NGN';

/**
 * Legacy/alias ISO-639 codes that `navigator.language` can still report.
 * Mapped to the modern code before matching against the supported list.
 */
const LANGUAGE_ALIASES: Record<string, string> = {
  iw: 'he', // Hebrew (legacy)
  in: 'id', // Indonesian (legacy)
  ji: 'yi', // Yiddish (legacy; unsupported → English)
  cmn: 'zh', // Mandarin
  yue: 'zh', // Cantonese
  zsm: 'ms', // Standard Malay
  fil: 'tl', // Filipino (unsupported → English)
  no: 'nb', // Norwegian Bokmål (unsupported → English)
};

/** Region (ISO-3166 alpha-2) → display currency, for the currencies WMPC lists. */
const REGION_CURRENCY: Record<string, string> = {
  // Africa
  NG: 'NGN', GH: 'GHS', KE: 'KES', ZA: 'ZAR', EG: 'EGP',
  TZ: 'TZS', UG: 'UGX', RW: 'RWF', ET: 'ETB', MA: 'MAD',
  SN: 'XOF', CI: 'XOF', ML: 'XOF', BF: 'XOF', BJ: 'XOF', TG: 'XOF', NE: 'XOF',
  CM: 'XAF', GA: 'XAF', TD: 'XAF', CG: 'XAF', CF: 'XAF',
  // Middle East / Asia
  AE: 'AED', SA: 'SAR', CN: 'CNY', HK: 'CNY', JP: 'JPY', IN: 'INR', SG: 'SGD', TR: 'TRY',
  // Americas
  US: 'USD', CA: 'CAD', BR: 'BRL',
  // Europe / Oceania
  GB: 'GBP', AU: 'AUD', CH: 'CHF',
  // Euro area
  AT: 'EUR', BE: 'EUR', CY: 'EUR', DE: 'EUR', EE: 'EUR', ES: 'EUR', FI: 'EUR', FR: 'EUR',
  GR: 'EUR', IE: 'EUR', IT: 'EUR', LT: 'EUR', LU: 'EUR', LV: 'EUR', MT: 'EUR', NL: 'EUR',
  PT: 'EUR', SI: 'EUR', SK: 'EUR',
};

/**
 * Time-zone → currency, checked only when the browser exposes no usable region.
 * Prefix entries (ending in `/`) match every zone inside that area.
 */
const TIMEZONE_CURRENCY: ReadonlyArray<readonly [string, string]> = [
  ['Africa/Lagos', 'NGN'],
  ['Africa/Accra', 'GHS'],
  ['Africa/Nairobi', 'KES'],
  ['Africa/Johannesburg', 'ZAR'],
  ['Africa/Cairo', 'EGP'],
  ['Africa/Dar_es_Salaam', 'TZS'],
  ['Africa/Kampala', 'UGX'],
  ['Africa/Kigali', 'RWF'],
  ['Africa/Addis_Ababa', 'ETB'],
  ['Africa/Casablanca', 'MAD'],
  ['Africa/El_Aaiun', 'MAD'],
  ['Africa/Dakar', 'XOF'],
  ['Africa/Abidjan', 'XOF'],
  ['Africa/Douala', 'XAF'],
  ['Africa/Libreville', 'XAF'],
  ['Asia/Dubai', 'AED'],
  ['Asia/Riyadh', 'SAR'],
  ['Asia/Shanghai', 'CNY'],
  ['Asia/Hong_Kong', 'CNY'],
  ['Asia/Tokyo', 'JPY'],
  ['Asia/Kolkata', 'INR'],
  ['Asia/Calcutta', 'INR'],
  ['Asia/Singapore', 'SGD'],
  ['Europe/Istanbul', 'TRY'],
  ['America/Sao_Paulo', 'BRL'],
  ['America/Toronto', 'CAD'],
  ['America/Vancouver', 'CAD'],
  ['Australia/', 'AUD'],
  ['Europe/Zurich', 'CHF'],
  ['Europe/London', 'GBP'],
  ['America/New_York', 'USD'],
  ['America/Chicago', 'USD'],
  ['America/Denver', 'USD'],
  ['America/Phoenix', 'USD'],
  ['America/Los_Angeles', 'USD'],
  ['America/Anchorage', 'USD'],
  ['Pacific/Honolulu', 'USD'],
  // Euro area
  ['Europe/Paris', 'EUR'],
  ['Europe/Berlin', 'EUR'],
  ['Europe/Madrid', 'EUR'],
  ['Europe/Rome', 'EUR'],
  ['Europe/Amsterdam', 'EUR'],
  ['Europe/Lisbon', 'EUR'],
  ['Europe/Brussels', 'EUR'],
  ['Europe/Vienna', 'EUR'],
  ['Europe/Helsinki', 'EUR'],
  ['Europe/Athens', 'EUR'],
  ['Europe/Dublin', 'EUR'],
  ['Europe/Luxembourg', 'EUR'],
  ['Europe/Bratislava', 'EUR'],
  ['Europe/Ljubljana', 'EUR'],
  ['Europe/Tallinn', 'EUR'],
  ['Europe/Riga', 'EUR'],
  ['Europe/Vilnius', 'EUR'],
  ['Europe/Nicosia', 'EUR'],
  ['Europe/Malta', 'EUR'],
];

/** Base language subtag of a BCP-47 tag, lower-cased, aliases resolved. */
export function normalizeLanguageTag(tag: string | null | undefined): string {
  if (!tag) return '';
  const base = tag.trim().split(/[-_]/)[0].toLowerCase();
  return LANGUAGE_ALIASES[base] ?? base;
}

/**
 * Region subtag of a BCP-47 tag (`en-NG` → NG, `zh-Hans-CN` → CN).
 *
 * Returns an empty string when the tag carries no region, so the caller can
 * fall through to the time zone instead of guessing.
 */
export function regionFromTag(tag: string | null | undefined): string {
  if (!tag) return '';
  const parts = tag.trim().replace(/_/g, '-').split('-');
  if (parts.length < 2) return '';
  // Skip script subtags (4 letters, e.g. Hans/Hant/Latn) and variants.
  for (const part of parts.slice(1)) {
    if (/^[a-zA-Z]{2}$/.test(part)) return part.toUpperCase();
  }
  return '';
}

/**
 * Best supported language for the browser's ordered preference list.
 * Falls back to English (the catalogue's source language).
 */
export function detectLanguage(languages: readonly (string | null | undefined)[]): string {
  for (const tag of languages) {
    const code = normalizeLanguageTag(tag);
    if (SUPPORTED_LANGUAGE_CODES.includes(code)) return code;
  }
  return 'en';
}

/**
 * Best supported currency for the browser's language list + time zone.
 * Region hints win over the time zone; the platform base currency is last.
 */
export function detectCurrency(
  languages: readonly (string | null | undefined)[],
  timeZone: string | null | undefined,
): string {
  for (const tag of languages) {
    const region = regionFromTag(tag);
    const currency = region ? REGION_CURRENCY[region] : undefined;
    if (currency && SUPPORTED_CURRENCY_CODES.includes(currency)) return currency;
  }
  if (timeZone) {
    for (const [zone, currency] of TIMEZONE_CURRENCY) {
      const matches = zone.endsWith('/') ? timeZone.startsWith(zone) : timeZone === zone;
      if (matches && SUPPORTED_CURRENCY_CODES.includes(currency)) return currency;
    }
  }
  return PLATFORM_CURRENCY;
}

export interface DetectedLocale {
  language: string;
  currency: string;
  /** True when the language came from the browser rather than the English default. */
  languageDetected: boolean;
  /** True when the currency came from a region/time-zone hint. */
  currencyDetected: boolean;
}

/**
 * Resolve the language + currency implied by the browser, without touching
 * storage. `agreeOnCurrency` decides what happens when the browser reports
 * several languages from different currency regions (e.g. `fr-FR`, `en-NG`):
 * the first supported region wins, matching the order the user ranked them.
 */
export function detectLocale(input: {
  languages?: readonly (string | null | undefined)[];
  language?: string | null;
  timeZone?: string | null;
}): DetectedLocale {
  const tags = (input.languages?.length ? input.languages : input.language ? [input.language] : [])
    .filter((tag): tag is string => Boolean(tag && tag.trim()));
  const language = detectLanguage(tags);
  const currency = detectCurrency(tags, input.timeZone);
  return {
    language,
    currency,
    languageDetected: language !== 'en',
    currencyDetected: currency !== PLATFORM_CURRENCY,
  };
}

/** Convenience wrapper reading the live browser signals (client only). */
export function detectBrowserLocale(): DetectedLocale {
  if (typeof navigator === 'undefined') {
    return { language: 'en', currency: PLATFORM_CURRENCY, languageDetected: false, currencyDetected: false };
  }
  let timeZone: string | null = null;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    timeZone = null;
  }
  return detectLocale({ languages: navigator.languages, language: navigator.language, timeZone });
}

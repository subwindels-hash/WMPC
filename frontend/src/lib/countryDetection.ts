/**
 * Country auto-detection for flag display.
 *
 * The footer country pill and the "Other services" rail show the visitor's
 * own flag. Detection follows the exact privacy stance of localeDetection:
 * browser signals only — the region subtags of `navigator.languages` first
 * (`en-NG` → NG, `fr-SN` → SN), then the IANA time zone, then the platform's
 * base country. No cookies, no IP lookup, nothing leaves the device, and a
 * manual account/locale choice is never consulted here (flags are display
 * hints, not preferences).
 */

import { regionFromTag } from '@/lib/localeDetection';
import { REGISTRATION_COUNTRIES } from '@/lib/countries';

/** Platform base country — the flag shown when nothing can be inferred. */
export const PLATFORM_COUNTRY = 'NG';

const EXTRA_COUNTRY_NAMES: Record<string, string> = {
  // Time-zone countries outside the sign-up list.
  GA: 'Gabon',
  HK: 'Hong Kong',
};

const COUNTRY_NAMES: Record<string, string> = Object.fromEntries(
  REGISTRATION_COUNTRIES.map((country) => [country.code, country.name]),
);

/** Human-readable country name; an unknown visitor location is global, not Nigerian. */
export function countryName(code: string): string {
  const upper = (code ?? '').trim().toUpperCase();
  if (!upper) return 'Global';
  return COUNTRY_NAMES[upper] ?? EXTRA_COUNTRY_NAMES[upper] ?? upper;
}

/**
 * Unicode flag emoji for an ISO 3166-1 alpha-2 code, built from regional
 * indicator symbols (any code renders — no image assets needed). Returns ''
 * for anything that is not exactly two letters; browsers without emoji flag
 * support (Windows) degrade to the letter pair, so callers pair the flag with
 * the country name where the flag carries meaning.
 */
export function flagEmoji(code: string): string {
  if (!/^[a-zA-Z]{2}$/.test(code.trim())) return '';
  return code
    .trim()
    .toUpperCase()
    .replace(/./g, (letter) => String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65));
}

/**
 * Time-zone → country, checked only when the browser exposes no usable
 * region. Mirrors the zone list of localeDetection's TIMEZONE_CURRENCY.
 * Prefix entries (ending in `/`) match every zone inside that area.
 */
const TIMEZONE_COUNTRY: ReadonlyArray<readonly [string, string]> = [
  ['Africa/Lagos', 'NG'],
  ['Africa/Accra', 'GH'],
  ['Africa/Nairobi', 'KE'],
  ['Africa/Johannesburg', 'ZA'],
  ['Africa/Cairo', 'EG'],
  ['Africa/Dar_es_Salaam', 'TZ'],
  ['Africa/Kampala', 'UG'],
  ['Africa/Kigali', 'RW'],
  ['Africa/Addis_Ababa', 'ET'],
  ['Africa/Casablanca', 'MA'],
  ['Africa/El_Aaiun', 'MA'],
  ['Africa/Dakar', 'SN'],
  ['Africa/Abidjan', 'CI'],
  ['Africa/Douala', 'CM'],
  ['Africa/Libreville', 'GA'],
  ['Asia/Dubai', 'AE'],
  ['Asia/Riyadh', 'SA'],
  ['Asia/Shanghai', 'CN'],
  ['Asia/Hong_Kong', 'HK'],
  ['Asia/Tokyo', 'JP'],
  ['Asia/Kolkata', 'IN'],
  ['Asia/Calcutta', 'IN'],
  ['Asia/Singapore', 'SG'],
  ['Europe/Istanbul', 'TR'],
  ['America/Sao_Paulo', 'BR'],
  ['America/Toronto', 'CA'],
  ['America/Vancouver', 'CA'],
  ['Australia/', 'AU'],
  ['Europe/Zurich', 'CH'],
  ['Europe/London', 'GB'],
  ['America/New_York', 'US'],
  ['America/Chicago', 'US'],
  ['America/Denver', 'US'],
  ['America/Phoenix', 'US'],
  ['America/Los_Angeles', 'US'],
  ['America/Anchorage', 'US'],
  ['Pacific/Honolulu', 'US'],
  // Euro area — each zone maps to its own country for flag purposes.
  ['Europe/Paris', 'FR'],
  ['Europe/Berlin', 'DE'],
  ['Europe/Madrid', 'ES'],
  ['Europe/Rome', 'IT'],
  ['Europe/Amsterdam', 'NL'],
  ['Europe/Lisbon', 'PT'],
  ['Europe/Brussels', 'BE'],
  ['Europe/Vienna', 'AT'],
  ['Europe/Helsinki', 'FI'],
  ['Europe/Athens', 'GR'],
  ['Europe/Dublin', 'IE'],
  ['Europe/Luxembourg', 'LU'],
  ['Europe/Bratislava', 'SK'],
  ['Europe/Ljubljana', 'SI'],
  ['Europe/Tallinn', 'EE'],
  ['Europe/Riga', 'LV'],
  ['Europe/Vilnius', 'LT'],
  ['Europe/Nicosia', 'CY'],
  ['Europe/Malta', 'MT'],
];

/**
 * Best country guess for a browser's ordered language list + time zone.
 * The first language tag carrying a region subtag wins (the order the user
 * ranked them), then the time zone, then the platform base country.
 */
export function detectCountryCode(
  languages: readonly (string | null | undefined)[],
  timeZone: string | null | undefined,
  fallback = PLATFORM_COUNTRY,
): string {
  for (const tag of languages) {
    const region = regionFromTag(tag);
    if (region) return region;
  }
  if (timeZone) {
    for (const [zone, country] of TIMEZONE_COUNTRY) {
      const matches = zone.endsWith('/') ? timeZone.startsWith(zone) : timeZone === zone;
      if (matches) return country;
    }
  }
  return fallback;
}

/** Convenience wrapper reading live browser signals (client only). */
export function detectBrowserCountry(fallback = PLATFORM_COUNTRY): string {
  if (typeof navigator === 'undefined') return fallback;
  let timeZone: string | null = null;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    timeZone = null;
  }
  const languages = (navigator.languages?.length ? navigator.languages : [navigator.language]) ?? [];
  return detectCountryCode(languages, timeZone, fallback);
}

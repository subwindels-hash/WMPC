/**
 * Country auto-detection for the mobile flag display.
 *
 * Port of `frontend/src/lib/countryDetection.ts`. Detection uses on-device
 * signals only — nothing leaves the phone:
 *
 *   1. region subtags of the device's preferred locales (expo-localization
 *      `getLocales()` → `languageTag`, `en-NG` → NG, `fr-SN` → SN);
 *   2. the IANA time zone (`expo-localization.getCalendars()[0].timeZone` or
 *      a sane fallback);
 *   3. the platform base country (Nigeria).
 *
 * This mirrors the privacy stance of locale detection on web: no IP lookup,
 * no cookies sent anywhere, and the detection produces a display hint only
 * — a user's manual country choice (stored in `prefs.countryCode` or their
 * signed-in account) always wins.
 */

import * as Localization from "expo-localization";

/** Platform base country — the flag shown when nothing can be inferred. */
export const PLATFORM_COUNTRY = "NG";

/** ISO 3166-1 alpha-2 → country name, covering every country the web ships. */
export const COUNTRY_NAMES: Record<string, string> = {
  // Africa
  NG: "Nigeria",
  GH: "Ghana",
  KE: "Kenya",
  ZA: "South Africa",
  EG: "Egypt",
  MA: "Morocco",
  SN: "Senegal",
  CI: "Côte d'Ivoire",
  TZ: "Tanzania",
  UG: "Uganda",
  RW: "Rwanda",
  ET: "Ethiopia",
  CM: "Cameroon",
  GA: "Gabon",
  BF: "Burkina Faso",
  BJ: "Benin",
  TG: "Togo",
  NE: "Niger",
  ML: "Mali",
  TD: "Chad",
  CG: "Congo",
  CF: "Central African Republic",
  // Middle East / Asia
  AE: "United Arab Emirates",
  SA: "Saudi Arabia",
  IN: "India",
  PK: "Pakistan",
  BD: "Bangladesh",
  CN: "China",
  HK: "Hong Kong",
  JP: "Japan",
  KR: "South Korea",
  SG: "Singapore",
  MY: "Malaysia",
  ID: "Indonesia",
  PH: "Philippines",
  TH: "Thailand",
  VN: "Vietnam",
  TR: "Turkey",
  IL: "Israel",
  // Europe
  GB: "United Kingdom",
  IE: "Ireland",
  FR: "France",
  DE: "Germany",
  NL: "Netherlands",
  BE: "Belgium",
  ES: "Spain",
  IT: "Italy",
  PT: "Portugal",
  SE: "Sweden",
  NO: "Norway",
  DK: "Denmark",
  FI: "Finland",
  PL: "Poland",
  CH: "Switzerland",
  AT: "Austria",
  GR: "Greece",
  UA: "Ukraine",
  RU: "Russia",
  LU: "Luxembourg",
  SK: "Slovakia",
  SI: "Slovenia",
  EE: "Estonia",
  LV: "Latvia",
  LT: "Lithuania",
  CY: "Cyprus",
  MT: "Malta",
  CZ: "Czech Republic",
  HU: "Hungary",
  RO: "Romania",
  BG: "Bulgaria",
  HR: "Croatia",
  RS: "Serbia",
  // Americas
  US: "United States",
  CA: "Canada",
  MX: "Mexico",
  BR: "Brazil",
  AR: "Argentina",
  CO: "Colombia",
  CL: "Chile",
  PE: "Peru",
  // Oceania
  AU: "Australia",
  NZ: "New Zealand",
};

/** Countries presented in the mobile flag picker (flag + name + code). */
export interface CountryOption {
  code: string;
  name: string;
}

/**
 * Alphabetically ordered global list offered in the flag picker. No country is
 * presented as the default destination for an unknown visitor.
 */
export const FLAG_COUNTRIES: CountryOption[] = [
  { code: "NG", name: COUNTRY_NAMES.NG },
  { code: "GH", name: COUNTRY_NAMES.GH },
  { code: "KE", name: COUNTRY_NAMES.KE },
  { code: "ZA", name: COUNTRY_NAMES.ZA },
  { code: "EG", name: COUNTRY_NAMES.EG },
  { code: "MA", name: COUNTRY_NAMES.MA },
  { code: "SN", name: COUNTRY_NAMES.SN },
  { code: "TZ", name: COUNTRY_NAMES.TZ },
  { code: "UG", name: COUNTRY_NAMES.UG },
  { code: "RW", name: COUNTRY_NAMES.RW },
  { code: "ET", name: COUNTRY_NAMES.ET },
  { code: "CM", name: COUNTRY_NAMES.CM },
  { code: "AE", name: COUNTRY_NAMES.AE },
  { code: "SA", name: COUNTRY_NAMES.SA },
  { code: "IN", name: COUNTRY_NAMES.IN },
  { code: "PK", name: COUNTRY_NAMES.PK },
  { code: "CN", name: COUNTRY_NAMES.CN },
  { code: "JP", name: COUNTRY_NAMES.JP },
  { code: "KR", name: COUNTRY_NAMES.KR },
  { code: "SG", name: COUNTRY_NAMES.SG },
  { code: "MY", name: COUNTRY_NAMES.MY },
  { code: "ID", name: COUNTRY_NAMES.ID },
  { code: "PH", name: COUNTRY_NAMES.PH },
  { code: "TH", name: COUNTRY_NAMES.TH },
  { code: "VN", name: COUNTRY_NAMES.VN },
  { code: "TR", name: COUNTRY_NAMES.TR },
  { code: "GB", name: COUNTRY_NAMES.GB },
  { code: "IE", name: COUNTRY_NAMES.IE },
  { code: "FR", name: COUNTRY_NAMES.FR },
  { code: "DE", name: COUNTRY_NAMES.DE },
  { code: "NL", name: COUNTRY_NAMES.NL },
  { code: "BE", name: COUNTRY_NAMES.BE },
  { code: "ES", name: COUNTRY_NAMES.ES },
  { code: "IT", name: COUNTRY_NAMES.IT },
  { code: "PT", name: COUNTRY_NAMES.PT },
  { code: "CH", name: COUNTRY_NAMES.CH },
  { code: "AT", name: COUNTRY_NAMES.AT },
  { code: "SE", name: COUNTRY_NAMES.SE },
  { code: "NO", name: COUNTRY_NAMES.NO },
  { code: "DK", name: COUNTRY_NAMES.DK },
  { code: "FI", name: COUNTRY_NAMES.FI },
  { code: "PL", name: COUNTRY_NAMES.PL },
  { code: "GR", name: COUNTRY_NAMES.GR },
  { code: "RU", name: COUNTRY_NAMES.RU },
  { code: "UA", name: COUNTRY_NAMES.UA },
  { code: "US", name: COUNTRY_NAMES.US },
  { code: "CA", name: COUNTRY_NAMES.CA },
  { code: "MX", name: COUNTRY_NAMES.MX },
  { code: "BR", name: COUNTRY_NAMES.BR },
  { code: "AR", name: COUNTRY_NAMES.AR },
  { code: "AU", name: COUNTRY_NAMES.AU },
  { code: "NZ", name: COUNTRY_NAMES.NZ },
].sort((a, b) => a.name.localeCompare(b.name));

/** Human-readable country name; unknown locations are global, not Nigerian. */
export function countryName(code: string): string {
  const upper = (code ?? "").trim().toUpperCase();
  if (!upper) return "Global";
  return COUNTRY_NAMES[upper] ?? upper;
}

/**
 * Unicode flag emoji for an ISO 3166-1 alpha-2 code, built from regional
 * indicator symbols. React Native renders these as flag images on both
 * iOS and Android (Apple Color Emoji / Noto Color Emoji ship with the
 * platform), so we don't need to bundle flag SVGs. Windows (RN-web) falls
 * back to the letter pair — callers pair the flag with the country name
 * where the flag carries meaning.
 */
export function flagEmoji(code: string): string {
  if (!/^[a-zA-Z]{2}$/.test((code ?? "").trim())) return "";
  return code
    .trim()
    .toUpperCase()
    .replace(/./g, (letter) =>
      String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65),
    );
}

/**
 * Time-zone → country, checked only when the device exposes no usable
 * region. Mirrors the zone list used by web's countryDetection +
 * localeDetection. Prefix entries (ending in `/`) match every zone inside
 * that area.
 */
const TIMEZONE_COUNTRY: readonly (readonly [string, string])[] = [
  ["Africa/Lagos", "NG"],
  ["Africa/Accra", "GH"],
  ["Africa/Nairobi", "KE"],
  ["Africa/Johannesburg", "ZA"],
  ["Africa/Cairo", "EG"],
  ["Africa/Dar_es_Salaam", "TZ"],
  ["Africa/Kampala", "UG"],
  ["Africa/Kigali", "RW"],
  ["Africa/Addis_Ababa", "ET"],
  ["Africa/Casablanca", "MA"],
  ["Africa/El_Aaiun", "MA"],
  ["Africa/Dakar", "SN"],
  ["Africa/Abidjan", "CI"],
  ["Africa/Douala", "CM"],
  ["Africa/Libreville", "GA"],
  ["Africa/Bamako", "ML"],
  ["Africa/Ouagadougou", "BF"],
  ["Africa/Porto-Novo", "BJ"],
  ["Africa/Lome", "TG"],
  ["Africa/Niamey", "NE"],
  ["Africa/Brazzaville", "CG"],
  ["Africa/Ndjamena", "TD"],
  ["Asia/Dubai", "AE"],
  ["Asia/Riyadh", "SA"],
  ["Asia/Shanghai", "CN"],
  ["Asia/Hong_Kong", "HK"],
  ["Asia/Tokyo", "JP"],
  ["Asia/Seoul", "KR"],
  ["Asia/Kolkata", "IN"],
  ["Asia/Calcutta", "IN"],
  ["Asia/Karachi", "PK"],
  ["Asia/Dhaka", "BD"],
  ["Asia/Bangkok", "TH"],
  ["Asia/Ho_Chi_Minh", "VN"],
  ["Asia/Jakarta", "ID"],
  ["Asia/Kuala_Lumpur", "MY"],
  ["Asia/Manila", "PH"],
  ["Asia/Singapore", "SG"],
  ["Europe/Istanbul", "TR"],
  ["America/Sao_Paulo", "BR"],
  ["America/Argentina/", "AR"],
  ["America/Mexico_City", "MX"],
  ["America/Toronto", "CA"],
  ["America/Vancouver", "CA"],
  ["Australia/", "AU"],
  ["Pacific/Auckland", "NZ"],
  ["Europe/Zurich", "CH"],
  ["Europe/London", "GB"],
  ["Europe/Dublin", "IE"],
  ["Europe/Paris", "FR"],
  ["Europe/Berlin", "DE"],
  ["Europe/Madrid", "ES"],
  ["Europe/Rome", "IT"],
  ["Europe/Amsterdam", "NL"],
  ["Europe/Lisbon", "PT"],
  ["Europe/Brussels", "BE"],
  ["Europe/Vienna", "AT"],
  ["Europe/Helsinki", "FI"],
  ["Europe/Athens", "GR"],
  ["Europe/Stockholm", "SE"],
  ["Europe/Oslo", "NO"],
  ["Europe/Copenhagen", "DK"],
  ["Europe/Warsaw", "PL"],
  ["Europe/Moscow", "RU"],
  ["Europe/Kiev", "UA"],
  ["America/New_York", "US"],
  ["America/Chicago", "US"],
  ["America/Denver", "US"],
  ["America/Phoenix", "US"],
  ["America/Los_Angeles", "US"],
  ["America/Anchorage", "US"],
  ["Pacific/Honolulu", "US"],
];

/**
 * Extract the region (ISO 3166-1 alpha-2) subtag from a BCP-47 language tag.
 * `en-NG` → NG, `zh-Hans-CN` → CN. Returns '' when no region is present.
 */
export function regionFromTag(tag: string | null | undefined): string {
  if (!tag) return "";
  const parts = tag.trim().replace(/_/g, "-").split("-");
  if (parts.length < 2) return "";
  // Skip script subtags (4 letters, e.g. Hans/Hant/Latn) and variants.
  for (const part of parts.slice(1)) {
    if (/^[a-zA-Z]{2}$/.test(part) && part.length === 2) return part.toUpperCase();
  }
  return "";
}

/**
 * Best country guess for a list of language tags + time zone. The first
 * language tag carrying a region subtag wins (the order the user ranked
 * them), then the time zone, then the platform base country.
 */
export function detectCountryCode(
  languageTags: readonly (string | null | undefined)[],
  timeZone: string | null | undefined,
  fallback = PLATFORM_COUNTRY,
): string {
  for (const tag of languageTags) {
    const region = regionFromTag(tag);
    if (region) return region;
  }
  if (timeZone) {
    for (const [zone, country] of TIMEZONE_COUNTRY) {
      const matches = zone.endsWith("/")
        ? timeZone.startsWith(zone)
        : timeZone === zone;
      if (matches) return country;
    }
  }
  return fallback;
}

/** Read the live device signals via expo-localization (safe on every platform). */
export function detectDeviceCountry(fallback = PLATFORM_COUNTRY): string {
  try {
    let tags: (string | null | undefined)[] = [];
    let timeZone: string | null = null;
    try {
      const locales = Localization.getLocales?.() ?? [];
      tags = locales.map((l) => l?.languageTag).filter(Boolean);
      const calendars = Localization.getCalendars?.();
      timeZone = calendars?.[0]?.timeZone ?? null;
    } catch {
      tags = [];
      timeZone = null;
    }
    // Web / react-native-web fallback when expo-localization returns nothing.
    if (
      (tags.length === 0 || !timeZone) &&
      typeof navigator !== "undefined"
    ) {
      if (tags.length === 0) {
        const navLanguages =
          (navigator as Navigator & { languages?: readonly string[] })
            ?.languages ??
          ((navigator as Navigator).language ? [(navigator as Navigator).language] : []);
        tags = [...navLanguages];
      }
      if (!timeZone) {
        try {
          timeZone =
            (Intl.DateTimeFormat() as Intl.DateTimeFormat & {
              resolvedOptions?: () => { timeZone?: string };
            })
              .resolvedOptions?.()
              ?.timeZone ?? null;
        } catch {
          timeZone = null;
        }
      }
    }
    return detectCountryCode(tags, timeZone, fallback);
  } catch {
    return fallback;
  }
}

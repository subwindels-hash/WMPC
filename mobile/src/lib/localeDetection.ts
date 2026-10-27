/**
 * Locale auto-detection for mobile.
 *
 * Port of `frontend/src/lib/localeDetection.ts`. Uses on-device signals only
 * — nothing leaves the phone (same privacy stance as country detection):
 *
 *   1. language ← preferred locales from expo-localization (`getLocales()`),
 *                 matched on the base subtag against SUPPORTED_LANGUAGES.
 *                 `fr-CA` → fr, `pt-BR` → pt, `zh-TW` → zh.
 *   2. currency ← the region subtag of those same tags (`en-NG` → NGN,
 *                 `fr-SN` → XOF), then the IANA time zone, then NGN.
 *
 * The result is used only on first launch (when no preference has been
 * persisted yet); a manual choice from the footer picker always wins.
 */

import * as Localization from "expo-localization";
import { DISPLAY_CURRENCIES } from "../theme/format";
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from "./i18n";

/** Platform base currency, used when nothing can be inferred. */
export const PLATFORM_CURRENCY = "NGN";

/** Language-code aliases some legacy/regional tags report. */
const LANGUAGE_ALIASES: Record<string, string> = {
  iw: "he",
  in: "id",
  ji: "yi",
  cmn: "zh",
  yue: "zh",
  zsm: "ms",
  fil: "tl",
  no: "nb",
};

/** Region (ISO 3166 alpha-2) → display currency. */
const REGION_CURRENCY: Record<string, string> = {
  // Africa
  NG: "NGN", GH: "GHS", KE: "KES", ZA: "ZAR", EG: "EGP",
  TZ: "TZS", UG: "UGX", RW: "RWF", ET: "ETB", MA: "MAD",
  SN: "XOF", CI: "XOF", ML: "XOF", BF: "XOF", BJ: "XOF", TG: "XOF", NE: "XOF",
  CM: "XAF", GA: "XAF", TD: "XAF", CG: "XAF", CF: "XAF",
  // Middle East / Asia
  AE: "AED", SA: "SAR", CN: "CNY", HK: "CNY", JP: "JPY", IN: "INR",
  PK: "PKR", BD: "BDT", SG: "SGD", TR: "TRY", MY: "MYR", ID: "IDR",
  PH: "PHP", TH: "THB", VN: "VND", KR: "KRW",
  // Americas
  US: "USD", CA: "CAD", BR: "BRL", MX: "MXN", AR: "ARS", CO: "COP", CL: "CLP", PE: "PEN",
  // Europe / Oceania
  GB: "GBP", AU: "AUD", NZ: "NZD", CH: "CHF",
  // Euro area
  AT: "EUR", BE: "EUR", CY: "EUR", DE: "EUR", EE: "EUR", ES: "EUR", FI: "EUR", FR: "EUR",
  GR: "EUR", IE: "EUR", IT: "EUR", LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR", NL: "EUR",
  PT: "EUR", SI: "EUR", SK: "EUR",
};

/**
 * Time-zone → currency, checked only when locale tags expose no usable
 * region. Prefix entries (ending in `/`) match every zone inside that area.
 */
const TIMEZONE_CURRENCY: readonly (readonly [string, string])[] = [
  ["Africa/Lagos", "NGN"],
  ["Africa/Accra", "GHS"],
  ["Africa/Nairobi", "KES"],
  ["Africa/Johannesburg", "ZAR"],
  ["Africa/Cairo", "EGP"],
  ["Africa/Dar_es_Salaam", "TZS"],
  ["Africa/Kampala", "UGX"],
  ["Africa/Kigali", "RWF"],
  ["Africa/Addis_Ababa", "ETB"],
  ["Africa/Casablanca", "MAD"],
  ["Africa/El_Aaiun", "MAD"],
  ["Africa/Dakar", "XOF"],
  ["Africa/Abidjan", "XOF"],
  ["Africa/Douala", "XAF"],
  ["Africa/Libreville", "XAF"],
  ["Asia/Dubai", "AED"],
  ["Asia/Riyadh", "SAR"],
  ["Asia/Shanghai", "CNY"],
  ["Asia/Hong_Kong", "CNY"],
  ["Asia/Tokyo", "JPY"],
  ["Asia/Seoul", "KRW"],
  ["Asia/Kolkata", "INR"],
  ["Asia/Calcutta", "INR"],
  ["Asia/Karachi", "PKR"],
  ["Asia/Dhaka", "BDT"],
  ["Asia/Bangkok", "THB"],
  ["Asia/Ho_Chi_Minh", "VND"],
  ["Asia/Jakarta", "IDR"],
  ["Asia/Kuala_Lumpur", "MYR"],
  ["Asia/Manila", "PHP"],
  ["Asia/Singapore", "SGD"],
  ["Europe/Istanbul", "TRY"],
  ["America/Sao_Paulo", "BRL"],
  ["America/Argentina/", "ARS"],
  ["America/Mexico_City", "MXN"],
  ["America/Bogota", "COP"],
  ["America/Santiago", "CL"],
  ["America/Lima", "PEN"],
  ["America/Toronto", "CAD"],
  ["America/Vancouver", "CAD"],
  ["Australia/", "AUD"],
  ["Pacific/Auckland", "NZD"],
  ["Europe/Zurich", "CHF"],
  ["Europe/London", "GBP"],
  ["Europe/Dublin", "EUR"],
  ["Europe/Paris", "EUR"],
  ["Europe/Berlin", "EUR"],
  ["Europe/Madrid", "EUR"],
  ["Europe/Rome", "EUR"],
  ["Europe/Amsterdam", "EUR"],
  ["Europe/Lisbon", "EUR"],
  ["Europe/Brussels", "EUR"],
  ["Europe/Vienna", "EUR"],
  ["Europe/Helsinki", "EUR"],
  ["Europe/Athens", "EUR"],
  ["Europe/Stockholm", "SEK"],
  ["Europe/Oslo", "NOK"],
  ["Europe/Copenhagen", "DKK"],
  ["Europe/Warsaw", "PLN"],
  ["Europe/Moscow", "RUB"],
  ["Europe/Kiev", "UAH"],
  ["America/New_York", "USD"],
  ["America/Chicago", "USD"],
  ["America/Denver", "USD"],
  ["America/Phoenix", "USD"],
  ["America/Los_Angeles", "USD"],
  ["America/Anchorage", "USD"],
  ["Pacific/Honolulu", "USD"],
];

const SUPPORTED_CURRENCY_CODES: readonly string[] = DISPLAY_CURRENCIES.map(
  (c) => c.code,
);
const SUPPORTED_LANGUAGE_CODES: readonly string[] = SUPPORTED_LANGUAGES.map(
  (l) => l.code,
);

/** Base language subtag of a BCP-47 tag, lower-cased, aliases resolved. */
export function normalizeLanguageTag(tag: string | null | undefined): string {
  if (!tag) return "";
  const base = tag.trim().split(/[-_]/)[0].toLowerCase();
  return LANGUAGE_ALIASES[base] ?? base;
}

/**
 * Region subtag of a BCP-47 tag (`en-NG` → NG, `zh-Hans-CN` → CN).
 * Returns '' when the tag carries no region.
 */
export function regionFromTag(tag: string | null | undefined): string {
  if (!tag) return "";
  const parts = tag.trim().replace(/_/g, "-").split("-");
  if (parts.length < 2) return "";
  for (const part of parts.slice(1)) {
    if (/^[a-zA-Z]{2}$/.test(part)) return part.toUpperCase();
  }
  return "";
}

/** Best supported language for the device's ordered locale list. */
export function detectLanguage(
  languageTags: readonly (string | null | undefined)[],
): string {
  for (const tag of languageTags) {
    const code = normalizeLanguageTag(tag);
    if (SUPPORTED_LANGUAGE_CODES.includes(code)) return code;
  }
  return DEFAULT_LANGUAGE.code;
}

/** Best supported currency for the device's locale list + time zone. */
export function detectCurrency(
  languageTags: readonly (string | null | undefined)[],
  timeZone: string | null | undefined,
): string {
  for (const tag of languageTags) {
    const region = regionFromTag(tag);
    const currency = region ? REGION_CURRENCY[region] : undefined;
    if (currency && SUPPORTED_CURRENCY_CODES.includes(currency)) return currency;
  }
  if (timeZone) {
    for (const [zone, currency] of TIMEZONE_CURRENCY) {
      const matches = zone.endsWith("/")
        ? timeZone.startsWith(zone)
        : timeZone === zone;
      if (matches && SUPPORTED_CURRENCY_CODES.includes(currency)) return currency;
    }
  }
  return PLATFORM_CURRENCY;
}

export interface DetectedLocale {
  language: string;
  /** BCP-47 tag matching the detected language (used for i18n/Intl). */
  languageTag: string;
  currency: string;
  languageDetected: boolean;
  currencyDetected: boolean;
}

/** Pure resolver used by tests; takes explicit signals. */
export function detectLocale(input: {
  languageTags?: readonly (string | null | undefined)[];
  timeZone?: string | null;
}): DetectedLocale {
  const tags = (input.languageTags?.length
    ? input.languageTags
    : []
  ).filter((t): t is string => Boolean(t && t.trim()));
  const language = detectLanguage(tags);
  const currency = detectCurrency(tags, input.timeZone);
  // Pick the matching SUPPORTED_LANGUAGES entry for its canonical tag.
  const match = SUPPORTED_LANGUAGES.find((l) => l.code === language);
  return {
    language,
    languageTag: match?.tag ?? DEFAULT_LANGUAGE.tag,
    currency,
    languageDetected: language !== DEFAULT_LANGUAGE.code,
    currencyDetected: currency !== PLATFORM_CURRENCY,
  };
}

/** Read the live device signals via expo-localization (safe on every platform). */
export function detectDeviceLocale(): DetectedLocale {
  try {
    let tags: (string | null | undefined)[] = [];
    let timeZone: string | null = null;

    // Try expo-localization first (native iOS/Android). On web, it can return
    // empty arrays in some preview/sandbox environments, or throw if
    // `Intl.Locale` (used internally) doesn't support the reported tag.
    // In either case fall through to the browser's own navigator APIs below.
    try {
      const locales = Localization.getLocales?.() ?? [];
      tags = locales
        .map((l) => {
          try {
            return l?.languageTag;
          } catch {
            return null;
          }
        })
        .filter(Boolean) as string[];
      const calendars = Localization.getCalendars?.();
      timeZone = calendars?.[0]?.timeZone ?? null;
    } catch {
      tags = [];
      timeZone = null;
    }

    // Web / react-native-web fallback: expo-localization doesn't always
    // populate reliably inside sandboxes, but the browser's own APIs are
    // always authoritative on web and match web's detectBrowserLocale().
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

    return detectLocale({ languageTags: tags, timeZone });
  } catch {
    return {
      language: DEFAULT_LANGUAGE.code,
      languageTag: DEFAULT_LANGUAGE.tag,
      currency: PLATFORM_CURRENCY,
      languageDetected: false,
      currencyDetected: false,
    };
  }
}

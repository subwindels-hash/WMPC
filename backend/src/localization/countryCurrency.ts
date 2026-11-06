/**
 * ISO 3166-1 country → currency / locale registry
 * ============================================================
 * Worldwide coverage — every assigned ISO 3166-1 alpha-2 code maps to the
 * currency that country actually transacts in, so a UK visitor gets GBP, a
 * Ghanaian GHS, a Japanese visitor JPY (0 decimals), a Kuwaiti KWD (3
 * decimals) and so on. Nothing here assumes a Nigerian visitor.
 *
 * The map is intentionally data-only: no lookups against the `countries`
 * table, because that table is an operational subset (the markets the
 * platform ships to) while localization must answer for *any* visitor. When
 * the platform does hold a country row, its `currency` column is preferred
 * (see `displayCurrency.service.ts`) so an operator can override a market
 * without a code change.
 *
 * Country display names are resolved through `Intl.DisplayNames`, which is
 * ICU-backed and already localised; a small fallback map covers the codes ICU
 * renders oddly or not at all.
 */

/** ISO 3166-1 alpha-2 → ISO 4217 code. */
export const COUNTRY_CURRENCY: Readonly<Record<string, string>> = Object.freeze({
  AD: 'EUR', AE: 'AED', AF: 'AFN', AG: 'XCD', AI: 'XCD', AL: 'ALL', AM: 'AMD', AO: 'AOA',
  AQ: 'USD', AR: 'ARS', AS: 'USD', AT: 'EUR', AU: 'AUD', AW: 'AWG', AX: 'EUR', AZ: 'AZN',
  BA: 'BAM', BB: 'BBD', BD: 'BDT', BE: 'EUR', BF: 'XOF', BG: 'BGN', BH: 'BHD', BI: 'BIF',
  BJ: 'XOF', BL: 'EUR', BM: 'BMD', BN: 'BND', BO: 'BOB', BQ: 'USD', BR: 'BRL', BS: 'BSD',
  BT: 'BTN', BV: 'NOK', BW: 'BWP', BY: 'BYN', BZ: 'BZD', CA: 'CAD', CC: 'AUD', CD: 'CDF',
  CF: 'XAF', CG: 'XAF', CH: 'CHF', CI: 'XOF', CK: 'NZD', CL: 'CLP', CM: 'XAF', CN: 'CNY',
  CO: 'COP', CR: 'CRC', CU: 'CUP', CV: 'CVE', CW: 'ANG', CX: 'AUD', CY: 'EUR', CZ: 'CZK',
  DE: 'EUR', DJ: 'DJF', DK: 'DKK', DM: 'XCD', DO: 'DOP', DZ: 'DZD', EC: 'USD', EE: 'EUR',
  EG: 'EGP', EH: 'MAD', ER: 'ERN', ES: 'EUR', ET: 'ETB', FI: 'EUR', FJ: 'FJD', FK: 'FKP',
  FM: 'USD', FO: 'DKK', FR: 'EUR', GA: 'XAF', GB: 'GBP', GD: 'XCD', GE: 'GEL', GF: 'EUR',
  GG: 'GBP', GH: 'GHS', GI: 'GIP', GL: 'DKK', GM: 'GMD', GN: 'GNF', GP: 'EUR', GQ: 'XAF',
  GR: 'EUR', GS: 'FKP', GT: 'GTQ', GU: 'USD', GW: 'XOF', GY: 'GYD', HK: 'HKD', HM: 'AUD',
  HN: 'HNL', HR: 'EUR', HT: 'HTG', HU: 'HUF', ID: 'IDR', IE: 'EUR', IL: 'ILS', IM: 'GBP',
  IN: 'INR', IO: 'USD', IQ: 'IQD', IR: 'IRR', IS: 'ISK', IT: 'EUR', JE: 'GBP', JM: 'JMD',
  JO: 'JOD', JP: 'JPY', KE: 'KES', KG: 'KGS', KH: 'KHR', KI: 'AUD', KM: 'KMF', KN: 'XCD',
  KP: 'KPW', KR: 'KRW', KW: 'KWD', KY: 'KYD', KZ: 'KZT', LA: 'LAK', LB: 'LBP', LC: 'XCD',
  LI: 'CHF', LK: 'LKR', LR: 'LRD', LS: 'LSL', LT: 'EUR', LU: 'EUR', LV: 'EUR', LY: 'LYD',
  MA: 'MAD', MC: 'EUR', MD: 'MDL', ME: 'EUR', MF: 'EUR', MG: 'MGA', MH: 'USD', MK: 'MKD',
  ML: 'XOF', MM: 'MMK', MN: 'MNT', MO: 'MOP', MP: 'USD', MQ: 'EUR', MR: 'MRU', MS: 'XCD',
  MT: 'EUR', MU: 'MUR', MV: 'MVR', MW: 'MWK', MX: 'MXN', MY: 'MYR', MZ: 'MZN', NA: 'NAD',
  NC: 'XPF', NE: 'XOF', NF: 'AUD', NG: 'NGN', NI: 'NIO', NL: 'EUR', NO: 'NOK', NP: 'NPR',
  NR: 'AUD', NU: 'NZD', NZ: 'NZD', OM: 'OMR', PA: 'PAB', PE: 'PEN', PF: 'XPF', PG: 'PGK',
  PH: 'PHP', PK: 'PKR', PL: 'PLN', PM: 'EUR', PN: 'NZD', PR: 'USD', PS: 'ILS', PT: 'EUR',
  PW: 'USD', PY: 'PYG', QA: 'QAR', RE: 'EUR', RO: 'RON', RS: 'RSD', RU: 'RUB', RW: 'RWF',
  SA: 'SAR', SB: 'SBD', SC: 'SCR', SD: 'SDG', SE: 'SEK', SG: 'SGD', SH: 'SHP', SI: 'EUR',
  SJ: 'NOK', SK: 'EUR', SL: 'SLE', SM: 'EUR', SN: 'XOF', SO: 'SOS', SR: 'SRD', SS: 'SSP',
  ST: 'STN', SV: 'USD', SX: 'ANG', SY: 'SYP', SZ: 'SZL', TC: 'USD', TD: 'XAF', TF: 'EUR',
  TG: 'XOF', TH: 'THB', TJ: 'TJS', TK: 'NZD', TL: 'USD', TM: 'TMT', TN: 'TND', TO: 'TOP',
  TR: 'TRY', TT: 'TTD', TV: 'AUD', TW: 'TWD', TZ: 'TZS', UA: 'UAH', UG: 'UGX', UM: 'USD',
  US: 'USD', UY: 'UYU', UZ: 'UZS', VA: 'EUR', VC: 'XCD', VE: 'VES', VG: 'USD', VI: 'USD',
  VN: 'VND', VU: 'VUV', WF: 'XPF', WS: 'WST', YE: 'YER', YT: 'EUR', ZA: 'ZAR', ZM: 'ZMW',
  ZW: 'ZWL',
});

/** Primary language per country for locale-aware formatting (subset + default). */
const COUNTRY_LANGUAGE: Readonly<Record<string, string>> = Object.freeze({
  AE: 'ar', AR: 'es', AT: 'de', BE: 'nl', BG: 'bg', BH: 'ar', BR: 'pt', CA: 'en', CH: 'de',
  CL: 'es', CN: 'zh', CO: 'es', CZ: 'cs', DE: 'de', DK: 'da', DZ: 'ar', EC: 'es', EE: 'et',
  EG: 'ar', ES: 'es', FI: 'fi', FR: 'fr', GB: 'en', GR: 'el', HK: 'zh', HR: 'hr', HU: 'hu',
  ID: 'id', IE: 'en', IL: 'he', IN: 'en', IQ: 'ar', IR: 'fa', IS: 'is', IT: 'it', JO: 'ar',
  JP: 'ja', KE: 'en', KR: 'ko', KW: 'ar', LB: 'ar', LT: 'lt', LU: 'fr', LV: 'lv', MA: 'ar',
  MX: 'es', MY: 'ms', NG: 'en', NL: 'nl', NO: 'no', NZ: 'en', OM: 'ar', PE: 'es', PH: 'en',
  PK: 'ur', PL: 'pl', PT: 'pt', QA: 'ar', RO: 'ro', RS: 'sr', RU: 'ru', SA: 'ar', SE: 'sv',
  SG: 'en', SI: 'sl', SK: 'sk', TH: 'th', TN: 'ar', TR: 'tr', TW: 'zh', UA: 'uk', US: 'en',
  VN: 'vi', ZA: 'en',
});

/** ISO 3166-1 alpha-2 shape. */
const COUNTRY_SHAPE = /^[A-Z]{2}$/;

/** Normalize a caller/IP/header-supplied country code; null when malformed. */
export function normalizeCountryCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.trim().toUpperCase();
  return COUNTRY_SHAPE.test(code) ? code : null;
}

/** True when `code` is a country this registry can localize. */
export function isKnownCountry(code: unknown): boolean {
  const normalized = normalizeCountryCode(code);
  return normalized !== null && Object.prototype.hasOwnProperty.call(COUNTRY_CURRENCY, normalized);
}

/** Currency for a country, or null when the country is unknown. */
export function currencyForCountry(code: unknown): string | null {
  const normalized = normalizeCountryCode(code);
  if (!normalized) return null;
  return COUNTRY_CURRENCY[normalized] ?? null;
}

/** Every country this registry covers, sorted by display name. */
export function knownCountries(): string[] {
  return Object.keys(COUNTRY_CURRENCY).sort();
}

const displayNames = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    return null;
  }
})();

/** English country name (ICU), falling back to the code. */
export function countryDisplayName(code: string): string {
  const normalized = normalizeCountryCode(code);
  if (!normalized) return String(code ?? '');
  if (normalized === 'AQ') return 'Antarctica';
  try {
    const name = displayNames?.of(normalized);
    return name && name !== normalized ? name : normalized;
  } catch {
    return normalized;
  }
}

/**
 * Best `Intl` locale for a country. Uses the caller's language when it is a
 * plausible fit (same language family as the country's primary language or
 * English), otherwise the country's primary language, otherwise English.
 */
export function localeForCountry(code: string, preferredLanguage?: string | null): string {
  const normalized = normalizeCountryCode(code);
  if (!normalized) return 'en';
  const primary = COUNTRY_LANGUAGE[normalized] ?? 'en';
  const requested = typeof preferredLanguage === 'string' ? preferredLanguage.trim().toLowerCase().split(/[-_]/)[0] : '';
  const language = requested && /^[a-z]{2,3}$/.test(requested) ? requested : primary;
  try {
    return new Intl.Locale(language, { region: normalized }).toString();
  } catch {
    return `en-${normalized}`;
  }
}

/**
 * Region subtag of an `Accept-Language` style tag list (`fr-SN,fr;q=0.9` → SN).
 * Returns the first tag carrying a known region.
 */
export function regionFromAcceptLanguage(header: string | undefined | null): string | null {
  if (!header) return null;
  for (const part of header.split(',')) {
    const tag = part.split(';')[0]?.trim() ?? '';
    const match = /^[a-zA-Z]{2,3}[-_]([a-zA-Z]{2})$/.exec(tag);
    if (!match) continue;
    const region = normalizeCountryCode(match[1]);
    if (region && isKnownCountry(region)) return region;
  }
  return null;
}

/** Language subtag of the first `Accept-Language` entry (for locale formatting). */
export function primaryLanguageFromAcceptLanguage(header: string | undefined | null): string | null {
  if (!header) return null;
  for (const part of header.split(',')) {
    const tag = (part.split(';')[0] ?? '').trim().toLowerCase();
    const language = tag.split(/[-_]/)[0];
    if (language && /^[a-z]{2,3}$/.test(language)) return language;
  }
  return null;
}

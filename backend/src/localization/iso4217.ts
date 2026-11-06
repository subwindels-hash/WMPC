/**
 * ISO 4217 currency registry
 * ============================================================
 * The approved-currency list every localization surface validates against.
 *
 * Why a registry and not `Intl` alone: `Intl.NumberFormat` happily formats
 * *any* three-letter string as a currency (it renders "XYZ 12.00"), so it
 * cannot be used to decide whether a code submitted by a visitor is a real
 * currency. Nothing reaches a conversion path — or a payment provider — unless
 * it appears here first.
 *
 * `minorUnits` is the ISO 4217 "minor unit" for the currency: 2 for
 * NGN/USD/EUR/GBP, 0 for JPY/KRW/XOF, 3 for KWD/BHD/OMR/JOD/TND/LYD/IQD.
 * Conversions round to exactly this many decimal places (see
 * `displayCurrency.service.ts`), which is also what the `currencies` table's
 * `precision_digits` column records.
 */

export interface Iso4217Currency {
  /** ISO 4217 alphabetic code. */
  code: string;
  /** English display name. */
  name: string;
  /** Symbol as commonly rendered (falls back to the code). */
  symbol: string;
  /** ISO 4217 minor unit — decimal places for display and rounding. */
  minorUnits: 0 | 2 | 3;
}

/**
 * Active ISO 4217 alphabetic codes (fund codes and the precious-metal
 * pseudo-currencies XAU/XAG/XPT/XPD are deliberately excluded: they are not
 * shopper display currencies and are not accepted by payment providers).
 */
export const ISO_4217_CURRENCIES: readonly Iso4217Currency[] = Object.freeze([
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', minorUnits: 2 },
  { code: 'AFN', name: 'Afghan Afghani', symbol: '؋', minorUnits: 2 },
  { code: 'ALL', name: 'Albanian Lek', symbol: 'L', minorUnits: 2 },
  { code: 'AMD', name: 'Armenian Dram', symbol: '֏', minorUnits: 2 },
  { code: 'ANG', name: 'Netherlands Antillean Guilder', symbol: 'ƒ', minorUnits: 2 },
  { code: 'AOA', name: 'Angolan Kwanza', symbol: 'Kz', minorUnits: 2 },
  { code: 'ARS', name: 'Argentine Peso', symbol: 'AR$', minorUnits: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', minorUnits: 2 },
  { code: 'AWG', name: 'Aruban Florin', symbol: 'ƒ', minorUnits: 2 },
  { code: 'AZN', name: 'Azerbaijani Manat', symbol: '₼', minorUnits: 2 },
  { code: 'BAM', name: 'Bosnia-Herzegovina Convertible Mark', symbol: 'KM', minorUnits: 2 },
  { code: 'BBD', name: 'Barbadian Dollar', symbol: 'Bds$', minorUnits: 2 },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', minorUnits: 2 },
  { code: 'BGN', name: 'Bulgarian Lev', symbol: 'лв', minorUnits: 2 },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'د.ب', minorUnits: 3 },
  { code: 'BIF', name: 'Burundian Franc', symbol: 'FBu', minorUnits: 0 },
  { code: 'BMD', name: 'Bermudan Dollar', symbol: 'BD$', minorUnits: 2 },
  { code: 'BND', name: 'Brunei Dollar', symbol: 'B$', minorUnits: 2 },
  { code: 'BOB', name: 'Bolivian Boliviano', symbol: 'Bs', minorUnits: 2 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', minorUnits: 2 },
  { code: 'BSD', name: 'Bahamian Dollar', symbol: 'B$', minorUnits: 2 },
  { code: 'BTN', name: 'Bhutanese Ngultrum', symbol: 'Nu.', minorUnits: 2 },
  { code: 'BWP', name: 'Botswana Pula', symbol: 'P', minorUnits: 2 },
  { code: 'BYN', name: 'Belarusian Ruble', symbol: 'Br', minorUnits: 2 },
  { code: 'BZD', name: 'Belize Dollar', symbol: 'BZ$', minorUnits: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', minorUnits: 2 },
  { code: 'CDF', name: 'Congolese Franc', symbol: 'FC', minorUnits: 2 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', minorUnits: 2 },
  { code: 'CLP', name: 'Chilean Peso', symbol: 'CLP$', minorUnits: 0 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', minorUnits: 2 },
  { code: 'COP', name: 'Colombian Peso', symbol: 'COL$', minorUnits: 2 },
  { code: 'CRC', name: 'Costa Rican Colón', symbol: '₡', minorUnits: 2 },
  { code: 'CUP', name: 'Cuban Peso', symbol: 'CUP$', minorUnits: 2 },
  { code: 'CVE', name: 'Cape Verdean Escudo', symbol: 'Esc', minorUnits: 2 },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč', minorUnits: 2 },
  { code: 'DJF', name: 'Djiboutian Franc', symbol: 'Fdj', minorUnits: 0 },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr', minorUnits: 2 },
  { code: 'DOP', name: 'Dominican Peso', symbol: 'RD$', minorUnits: 2 },
  { code: 'DZD', name: 'Algerian Dinar', symbol: 'د.ج', minorUnits: 2 },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', minorUnits: 2 },
  { code: 'ERN', name: 'Eritrean Nakfa', symbol: 'Nfk', minorUnits: 2 },
  { code: 'ETB', name: 'Ethiopian Birr', symbol: 'Br', minorUnits: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', minorUnits: 2 },
  { code: 'FJD', name: 'Fijian Dollar', symbol: 'FJ$', minorUnits: 2 },
  { code: 'FKP', name: 'Falkland Islands Pound', symbol: 'FK£', minorUnits: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', minorUnits: 2 },
  { code: 'GEL', name: 'Georgian Lari', symbol: '₾', minorUnits: 2 },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', minorUnits: 2 },
  { code: 'GIP', name: 'Gibraltar Pound', symbol: 'GI£', minorUnits: 2 },
  { code: 'GMD', name: 'Gambian Dalasi', symbol: 'D', minorUnits: 2 },
  { code: 'GNF', name: 'Guinean Franc', symbol: 'FG', minorUnits: 0 },
  { code: 'GTQ', name: 'Guatemalan Quetzal', symbol: 'Q', minorUnits: 2 },
  { code: 'GYD', name: 'Guyanese Dollar', symbol: 'GY$', minorUnits: 2 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', minorUnits: 2 },
  { code: 'HNL', name: 'Honduran Lempira', symbol: 'L', minorUnits: 2 },
  { code: 'HTG', name: 'Haitian Gourde', symbol: 'G', minorUnits: 2 },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft', minorUnits: 2 },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', minorUnits: 2 },
  { code: 'ILS', name: 'Israeli New Shekel', symbol: '₪', minorUnits: 2 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', minorUnits: 2 },
  { code: 'IQD', name: 'Iraqi Dinar', symbol: 'ع.د', minorUnits: 3 },
  { code: 'IRR', name: 'Iranian Rial', symbol: '﷼', minorUnits: 2 },
  { code: 'ISK', name: 'Icelandic Króna', symbol: 'kr', minorUnits: 0 },
  { code: 'JMD', name: 'Jamaican Dollar', symbol: 'J$', minorUnits: 2 },
  { code: 'JOD', name: 'Jordanian Dinar', symbol: 'د.ا', minorUnits: 3 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', minorUnits: 0 },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', minorUnits: 2 },
  { code: 'KGS', name: 'Kyrgyzstani Som', symbol: 'som', minorUnits: 2 },
  { code: 'KHR', name: 'Cambodian Riel', symbol: '៛', minorUnits: 2 },
  { code: 'KMF', name: 'Comorian Franc', symbol: 'CF', minorUnits: 0 },
  { code: 'KPW', name: 'North Korean Won', symbol: '₩', minorUnits: 2 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', minorUnits: 0 },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'د.ك', minorUnits: 3 },
  { code: 'KYD', name: 'Cayman Islands Dollar', symbol: 'CI$', minorUnits: 2 },
  { code: 'KZT', name: 'Kazakhstani Tenge', symbol: '₸', minorUnits: 2 },
  { code: 'LAK', name: 'Lao Kip', symbol: '₭', minorUnits: 2 },
  { code: 'LBP', name: 'Lebanese Pound', symbol: 'ل.ل', minorUnits: 2 },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs', minorUnits: 2 },
  { code: 'LRD', name: 'Liberian Dollar', symbol: 'L$', minorUnits: 2 },
  { code: 'LSL', name: 'Lesotho Loti', symbol: 'L', minorUnits: 2 },
  { code: 'LYD', name: 'Libyan Dinar', symbol: 'ل.د', minorUnits: 3 },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'د.م.', minorUnits: 2 },
  { code: 'MDL', name: 'Moldovan Leu', symbol: 'L', minorUnits: 2 },
  { code: 'MGA', name: 'Malagasy Ariary', symbol: 'Ar', minorUnits: 2 },
  { code: 'MKD', name: 'Macedonian Denar', symbol: 'ден', minorUnits: 2 },
  { code: 'MMK', name: 'Myanmar Kyat', symbol: 'K', minorUnits: 2 },
  { code: 'MNT', name: 'Mongolian Tögrög', symbol: '₮', minorUnits: 2 },
  { code: 'MOP', name: 'Macanese Pataca', symbol: 'MOP$', minorUnits: 2 },
  { code: 'MRU', name: 'Mauritanian Ouguiya', symbol: 'UM', minorUnits: 2 },
  { code: 'MUR', name: 'Mauritian Rupee', symbol: '₨', minorUnits: 2 },
  { code: 'MVR', name: 'Maldivian Rufiyaa', symbol: 'Rf', minorUnits: 2 },
  { code: 'MWK', name: 'Malawian Kwacha', symbol: 'MK', minorUnits: 2 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', minorUnits: 2 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', minorUnits: 2 },
  { code: 'MZN', name: 'Mozambican Metical', symbol: 'MT', minorUnits: 2 },
  { code: 'NAD', name: 'Namibian Dollar', symbol: 'N$', minorUnits: 2 },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', minorUnits: 2 },
  { code: 'NIO', name: 'Nicaraguan Córdoba', symbol: 'C$', minorUnits: 2 },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', minorUnits: 2 },
  { code: 'NPR', name: 'Nepalese Rupee', symbol: 'Rs', minorUnits: 2 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', minorUnits: 2 },
  { code: 'OMR', name: 'Omani Rial', symbol: 'ر.ع.', minorUnits: 3 },
  { code: 'PAB', name: 'Panamanian Balboa', symbol: 'B/.', minorUnits: 2 },
  { code: 'PEN', name: 'Peruvian Sol', symbol: 'S/', minorUnits: 2 },
  { code: 'PGK', name: 'Papua New Guinean Kina', symbol: 'K', minorUnits: 2 },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', minorUnits: 2 },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs', minorUnits: 2 },
  { code: 'PLN', name: 'Polish Złoty', symbol: 'zł', minorUnits: 2 },
  { code: 'PYG', name: 'Paraguayan Guaraní', symbol: '₲', minorUnits: 0 },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'ر.ق', minorUnits: 2 },
  { code: 'RON', name: 'Romanian Leu', symbol: 'lei', minorUnits: 2 },
  { code: 'RSD', name: 'Serbian Dinar', symbol: 'дин', minorUnits: 2 },
  { code: 'RUB', name: 'Russian Ruble', symbol: '₽', minorUnits: 2 },
  { code: 'RWF', name: 'Rwandan Franc', symbol: 'FRw', minorUnits: 0 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', minorUnits: 2 },
  { code: 'SBD', name: 'Solomon Islands Dollar', symbol: 'SI$', minorUnits: 2 },
  { code: 'SCR', name: 'Seychellois Rupee', symbol: '₨', minorUnits: 2 },
  { code: 'SDG', name: 'Sudanese Pound', symbol: 'ج.س', minorUnits: 2 },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', minorUnits: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', minorUnits: 2 },
  { code: 'SHP', name: 'Saint Helena Pound', symbol: '£', minorUnits: 2 },
  { code: 'SLE', name: 'Sierra Leonean Leone', symbol: 'Le', minorUnits: 2 },
  { code: 'SOS', name: 'Somali Shilling', symbol: 'Sh', minorUnits: 2 },
  { code: 'SRD', name: 'Surinamese Dollar', symbol: 'SR$', minorUnits: 2 },
  { code: 'SSP', name: 'South Sudanese Pound', symbol: 'SS£', minorUnits: 2 },
  { code: 'STN', name: 'São Tomé and Príncipe Dobra', symbol: 'Db', minorUnits: 2 },
  { code: 'SVC', name: 'Salvadoran Colón', symbol: '₡', minorUnits: 2 },
  { code: 'SYP', name: 'Syrian Pound', symbol: '£S', minorUnits: 2 },
  { code: 'SZL', name: 'Swazi Lilangeni', symbol: 'E', minorUnits: 2 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', minorUnits: 2 },
  { code: 'TJS', name: 'Tajikistani Somoni', symbol: 'ЅМ', minorUnits: 2 },
  { code: 'TMT', name: 'Turkmenistani Manat', symbol: 'm', minorUnits: 2 },
  { code: 'TND', name: 'Tunisian Dinar', symbol: 'د.ت', minorUnits: 3 },
  { code: 'TOP', name: 'Tongan Paʻanga', symbol: 'T$', minorUnits: 2 },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', minorUnits: 2 },
  { code: 'TTD', name: 'Trinidad and Tobago Dollar', symbol: 'TT$', minorUnits: 2 },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', minorUnits: 2 },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TSh', minorUnits: 2 },
  { code: 'UAH', name: 'Ukrainian Hryvnia', symbol: '₴', minorUnits: 2 },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'USh', minorUnits: 0 },
  { code: 'USD', name: 'US Dollar', symbol: '$', minorUnits: 2 },
  { code: 'UYU', name: 'Uruguayan Peso', symbol: '$U', minorUnits: 2 },
  { code: 'UZS', name: 'Uzbekistani Som', symbol: "so'm", minorUnits: 2 },
  { code: 'VES', name: 'Venezuelan Bolívar', symbol: 'Bs.', minorUnits: 2 },
  { code: 'VND', name: 'Vietnamese Đồng', symbol: '₫', minorUnits: 0 },
  { code: 'VUV', name: 'Vanuatu Vatu', symbol: 'VT', minorUnits: 0 },
  { code: 'WST', name: 'Samoan Tālā', symbol: 'T', minorUnits: 2 },
  { code: 'XAF', name: 'Central African CFA Franc', symbol: 'FCFA', minorUnits: 0 },
  { code: 'XCD', name: 'East Caribbean Dollar', symbol: 'EC$', minorUnits: 2 },
  { code: 'XOF', name: 'West African CFA Franc', symbol: 'CFA', minorUnits: 0 },
  { code: 'XPF', name: 'CFP Franc', symbol: '₣', minorUnits: 0 },
  { code: 'YER', name: 'Yemeni Rial', symbol: '﷼', minorUnits: 2 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', minorUnits: 2 },
  { code: 'ZMW', name: 'Zambian Kwacha', symbol: 'ZK', minorUnits: 2 },
  { code: 'ZWL', name: 'Zimbabwean Dollar', symbol: 'Z$', minorUnits: 2 },
]);

const BY_CODE = new Map(ISO_4217_CURRENCIES.map((currency) => [currency.code, currency]));

/** Strict ISO 4217 code shape (three ASCII letters, upper-case). */
const CODE_SHAPE = /^[A-Z]{3}$/;

/** Normalize a caller-supplied code without ever accepting a non-ISO value. */
export function normalizeIso4217(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.trim().toUpperCase();
  return CODE_SHAPE.test(code) ? code : null;
}

/** True when `code` is an approved ISO 4217 alphabetic code. */
export function isIso4217Code(code: unknown): code is string {
  const normalized = normalizeIso4217(code);
  return normalized !== null && BY_CODE.has(normalized);
}

/** Registry entry, or null for an unapproved code. */
export function currencyDef(code: unknown): Iso4217Currency | null {
  const normalized = normalizeIso4217(code);
  return normalized ? BY_CODE.get(normalized) ?? null : null;
}

/** Decimal places for `code` (2 when unknown — the safest common default). */
export function currencyMinorUnits(code: unknown): number {
  return currencyDef(code)?.minorUnits ?? 2;
}

/** Symbol for `code`, falling back to the code itself. */
export function currencySymbol(code: unknown): string {
  const def = currencyDef(code);
  const normalized = normalizeIso4217(code);
  return def?.symbol ?? normalized ?? '';
}

/** One-line label used by selectors: "GBP — £ British Pound". */
export function currencyLabel(code: unknown): string {
  const def = currencyDef(code);
  const normalized = normalizeIso4217(code) ?? '';
  return def ? `${def.code} — ${def.symbol} ${def.name}` : normalized;
}

/**
 * Format an amount with `Intl.NumberFormat` at the currency's own precision.
 * Locale-aware, never does arithmetic. Returns `null` when the locale/currency
 * pair cannot be formatted so callers can fall back to a plain label instead
 * of throwing inside a render.
 */
export function formatCurrencyAmount(
  amount: number | string,
  code: string,
  locale: string,
): string | null {
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return null;
  const minorUnits = currencyMinorUnits(code);
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: minorUnits,
      maximumFractionDigits: minorUnits,
    }).format(numeric);
  } catch {
    return null;
  }
}

/** Public selector list — approved codes only, alphabetical by code. */
export function supportedCurrencies(): Iso4217Currency[] {
  return [...ISO_4217_CURRENCIES];
}

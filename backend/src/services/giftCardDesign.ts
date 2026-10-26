// ============================================================
// WMPC Gift Card — premium design system (pure, framework-free)
//
// Every default denomination owns a complete, named visual theme with a real
// metallic palette: layered gradients for the metal, a specular highlight, a
// darker edge for the 3D bevel, foil accents and a readable ink colour. These
// tokens are the single source of truth for BOTH renderers:
//
//   * the server-side artwork renderer (giftCardArtwork.service.ts, SVG→PNG),
//   * the buyer-facing storefront (themes come down from the catalogue API).
//
// There is deliberately no "flat yellow for gold" or "flat grey for silver":
// each theme carries at least four stops plus a light band, and the tokens are
// pinned by tests (contrast + distinctness) so a careless edit cannot flatten
// the design.
//
// Admin-approved alternatives are configurable per denomination
// (gift_card_denominations.alternate_theme_keys). The DEFAULT theme for a
// denomination never changes when alternates are added.
//
// Money in this module is delegated to giftCardMoney (integer minor units):
// formatting, precision and conversion rounding are exact, never floating
// point, and a currency's denomination ladder is never hardcoded here.
// ============================================================

import {
  applyBps,
  convertMinorUnits,
  formatRate,
  fromMinorUnits,
  minorUnitDigits,
  normalizeCurrencyCode,
  parseRate,
  toMinorUnits,
} from './giftCardMoney.js';

export type GiftCardThemeKey =
  | 'PREMIUM_BLACK'
  | 'REAL_SILVER'
  | 'REAL_GOLD'
  | 'BLACK_GOLD'
  | 'PLATINUM_SILVER'
  | 'SIGNATURE_GOLD'
  | 'BLACK_GOLD_VIP';

export interface GiftCardTheme {
  key: GiftCardThemeKey;
  /** Human name shown in the admin console and on marketing surfaces. */
  name: string;
  /** Short premium description of the finish. */
  description: string;
  /** Base colour of the card body (also the PNG fallback background). */
  base: string;
  /** Metallic gradient stops, in order, left → right. At least four. */
  gradient: string[];
  /** Specular highlight band (drawn as a soft diagonal sheen). */
  sheen: string;
  /** Darker edge used for the 3D bevel / inner border. */
  edge: string;
  /** Primary ink (denomination, brand) — must contrast with `base`. */
  ink: string;
  /** Secondary ink (labels, small print). */
  mutedInk: string;
  /** Foil/accent colour for rules, chip and denomination underline. */
  accent: string;
  /** Second accent used for VIP tri-tone detailing. */
  accentAlt: string;
  /** Ink used on the back panel where the gradient is calmer. */
  panelInk: string;
  panelMutedInk: string;
  /** Chip/EMV placeholder fill. */
  chip: string;
  /** True when the finish is a foil (gold/silver/platinum) rather than matte. */
  foil: boolean;
  /** Tier shown in the admin console (1 = entry, 7 = VIP). */
  tier: number;
}

/**
 * The seven default premium finishes. Names intentionally match the product
 * specification ($5 Premium Black … $1,000 Black Gold VIP).
 */
export const GIFT_CARD_THEMES: Record<GiftCardThemeKey, GiftCardTheme> = {
  PREMIUM_BLACK: {
    key: 'PREMIUM_BLACK',
    name: 'Premium Black',
    description: 'Matte black finish with restrained silver detailing and elegant low-value entry styling.',
    base: '#0B0B0D',
    gradient: ['#050506', '#1C1D21', '#0A0A0C', '#26272B', '#101114'],
    sheen: 'rgba(255,255,255,0.10)',
    edge: '#2E3036',
    ink: '#F5F6F7',
    mutedInk: '#B7BBC2',
    accent: '#C9CDD4',
    accentAlt: '#8E939B',
    panelInk: '#111214',
    panelMutedInk: '#4A4D54',
    chip: '#C9CDD4',
    foil: false,
    tier: 1,
  },
  REAL_SILVER: {
    key: 'REAL_SILVER',
    name: 'Real Silver',
    description: 'Brushed silver metallic finish with polished highlights and a cool satin sheen.',
    base: '#C9CDD4',
    gradient: ['#F7F8FA', '#C3C8D0', '#EDEFF2', '#A7ADB6', '#DDE0E5'],
    sheen: 'rgba(255,255,255,0.55)',
    edge: '#7E848D',
    ink: '#15171A',
    mutedInk: '#3F444B',
    accent: '#5B616A',
    accentAlt: '#2A2E34',
    panelInk: '#15171A',
    panelMutedInk: '#4B5057',
    chip: '#9BA1AA',
    foil: true,
    tier: 2,
  },
  REAL_GOLD: {
    key: 'REAL_GOLD',
    name: 'Real Gold',
    description: 'Rich metallic gold with premium embossed detailing and warm reflected highlights.',
    base: '#C9A227',
    gradient: ['#FBF0C4', '#D9B24A', '#F7E39A', '#B08A1E', '#E8C86A'],
    sheen: 'rgba(255,250,225,0.55)',
    edge: '#7A5E10',
    ink: '#2A2106',
    mutedInk: '#54430D',
    accent: '#3A2C05',
    accentAlt: '#6B5312',
    panelInk: '#2A2106',
    panelMutedInk: '#5E4B10',
    chip: '#C9A227',
    foil: true,
    tier: 3,
  },
  BLACK_GOLD: {
    key: 'BLACK_GOLD',
    name: 'Black & Gold',
    description: 'Deep black base with metallic gold lettering, gold foil borders and fine gold rules.',
    base: '#0A0A0B',
    gradient: ['#08080A', '#1E1B14', '#0B0B0C', '#2A2416', '#101010'],
    sheen: 'rgba(212,175,55,0.22)',
    edge: '#3A3120',
    ink: '#F6E7B0',
    mutedInk: '#C9B47A',
    accent: '#D4AF37',
    accentAlt: '#8C7420',
    panelInk: '#14110A',
    panelMutedInk: '#4A3E22',
    chip: '#D4AF37',
    foil: true,
    tier: 4,
  },
  PLATINUM_SILVER: {
    key: 'PLATINUM_SILVER',
    name: 'Platinum Silver',
    description: 'Premium platinum and black with a sophisticated cool metallic finish and crisp detailing.',
    base: '#D7DBE0',
    gradient: ['#FFFFFF', '#C6CBD2', '#8E959E', '#E6E9ED', '#B3B9C1'],
    sheen: 'rgba(255,255,255,0.65)',
    edge: '#5F656D',
    ink: '#101215',
    mutedInk: '#3C4147',
    accent: '#1A1C1F',
    accentAlt: '#6C737C',
    panelInk: '#101215',
    panelMutedInk: '#464C53',
    chip: '#8E959E',
    foil: true,
    tier: 5,
  },
  SIGNATURE_GOLD: {
    key: 'SIGNATURE_GOLD',
    name: 'Signature Gold',
    description: 'Rich 24-karat gold metallic finish with black accents and distinctive embossed detailing.',
    base: '#B8860B',
    gradient: ['#F9E79F', '#D4AF37', '#A67C00', '#F3DC8A', '#8C6508'],
    sheen: 'rgba(255,248,214,0.60)',
    edge: '#5C4405',
    ink: '#1B1503',
    mutedInk: '#4A3A08',
    accent: '#0B0B0C',
    accentAlt: '#3B2E06',
    panelInk: '#1B1503',
    panelMutedInk: '#57430A',
    chip: '#D4AF37',
    foil: true,
    tier: 6,
  },
  BLACK_GOLD_VIP: {
    key: 'BLACK_GOLD_VIP',
    name: 'Black Gold VIP',
    description: 'Exclusive black, gold and silver tri-tone detailing with a distinguished VIP appearance.',
    base: '#08080A',
    gradient: ['#050506', '#231D10', '#0C0C0E', '#3A3020', '#0A0A0B', '#1B1D21'],
    sheen: 'rgba(233,214,144,0.30)',
    edge: '#4A3D22',
    ink: '#F8EDC9',
    mutedInk: '#D8C894',
    accent: '#E9D690',
    accentAlt: '#C0C7D0',
    panelInk: '#0E0C08',
    panelMutedInk: '#4E4326',
    chip: '#E9D690',
    foil: true,
    tier: 7,
  },
};

export const DEFAULT_THEME_KEYS: GiftCardThemeKey[] = Object.keys(GIFT_CARD_THEMES) as GiftCardThemeKey[];

/**
 * Default theme per denomination TIER. The specification's seven USD values
 * map 1:1 onto the seven finishes; equivalent denominations in other
 * currencies keep the same tier→finish mapping so a ₦100,000 card is
 * Black Gold VIP just like its $1,000 counterpart.
 */
export const DEFAULT_TIER_THEMES: GiftCardThemeKey[] = [
  'PREMIUM_BLACK',
  'REAL_SILVER',
  'REAL_GOLD',
  'BLACK_GOLD',
  'PLATINUM_SILVER',
  'SIGNATURE_GOLD',
  'BLACK_GOLD_VIP',
];

/**
 * The seven default USD denominations from the specification. This is the
 * CANONICAL ladder: every other currency's ladder is this ladder converted at
 * the audited exchange rate (see giftCardFx.service.deriveDenominationLadder).
 */
export const DEFAULT_USD_DENOMINATIONS = [5, 10, 20, 50, 100, 500, 1000] as const;

/**
 * Currencies WMPC issues gift cards in.
 *
 * Deliberately NOT a value table. A per-currency list of face values written
 * into source code IS a hardcoded exchange rate — the previous
 * hardcoded NGN ladder (5,000 / 10,000 / 20,000 …) silently asserted
 * 1 USD = 1,000 NGN and made a $5 card look like ₦5,000. Ladders are now
 * derived at runtime from the provider-backed rate table and persisted with
 * their rate provenance.
 */
export const SUPPORTED_GIFT_CARD_CURRENCIES = [
  'USD', 'NGN', 'GBP', 'EUR', 'CAD', 'AUD', 'GHS', 'KES', 'ZAR', 'AED', 'INR',
] as const;

/**
 * Admin-pinned ladders that must NOT be re-derived from FX. Empty by default:
 * pinning a ladder is an explicit commercial decision (recorded on the
 * denomination rows as `derivation = 'ADMIN_FIXED'`), never an accident.
 */
export const FIXED_CURRENCY_DENOMINATIONS: Record<string, string[]> = {};

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$', NGN: '₦', GBP: '£', EUR: '€', CAD: 'CA$', AUD: 'A$', GHS: 'GH₵',
  KES: 'KSh', ZAR: 'R', AED: 'د.إ', INR: '₹', CHF: 'CHF', JPY: '¥', CNY: '¥',
  BRL: 'R$', TRY: '₺', SGD: 'S$', EGP: 'E£', SAR: '﷼', MAD: 'د.م.',
  XOF: 'CFA', XAF: 'FCFA', TZS: 'TSh', UGX: 'USh', RWF: 'FRw', ETB: 'Br',
};

export const CURRENCY_PRECISION: Record<string, number> = { JPY: 0, XOF: 0, XAF: 0, UGX: 0, RWF: 0 };

/** Resolve a theme, falling back to the tier default rather than throwing. */
export function resolveGiftCardTheme(key?: string | null): GiftCardTheme {
  if (key && (GIFT_CARD_THEMES as Record<string, GiftCardTheme>)[key]) {
    return (GIFT_CARD_THEMES as Record<string, GiftCardTheme>)[key];
  }
  return GIFT_CARD_THEMES.PREMIUM_BLACK;
}

/** Is the key an approved theme key? */
export function isGiftCardThemeKey(key: unknown): key is GiftCardThemeKey {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(GIFT_CARD_THEMES, key);
}

/**
 * Default theme for a denomination.
 *
 * The seven canonical tiers map 1:1 onto the seven finishes. Because a
 * currency's ladder is now DERIVED from the audited FX rate, the caller passes
 * the ladder it is working from (the catalogue always knows it); the tier is
 * the value's position in that ladder. Without a ladder, only the canonical USD
 * values can be matched — an unmatched value keeps the top-tier finish rather
 * than being silently re-priced into a different tier.
 */
export function defaultThemeForDenomination(
  faceValue: number | string,
  currency: string,
  ladder?: ReadonlyArray<number | string> | null,
): GiftCardThemeKey {
  const code = String(currency).toUpperCase();
  const candidates: ReadonlyArray<number | string> = ladder
    ?? FIXED_CURRENCY_DENOMINATIONS[code]
    ?? (code === 'USD' ? DEFAULT_USD_DENOMINATIONS : []);
  if (!candidates.length) return themeForTier(DEFAULT_TIER_THEMES.length - 1);
  const index = tierIndexOfDenomination(faceValue, currency, candidates);
  return themeForTier(index >= 0 ? index : candidates.length - 1);
}

/**
 * Position of a face value inside a ladder, compared in the currency's exact
 * minor units (never with floating-point tolerance).
 */
export function tierIndexOfDenomination(
  faceValue: number | string,
  currency: string,
  ladder: ReadonlyArray<number | string>,
): number {
  const target = toMinorUnits(faceValue, currency, 'faceValue');
  return ladder.findIndex((value) => toMinorUnits(value, currency, 'denomination') === target);
}

export function themeForTier(tierIndex: number): GiftCardThemeKey {
  return DEFAULT_TIER_THEMES[Math.max(0, Math.min(DEFAULT_TIER_THEMES.length - 1, tierIndex))];
}

/** CSS linear-gradient string for storefront rendering. */
export function metallicGradientCss(theme: GiftCardTheme, angle = 115): string {
  const stops = theme.gradient
    .map((color, i) => `${color} ${Math.round((i / Math.max(1, theme.gradient.length - 1)) * 100)}%`)
    .join(', ');
  return `linear-gradient(${angle}deg, ${stops})`;
}

export function currencySymbol(currency: string): string {
  return CURRENCY_SYMBOLS[String(currency).toUpperCase()] ?? String(currency).toUpperCase();
}

/**
 * Decimal places a currency uses. Delegates to the money engine's ISO-4217
 * table so gift-card formatting and gift-card arithmetic can never disagree
 * about how many minor units a currency has.
 */
export function currencyPrecision(currency: string): number {
  const code = String(currency).toUpperCase();
  if (Object.prototype.hasOwnProperty.call(CURRENCY_PRECISION, code)) return CURRENCY_PRECISION[code];
  return minorUnitDigits(code);
}

/**
 * Round to the currency's minor unit, HALF_UP, using exact integer arithmetic.
 * Returns a `number` for legacy callers; new code should keep amounts in minor
 * units (`giftCardMoney.toMinorUnits`) end to end.
 */
export function roundCurrency(amount: number | string, currency: string): number {
  const code = String(currency).toUpperCase();
  return Number(fromMinorUnits(toMinorUnits(amount, code, 'amount'), code));
}

/**
 * Format a gift-card amount for display: correct symbol, grouped thousands and
 * the currency's real precision. Whole amounts drop the trailing `.00`
 * ("$50", "₦7,750") because that is how premium cards are printed; fractional
 * amounts keep their decimals. The value is rounded in exact minor units first,
 * so what is printed is what the money engine holds.
 */
export function formatGiftCardValue(amount: number | string, currency: string, opts: { alwaysDecimals?: boolean } = {}): string {
  const code = normalizeCurrencyCode(currency);
  const precision = currencyPrecision(code);
  const minor = toMinorUnits(amount, code, 'amount');
  const exact = fromMinorUnits(minor, code);
  const hasFraction = precision > 0 && /[1-9]/.test(exact.split('.')[1] ?? '');
  const digits = opts.alwaysDecimals || hasFraction ? precision : 0;
  return `${currencySymbol(code)}${groupDecimalString(exact, digits)}`;
}

/**
 * Group a canonical decimal string for display WITHOUT passing it through a
 * double (`Intl.NumberFormat` would): sign, thousands separators and exactly
 * `digits` fraction digits.
 */
function groupDecimalString(exact: string, digits: number): string {
  const negative = exact.startsWith('-');
  const unsigned = negative ? exact.slice(1) : exact;
  const [whole, fraction = ''] = unsigned.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (digits <= 0) return `${negative ? '-' : ''}${grouped}`;
  return `${negative ? '-' : ''}${grouped}.${fraction.padEnd(digits, '0').slice(0, digits)}`;
}

/**
 * Format an amount held in integer minor units (the representation every
 * gift-card financial record uses).
 */
export function formatGiftCardMinorValue(minorUnits: bigint | string, currency: string, opts: { alwaysDecimals?: boolean } = {}): string {
  const code = normalizeCurrencyCode(currency);
  const minor = typeof minorUnits === 'bigint' ? minorUnits : BigInt(String(minorUnits));
  return formatGiftCardValue(fromMinorUnits(minor, code), code, opts);
}

/**
 * Resolve whether a card issued for `cardRegion` may be redeemed in
 * `targetRegion`. 'GLOBAL' cards are redeemable in every region that has
 * redemption enabled; a country-scoped card only in its own country.
 */
export function regionAllowsRedemption(cardRegion: string, targetRegion: string): boolean {
  const card = String(cardRegion || 'GLOBAL').toUpperCase();
  const target = String(targetRegion || '').toUpperCase();
  if (card === 'GLOBAL') return true;
  return card === target;
}

/** Purchase-time check: a region-scoped denomination is only sold in its region. */
export function regionAllowsPurchase(denominationRegion: string, buyerRegion: string): boolean {
  const denom = String(denominationRegion || 'GLOBAL').toUpperCase();
  if (denom === 'GLOBAL') return true;
  return denom === String(buyerRegion || '').toUpperCase();
}

/**
 * Pure FX application: market rate + explicit policy markup, rounded HALF_UP to
 * the TARGET currency's minor unit with exact integer arithmetic.
 *
 * Callers pass a rate they already resolved from the audited `fx_rates` table
 * (giftCardFx.service) plus the policy row that authorises the conversion. The
 * result carries the amount in minor units as well as the legacy `number` so
 * financial records can persist the exact value.
 */
export function applyConversionPolicy(input: {
  amount: number | string;
  fromCurrency: string;
  toCurrency: string;
  rate: number | string;
  markupBps?: number;
  policyEnabled?: boolean;
}): {
  amount: number;
  amountMinorUnits: string;
  amountFormatted: string;
  inputMinorUnits: string;
  rate: number;
  rateFormatted: string;
  marketRateFormatted: string;
  markupBps: number;
  fromCurrency: string;
  toCurrency: string;
  converted: boolean;
} {
  const from = normalizeCurrencyCode(input.fromCurrency, 'fromCurrency');
  const to = normalizeCurrencyCode(input.toCurrency, 'toCurrency');
  const inputMinor = toMinorUnits(input.amount, from, 'amount');
  if (from === to) {
    return {
      amount: Number(fromMinorUnits(inputMinor, to)),
      amountMinorUnits: inputMinor.toString(),
      amountFormatted: fromMinorUnits(inputMinor, to),
      inputMinorUnits: inputMinor.toString(),
      rate: 1,
      rateFormatted: formatRate(parseRate('1')),
      marketRateFormatted: formatRate(parseRate('1')),
      markupBps: 0,
      fromCurrency: from,
      toCurrency: to,
      converted: false,
    };
  }
  if (input.policyEnabled === false) {
    throw new Error('CURRENCY_CONVERSION_NOT_PERMITTED');
  }
  let marketRate: bigint;
  try {
    marketRate = parseRate(input.rate);
  } catch {
    throw new Error('FX_RATE_UNAVAILABLE');
  }
  const markupBps = Math.max(0, Math.trunc(input.markupBps ?? 0));
  const effectiveRate = markupBps > 0 ? applyBps(marketRate, markupBps, 'markupBps') : marketRate;
  const convertedMinor = convertMinorUnits(inputMinor, from, to, effectiveRate);
  return {
    amount: Number(fromMinorUnits(convertedMinor, to)),
    amountMinorUnits: convertedMinor.toString(),
    amountFormatted: fromMinorUnits(convertedMinor, to),
    inputMinorUnits: inputMinor.toString(),
    rate: Number(formatRate(effectiveRate)),
    rateFormatted: formatRate(effectiveRate),
    marketRateFormatted: formatRate(marketRate),
    markupBps,
    fromCurrency: from,
    toCurrency: to,
    converted: true,
  };
}

/** Mask a redemption code for images / previews: prefix preserved, tail visible. */
export function maskGiftCardCode(code: string): string {
  const raw = String(code ?? '').trim();
  if (!raw) return '•••• •••• ••••';
  const [prefix, ...rest] = raw.split('-');
  const body = rest.join('-');
  if (!body) {
    const tail = raw.slice(-4);
    return `${'•'.repeat(Math.max(4, raw.length - 4))}${tail}`;
  }
  const tail = body.slice(-4);
  return `${prefix}-••••-••••-${tail}`;
}

/** Mask a PIN: the number of digits is public, the digits are not. */
export function maskGiftCardPin(pin?: string | null): string {
  if (!pin) return 'Not required';
  const len = Math.max(4, String(pin).length);
  return '•'.repeat(len);
}

/** WCAG relative luminance / contrast — used to pin readable ink on every theme. */
export function relativeLuminance(hex: string): number {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const rgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

/** Card face identity shown to buyers, e.g. "$50 Black & Gold". */
export function giftCardThemeLabel(themeKey: string, amount: number, currency: string): string {
  const theme = resolveGiftCardTheme(themeKey);
  return `${formatGiftCardValue(amount, currency)} ${theme.name}`;
}

/** Statuses exposed to buyers, including the derived partial states. */
export const GIFT_CARD_DISPLAY_STATUSES = [
  'PENDING_PAYMENT',
  'ACTIVE',
  'PARTIALLY_REDEEMED',
  'FULLY_REDEEMED',
  'EXPIRED',
  'SUSPENDED',
  'CANCELLED',
  'REFUNDED',
] as const;

export function displayStatusFromCard(status: string, balance: number, faceValue: number): string {
  if (status === 'PENDING_PAYMENT') return 'PENDING_PAYMENT';
  if (status === 'REDEEMED') return 'FULLY_REDEEMED';
  if (status === 'REVOKED') return 'CANCELLED';
  if (status === 'ACTIVE' && balance > 0 && balance < faceValue) return 'PARTIALLY_REDEEMED';
  if (status === 'ACTIVE' && balance <= 0) return 'FULLY_REDEEMED';
  return status;
}

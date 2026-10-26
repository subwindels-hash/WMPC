// ============================================================
// WMPC Gift Card — storefront design tokens.
//
// Mirror of backend `giftCardDesign.ts`. The server is authoritative (the
// catalogue API returns these tokens per denomination); this file exists so the
// first paint is correct before the catalogue arrives, and so the buyer sees the
// exact same premium finish that the issued PNG artwork carries.
// ============================================================

export interface StoreThemeColors {
  base: string;
  gradient: string[];
  sheen: string;
  edge: string;
  ink: string;
  mutedInk: string;
  accent: string;
  accentAlt: string;
  panelInk: string;
  panelMutedInk: string;
  chip: string;
}

export interface StoreTheme {
  key: string;
  name: string;
  description: string;
  tier: number;
  foil: boolean;
  colors: StoreThemeColors;
}

export const FALLBACK_THEMES: StoreTheme[] = [
  { key: 'PREMIUM_BLACK', name: 'Premium Black', description: 'Matte black finish with restrained silver detailing.', tier: 1, foil: false, colors: { base: '#0B0B0D', gradient: ['#050506', '#1C1D21', '#0A0A0C', '#26272B', '#101114'], sheen: 'rgba(255,255,255,0.10)', edge: '#2E3036', ink: '#F5F6F7', mutedInk: '#B7BBC2', accent: '#C9CDD4', accentAlt: '#8E939B', panelInk: '#111214', panelMutedInk: '#4A4D54', chip: '#C9CDD4' } },
  { key: 'REAL_SILVER', name: 'Real Silver', description: 'Brushed silver metallic finish with polished highlights.', tier: 2, foil: true, colors: { base: '#C9CDD4', gradient: ['#F7F8FA', '#C3C8D0', '#EDEFF2', '#A7ADB6', '#DDE0E5'], sheen: 'rgba(255,255,255,0.55)', edge: '#7E848D', ink: '#15171A', mutedInk: '#3F444B', accent: '#5B616A', accentAlt: '#2A2E34', panelInk: '#15171A', panelMutedInk: '#4B5057', chip: '#9BA1AA' } },
  { key: 'REAL_GOLD', name: 'Real Gold', description: 'Rich metallic gold with premium embossed detailing.', tier: 3, foil: true, colors: { base: '#C9A227', gradient: ['#FBF0C4', '#D9B24A', '#F7E39A', '#B08A1E', '#E8C86A'], sheen: 'rgba(255,250,225,0.55)', edge: '#7A5E10', ink: '#2A2106', mutedInk: '#54430D', accent: '#3A2C05', accentAlt: '#6B5312', panelInk: '#2A2106', panelMutedInk: '#5E4B10', chip: '#C9A227' } },
  { key: 'BLACK_GOLD', name: 'Black & Gold', description: 'Deep black base with metallic gold lettering and foil borders.', tier: 4, foil: true, colors: { base: '#0A0A0B', gradient: ['#08080A', '#1E1B14', '#0B0B0C', '#2A2416', '#101010'], sheen: 'rgba(212,175,55,0.22)', edge: '#3A3120', ink: '#F6E7B0', mutedInk: '#C9B47A', accent: '#D4AF37', accentAlt: '#8C7420', panelInk: '#14110A', panelMutedInk: '#4A3E22', chip: '#D4AF37' } },
  { key: 'PLATINUM_SILVER', name: 'Platinum Silver', description: 'Premium platinum and black with a crisp metallic finish.', tier: 5, foil: true, colors: { base: '#D7DBE0', gradient: ['#FFFFFF', '#C6CBD2', '#8E959E', '#E6E9ED', '#B3B9C1'], sheen: 'rgba(255,255,255,0.65)', edge: '#5F656D', ink: '#101215', mutedInk: '#3C4147', accent: '#1A1C1F', accentAlt: '#6C737C', panelInk: '#101215', panelMutedInk: '#464C53', chip: '#8E959E' } },
  { key: 'SIGNATURE_GOLD', name: 'Signature Gold', description: 'Rich 24-karat gold with black accents and embossed detailing.', tier: 6, foil: true, colors: { base: '#B8860B', gradient: ['#F9E79F', '#D4AF37', '#A67C00', '#F3DC8A', '#8C6508'], sheen: 'rgba(255,248,214,0.60)', edge: '#5C4405', ink: '#1B1503', mutedInk: '#4A3A08', accent: '#0B0B0C', accentAlt: '#3B2E06', panelInk: '#1B1503', panelMutedInk: '#57430A', chip: '#D4AF37' } },
  { key: 'BLACK_GOLD_VIP', name: 'Black Gold VIP', description: 'Exclusive black, gold and silver tri-tone detailing.', tier: 7, foil: true, colors: { base: '#08080A', gradient: ['#050506', '#231D10', '#0C0C0E', '#3A3020', '#0A0A0B', '#1B1D21'], sheen: 'rgba(233,214,144,0.30)', edge: '#4A3D22', ink: '#F8EDC9', mutedInk: '#D8C894', accent: '#E9D690', accentAlt: '#C0C7D0', panelInk: '#0E0C08', panelMutedInk: '#4E4326', chip: '#E9D690' } },
];

export const CURRENCY_SYMBOL: Record<string, string> = {
  USD: '$', NGN: '₦', GBP: '£', EUR: '€', CAD: 'CA$', AUD: 'A$', GHS: 'GH₵',
  KES: 'KSh', ZAR: 'R', AED: 'د.إ', INR: '₹',
};

export function currencySymbol(code: string): string {
  return CURRENCY_SYMBOL[String(code).toUpperCase()] ?? String(code).toUpperCase();
}

/**
 * ISO-4217 minor-unit exponents for the currencies the store can issue in.
 * Mirrors backend `giftCardMoney.ts` — the server stays authoritative, this
 * copy exists so the storefront never rounds a money value with a float.
 */
export const CURRENCY_MINOR_UNIT_DIGITS: Record<string, number> = {
  USD: 2, NGN: 2, GBP: 2, EUR: 2, CAD: 2, AUD: 2, GHS: 2, KES: 2, ZAR: 2,
  AED: 2, INR: 2, JPY: 0, XOF: 0, XAF: 0, UGX: 0, RWF: 0, KWD: 3, BHD: 3,
};

export const DEFAULT_MINOR_UNIT_DIGITS = 2;

export function minorUnitDigits(currency: string): number {
  const code = String(currency).toUpperCase();
  return CURRENCY_MINOR_UNIT_DIGITS[code] ?? DEFAULT_MINOR_UNIT_DIGITS;
}

/**
 * Exact integer minor units from a canonical decimal string ("7750.00" →
 * 775000n). A `number` input is first fixed to the currency's exponent, so the
 * only float involved is the legacy caller's own value.
 */
export function toMinorUnits(amount: number | string, currency: string): bigint {
  const digits = minorUnitDigits(currency);
  const text = (typeof amount === 'string' ? amount.trim() : amount.toFixed(digits)).replace(/,/g, '');
  const negative = text.startsWith('-');
  const unsigned = negative ? text.slice(1) : text;
  if (!/^\d*\.?\d*$/.test(unsigned)) throw new Error(`Not a fixed-point money value: ${text}`);
  const [whole = '0', fraction = ''] = unsigned.split('.');
  const kept = fraction.slice(0, digits).padEnd(digits, '0');
  const minor = BigInt(whole || '0') * BigInt(10) ** BigInt(digits) + BigInt(kept || '0');
  return negative ? -minor : minor;
}

/** Minor units back to a canonical decimal string (775000n → "7750.00"). */
export function fromMinorUnits(minor: bigint, currency: string): string {
  const digits = minorUnitDigits(currency);
  const negative = minor < BigInt(0);
  const scaled = (negative ? -minor : minor).toString().padStart(digits + 1, '0');
  const whole = scaled.slice(0, scaled.length - digits);
  const fraction = digits > 0 ? scaled.slice(scaled.length - digits) : '';
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

/** "$50" style label — whole amounts drop the trailing .00 exactly like print. */
export function formatValue(amount: number | string, currency: string): string {
  const code = String(currency).toUpperCase();
  const digits = minorUnitDigits(code);
  const text = typeof amount === 'string' ? amount.trim().replace(/,/g, '') : amount.toFixed(digits);
  const negative = text.startsWith('-');
  const unsigned = negative ? text.slice(1) : text;
  const [whole = '0', fraction = ''] = unsigned.split('.');
  const shown = digits > 0 ? fraction.padEnd(digits, '0').slice(0, digits) : '';
  // Grouping is done on the integer digits only — no float ever touches the value.
  const grouped = new Intl.NumberFormat('en-US').format(BigInt(whole || '0'));
  const hasFraction = /[1-9]/.test(shown);
  return `${negative ? '-' : ''}${currencySymbol(code)}${hasFraction ? `${grouped}.${shown}` : grouped}`;
}

export function gradientCss(theme: StoreTheme, angle = 115): string {
  const stops = theme.colors.gradient
    .map((color, i) => `${color} ${Math.round((i / Math.max(1, theme.colors.gradient.length - 1)) * 100)}%`)
    .join(', ');
  return `linear-gradient(${angle}deg, ${stops})`;
}

export function findTheme(themes: StoreTheme[], key: string | undefined | null): StoreTheme {
  return themes.find((t) => t.key === key) ?? themes[0] ?? FALLBACK_THEMES[0];
}

/** Country options offered in the store (ISO-2 + name + issuing currency). */
export const COUNTRY_FALLBACKS = [
  { country_code: 'NG', country_name: 'Nigeria', currency: 'NGN' },
  { country_code: 'US', country_name: 'United States', currency: 'USD' },
  { country_code: 'GB', country_name: 'United Kingdom', currency: 'GBP' },
  { country_code: 'CA', country_name: 'Canada', currency: 'CAD' },
  { country_code: 'AU', country_name: 'Australia', currency: 'AUD' },
  { country_code: 'DE', country_name: 'Germany', currency: 'EUR' },
  { country_code: 'GH', country_name: 'Ghana', currency: 'GHS' },
  { country_code: 'KE', country_name: 'Kenya', currency: 'KES' },
  { country_code: 'ZA', country_name: 'South Africa', currency: 'ZAR' },
  { country_code: 'AE', country_name: 'United Arab Emirates', currency: 'AED' },
  { country_code: 'IN', country_name: 'India', currency: 'INR' },
];

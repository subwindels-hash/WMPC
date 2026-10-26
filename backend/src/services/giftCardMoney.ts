// ============================================================
// WMPC Gift Card money engine — exact fixed-point arithmetic.
//
// Every gift-card amount (face value, converted display value, purchase
// price, platform fee, tax, conversion charge, redemption credit, refund)
// is represented here as an INTEGER number of the currency's minor units
// (`bigint`). IEEE-754 floating point is never used for a monetary
// calculation: `Number * Number`, `Number / Number` and `Math.round` on
// money are the exact defect class this module exists to remove.
//
// Invariants
//   • `MinorUnits` = bigint scaled by 10^minorUnitDigits(currency)
//     (kobo for NGN, cents for USD, whole units for JPY/XOF/UGX…).
//   • Exchange rates are `RATE_SCALE_DIGITS` (8) fixed-point bigints —
//     the same precision as `fx_rates.rate DECIMAL(18,8)` — so a rate is
//     never lossily rounded through a double before it touches money.
//   • Rounding is HALF_UP and is applied exactly ONCE, to the converted
//     amount, at the TARGET currency's minor unit. Rates are never
//     rounded; intermediate products keep full precision.
//   • Conversions never change a card's face value: the face value stays
//     in its issuing currency and the converted figure is a separate,
//     clearly-labelled display/charge amount.
//
// Pure module: no database, no I/O, no environment. Unit-tested directly.
// ============================================================

import { createError } from '../middleware/errorHandler.js';

/** Integer minor units of a currency (kobo, cents, …). */
export type MinorUnits = bigint;

/** An amount bound to the currency it is denominated in. */
export interface Money {
  amount: MinorUnits;
  currency: string;
}

/** `fx_rates.rate` is DECIMAL(18,8) — rates carry 8 fixed-point digits. */
export const RATE_SCALE_DIGITS = 8;
const RATE_SCALE = 10n ** BigInt(RATE_SCALE_DIGITS);

/** Basis-point scale used for fees, markups and tax rates. */
export const BPS_SCALE = 10_000n;

const CURRENCY_CODE_RE = /^[A-Z]{3}$/;

/**
 * ISO 4217 minor-unit exponents for every currency the gift card platform
 * supports (plus the display-only currencies of the reference rate table).
 * A currency missing from this table gets `DEFAULT_MINOR_UNIT_DIGITS` — the
 * table exists so zero-decimal currencies are never silently given cents.
 */
export const CURRENCY_MINOR_UNIT_DIGITS: Record<string, number> = {
  // Zero-decimal (no minor unit at all).
  JPY: 0, XOF: 0, XAF: 0, UGX: 0, RWF: 0, KRW: 0, VND: 0, CLP: 0, ISK: 0,
  // Two-decimal (the overwhelming majority, incl. NGN/USD/GBP/EUR).
  NGN: 2, USD: 2, GBP: 2, EUR: 2, CAD: 2, AUD: 2, CHF: 2, GHS: 2, KES: 2,
  ZAR: 2, EGP: 2, MAD: 2, TZS: 2, ETB: 2, AED: 2, SAR: 2, CNY: 2, INR: 2,
  BRL: 2, TRY: 2, SGD: 2, MXN: 2, ZMW: 2, XCD: 2,
  // Three-decimal (Gulf dinars) — listed so a future market is correct.
  BHD: 3, KWD: 3, OMR: 3, JOD: 3, TND: 3, LYD: 3,
};

export const DEFAULT_MINOR_UNIT_DIGITS = 2;

/** Zero-decimal currencies must never receive a fractional denomination. */
export function isZeroDecimalCurrency(currency: string): boolean {
  return minorUnitDigits(currency) === 0;
}

/** Minor-unit exponent (ISO 4217) for a currency code. */
export function minorUnitDigits(currency: string): number {
  const code = String(currency ?? '').trim().toUpperCase();
  const digits = CURRENCY_MINOR_UNIT_DIGITS[code];
  return Number.isInteger(digits) ? digits : DEFAULT_MINOR_UNIT_DIGITS;
}

/** Validate + normalise an ISO-4217 alpha-3 code. Fails loudly. */
export function normalizeCurrencyCode(currency: unknown, field = 'currency'): string {
  const code = String(currency ?? '').trim().toUpperCase();
  if (!CURRENCY_CODE_RE.test(code)) {
    throw createError(400, 'INVALID_CURRENCY', `“${String(currency)}” is not a valid ISO-4217 currency code (${field})`);
  }
  return code;
}

// ------------------------------------------------------------------
// Decimal parsing — string/bigint only, never through a double.
// ------------------------------------------------------------------

const DECIMAL_RE = /^-?\d+(?:\.\d+)?$/;

interface ParsedDecimal {
  negative: boolean;
  whole: bigint;
  /** Fractional digits exactly as supplied (no padding, no rounding yet). */
  fraction: string;
}

/**
 * Parse a fixed-point decimal (string, integer number or Prisma.Decimal) into
 * its exact digit parts. Exponential/NaN/Infinity input is rejected instead of
 * being coerced — a monetary value must never arrive as `1e-7` or `NaN`.
 */
export function parseDecimal(value: string | number | bigint | { toString(): string }, field = 'amount'): ParsedDecimal {
  if (typeof value === 'bigint') {
    return { negative: value < 0n, whole: value < 0n ? -value : value, fraction: '' };
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw createError(400, 'INVALID_AMOUNT', `${field} must be a finite decimal value`);
  }
  const raw = String(value ?? '').trim();
  if (!DECIMAL_RE.test(raw)) {
    throw createError(400, 'INVALID_AMOUNT', `${field} (“${raw}”) is not a valid fixed-point decimal`);
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  return { negative, whole: BigInt(whole), fraction };
}

/** Integer half-up division on magnitudes (sign applied by the caller). */
function divHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw createError(500, 'DIVISION_BY_ZERO', 'Monetary division by zero');
  if (denominator < 0n) return divHalfUp(-numerator, -denominator);
  const negative = numerator < 0n;
  const abs = negative ? -numerator : numerator;
  const quotient = (abs + denominator / 2n) / denominator;
  return negative ? -quotient : quotient;
}

// ------------------------------------------------------------------
// Minor-unit conversion helpers
// ------------------------------------------------------------------

/** Major units ("7750.005") → integer minor units, rounded HALF_UP. */
export function toMinorUnits(major: string | number | bigint | { toString(): string }, currency: string, field = 'amount'): MinorUnits {
  const code = normalizeCurrencyCode(currency);
  const digits = minorUnitDigits(code);
  const parsed = parseDecimal(major, field);
  const scale = 10n ** BigInt(digits);
  const padded = parsed.fraction.padEnd(digits + 1, '0');
  const kept = padded.slice(0, digits);
  const nextDigit = Number(padded[digits] ?? '0');
  let minor = parsed.whole * scale + BigInt(kept || '0');
  if (nextDigit >= 5) minor += 1n;
  return parsed.negative ? -minor : minor;
}

/** Integer minor units → canonical fixed-point decimal string ("7750.00"). */
export function fromMinorUnits(minor: MinorUnits, currency: string): string {
  const digits = minorUnitDigits(currency);
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const scale = 10n ** BigInt(digits);
  const whole = abs / scale;
  if (digits === 0) return `${negative ? '-' : ''}${whole.toString()}`;
  const fraction = (abs % scale).toString().padStart(digits, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

/**
 * Minor units → JS number. DISPLAY / comparison convenience ONLY: the value
 * is exact for every supported currency within Number.MAX_SAFE_INTEGER, but
 * it must never be fed back into a monetary calculation.
 */
export function minorToNumber(minor: MinorUnits, currency: string): number {
  return Number(fromMinorUnits(minor, currency));
}

/** Build a `Money` value from major units. */
export function money(major: string | number | bigint | { toString(): string }, currency: string): Money {
  const code = normalizeCurrencyCode(currency);
  return { amount: toMinorUnits(major, code), currency: code };
}

/** Build a `Money` value directly from integer minor units. */
export function moneyFromMinor(minor: MinorUnits, currency: string): Money {
  return { amount: minor, currency: normalizeCurrencyCode(currency) };
}

export function addMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  return a + b;
}

export function subMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  return a - b;
}

export function compareMinor(a: MinorUnits, b: MinorUnits): -1 | 0 | 1 {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Same-currency addition; mixing currencies is a programming error. */
export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw createError(400, 'CURRENCY_MISMATCH', `Cannot add ${a.currency} to ${b.currency} — convert explicitly first`);
  }
  return { amount: a.amount + b.amount, currency: a.currency };
}

/** Sum any number of same-currency amounts. */
export function sumMoney(currency: string, amounts: Array<Money | MinorUnits>): MinorUnits {
  const code = normalizeCurrencyCode(currency);
  return amounts.reduce<MinorUnits>((total, value) => {
    const minor = typeof value === 'bigint' ? value : value.amount;
    if (typeof value !== 'bigint' && value.currency !== code) {
      throw createError(400, 'CURRENCY_MISMATCH', `Cannot sum ${value.currency} into ${code}`);
    }
    return total + minor;
  }, 0n);
}

// ------------------------------------------------------------------
// Exchange rates — 8-digit fixed point
// ------------------------------------------------------------------

/**
 * Parse an exchange rate ("1550.25", Prisma.Decimal, number) into the engine's
 * 8-digit fixed-point representation. Rates carry MORE precision than the
 * stored column allows only in the sense that we never truncate below it: the
 * input is rounded HALF_UP at 8 digits, exactly like `fx_rates.rate`.
 */
export function parseRate(rate: string | number | bigint | { toString(): string }, field = 'rate'): bigint {
  const parsed = parseDecimal(rate, field);
  const padded = parsed.fraction.padEnd(RATE_SCALE_DIGITS + 1, '0');
  const kept = padded.slice(0, RATE_SCALE_DIGITS);
  const nextDigit = Number(padded[RATE_SCALE_DIGITS] ?? '0');
  let scaled = parsed.whole * RATE_SCALE + BigInt(kept || '0');
  if (nextDigit >= 5) scaled += 1n;
  if (parsed.negative) scaled = -scaled;
  if (scaled <= 0n) {
    throw createError(400, 'INVALID_RATE', `${field} must be greater than zero`);
  }
  return scaled;
}

/** 8-digit fixed-point rate → canonical decimal string ("1550.25000000"). */
export function formatRate(rateScaled: bigint): string {
  const negative = rateScaled < 0n;
  const abs = negative ? -rateScaled : rateScaled;
  const whole = abs / RATE_SCALE;
  const fraction = (abs % RATE_SCALE).toString().padStart(RATE_SCALE_DIGITS, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

/** Invert an 8-digit fixed-point rate (1 / rate), rounded HALF_UP at 8 digits. */
export function invertRate(rateScaled: bigint): bigint {
  if (rateScaled <= 0n) throw createError(400, 'INVALID_RATE', 'rate must be greater than zero');
  return divHalfUp(RATE_SCALE * RATE_SCALE, rateScaled);
}

/** Multiply two 8-digit fixed-point rates (a × b), HALF_UP at 8 digits. */
export function multiplyRates(a: bigint, b: bigint): bigint {
  if (a <= 0n || b <= 0n) throw createError(400, 'INVALID_RATE', 'rates must be greater than zero');
  return divHalfUp(a * b, RATE_SCALE);
}

/** Divide two 8-digit fixed-point rates (a ÷ b), HALF_UP at 8 digits. */
export function divideRates(a: bigint, b: bigint): bigint {
  if (a <= 0n || b <= 0n) throw createError(400, 'INVALID_RATE', 'rates must be greater than zero');
  return divHalfUp(a * RATE_SCALE, b);
}

/** The identity rate (1.00000000) in the engine's fixed-point form. */
export const IDENTITY_RATE: bigint = RATE_SCALE;

/**
 * Convert integer minor units between currencies with an 8-digit fixed-point
 * rate (`rate` = units of `to` per 1 unit of `from`).
 *
 * Exact integer math, one HALF_UP rounding at the target minor unit:
 *
 *   toMinor = fromMinor × rate × 10^toDigits ÷ (10^fromDigits × 10^8)
 *
 * A $5.00 card at 1550.00000000 NGN/USD is therefore exactly ₦7,750.00 —
 * never the ₦5,000 a currency-symbol swap would have produced.
 */
export function convertMinorUnits(minor: MinorUnits, from: string, to: string, rateScaled: bigint, field = 'rate'): MinorUnits {
  const fromCode = normalizeCurrencyCode(from, 'from');
  const toCode = normalizeCurrencyCode(to, 'to');
  if (rateScaled <= 0n) throw createError(400, 'INVALID_RATE', `${field} must be greater than zero`);
  if (fromCode === toCode) {
    if (rateScaled !== RATE_SCALE) {
      // A same-currency "conversion" with a non-identity rate is a bug in the
      // caller, not a rounding question — refuse rather than silently move value.
      throw createError(400, 'INVALID_RATE', `A ${fromCode}→${toCode} rate must be exactly 1`);
    }
    return minor;
  }
  const fromScale = 10n ** BigInt(minorUnitDigits(fromCode));
  const toScale = 10n ** BigInt(minorUnitDigits(toCode));
  return divHalfUp(minor * rateScaled * toScale, fromScale * RATE_SCALE);
}

/** Convert a `Money` value into another currency. */
export function convertMoney(value: Money, to: string, rateScaled: bigint): Money {
  const toCode = normalizeCurrencyCode(to);
  return { amount: convertMinorUnits(value.amount, value.currency, toCode, rateScaled), currency: toCode };
}

/**
 * Rate for `from`→`to` when the caller holds the inverse pair. Kept explicit
 * so an inverted rate is always a deliberate, visible step.
 */
export function rateFromInverse(inverseRateScaled: bigint): bigint {
  return invertRate(inverseRateScaled);
}

// ------------------------------------------------------------------
// Fees, markups, tax — basis points, exact
// ------------------------------------------------------------------

/** `minor × bps ÷ 10 000`, HALF_UP. Used for fees, tax and FX markup. */
export function bpsOf(minor: MinorUnits, bps: number | bigint, field = 'bps'): MinorUnits {
  const points = toBps(bps, field);
  return divHalfUp(minor * points, BPS_SCALE);
}

/** Apply a basis-point uplift: `minor × (10 000 + bps) ÷ 10 000`. */
export function applyBps(minor: MinorUnits, bps: number | bigint, field = 'bps'): MinorUnits {
  const points = toBps(bps, field);
  return divHalfUp(minor * (BPS_SCALE + points), BPS_SCALE);
}

/** Normalise/validate a basis-point figure (integer, 0…10 000). */
export function toBps(bps: number | bigint, field = 'bps'): bigint {
  if (typeof bps === 'bigint') {
    if (bps < 0n || bps > BPS_SCALE) throw createError(400, 'INVALID_BPS', `${field} must be between 0 and 10000 basis points`);
    return bps;
  }
  if (!Number.isFinite(bps) || !Number.isInteger(bps) || bps < 0 || bps > 10_000) {
    throw createError(400, 'INVALID_BPS', `${field} must be an integer between 0 and 10000 basis points`);
  }
  return BigInt(bps);
}

/**
 * Round minor units to a whole retail step (e.g. nearest ₦50) using HALF_UP.
 * Denomination ladders use this so a rate-derived value stays a clean,
 * sellable figure without ever being a hardcoded multiple of another currency.
 * `stepMinor` of 0 or 1 is a no-op.
 */
export function roundToStepMinor(minor: MinorUnits, stepMinor: MinorUnits): MinorUnits {
  if (stepMinor <= 1n) return minor;
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const rounded = divHalfUp(abs, stepMinor) * stepMinor;
  return negative ? -rounded : rounded;
}

/** A currency's smallest unit expressed in minor units (always 1n). */
export function oneUnit(currency: string): MinorUnits {
  return 10n ** BigInt(minorUnitDigits(normalizeCurrencyCode(currency)));
}

// ------------------------------------------------------------------
// Purchase-price breakdown (face value ≠ amount charged)
// ------------------------------------------------------------------

export interface GiftCardPriceComponents {
  /** The card's own value, in its issuing currency. Never converted away. */
  faceValue: MinorUnits;
  /** Platform/service fee charged on top of the face value. */
  platformFee: MinorUnits;
  /** Tax charged on top (jurisdiction-resolved by the tax engine). */
  tax: MinorUnits;
  /** Clearly disclosed FX/conversion charge (markup over the market rate). */
  conversionCharge: MinorUnits;
}

/**
 * Total the buyer actually pays. Kept as a separate function so the same
 * components are totalled identically at quote time, at order creation and at
 * payment revalidation — one formula, three call sites, zero drift.
 */
export function totalCharge(components: GiftCardPriceComponents): MinorUnits {
  return components.faceValue + components.platformFee + components.tax + components.conversionCharge;
}

/**
 * Build the full breakdown for a purchase in the CHARGE currency.
 *
 * `faceValueMinor` is already expressed in `currency` (either natively, for a
 * card issued in that currency, or converted at the audited rate for a card
 * whose value is displayed/charged in another currency). Fees, tax and the
 * disclosed conversion charge are then applied on top — never inside the face
 * value, so the card's stored value is never silently inflated or deflated.
 */
export function buildPriceBreakdown(input: {
  currency: string;
  faceValueMinor: MinorUnits;
  platformFeeBps?: number;
  platformFeeFlatMinor?: MinorUnits;
  taxBps?: number;
  conversionChargeBps?: number;
}): GiftCardPriceComponents & { currency: string; total: MinorUnits } {
  const currency = normalizeCurrencyCode(input.currency);
  if (input.faceValueMinor < 0n) {
    throw createError(400, 'INVALID_AMOUNT', 'faceValueMinor cannot be negative');
  }
  const platformFee = bpsOf(input.faceValueMinor, input.platformFeeBps ?? 0, 'platformFeeBps')
    + (input.platformFeeFlatMinor ?? 0n);
  const conversionCharge = bpsOf(input.faceValueMinor, input.conversionChargeBps ?? 0, 'conversionChargeBps');
  // Tax is charged on the value plus the fees that form part of the supply.
  const tax = bpsOf(input.faceValueMinor + platformFee + conversionCharge, input.taxBps ?? 0, 'taxBps');
  const components: GiftCardPriceComponents = {
    faceValue: input.faceValueMinor,
    platformFee,
    tax,
    conversionCharge,
  };
  return { ...components, currency, total: totalCharge(components) };
}

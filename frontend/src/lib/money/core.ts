/**
 * The one money engine.
 * ============================================================
 * Every customer-facing price in WMPC is rendered through this module, so no
 * component can decide for itself which currency to show or how to convert it.
 *
 * Rules it enforces
 * -----------------
 * 1. **Strict currency isolation.** A shopper only ever sees the currency of
 *    the country they are shopping from. The listing currency (NGN) is never
 *    rendered in a customer surface.
 * 2. **No hardcoded rates.** The rate comes from the server
 *    (`GET /localization/context` → `displayRate`), resolved from `fx_rates`
 *    with a disclosed fallback tier. The browser never invents one.
 * 3. **Decimal-only arithmetic.** Amounts and the rate are parsed to scaled
 *    BigInt numerators, multiplied exactly, then rounded once, HALF_UP, to the
 *    ISO 4217 minor units of the display currency — the same rule the backend
 *    applies in `roundMoney()`.
 * 4. **Fail safe.** If a rate is missing (or an amount is in a currency we
 *    cannot convert from), it says "Price unavailable" instead of showing a
 *    number in the wrong currency.
 * 5. **One snapshot per request.** The server resolves the snapshot during SSR
 *    and hands it to the client, so cached HTML is already in the visitor's
 *    currency and a foreign symbol never flashes before hydration.
 */

/** What `GET /localization/context` → `displayRate` returns (server-resolved). */
export interface DisplayRateSnapshot {
  /** Platform (listing) currency stored prices are recorded in — NGN. */
  from: string;
  /** Visitor's display currency. */
  to: string;
  /** 1 `from` expressed in `to`. Null when no rate is available. */
  rate: string | null;
  status: 'LIVE' | 'ESTIMATED' | 'UNAVAILABLE' | 'SAME_CURRENCY';
  provider: string | null;
  retrievedAt: string | null;
  /** ISO 4217 minor units of `to` — the only rounding the UI may apply. */
  precision: number;
  estimated: boolean;
}

export interface MoneySnapshot extends DisplayRateSnapshot {
  /** Locale used for grouping/symbol placement (e.g. `en-GB`). */
  locale: string;
  /** Currency symbol, already resolved by the server. */
  symbol: string;
  /** Currency display name, for selectors and disclosures. */
  name?: string;
}

export const UNAVAILABLE_LABEL = 'Price unavailable';

/** Pre-context state: the platform currency itself, with no conversion. */
export const FALLBACK_MONEY_SNAPSHOT: MoneySnapshot = {
  from: 'NGN',
  to: 'NGN',
  rate: '1',
  status: 'SAME_CURRENCY',
  provider: 'identity',
  retrievedAt: null,
  precision: 2,
  estimated: false,
  locale: 'en-NG',
  symbol: '₦',
};

// ---------------------------------------------------------------------------
// Snapshot store (module scope, primed during render so SSR is already correct)
// ---------------------------------------------------------------------------

let current: MoneySnapshot = FALLBACK_MONEY_SNAPSHOT;
const listeners = new Set<() => void>();

function sameSnapshot(a: MoneySnapshot, b: MoneySnapshot): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    a.rate === b.rate &&
    a.status === b.status &&
    a.precision === b.precision &&
    a.locale === b.locale &&
    a.symbol === b.symbol &&
    a.estimated === b.estimated
  );
}

/**
 * Set the active snapshot without notifying subscribers — safe to call during
 * render (server and client), which is what makes SSR prices correct.
 */
export function primeMoneySnapshot(next: MoneySnapshot): void {
  if (sameSnapshot(current, next)) return;
  current = next;
}

/** Set the active snapshot and notify React subscribers. */
export function publishMoneySnapshot(next: MoneySnapshot): void {
  if (sameSnapshot(current, next)) return;
  current = next;
  for (const listener of listeners) listener();
}

export function getMoneySnapshot(): MoneySnapshot {
  return current;
}

export function subscribeMoney(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reset to the platform currency (tests, and when localization fails). */
export function resetMoneySnapshot(): void {
  publishMoneySnapshot(FALLBACK_MONEY_SNAPSHOT);
}

// ---------------------------------------------------------------------------
// Decimal-safe conversion
// ---------------------------------------------------------------------------

const ZERO = BigInt(0);
const ONE_TENTH = BigInt(10);
/**
 * 18 decimal places: an FX quote can be as small as 0.0005 (1 NGN in GBP), and
 * truncating it to 6 places would shift a ₦150,000 price by a whole penny.
 */
const SCALE_DIGITS = BigInt(18);
const SCALE = ONE_TENTH ** SCALE_DIGITS;
const DECIMAL = /^([+-])?(\d+)(?:\.(\d+))?$/;

/**
 * Parse a decimal amount/rate into a scaled integer (6 decimal places).
 * Returns null for anything that is not a plain decimal — never guesses.
 */
export function toScaledDecimal(value: string | number): bigint | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    // `toFixed` is exact for the magnitudes money uses and avoids exponent
    // notation (1e-7) that the decimal parser would reject.
    return toScaledDecimal(value.toFixed(6));
  }
  const text = value.trim();
  const match = DECIMAL.exec(text);
  if (!match) return null;
  const [, sign, whole, fraction = ''] = match;
  const padded = (fraction + '0'.repeat(Number(SCALE_DIGITS))).slice(0, Number(SCALE_DIGITS));
  const units = BigInt(whole) * SCALE + BigInt(padded);
  return sign === '-' ? -units : units;
}

/** Render a scaled integer back to a plain decimal string. */
function scaledToDecimal(value: bigint): string {
  const negative = value < ZERO;
  const abs = negative ? -value : value;
  const whole = abs / SCALE;
  const fraction = (abs % SCALE).toString().padStart(Number(SCALE_DIGITS), '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

/**
 * Exact decimal multiplication followed by ONE HALF_UP rounding to `precision`
 * decimal places — the backend's `roundMoney(amount.mul(rate), precision)`.
 */
export function multiplyAndRound(amount: string | number, rate: string, precision: number): string | null {
  const amountScaled = toScaledDecimal(amount);
  const rateScaled = toScaledDecimal(rate);
  if (amountScaled === null || rateScaled === null) return null;
  const digits = Math.max(0, Math.min(6, Math.trunc(precision)));
  const numerator = amountScaled * rateScaled; // scale 1e36
  const denominator = SCALE * SCALE;
  const factor = ONE_TENTH ** BigInt(digits);
  // round(value * 10^digits) with half-up, in integer space.
  const rounded = (BigInt(2) * numerator * factor + denominator) / (BigInt(2) * denominator);
  return formatFixed(rounded, digits);
}

/** Render an integer number of 10^-digits units as a fixed decimal string. */
function formatFixed(units: bigint, digits: number): string {
  const negative = units < ZERO;
  const abs = negative ? -units : units;
  const text = abs.toString();
  if (digits === 0) return `${negative ? '-' : ''}${text}`;
  const padded = text.padStart(digits + 1, '0');
  const whole = padded.slice(0, padded.length - digits);
  const fraction = padded.slice(padded.length - digits);
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

function formatDecimalString(
  amount: string,
  currency: string,
  locale: string,
  precision: number,
  /** Same-currency amounts keep the storefront's historic "no trailing zeros"
   *  look (₦2,000); converted amounts always show the full minor units. */
  compactWhole = false,
): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return UNAVAILABLE_LABEL;
  try {
    return new Intl.NumberFormat(locale || 'en', {
      style: 'currency',
      currency,
      minimumFractionDigits: compactWhole ? 0 : precision,
      maximumFractionDigits: precision,
    }).format(numeric);
  } catch {
    return `${amount} ${currency}`;
  }
}

export interface FormatMoneyOptions {
  /** Currency the amount is recorded in. Defaults to the platform currency. */
  sourceCurrency?: string;
  /** Override the snapshot (tests, server rendering). */
  snapshot?: MoneySnapshot;
  /** Return value when no rate exists. Defaults to "Price unavailable". */
  fallback?: string;
}

/**
 * Format an amount for the visitor, converting it into their currency.
 *
 * Same currency → formatted as-is. Different currency with a server-resolved
 * rate → converted then formatted. Anything else → `fallback`, never a foreign
 * symbol.
 */
export function formatMoney(amount: number | string | null | undefined, options: FormatMoneyOptions = {}): string {
  const snapshot = options.snapshot ?? getMoneySnapshot();
  const fallback = options.fallback ?? UNAVAILABLE_LABEL;

  if (amount === null || amount === undefined || amount === '') return fallback;
  const source = (options.sourceCurrency ?? snapshot.from).toUpperCase();
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return fallback;

  if (source === snapshot.to) {
    return formatDecimalString(scaledToDecimal(toScaledDecimal(numeric) ?? ZERO), snapshot.to, snapshot.locale, snapshot.precision, true);
  }
  if (source !== snapshot.from) {
    // A listing priced in a third currency cannot be converted from the single
    // platform-currency snapshot. Say so instead of guessing.
    return fallback;
  }
  if (!snapshot.rate) return fallback;
  const converted = multiplyAndRound(String(amount), snapshot.rate, snapshot.precision);
  if (converted === null) return fallback;
  return formatDecimalString(converted, snapshot.to, snapshot.locale, snapshot.precision);
}

/** True when the visitor's currency differs from where prices are recorded. */
export function isCrossCurrency(snapshot: MoneySnapshot = getMoneySnapshot()): boolean {
  return snapshot.to !== snapshot.from;
}

/** Human-readable provenance for the "estimated" disclosure in the UI. */
export function rateDisclosure(snapshot: MoneySnapshot = getMoneySnapshot()): string | null {
  if (snapshot.status === 'SAME_CURRENCY') return null;
  if (snapshot.status === 'UNAVAILABLE' || !snapshot.rate) return 'Converted price unavailable';
  if (snapshot.estimated) return 'Estimated conversion';
  return null;
}

/**
 * Format an amount exactly as recorded, in its own currency.
 *
 * Only for surfaces where the *seller's* money is the subject — vendor
 * dashboards, admin/back-office reporting, merchant-facing emails and the
 * payment receipt's "charged in" line. Customer shopping surfaces must use
 * `formatMoney` so no foreign currency reaches the storefront.
 */
export function formatOriginalAmount(
  amount: number | string | null | undefined,
  currency: string,
  locale = 'en',
  precision?: number,
): string {
  if (amount === null || amount === undefined || amount === '') return UNAVAILABLE_LABEL;
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return UNAVAILABLE_LABEL;
  const digits = typeof precision === 'number' ? precision : 2;
  return formatDecimalString(String(amount), currency.toUpperCase(), locale, digits, true);
}

/**
 * Format a listing price for the visitor (`formatMoney` with the source
 * currency made explicit). This is what components should call when they hold
 * an amount plus the currency it was recorded in.
 */
export function formatPrice(amount: number | string | null | undefined, sourceCurrency: string): string {
  return formatMoney(amount, { sourceCurrency });
}

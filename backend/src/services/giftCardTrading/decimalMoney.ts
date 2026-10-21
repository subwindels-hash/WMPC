// ============================================================
// Exact Fixed-Point Monetary Arithmetic Engine (Zero Floating Point)
//
// Invariants:
//   • All NGN monetary amounts are represented in kobo (scale 10^2 = 100n).
//   • All FX exchange rates and percentage fees are represented in micro-units
//     (scale 10^4 = 10_000n).
//   • IEEE-754 floating-point arithmetic (`Number *`, `Number /`, `Math.round`)
//     is NEVER used for quote rates, gross NGN, fees, net NGN, wallet credits,
//     bank withdrawal debits, or reconciliation diffs.
// ============================================================

import { createError } from '../../middleware/errorHandler.js';

const SCALE_2 = 100n;     // 2 decimal places (kobo / cents)
const SCALE_4 = 10_000n;  // 4 decimal places (FX rates / % basis points)

export type ServiceFeeType = 'PERCENT' | 'FLAT' | 'HYBRID';

export interface QuoteMathInput {
  cardAmount: string | number | { toString(): string };
  exchangeRate: string | number | { toString(): string };
  serviceFeeType: ServiceFeeType;
  serviceFeePercent: string | number | { toString(): string };
  serviceFeeFlatNgn: string | number | { toString(): string };
  minFeeNgn?: string | number | { toString(): string } | null;
  maxFeeNgn?: string | number | { toString(): string } | null;
}

export interface QuoteMathBreakdown {
  cardAmount: string;      // e.g. "100.00"
  quotedRate: string;      // e.g. "1520.5000"
  grossAmountNgn: string;  // e.g. "152050.00"
  feeAmountNgn: string;    // e.g. "3041.00"
  netPayoutNgn: string;    // e.g. "149009.00"
  grossMinor: bigint;
  feeMinor: bigint;
  netMinor: bigint;
}

/**
 * Parse a decimal string/number/Prisma.Decimal into an exact scaled `bigint`
 * without converting through IEEE-754 binary float math.
 */
export function parseScaledBigInt(
  raw: string | number | { toString(): string },
  scaleDigits: 2 | 4,
  fieldName = 'amount',
): bigint {
  if (typeof raw === 'number' && !Number.isFinite(raw)) {
    throw createError(400, 'INVALID_DECIMAL', `${fieldName} must be a finite decimal value`);
  }
  const str = String(raw).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(str)) {
    throw createError(400, 'INVALID_DECIMAL', `${fieldName} ("${str}") is not a valid fixed-point decimal`);
  }
  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [wholePart, fracPartRaw = ''] = unsigned.split('.');
  if (fracPartRaw.length > scaleDigits + 4) {
    throw createError(400, 'INVALID_DECIMAL_PRECISION', `${fieldName} exceeds supported decimal precision`);
  }

  // Round half-up cleanly in pure integer decimal digits if more than scaleDigits are supplied
  const padded = fracPartRaw.padEnd(scaleDigits + 1, '0');
  const keptFrac = padded.slice(0, scaleDigits);
  const nextDigit = Number(padded[scaleDigits] ?? '0');

  const scaleFactor = scaleDigits === 2 ? SCALE_2 : SCALE_4;
  let total = BigInt(wholePart) * scaleFactor + BigInt(keptFrac || '0');
  if (nextDigit >= 5) {
    total += 1n;
  }
  return negative ? -total : total;
}

export function parsePositiveMinor2(
  raw: string | number | { toString(): string },
  fieldName = 'amount',
): bigint {
  const val = parseScaledBigInt(raw, 2, fieldName);
  if (val <= 0n) {
    throw createError(400, 'INVALID_AMOUNT', `${fieldName} must be greater than zero`);
  }
  return val;
}

export function parseNonNegativeMinor2(
  raw: string | number | { toString(): string },
  fieldName = 'amount',
): bigint {
  const val = parseScaledBigInt(raw, 2, fieldName);
  if (val < 0n) {
    throw createError(400, 'INVALID_AMOUNT', `${fieldName} cannot be negative`);
  }
  return val;
}

export function parsePositiveRate4(
  raw: string | number | { toString(): string },
  fieldName = 'exchangeRate',
): bigint {
  const val = parseScaledBigInt(raw, 4, fieldName);
  if (val <= 0n) {
    throw createError(400, 'INVALID_RATE', `${fieldName} must be greater than zero`);
  }
  return val;
}

export function formatMinor2(minor: bigint): string {
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const whole = abs / SCALE_2;
  const frac = (abs % SCALE_2).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

export function formatScaled4(units: bigint): string {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const whole = abs / SCALE_4;
  const frac = (abs % SCALE_4).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

/** Integer half-up division for non-negative `numerator / denominator`. */
function divHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator;
}

/**
 * Deterministic decimal-exact quote breakdown calculation.
 *
 * Math:
 *   • cardMinor (10^2) * rate4 (10^4) / 10^4 = grossMinor (10^2 kobo)
 *   • percentFeeMinor = grossMinor * feePct4 / (100 * 10^4)
 *   • clamped to [minFeeMinor, maxFeeMinor]
 *   • netMinor = grossMinor - feeMinor (strictly > 0)
 */
export function computeQuoteBreakdown(input: QuoteMathInput): QuoteMathBreakdown {
  const cardMinor = parsePositiveMinor2(input.cardAmount, 'cardAmount');
  const rate4 = parsePositiveRate4(input.exchangeRate, 'exchangeRate');
  const feePct4 = parseScaledBigInt(input.serviceFeePercent, 4, 'serviceFeePercent');
  const feeFlatMinor = parseNonNegativeMinor2(input.serviceFeeFlatNgn, 'serviceFeeFlatNgn');
  const minFeeMinor =
    input.minFeeNgn != null ? parseNonNegativeMinor2(input.minFeeNgn, 'minFeeNgn') : 0n;
  const maxFeeMinor =
    input.maxFeeNgn != null ? parseNonNegativeMinor2(input.maxFeeNgn, 'maxFeeNgn') : null;

  if (feePct4 < 0n || feePct4 >= 100n * SCALE_4) {
    throw createError(400, 'INVALID_FEE_CONFIG', 'Service fee percentage must be between 0 and <100%');
  }
  if (maxFeeMinor !== null && maxFeeMinor < minFeeMinor) {
    throw createError(400, 'INVALID_FEE_CONFIG', 'Maximum fee cannot be less than minimum fee');
  }

  // grossMinor in kobo (10^2): (cardMinor * rate4) / 10_000 half-up
  const grossMinor = divHalfUp(cardMinor * rate4, SCALE_4);
  if (grossMinor <= 0n) {
    throw createError(400, 'QUOTE_TOO_SMALL', 'Gross NGN value must be greater than ₦0.00');
  }

  const pctFeeMinor = divHalfUp(grossMinor * feePct4, 100n * SCALE_4);
  let feeMinor: bigint;
  switch (input.serviceFeeType) {
    case 'FLAT':
      feeMinor = feeFlatMinor;
      break;
    case 'HYBRID':
      feeMinor = pctFeeMinor + feeFlatMinor;
      break;
    case 'PERCENT':
    default:
      feeMinor = pctFeeMinor;
      break;
  }

  if (feeMinor < minFeeMinor) {
    feeMinor = minFeeMinor;
  }
  if (maxFeeMinor !== null && feeMinor > maxFeeMinor) {
    feeMinor = maxFeeMinor;
  }

  const netMinor = grossMinor - feeMinor;
  if (netMinor <= 0n) {
    throw createError(
      400,
      'NET_PAYOUT_NON_POSITIVE',
      'Net payout after service fees must be strictly positive',
    );
  }

  return {
    cardAmount: formatMinor2(cardMinor),
    quotedRate: formatScaled4(rate4),
    grossAmountNgn: formatMinor2(grossMinor),
    feeAmountNgn: formatMinor2(feeMinor),
    netPayoutNgn: formatMinor2(netMinor),
    grossMinor,
    feeMinor,
    netMinor,
  };
}

/** Add two 2-decimal monetary amounts safely. */
export function addMoney2(
  a: string | number | { toString(): string },
  b: string | number | { toString(): string },
): string {
  return formatMinor2(parseScaledBigInt(a, 2) + parseScaledBigInt(b, 2));
}

/** Subtract `b` from `a` in exact minor units (`a - b`). */
export function subMoney2(
  a: string | number | { toString(): string },
  b: string | number | { toString(): string },
): string {
  return formatMinor2(parseScaledBigInt(a, 2) - parseScaledBigInt(b, 2));
}

/** Compare two 2-decimal monetary values (`-1`, `0`, `1`). */
export function compareMoney2(
  a: string | number | { toString(): string },
  b: string | number | { toString(): string },
): -1 | 0 | 1 {
  const ma = parseScaledBigInt(a, 2);
  const mb = parseScaledBigInt(b, 2);
  if (ma < mb) return -1;
  if (ma > mb) return 1;
  return 0;
}

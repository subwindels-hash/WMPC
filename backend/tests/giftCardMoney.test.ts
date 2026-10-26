import { describe, expect, it } from 'vitest';
import {
  BPS_SCALE,
  DEFAULT_MINOR_UNIT_DIGITS,
  RATE_SCALE_DIGITS,
  addMoney,
  applyBps,
  bpsOf,
  buildPriceBreakdown,
  compareMinor,
  convertMinorUnits,
  convertMoney,
  divideRates,
  formatRate,
  fromMinorUnits,
  invertRate,
  isZeroDecimalCurrency,
  minorUnitDigits,
  money,
  moneyFromMinor,
  multiplyRates,
  normalizeCurrencyCode,
  oneUnit,
  parseDecimal,
  parseRate,
  roundToStepMinor,
  sumMoney,
  toMinorUnits,
  totalCharge,
} from '../src/services/giftCardMoney.js';

// ============================================================
// WMPC Gift Card money engine — exact fixed-point arithmetic.
//
// These are the acceptance tests for "never floating-point arithmetic for
// financial calculations" and "round converted amounts according to the target
// currency's valid minor-unit rules".
// ============================================================

describe('minor-unit representation', () => {
  it('knows the ISO-4217 exponent of every supported currency', () => {
    expect(minorUnitDigits('NGN')).toBe(2);
    expect(minorUnitDigits('USD')).toBe(2);
    expect(minorUnitDigits('JPY')).toBe(0);
    expect(minorUnitDigits('XOF')).toBe(0);
    expect(minorUnitDigits('UGX')).toBe(0);
    expect(minorUnitDigits('KWD')).toBe(3);
    expect(minorUnitDigits('xxx')).toBe(DEFAULT_MINOR_UNIT_DIGITS);
    expect(isZeroDecimalCurrency('JPY')).toBe(true);
    expect(isZeroDecimalCurrency('NGN')).toBe(false);
    expect(oneUnit('NGN')).toBe(100n);
    expect(oneUnit('JPY')).toBe(1n);
  });

  it('converts major units to integer minor units exactly', () => {
    expect(toMinorUnits('5', 'USD')).toBe(500n);
    expect(toMinorUnits('5.00', 'USD')).toBe(500n);
    expect(toMinorUnits(5, 'USD')).toBe(500n);
    expect(toMinorUnits('7750.00', 'NGN')).toBe(775000n);
    expect(toMinorUnits('1550000', 'NGN')).toBe(155000000n);
    expect(toMinorUnits('500', 'JPY')).toBe(500n);
    expect(toMinorUnits('1.005', 'USD')).toBe(101n); // HALF_UP, not banker's rounding
    expect(toMinorUnits('-2.50', 'USD')).toBe(-250n);
  });

  it('rounds HALF_UP at the target minor unit and nowhere else', () => {
    expect(toMinorUnits('0.005', 'USD')).toBe(1n);
    expect(toMinorUnits('0.004', 'USD')).toBe(0n);
    expect(toMinorUnits('0.5', 'JPY')).toBe(1n);
    expect(toMinorUnits('0.4', 'JPY')).toBe(0n);
  });

  it('prints minor units back as canonical decimal strings', () => {
    expect(fromMinorUnits(500n, 'USD')).toBe('5.00');
    expect(fromMinorUnits(775000n, 'NGN')).toBe('7750.00');
    expect(fromMinorUnits(500n, 'JPY')).toBe('500');
    expect(fromMinorUnits(-250n, 'USD')).toBe('-2.50');
    expect(fromMinorUnits(0n, 'USD')).toBe('0.00');
  });

  it('survives a round trip for every supported denomination shape', () => {
    for (const [value, currency] of [['5', 'USD'], ['1000', 'USD'], ['1550000', 'NGN'], ['0.01', 'USD'], ['123456789.99', 'NGN']] as const) {
      expect(fromMinorUnits(toMinorUnits(value, currency), currency)).toBe(
        value.includes('.') ? value : `${value}.${'0'.repeat(minorUnitDigits(currency))}`,
      );
    }
  });

  it('rejects values that are not exact fixed-point decimals', () => {
    expect(() => toMinorUnits('1e3', 'USD')).toThrow(/not a valid fixed-point decimal/);
    expect(() => toMinorUnits(NaN, 'USD')).toThrow(/finite/);
    expect(() => toMinorUnits(Infinity, 'USD')).toThrow(/finite/);
    expect(() => toMinorUnits('abc', 'USD')).toThrow(/not a valid fixed-point decimal/);
    expect(() => toMinorUnits('5', 'DOLLARS')).toThrow(/ISO-4217/);
  });

  it('parses decimal parts without touching a double', () => {
    expect(parseDecimal('1234.5678')).toEqual({ negative: false, whole: 1234n, fraction: '5678' });
    expect(parseDecimal(-7.5)).toEqual({ negative: true, whole: 7n, fraction: '5' });
    expect(parseDecimal(12n)).toEqual({ negative: false, whole: 12n, fraction: '' });
  });
});

describe('arithmetic stays in integers', () => {
  it('adds, subtracts and compares minor units', () => {
    expect(addMoney(money('5', 'USD'), money('0.25', 'USD')).amount).toBe(525n);
    expect(sumMoney('NGN', [money('5000', 'NGN'), money('2500', 'NGN'), 100n])).toBe(750100n);
    expect(compareMinor(500n, 501n)).toBe(-1);
    expect(compareMinor(500n, 500n)).toBe(0);
    expect(() => addMoney(money('5', 'USD'), money('5', 'NGN'))).toThrow(/Cannot add/);
  });

  it('never loses the tenth-of-a-kobo that floats would drop', () => {
    // 0.1 + 0.2 !== 0.3 in IEEE-754; in minor units it is exact.
    const sum = addMoney(money('0.10', 'USD'), money('0.20', 'USD'));
    expect(fromMinorUnits(sum.amount, 'USD')).toBe('0.30');
    // Repeated accumulation of a value that is not binary-representable.
    let total = 0n;
    for (let i = 0; i < 10; i += 1) total += toMinorUnits('0.07', 'USD');
    expect(fromMinorUnits(total, 'USD')).toBe('0.70');
  });

  it('applies basis points exactly (fees, tax, markup)', () => {
    expect(bpsOf(100000n, 150)).toBe(1500n);          // 1.5% of ₦1,000.00 = ₦15.00
    expect(applyBps(100000n, 150)).toBe(101500n);      // +1.5%
    expect(bpsOf(1n, 5000)).toBe(1n);                  // 0.5 → HALF_UP → 1
    expect(bpsOf(3n, 5000)).toBe(2n);                  // 1.5 → HALF_UP → 2
    expect(bpsOf(1n, 4000)).toBe(0n);                  // 0.4 → HALF_UP → 0
    expect(() => bpsOf(100n, -1)).toThrow(/basis points/);
    expect(() => bpsOf(100n, 10001)).toThrow(/basis points/);
    expect(BPS_SCALE).toBe(10_000n);
  });
});

describe('exchange rates are fixed-point, never floats', () => {
  it(`parses and formats rates at ${RATE_SCALE_DIGITS} digits`, () => {
    expect(parseRate('1550')).toBe(155000000000n);
    expect(formatRate(parseRate('1550.25'))).toBe('1550.25000000');
    expect(formatRate(parseRate('0.00064516'))).toBe('0.00064516');
    expect(() => parseRate('0')).toThrow(/greater than zero/);
    expect(() => parseRate('-1')).toThrow(/greater than zero/);
  });

  it('inverts, multiplies and divides rates exactly', () => {
    expect(formatRate(invertRate(parseRate('1550')))).toBe('0.00064516'); // HALF_UP at 8 dp
    expect(formatRate(multiplyRates(parseRate('1550'), parseRate('2')))).toBe('3100.00000000');
    expect(formatRate(divideRates(parseRate('3100'), parseRate('2')))).toBe('1550.00000000');
    // A rate and its inverse compose back to identity within the 8-digit
    // precision the stored rate column allows (1550 × 0.00064516 = 0.999998).
    const composed = multiplyRates(parseRate('1550'), invertRate(parseRate('1550')));
    expect(Number(formatRate(composed))).toBeCloseTo(1, 5);
  });
});

describe('conversion: $5 USD is 5 × the rate, never ₦5,000 by symbol swap', () => {
  it('converts every canonical denomination at an exact rate', () => {
    const rate = parseRate('1550');
    const usdLadder = ['5', '10', '20', '50', '100', '500', '1000'];
    const expectedNgn = ['7750.00', '15500.00', '31000.00', '77500.00', '155000.00', '775000.00', '1550000.00'];
    usdLadder.forEach((value, index) => {
      const converted = convertMinorUnits(toMinorUnits(value, 'USD'), 'USD', 'NGN', rate);
      expect(fromMinorUnits(converted, 'NGN'), `$${value}`).toBe(expectedNgn[index]);
    });
  });

  it('produces the defect report’s counter-example: $5 is NOT ₦5,000', () => {
    const converted = convertMinorUnits(toMinorUnits('5', 'USD'), 'USD', 'NGN', parseRate('1550'));
    expect(fromMinorUnits(converted, 'NGN')).not.toBe('5000.00');
    expect(converted).toBe(775000n);
  });

  it('rounds to the target currency’s minor unit, HALF_UP, exactly once', () => {
    // 5 × 1533.77 = 7668.85 → exact at 2 dp.
    expect(fromMinorUnits(convertMinorUnits(toMinorUnits('5', 'USD'), 'USD', 'NGN', parseRate('1533.77')), 'NGN')).toBe('7668.85');
    // 5 × 1533.777 = 7668.885 → HALF_UP at 2 dp → 7668.89 (not 7668.88).
    expect(fromMinorUnits(convertMinorUnits(toMinorUnits('5', 'USD'), 'USD', 'NGN', parseRate('1533.777')), 'NGN')).toBe('7668.89');
    // Zero-decimal target: JPY 149.327 per USD → $5 = ¥747 (HALF_UP, no sen).
    expect(fromMinorUnits(convertMinorUnits(toMinorUnits('5', 'USD'), 'USD', 'JPY', parseRate('149.327')), 'JPY')).toBe('747');
    // Zero-decimal source: ¥1000 at 10.4 NGN/JPY = ₦10,400.00.
    expect(fromMinorUnits(convertMinorUnits(toMinorUnits('1000', 'JPY'), 'JPY', 'NGN', parseRate('10.4')), 'NGN')).toBe('10400.00');
  });

  it('keeps precision a float would lose', () => {
    // 1000 USD → NGN at a rate with 8 decimals: exact integer result.
    const rate = parseRate('1549.98765432');
    const exact = convertMinorUnits(toMinorUnits('1000', 'USD'), 'USD', 'NGN', rate);
    expect(exact).toBe(154998765n); // 1549987.65432 → HALF_UP → 1549987.65
    const float = Math.round(1000 * 1549.98765432 * 100) / 100;
    expect(Number(fromMinorUnits(exact, 'NGN'))).toBeCloseTo(float, 2);
  });

  it('is identity for the same currency and refuses a bogus same-currency rate', () => {
    expect(convertMinorUnits(500n, 'USD', 'USD', parseRate('1'))).toBe(500n);
    expect(() => convertMinorUnits(500n, 'USD', 'USD', parseRate('1550'))).toThrow(/must be exactly 1/);
  });

  it('converts Money values and keeps the currency bound to the amount', () => {
    const converted = convertMoney(money('5', 'USD'), 'NGN', parseRate('1550'));
    expect(converted.currency).toBe('NGN');
    expect(fromMinorUnits(converted.amount, converted.currency)).toBe('7750.00');
    expect(moneyFromMinor(775000n, 'ngn').currency).toBe('NGN');
  });

  it('normalises currency codes and rejects junk', () => {
    expect(normalizeCurrencyCode(' ngn ')).toBe('NGN');
    expect(() => normalizeCurrencyCode('NAIRA')).toThrow(/ISO-4217/);
    expect(() => normalizeCurrencyCode(undefined)).toThrow(/ISO-4217/);
  });
});

describe('retail step rounding (optional, admin-configured)', () => {
  it('rounds to a whole step HALF_UP and is a no-op below 2', () => {
    expect(roundToStepMinor(766850n, 5000n)).toBe(765000n);  // ₦7,668.50 → ₦7,650
    expect(roundToStepMinor(767500n, 5000n)).toBe(770000n);  // ₦7,675 → ₦7,700 (HALF_UP)
    expect(roundToStepMinor(775000n, 5000n)).toBe(775000n);  // already on the step
    expect(roundToStepMinor(775000n, 1n)).toBe(775000n);
    expect(roundToStepMinor(775000n, 0n)).toBe(775000n);
  });
});

describe('purchase price is separate from card value', () => {
  it('decomposes face value, platform fee, tax and conversion charge', () => {
    const breakdown = buildPriceBreakdown({
      currency: 'NGN',
      faceValueMinor: 775000n,      // ₦7,750.00 — a $5 card at 1550
      platformFeeBps: 100,          // 1%
      taxBps: 750,                  // 7.5%
      conversionChargeBps: 50,      // 0.5% disclosed conversion charge
    });
    expect(fromMinorUnits(breakdown.faceValue, 'NGN')).toBe('7750.00');
    // 1% of ₦7,750.00 = ₦77.50
    expect(fromMinorUnits(breakdown.platformFee, 'NGN')).toBe('77.50');
    // 0.5% of ₦7,750.00 = ₦38.75
    expect(fromMinorUnits(breakdown.conversionCharge, 'NGN')).toBe('38.75');
    // Tax is charged on value + fees: (7750.00 + 77.50 + 38.75) × 7.5% = 589.96875 → 589.97
    expect(fromMinorUnits(breakdown.tax, 'NGN')).toBe('589.97');
    expect(fromMinorUnits(breakdown.total, 'NGN')).toBe('8456.22');
    expect(breakdown.total).toBe(totalCharge(breakdown));
    expect(breakdown.total).toBe(breakdown.faceValue + breakdown.platformFee + breakdown.tax + breakdown.conversionCharge);
  });

  it('charges exactly the face value when no fees are configured', () => {
    const breakdown = buildPriceBreakdown({ currency: 'USD', faceValueMinor: 500n });
    expect(breakdown.platformFee).toBe(0n);
    expect(breakdown.tax).toBe(0n);
    expect(breakdown.conversionCharge).toBe(0n);
    expect(breakdown.total).toBe(500n);
  });

  it('never lets a conversion change the stored face value', () => {
    const face = money('5', 'USD');
    const displayed = convertMoney(face, 'NGN', parseRate('1550'));
    // The card is still worth $5.00; the naira figure is a separate number.
    expect(fromMinorUnits(face.amount, 'USD')).toBe('5.00');
    expect(fromMinorUnits(displayed.amount, 'NGN')).toBe('7750.00');
    expect(buildPriceBreakdown({ currency: 'USD', faceValueMinor: face.amount }).total).toBe(500n);
  });

  it('rejects a negative face value', () => {
    expect(() => buildPriceBreakdown({ currency: 'USD', faceValueMinor: -1n })).toThrow(/negative/);
  });
});

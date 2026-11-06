import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  FALLBACK_MONEY_SNAPSHOT,
  formatMoney,
  formatOriginalAmount,
  multiplyAndRound,
  primeMoneySnapshot,
  resetMoneySnapshot,
  toScaledDecimal,
  type MoneySnapshot,
} from '@/lib/money';

/**
 * Strict currency isolation — the money engine.
 *
 * Acceptance: a visitor from any supported country only ever sees that
 * country's currency. These tests pin the rule at the engine every component
 * renders through, so no component can leak a listing currency on its own.
 */

function snapshotFor(currency: string, rate: string | null, precision = 2, locale = 'en'): MoneySnapshot {
  return {
    from: 'NGN',
    to: currency,
    rate,
    status: rate ? 'LIVE' : 'UNAVAILABLE',
    provider: rate ? 'open-er-api' : null,
    retrievedAt: rate ? '2026-11-06T10:00:00.000Z' : null,
    precision,
    estimated: false,
    locale,
    symbol: currency,
  };
}

// Realistic NGN→currency quotes (the values the API would return).
const LIVE_RATES: Record<string, string> = {
  GBP: '0.000505050505050505',
  USD: '0.000645161290322581',
  CAD: '0.000892857142857143',
  AUD: '0.000990099009900990',
  EUR: '0.000588235294117647',
  GHS: '0.009259259259259259',
  ZAR: '0.012195121951219512',
  INR: '0.054054054054054054',
  AED: '0.002369668246445498',
  JPY: '0.097087378640776699',
};

const LISTING_NGN = 150000; // a ₦150,000 product

/** Unambiguous currency markers per ISO code (the "$" glyph is shared). */
const FOREIGN_SYMBOLS: Record<string, string[]> = {
  NGN: ['₦', 'NGN'],
  GBP: ['£', 'GBP'],
  EUR: ['€', 'EUR'],
  INR: ['₹', 'INR'],
  GHS: ['GH₵', 'GHS'],
  CAD: ['CA$', 'CAD'],
  AUD: ['A$', 'AUD'],
  USD: ['US$', 'USD'],
  AED: ['AED'],
  ZAR: ['ZAR'],
};

beforeEach(() => {
  resetMoneySnapshot();
});

afterEach(() => {
  resetMoneySnapshot();
});

describe('currency isolation by visitor country', () => {
  // value = 150,000 NGN converted at the quote below, rounded to 2dp.
  const cases: Array<[string, string, string]> = [
    ['GB', 'GBP', '75.76'],
    ['US', 'USD', '96.77'],
    ['NG', 'NGN', '150,000'],
    ['CA', 'CAD', '133.93'],
    ['AU', 'AUD', '148.51'],
    ['DE', 'EUR', '88.24'],
    ['GH', 'GHS', '1,388.89'],
    ['ZA', 'ZAR', '1,829.27'],
    ['IN', 'INR', '8,108.11'],
    ['AE', 'AED', '355.45'],
  ];

  for (const [country, currency, expected] of cases) {
    it(`${country} visitor sees ${currency} and nothing else`, () => {
      const produced = formatMoney(LISTING_NGN, {
        snapshot: snapshotFor(currency, LIVE_RATES[currency] ?? '1', 2, `en-${country}`),
      });

      // Same digits, whatever the locale's grouping separator is.
      expect(produced.replace(/\D/g, '')).toBe(expected.replace(/\D/g, ''));

      // Currency isolation: no other country's currency may appear. "$" is
      // shared by the dollar family, so the unambiguous forms are checked.
      for (const [code, symbols] of Object.entries(FOREIGN_SYMBOLS)) {
        if (code === currency) continue;
        for (const symbol of symbols) expect(produced).not.toContain(symbol);
      }
      if (currency !== 'NGN') {
        expect(produced).not.toContain('₦');
        expect(produced).not.toContain('NGN');
      }
    });
  }

  it('a Nigerian visitor sees the amount unconverted', () => {
    primeMoneySnapshot(FALLBACK_MONEY_SNAPSHOT);
    expect(formatMoney(LISTING_NGN)).toMatch(/^₦150,000(\.00)?$/);
  });

  it('never prints the listing currency next to the local one', () => {
    const gbp = formatMoney(LISTING_NGN, { snapshot: snapshotFor('GBP', LIVE_RATES.GBP, 2, 'en-GB') });
    expect(gbp).toBe('£75.76');
    // The original amount is available only on seller-facing surfaces.
    expect(formatOriginalAmount(LISTING_NGN, 'NGN', 'en-NG')).toBe('₦150,000');
  });
});

describe('conversion accuracy', () => {
  it('converts a listing price with one HALF_UP rounding', () => {
    expect(multiplyAndRound(150000, '0.000505050505050505', 2)).toBe('75.76');
    expect(multiplyAndRound('12500.50', '0.000505050505050505', 2)).toBe('6.31');
    expect(multiplyAndRound('1', '0.5', 2)).toBe('0.50');
    expect(multiplyAndRound('100', '1', 0)).toBe('100');
  });

  it('rounds half up, never banker rounding or truncation', () => {
    expect(multiplyAndRound('1', '0.005', 2)).toBe('0.01');
    expect(multiplyAndRound('1', '0.004', 2)).toBe('0.00');
    expect(multiplyAndRound('100000', '0.000005', 2)).toBe('0.50');
  });

  it('respects each currency’s ISO 4217 precision', () => {
    expect(formatMoney('15050', { snapshot: snapshotFor('JPY', LIVE_RATES.JPY, 0, 'ja-JP') })).not.toContain('.');
    const kwd = formatMoney('100000', { snapshot: snapshotFor('KWD', '0.001', 3, 'en-KW') });
    expect(kwd).toMatch(/\.\d{3}$/);
  });

  it('parses decimals without floating-point drift', () => {
    // 18 decimal places of internal precision.
    expect(toScaledDecimal('0.1')).toBe(BigInt('100000000000000000'));
    expect(toScaledDecimal('0.2')).toBe(BigInt('200000000000000000'));
    expect(toScaledDecimal('nope')).toBeNull();
    // 0.1 + 0.2 in float is 0.30000000000000004; scaled integers are exact.
    expect(multiplyAndRound('10.15', '0.2', 2)).toBe('2.03');
  });
});

describe('failing safe', () => {
  it('says the price is unavailable rather than showing another currency', () => {
    const unavailable = formatMoney(LISTING_NGN, { snapshot: snapshotFor('GBP', null) });
    expect(unavailable).toBe('Price unavailable');
    expect(unavailable).not.toContain('₦');
  });

  it('refuses to convert from a third currency it has no rate for', () => {
    const snap = snapshotFor('GBP', LIVE_RATES.GBP);
    // A listing recorded in USD cannot be priced from an NGN→GBP snapshot.
    expect(formatMoney(100, { sourceCurrency: 'USD', snapshot: snap })).toBe('Price unavailable');
  });

  it('handles junk input without throwing', () => {
    const snap = snapshotFor('GBP', LIVE_RATES.GBP);
    expect(formatMoney('abc', { snapshot: snap })).toBe('Price unavailable');
    expect(formatMoney(null, { snapshot: snap })).toBe('Price unavailable');
    expect(formatMoney(Number.NaN, { snapshot: snap })).toBe('Price unavailable');
  });
});

describe('currency switching', () => {
  it('repaints every price when the snapshot changes', () => {
    const gbp = formatMoney(LISTING_NGN, { snapshot: snapshotFor('GBP', LIVE_RATES.GBP, 2, 'en-GB') });
    const usd = formatMoney(LISTING_NGN, { snapshot: snapshotFor('USD', LIVE_RATES.USD, 2, 'en-US') });
    expect(gbp).toBe('£75.76');
    expect(usd).toBe('$96.77');
    expect(gbp).not.toBe(usd);
  });

  it('uses the published snapshot even when it is only an estimate', () => {
    const estimated: MoneySnapshot = {
      ...snapshotFor('GBP', LIVE_RATES.GBP, 2, 'en-GB'),
      status: 'ESTIMATED',
      estimated: true,
      provider: 'bundled-reference',
    };
    expect(formatMoney(LISTING_NGN, { snapshot: estimated })).toBe('£75.76');
  });
});

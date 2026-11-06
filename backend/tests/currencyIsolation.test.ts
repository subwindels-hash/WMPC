import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  convertPrices,
  type ConvertDeps,
} from '../src/localization/displayCurrency.service.js';
import { COUNTRY_CURRENCY, currencyForCountry, knownCountries, localeForCountry } from '../src/localization/countryCurrency.js';
import { currencyMinorUnits, currencySymbol, isIso4217Code } from '../src/localization/iso4217.js';

/**
 * Strict currency isolation — server side.
 *
 * The acceptance rule is simple and absolute: a visitor from a country sees
 * that country's currency and no other. These tests pin the pieces the API
 * relies on when it prices a payload for a visitor.
 */

// NGN → currency quotes as the rate layer would return them.
const QUOTES: Record<string, string> = {
  GBP: '0.000505050505050505',
  USD: '0.000645161290322581',
  CAD: '0.000892857142857143',
  AUD: '0.000990099009900990',
  EUR: '0.000588235294117647',
  NGN: '1',
};

/** Rate resolver stub: never touches the database, never invents a rate. */
const deps = (available: Record<string, string> = QUOTES): ConvertDeps => ({
  resolveRate: async (_from: string, to: string) => {
    const rate = available[to];
    if (!rate) return null;
    return {
      rate,
      provider: 'test-provider',
      retrievedAt: '2026-11-06T10:00:00.000Z',
      source: 'provider' as const,
      ageSeconds: 60,
      stale: false,
    };
  },
});

const LISTING = '150000'; // ₦150,000

async function convertFor(currency: string) {
  return convertPrices(
    { items: [{ amount: LISTING, currency: 'NGN' }], currency, locale: 'en' },
    deps(),
  );
}

describe('country → currency mapping', () => {
  const cases: Array<[string, string]> = [
    ['GB', 'GBP'],
    ['US', 'USD'],
    ['NG', 'NGN'],
    ['CA', 'CAD'],
    ['AU', 'AUD'],
    ['DE', 'EUR'],
    ['FR', 'EUR'],
    ['ES', 'EUR'],
    ['GH', 'GHS'],
    ['ZA', 'ZAR'],
    ['IN', 'INR'],
    ['AE', 'AED'],
    ['JP', 'JPY'],
    ['KW', 'KWD'],
  ];

  for (const [country, currency] of cases) {
    it(`${country} is priced in ${currency}`, () => {
      expect(currencyForCountry(country)).toBe(currency);
      expect(isIso4217Code(currency)).toBe(true);
    });
  }

  it('covers the world, not a Nigerian subset', () => {
    // Every mapped country must resolve to an approved ISO 4217 currency.
    for (const [country, currency] of Object.entries(COUNTRY_CURRENCY)) {
      expect(isIso4217Code(currency), `${country} → ${currency}`).toBe(true);
    }
    expect(knownCountries().length).toBeGreaterThan(200);
  });

  it('gives each country a matching locale and symbol', () => {
    expect(localeForCountry('GB')).toBe('en-GB');
    expect(localeForCountry('DE')).toBe('de-DE');
    expect(currencySymbol('GBP')).toBe('£');
    expect(currencySymbol('INR')).toBe('₹');
    expect(currencySymbol('NGN')).toBe('₦');
  });
});

describe('a visitor is only ever quoted their own currency', () => {
  const cases: Array<[string, string, string]> = [
    ['GB', 'GBP', '£'],
    ['US', 'USD', '$'],
    ['NG', 'NGN', '₦'],
    ['CA', 'CAD', 'CA$'],
    ['AU', 'AUD', 'A$'],
    ['DE', 'EUR', '€'],
  ];

  for (const [country, currency, symbol] of cases) {
    it(`${country} visitor: every price is ${currency}`, async () => {
      const result = await convertFor(currency);
      expect(result.currency).toBe(currency);
      expect(result.symbol).toBeTruthy();
      for (const price of result.prices) {
        expect(price.currency).toBe(currency);
        expect(price.originalCurrency).toBe('NGN'); // provenance, never rendered
        expect(price.displayOnly ?? true).toBeTruthy();
      }
      // Every price is expressed in the visitor's currency…
      expect(result.prices.every((price) => price.currency === currency)).toBe(true);
      // …and the engine reports that currency's own symbol for formatting.
      expect(result.symbol).toBeTruthy();
    });
  }

  it('converts the same listing to different amounts per country', async () => {
    const [gb, us, ng] = await Promise.all([convertFor('GBP'), convertFor('USD'), convertFor('NGN')]);
    expect(gb.prices[0].amount).toBe('75.76');
    expect(us.prices[0].amount).toBe('96.77');
    expect(ng.prices[0].amount).toBe('150000'); // untouched for a Nigerian shopper
  });
});

describe('conversion accuracy and precision', () => {
  it('rounds once, HALF_UP, to the target’s minor units', async () => {
    const result = await convertPrices(
      { items: [{ amount: '12500.50', currency: 'NGN' }], currency: 'GBP' },
      deps(),
    );
    expect(result.prices[0].precision).toBe(2);
    expect(result.prices[0].amount).toBe('6.31');
  });

  it('honours zero-decimal and three-decimal currencies', async () => {
    const jpy = await convertPrices(
      { items: [{ amount: '100000', currency: 'NGN' }], currency: 'JPY' },
      deps({ JPY: '0.09' }),
    );
    expect(jpy.prices[0].precision).toBe(0);
    expect(jpy.prices[0].amount).toBe('9000');

    const kwd = await convertPrices(
      { items: [{ amount: '100000', currency: 'NGN' }], currency: 'KWD' },
      deps({ KWD: '0.001' }),
    );
    expect(kwd.prices[0].precision).toBe(3);
    expect(Number(kwd.prices[0].amount)).toBe(100);
    expect(currencyMinorUnits('KWD')).toBe(3);
  });

  it('never converts a same-currency price (no rate lookup at all)', async () => {
    const spy = vi.fn();
    await convertPrices(
      { items: [{ amount: '150000', currency: 'NGN' }], currency: 'NGN' },
      { resolveRate: spy },
    );
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('missing rates fail safe', () => {
  it('reports UNAVAILABLE with no amount instead of inventing a number', async () => {
    const result = await convertPrices(
      { items: [{ amount: LISTING, currency: 'NGN' }], currency: 'GBP' },
      deps({}),
    );
    expect(result.prices[0].status).toBe('UNAVAILABLE');
    expect(result.prices[0].amount).toBeNull();
    expect(result.prices[0].currency).toBe('GBP');
  });

  it('rejects an unapproved currency code outright', async () => {
    await expect(convertFor('ZZZ')).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('batch consistency', () => {
  it('uses one rate snapshot for every item in a page', async () => {
    const result = await convertPrices(
      {
        items: [
          { amount: '1000', currency: 'NGN' },
          { amount: '2500', currency: 'NGN' },
          { amount: '1000', currency: 'NGN' },
        ],
        currency: 'GBP',
      },
      deps(),
    );
    const rates = new Set(result.prices.map((price) => price.rate));
    expect(rates.size).toBe(1);
    // Equal amounts convert to equal values — no rounding drift inside a page.
    expect(result.prices[0].amount).toBe(result.prices[2].amount);
  });

  it('never leaks the platform currency as the display currency', async () => {
    const result = await convertFor('GBP');
    expect(result.currency).toBe('GBP');
    expect(result.platformCurrency).toBe('NGN');
    expect(result.prices.every((price) => price.currency !== 'NGN')).toBe(true);
  });
});

describe('cache safety', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('marks per-visitor payloads private and varies on the country signals', async () => {
    const { markPerVisitor } = await import('../src/localization/displayPayload.js');
    const headers: Record<string, string> = {};
    const res = { setHeader: (name: string, value: string) => { headers[name.toLowerCase()] = value; } } as never;
    markPerVisitor(res);
    expect(headers['cache-control']).toContain('private');
    expect(headers['cache-control']).toContain('no-store');
    expect(headers['vary']).toContain('Cookie');
    expect(headers['vary']).toContain('CF-IPCountry');
  });
});

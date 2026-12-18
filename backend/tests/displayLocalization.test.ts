import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  ISO_4217_CURRENCIES,
  currencyMinorUnits,
  currencySymbol,
  formatCurrencyAmount,
  isIso4217Code,
  normalizeIso4217,
} from '../src/localization/iso4217.js';
import {
  COUNTRY_CURRENCY,
  countryDisplayName,
  currencyForCountry,
  localeForCountry,
  regionFromAcceptLanguage,
} from '../src/localization/countryCurrency.js';
import {
  geolocationStatus,
  lookupIpCountry,
  resetGeolocationState,
  type FetchLike,
} from '../src/localization/ipGeolocation.service.js';
import {
  bundledRate,
  convertPrices,
  resolveDisplayRate,
  resolveLocalizationContext,
  type LocalizationRequest,
  type ResolvedRate,
} from '../src/localization/displayCurrency.service.js';
import { providerOrder, refreshFxRates } from '../src/jobs/fxSync.job.js';

// ---------------------------------------------------------------------------
// Automatic country detection & local currency display.
//
// Everything here runs without a database or network: the HTTP transport and
// the stored-rate lookup are both injectable, so the tests exercise the REAL
// resolution order, rounding and freshness policy rather than a mock of it.
// ---------------------------------------------------------------------------

const ORIGINAL_ENV = { ...process.env };

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL_ENV);
}

beforeEach(() => {
  resetGeolocationState();
  delete process.env.WMPC_GEOIP_PROVIDERS;
  delete process.env.WMPC_GEOIP_ENABLED;
  delete process.env.WMPC_DEFAULT_COUNTRY;
  delete process.env.WMPC_FX_BUNDLED_FALLBACK;
  delete process.env.TRUST_PROXY_HOPS;
});

afterEach(() => {
  restoreEnv();
  resetGeolocationState();
});

// ---------------------------------------------------------------------------
// 1. ISO 4217 registry
// ---------------------------------------------------------------------------

describe('ISO 4217 registry', () => {
  it('accepts approved codes in any casing and rejects anything else', () => {
    expect(isIso4217Code('gbp')).toBe(true);
    expect(isIso4217Code(' NGN ')).toBe(true);
    expect(isIso4217Code('XYZ')).toBe(false); // right shape, not a currency
    expect(isIso4217Code('GB')).toBe(false);
    expect(isIso4217Code('EURO')).toBe(false);
    expect(isIso4217Code(null)).toBe(false);
    expect(normalizeIso4217(' eur ')).toBe('EUR');
    expect(normalizeIso4217('EURO')).toBeNull();
  });

  it('carries the ISO 4217 minor units each currency must round to', () => {
    expect(currencyMinorUnits('NGN')).toBe(2);
    expect(currencyMinorUnits('USD')).toBe(2);
    expect(currencyMinorUnits('JPY')).toBe(0);
    expect(currencyMinorUnits('KRW')).toBe(0);
    expect(currencyMinorUnits('XOF')).toBe(0);
    expect(currencyMinorUnits('KWD')).toBe(3);
    expect(currencyMinorUnits('BHD')).toBe(3);
    // Unknown codes never reach a conversion, but the preview must not throw.
    expect(currencyMinorUnits('XYZ')).toBe(2);
  });

  it('has no duplicate codes and a symbol for every currency', () => {
    const codes = ISO_4217_CURRENCIES.map((currency) => currency.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const currency of ISO_4217_CURRENCIES) {
      expect(currency.symbol.length).toBeGreaterThan(0);
      expect(currency.name.length).toBeGreaterThan(0);
    }
    expect(codes.length).toBeGreaterThan(150);
  });

  it('formats with the locale and the currency precision, not a hardcoded 2dp', () => {
    expect(formatCurrencyAmount(1234.5, 'GBP', 'en-GB')).toBe('£1,234.50');
    expect(formatCurrencyAmount(1505, 'JPY', 'ja-JP')).toContain('1,505');
    expect(formatCurrencyAmount(1505, 'JPY', 'ja-JP')).not.toContain('.');
    expect(currencySymbol('GHS')).toBe('GH₵');
  });
});

// ---------------------------------------------------------------------------
// 2. Country → currency (worldwide)
// ---------------------------------------------------------------------------

describe('country to currency', () => {
  it('maps the documented examples', () => {
    expect(currencyForCountry('NG')).toBe('NGN');
    expect(currencyForCountry('gb')).toBe('GBP');
    expect(currencyForCountry('US')).toBe('USD');
    expect(currencyForCountry('GH')).toBe('GHS');
    expect(currencyForCountry('ZA')).toBe('ZAR');
    expect(currencyForCountry('CA')).toBe('CAD');
    expect(currencyForCountry('AU')).toBe('AUD');
    expect(currencyForCountry('JP')).toBe('JPY');
    expect(currencyForCountry('KW')).toBe('KWD');
  });

  it('resolves the euro area to EUR by each country, not a blanket assumption', () => {
    for (const country of ['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'PT', 'IE', 'AT', 'FI', 'GR', 'SK', 'SI', 'LT', 'LV', 'EE', 'LU', 'CY', 'MT', 'HR']) {
      expect(currencyForCountry(country)).toBe('EUR');
    }
    // …but not every European country uses the euro.
    expect(currencyForCountry('GB')).toBe('GBP');
    expect(currencyForCountry('CH')).toBe('CHF');
    expect(currencyForCountry('SE')).toBe('SEK');
    expect(currencyForCountry('PL')).toBe('PLN');
    expect(currencyForCountry('NO')).toBe('NOK');
    expect(currencyForCountry('DK')).toBe('DKK');
    expect(currencyForCountry('CZ')).toBe('CZK');
  });

  it('covers the world, and every mapped currency is an approved ISO 4217 code', () => {
    const countries = Object.keys(COUNTRY_CURRENCY);
    expect(countries.length).toBeGreaterThan(240);
    for (const country of countries) {
      expect(currencyForCountry(country)).not.toBeNull();
      expect(isIso4217Code(COUNTRY_CURRENCY[country])).toBe(true);
    }
  });

  it('names and locales come from the region, not from a fixed default', () => {
    expect(countryDisplayName('GB')).toBe('United Kingdom');
    expect(countryDisplayName('GH')).toBe('Ghana');
    expect(localeForCountry('GB')).toBe('en-GB');
    expect(localeForCountry('DE')).toBe('de-DE');
    expect(localeForCountry('NG', 'ig')).toBe('ig-NG');
    expect(regionFromAcceptLanguage('fr-SN,fr;q=0.9,en;q=0.8')).toBe('SN');
    expect(regionFromAcceptLanguage('en')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 3. IP geolocation
// ---------------------------------------------------------------------------

function fakeFetch(handler: (url: string) => { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }>): FetchLike & { calls: string[] } {
  const calls: string[] = [];
  const impl = (async (url: string) => {
    calls.push(url);
    const result = await handler(url);
    return {
      ok: (result.status ?? 200) < 400,
      status: result.status ?? 200,
      json: async () => result.body,
    };
  }) as FetchLike;
  (impl as unknown as { calls: string[] }).calls = calls;
  return impl as FetchLike & { calls: string[] };
}

describe('IP geolocation', () => {
  it('resolves a country from the first provider and caches the answer', async () => {
    const fetcher = fakeFetch(() => ({ body: { success: true, country_code: 'CA' } }));
    const first = await lookupIpCountry('203.0.113.10', { fetchImpl: fetcher });
    expect(first.country).toBe('CA');
    expect(first.provider).toBe('ipwho');
    expect(first.cached).toBe(false);

    const second = await lookupIpCountry('203.0.113.10', { fetchImpl: fetcher });
    expect(second.cached).toBe(true);
    expect(fetcher.calls).toHaveLength(1);
  });

  it('falls through to the next provider when one fails or returns junk', async () => {
    const fetcher = fakeFetch((url) => {
      if (url.includes('ipwho.is')) return { status: 500, body: {} };
      return { body: { country_code: 'GH' } };
    });
    const result = await lookupIpCountry('198.51.100.7', { fetchImpl: fetcher });
    expect(result.country).toBe('GH');
    expect(result.provider).toBe('ipapi');
    expect(fetcher.calls.length).toBe(2);
  });

  it('stops trying a provider after repeated failures (circuit breaker)', async () => {
    process.env.WMPC_GEOIP_FAILURE_THRESHOLD = '2';
    const fetcher = fakeFetch((url) => (url.includes('ipwho.is') ? { status: 503, body: {} } : { body: { country_code: 'US' } }));
    await lookupIpCountry('198.51.100.11', { fetchImpl: fetcher });
    await lookupIpCountry('198.51.100.12', { fetchImpl: fetcher });
    const callsBefore = fetcher.calls.filter((url) => url.includes('ipwho.is')).length;
    const third = await lookupIpCountry('198.51.100.13', { fetchImpl: fetcher });
    expect(third.country).toBe('US');
    // The failing provider is skipped, so its URL is not requested again.
    expect(fetcher.calls.filter((url) => url.includes('ipwho.is')).length).toBe(callsBefore);
    expect(geolocationStatus().providers.find((provider) => provider.code === 'ipwho')?.circuitOpen).toBe(true);
  });

  it('never sends private or loopback addresses to a provider', async () => {
    const fetcher = fakeFetch(() => ({ body: { country_code: 'GB' } }));
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.10', '::1']) {
      const result = await lookupIpCountry(ip, { fetchImpl: fetcher });
      expect(result.country).toBeNull();
      expect(result.error).toBe('PRIVATE_OR_MISSING_IP');
    }
    expect(fetcher.calls).toHaveLength(0);
  });

  it('returns null (never throws) when every provider is unavailable', async () => {
    const fetcher = fakeFetch(() => ({ status: 502, body: {} }));
    const result = await lookupIpCountry('203.0.113.55', { fetchImpl: fetcher });
    expect(result.country).toBeNull();
    expect(result.error).toContain('ipwho');
  });

  it('is disabled by WMPC_GEOIP_ENABLED=false without calling anything', async () => {
    process.env.WMPC_GEOIP_ENABLED = 'false';
    const fetcher = fakeFetch(() => ({ body: { country_code: 'GB' } }));
    const result = await lookupIpCountry('203.0.113.99', { fetchImpl: fetcher });
    expect(result).toEqual({ country: null, provider: null, cached: false, error: 'DISABLED' });
    expect(fetcher.calls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 4. Context resolution (manual > CDN > IP > Accept-Language > default)
// ---------------------------------------------------------------------------

function request(over: Partial<LocalizationRequest> = {}): LocalizationRequest {
  return {
    headers: {},
    cookies: {},
    socket: { remoteAddress: '203.0.113.77' },
    ...over,
  };
}

const NO_IP = { skipIpLookup: true } as const;

describe('country + currency resolution', () => {
  it('uses a trusted CDN geo header before doing any IP lookup', async () => {
    const fetcher = fakeFetch(() => ({ body: { country_code: 'US' } }));
    const resolved = await resolveLocalizationContext(
      request({ headers: { 'cf-ipcountry': 'GB' } }),
      { fetchImpl: fetcher },
    );
    expect(resolved.country).toBe('GB');
    expect(resolved.currency).toBe('GBP');
    expect(resolved.symbol).toBe('£');
    expect(resolved.locale).toBe('en-GB');
    expect(resolved.countrySource).toBe('cdn-header');
    expect(fetcher.calls).toHaveLength(0);
  });

  it('detects from the IP when no geo header is present', async () => {
    const fetcher = fakeFetch(() => ({ body: { success: true, country_code: 'GH' } }));
    const resolved = await resolveLocalizationContext(request(), { fetchImpl: fetcher });
    expect(resolved.country).toBe('GH');
    expect(resolved.currency).toBe('GHS');
    expect(resolved.countrySource).toBe('ip');
    expect(resolved.geoProvider).toBe('ipwho');
  });

  it('falls back to Accept-Language, then the configured default', async () => {
    const fromLanguage = await resolveLocalizationContext(
      request({ headers: { 'accept-language': 'fr-CA,fr;q=0.9' } }),
      NO_IP,
    );
    expect(fromLanguage.country).toBe('CA');
    expect(fromLanguage.currency).toBe('CAD');
    expect(fromLanguage.countrySource).toBe('accept-language');

    const fallback = await resolveLocalizationContext(request(), NO_IP);
    expect(fallback.country).toBe('NG');
    expect(fallback.currency).toBe('NGN');
    expect(fallback.countrySource).toBe('default');

    process.env.WMPC_DEFAULT_COUNTRY = 'KE';
    const configured = await resolveLocalizationContext(request(), NO_IP);
    expect(configured.country).toBe('KE');
    expect(configured.currency).toBe('KES');
  });

  it('lets a manual country selection override detection', async () => {
    const resolved = await resolveLocalizationContext(
      request({
        headers: { 'cf-ipcountry': 'GB' },
        cookies: { wmpc_display_country: 'ZA', wmpc_display_source: 'manual' },
      }),
      NO_IP,
    );
    expect(resolved.country).toBe('ZA');
    expect(resolved.currency).toBe('ZAR');
    expect(resolved.selection).toBe('manual');
    expect(resolved.countrySource).toBe('manual');
  });

  it('lets a manual currency selection stand independently of the detected country', async () => {
    const resolved = await resolveLocalizationContext(
      request({
        headers: { 'cf-ipcountry': 'DE' },
        cookies: { wmpc_display_currency: 'USD', wmpc_display_country: 'DE', wmpc_display_source: 'manual' },
      }),
      NO_IP,
    );
    expect(resolved.country).toBe('DE');
    expect(resolved.currency).toBe('USD');
    expect(resolved.currencySource).toBe('manual');
    expect(resolved.crossCurrency).toBe(true);
  });

  it('ignores auto-sourced cookies so a stale detection is not treated as a choice', async () => {
    const resolved = await resolveLocalizationContext(
      request({
        headers: { 'cf-ipcountry': 'AU' },
        cookies: { wmpc_display_country: 'US', wmpc_display_currency: 'USD', wmpc_display_source: 'auto' },
      }),
      NO_IP,
    );
    expect(resolved.country).toBe('AU');
    expect(resolved.currency).toBe('AUD');
    expect(resolved.selection).toBe('auto');
  });

  it('honors explicit market query overrides by default', async () => {
    const resolved = await resolveLocalizationContext(
      request({
        headers: { 'cf-ipcountry': 'GB' },
        query: { country: 'US', currency: 'EUR' },
      }),
      NO_IP,
    );

    expect(resolved.country).toBe('US');
    expect(resolved.currency).toBe('EUR');
    expect(resolved.selection).toBe('manual');
  });

  it('ignores country and currency query values when those fields are catalogue filters', async () => {
    const resolved = await resolveLocalizationContext(
      request({
        headers: { 'cf-ipcountry': 'GB' },
        query: { country: 'Nigeria', currency: 'XYZ' },
      }),
      { ...NO_IP, ignoreQueryOverrides: true },
    );

    expect(resolved.country).toBe('GB');
    expect(resolved.currency).toBe('GBP');
    expect(resolved.selection).toBe('auto');
  });

  it('rejects malformed country/currency overrides instead of guessing', async () => {
    await expect(resolveLocalizationContext(request({ query: { country: 'GBR' } }), NO_IP)).rejects.toThrowError(/ISO 3166-1/);
    await expect(resolveLocalizationContext(request({ query: { currency: 'XYZ' } }), NO_IP)).rejects.toThrowError(/ISO 4217/);
  });
});

// ---------------------------------------------------------------------------
// 5. Rate resolution: fresh provider rate vs disclosed fallback vs nothing
// ---------------------------------------------------------------------------

const NOW = new Date('2026-11-06T12:00:00.000Z');
const MIN = 60_000;

function row(over: Partial<Parameters<typeof resolveDisplayRate>[0]['rows'][number]> & { from_currency: string; to_currency: string; rate: string }) {
  return {
    source: 'api',
    provider: 'open-er-api',
    retrieved_at: new Date(NOW.getTime() - 10 * MIN),
    updated_at: new Date(NOW.getTime() - 10 * MIN),
    ...over,
  };
}

describe('rate resolution and freshness', () => {
  it('uses a fresh provider rate and reports its provenance', () => {
    const resolved = resolveDisplayRate({
      rows: [row({ from_currency: 'USD', to_currency: 'GBP', rate: '0.75' })],
      from: 'USD',
      to: 'GBP',
      now: NOW,
      maxRateAgeMinutes: 1440,
      allowBundled: true,
    });
    expect(resolved?.source).toBe('provider');
    expect(resolved?.rate).toBe('0.75');
    expect(resolved?.provider).toBe('open-er-api');
    expect(resolved?.stale).toBe(false);
    expect(resolved?.ageSeconds).toBe(10 * 60);
  });

  it('triangulates through the platform base currency', () => {
    const resolved = resolveDisplayRate({
      rows: [
        row({ from_currency: 'USD', to_currency: 'NGN', rate: '1500' }),
        row({ from_currency: 'NGN', to_currency: 'GHS', rate: '0.009' }),
      ],
      from: 'USD',
      to: 'GHS',
      now: NOW,
      maxRateAgeMinutes: 1440,
      allowBundled: false,
    });
    expect(resolved?.source).toBe('provider');
    expect(Number(resolved?.rate)).toBeCloseTo(13.5, 9);
  });

  it('never treats an expired rate as live — it degrades to the disclosed estimate', () => {
    const stale = row({
      from_currency: 'USD',
      to_currency: 'GBP',
      rate: '0.99',
      retrieved_at: new Date(NOW.getTime() - 5 * 24 * 60 * MIN),
      updated_at: new Date(NOW.getTime() - 5 * 24 * 60 * MIN),
    });
    const withFallback = resolveDisplayRate({
      rows: [stale], from: 'USD', to: 'GBP', now: NOW, maxRateAgeMinutes: 1440, allowBundled: true,
    });
    expect(withFallback?.source).toBe('bundled');
    expect(withFallback?.stale).toBe(true);
    // The stale provider value is NOT reused.
    expect(withFallback?.rate).not.toBe('0.99');

    const withoutFallback = resolveDisplayRate({
      rows: [stale], from: 'USD', to: 'GBP', now: NOW, maxRateAgeMinutes: 1440, allowBundled: false,
    });
    expect(withoutFallback).toBeNull();
  });

  it('has no bundled rate for a currency pair it does not cover', () => {
    expect(bundledRate('USD', 'GBP')).not.toBeNull();
    expect(bundledRate('USD', 'TWD')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 6. Conversion arithmetic
// ---------------------------------------------------------------------------

const liveRate = (rate: string): ResolvedRate => ({
  rate,
  provider: 'test-provider',
  retrievedAt: NOW.toISOString(),
  source: 'provider',
  ageSeconds: 60,
  stale: false,
});

const bundledRateResult: ResolvedRate = {
  rate: '0.8',
  provider: 'bundled-reference',
  retrievedAt: '2026-10-01T00:00:00.000Z',
  source: 'bundled',
  ageSeconds: null,
  stale: true,
};

describe('price conversion', () => {
  it('converts with decimal arithmetic and reports the original listing untouched', async () => {
    const result = await convertPrices(
      { items: [{ amount: '100', currency: 'USD', key: 'card-1' }], currency: 'GBP', locale: 'en-GB', now: NOW },
      { resolveRate: async () => liveRate('0.8') },
    );
    const price = result.prices[0];
    expect(price.originalAmount).toBe('100');
    expect(price.originalCurrency).toBe('USD');
    expect(price.amount).toBe('80');
    expect(price.currency).toBe('GBP');
    expect(price.status).toBe('CONVERTED');
    expect(price.estimated).toBe(false);
    expect(result.displayOnly).toBe(true);
    expect(result.rates.status).toBe('LIVE');
  });

  it('avoids floating-point drift on values that break naive maths', async () => {
    // 0.1 + 0.2 style drift: 19.99 * 1.1 is 21.989000000000004 in IEEE-754.
    const result = await convertPrices(
      { items: [{ amount: '19.99', currency: 'USD' }], currency: 'GBP', now: NOW },
      { resolveRate: async () => liveRate('1.1') },
    );
    expect(result.prices[0].amount).toBe('21.99');
  });

  it('rounds HALF_UP to the target currency precision', async () => {
    const gbp = await convertPrices(
      { items: [{ amount: '10.005', currency: 'USD' }], currency: 'GBP', now: NOW },
      { resolveRate: async () => liveRate('1') },
    );
    expect(gbp.prices[0].amount).toBe('10.01');

    const jpy = await convertPrices(
      { items: [{ amount: '1', currency: 'USD' }], currency: 'JPY', now: NOW },
      { resolveRate: async () => liveRate('150.5') },
    );
    expect(jpy.prices[0].amount).toBe('151');
    expect(jpy.prices[0].precision).toBe(0);

    const kwd = await convertPrices(
      { items: [{ amount: '100', currency: 'USD' }], currency: 'KWD', now: NOW },
      { resolveRate: async () => liveRate('0.30755') },
    );
    expect(kwd.prices[0].amount).toBe('30.755');
    expect(kwd.prices[0].precision).toBe(3);
  });

  it('marks same-currency prices without inventing a rate', async () => {
    const result = await convertPrices(
      { items: [{ amount: '350000', currency: 'NGN' }], currency: 'NGN', now: NOW },
      { resolveRate: async () => { throw new Error('should not be called'); } },
    );
    expect(result.prices[0].status).toBe('SAME_CURRENCY');
    expect(result.prices[0].amount).toBe('350000');
    expect(result.prices[0].rate).toBe('1');
  });

  it('flags bundled-tier figures as estimated and degrades the response', async () => {
    const result = await convertPrices(
      { items: [{ amount: '100', currency: 'USD' }], currency: 'GBP', now: NOW },
      { resolveRate: async () => bundledRateResult },
    );
    expect(result.prices[0].status).toBe('ESTIMATED');
    expect(result.prices[0].estimated).toBe(true);
    expect(result.rates.status).toBe('ESTIMATED');
    expect(result.rates.degraded).toBe(true);
  });

  it('reports UNAVAILABLE instead of fabricating a price', async () => {
    const result = await convertPrices(
      { items: [{ amount: '100', currency: 'USD' }], currency: 'TWD', now: NOW },
      { resolveRate: async () => null },
    );
    expect(result.prices[0].amount).toBeNull();
    expect(result.prices[0].status).toBe('UNAVAILABLE');
    expect(result.prices[0].error).toBe('RATE_UNAVAILABLE');
    expect(result.rates.status).toBe('UNAVAILABLE');
  });

  it('resolves one rate per pair and reuses it for the whole batch (cart consistency)', async () => {
    let calls = 0;
    const result = await convertPrices(
      {
        items: [
          { amount: '10', currency: 'USD', key: 'a' },
          { amount: '20', currency: 'USD', key: 'b' },
          { amount: '30', currency: 'USD', key: 'c' },
        ],
        currency: 'GBP',
        now: NOW,
      },
      { resolveRate: async () => { calls += 1; return liveRate('0.75'); } },
    );
    expect(calls).toBe(1);
    expect(result.prices.map((price) => price.amount)).toEqual(['7.5', '15', '22.5']);
    expect(result.prices.map((price) => price.key)).toEqual(['a', 'b', 'c']);
  });

  it('rejects invalid amounts, unknown currencies and oversized batches', async () => {
    const deps = { resolveRate: async () => liveRate('1') };
    await expect(convertPrices({ items: [{ amount: '-1', currency: 'USD' }], currency: 'GBP' }, deps)).rejects.toThrowError(/non-negative/);
    await expect(convertPrices({ items: [{ amount: '1.2345678', currency: 'USD' }], currency: 'GBP' }, deps)).rejects.toThrowError(/too many decimal places/);
    await expect(convertPrices({ items: [{ amount: '1', currency: 'XYZ' }], currency: 'GBP' }, deps)).rejects.toThrowError(/ISO 4217/);
    await expect(convertPrices({ items: [], currency: 'XYZ' }, deps)).rejects.toThrowError(/ISO 4217/);
    const many = Array.from({ length: 251 }, () => ({ amount: '1', currency: 'USD' }));
    await expect(convertPrices({ items: many, currency: 'GBP' }, deps)).rejects.toThrowError(/At most/);
  });

  it('keeps totals and lines consistent when the total is converted as one amount', async () => {
    // Cart totals must be converted from the exact total, not from the sum of
    // rounded line estimates — otherwise 3 × £0.005 lines drift from £0.02.
    const deps = { resolveRate: async () => liveRate('0.5') };
    const lines = await convertPrices(
      { items: [{ amount: '0.01', currency: 'USD' }, { amount: '0.01', currency: 'USD' }, { amount: '0.01', currency: 'USD' }], currency: 'GBP', now: NOW },
      deps,
    );
    const total = await convertPrices({ items: [{ amount: '0.03', currency: 'USD' }], currency: 'GBP', now: NOW }, deps);
    expect(lines.prices.map((price) => price.amount)).toEqual(['0.01', '0.01', '0.01']);
    // Single-amount conversion of the exact total is authoritative.
    expect(total.prices[0].amount).toBe('0.02');
  });
});

// ---------------------------------------------------------------------------
// 7. Scheduled FX refresh
// ---------------------------------------------------------------------------

describe('FX refresh schedule', () => {
  it('never schedules the bundled reference table as a provider', () => {
    process.env.WMPC_FX_DISPLAY_PROVIDER = 'wmpc-reference';
    expect(providerOrder()).not.toContain('wmpc-reference');
    process.env.WMPC_FX_DISPLAY_PROVIDER = 'open-er-api';
    expect(providerOrder()[0]).toBe('open-er-api');
  });

  it('tries the configured provider first and falls back only to a real adapter', () => {
    process.env.WMPC_FX_DISPLAY_PROVIDER = 'open-er-api';
    process.env.FX_PROVIDER_BASE_URL = 'https://fx.example.com/latest';
    expect(providerOrder()).toEqual(['open-er-api', 'rest-api']);
    delete process.env.FX_PROVIDER_BASE_URL;
  });

  it('reports a failed cycle without throwing when no provider is reachable', async () => {
    process.env.WMPC_FX_DISPLAY_PROVIDER = 'rest-api';
    // No FX_PROVIDER_BASE_URL configured → the adapter refuses to run.
    const summary = await refreshFxRates('test-suite');
    expect(summary.succeeded).toBeNull();
    expect(summary.attempted).toContain('rest-api');
  });
});

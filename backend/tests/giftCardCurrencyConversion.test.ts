import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GIFT_CARD_FX_CONFIG,
  DEFAULT_GIFT_CARD_FX_PROVIDER,
  clearGiftCardFxCache,
  convertGiftCardAmount,
  deriveDenominationLadder,
  getGiftCardRate,
  hasAnyRateRow,
  rateScaledOf,
  refreshGiftCardFxRates,
  resolveGiftCardFxProvider,
  resolveGiftCardRateFromRows,
  type GiftCardFxQuote,
  type RateRow,
} from '../src/services/giftCardFx.service.js';
import {
  buildGiftCardPrice,
  moneyPayload,
  resolveDisplayValue,
  signQuoteToken,
  verifyQuoteToken,
} from '../src/services/giftCardPricing.service.js';
import {
  DEFAULT_USD_DENOMINATIONS,
  FIXED_CURRENCY_DENOMINATIONS,
  SUPPORTED_GIFT_CARD_CURRENCIES,
  applyConversionPolicy,
  defaultThemeForDenomination,
  formatGiftCardValue,
  themeForTier,
} from '../src/services/giftCardDesign.js';
import { FX_PROVIDERS, resolveProviderAdapter } from '../src/services/fxRateSync.service.js';
import { deviationBps, denominationsForCurrency, legacyLadderDecision } from '../src/services/giftCardCatalog.service.js';
import { convertMinorUnits, fromMinorUnits, parseRate, toMinorUnits } from '../src/services/giftCardMoney.js';

// ============================================================
// WMPC Gift Cards — currency conversion & pricing acceptance tests.
//
// The defect these tests exist to prevent: a $5 USD gift card was presented as
// "₦5,000" because the NGN ladder was a hardcoded 1000× copy of the USD ladder
// (a currency-symbol substitution dressed up as a conversion). Every assertion
// below ties a displayed or charged amount back to a rate, a provider and a
// timestamp — and fails when a number cannot be traced to one.
// ============================================================

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, file), 'utf8');

/** A rate row exactly as `fx_rates` stores it (provider + retrieval stamp). */
function row(from: string, to: string, rate: string, opts: { minutesAgo?: number; provider?: string; source?: string } = {}): RateRow {
  const stamp = new Date(Date.now() - (opts.minutesAgo ?? 5) * 60_000);
  return {
    from_currency: from,
    to_currency: to,
    rate,
    source: opts.source ?? 'api',
    provider: opts.provider ?? 'test-provider',
    retrieved_at: stamp,
    updated_at: stamp,
  };
}

function quote(from: string, to: string, rate: string, retrievedAt = new Date().toISOString()): GiftCardFxQuote {
  return {
    from,
    to,
    rate,
    rateScaled: rate,
    provider: 'test-provider',
    source: 'api',
    retrievedAt,
    resolvedAt: new Date().toISOString(),
    ageMinutes: 0,
    maxRateAgeMinutes: 1440,
    identity: from === to,
  };
}

/** Rates used across these tests: 1 USD = 1550 NGN (2 dp target, exact). */
const USD_NGN = '1550.00000000';
const USD_GBP = '0.79000000';
const USD_EUR = '0.92000000';
const USD_JPY = '149.32700000';
const USD_GHS = '15.40000000';
const USD_KES = '129.15000000';
const USD_ZAR = '18.30000000';
const USD_AED = '3.67250000';
const USD_INR = '83.20000000';
const USD_CAD = '1.36500000';
const USD_AUD = '1.51200000';

const MARKET_RATES: Record<string, string> = {
  NGN: USD_NGN, GBP: USD_GBP, EUR: USD_EUR, JPY: USD_JPY, GHS: USD_GHS,
  KES: USD_KES, ZAR: USD_ZAR, AED: USD_AED, INR: USD_INR, CAD: USD_CAD, AUD: USD_AUD,
};

const FIXED_CONFIG = { ...DEFAULT_GIFT_CARD_FX_CONFIG, autoRefresh: false };

describe('1 — the seven denominations convert at the real rate, never a hardcoded multiple', () => {
  it('derives the NGN ladder as $value × the USD/NGN rate', () => {
    const ladder = deriveDenominationLadder({ currency: 'NGN', quote: quote('USD', 'NGN', USD_NGN) });
    expect(ladder.values).toEqual(['7750.00', '15500.00', '31000.00', '77500.00', '155000.00', '775000.00', '1550000.00']);
    expect(ladder.denominations.map((d) => d.baseValue)).toEqual(['5.00', '10.00', '20.00', '50.00', '100.00', '500.00', '1000.00']);
    expect(ladder.rate).toBe(USD_NGN);
    expect(ladder.provider).toBe('test-provider');
  });

  it('never reproduces the ₦5,000 symbol-swap defect for a $5 card', () => {
    const ladder = deriveDenominationLadder({ currency: 'NGN', quote: quote('USD', 'NGN', USD_NGN) });
    const fiveDollarTier = ladder.denominations[0];
    expect(fiveDollarTier.baseValue).toBe('5.00');
    expect(fiveDollarTier.faceValue).toBe('7750.00');
    expect(fiveDollarTier.faceValue).not.toBe('5000.00');
    // The exact arithmetic the acceptance criteria spell out: 5 × rate.
    const manual = fromMinorUnits(
      convertMinorUnits(toMinorUnits('5', 'USD'), 'USD', 'NGN', parseRate(USD_NGN)),
      'NGN',
    );
    expect(fiveDollarTier.faceValue).toBe(manual);
  });

  it('derives every supported currency from its own rate', () => {
    for (const currency of SUPPORTED_GIFT_CARD_CURRENCIES) {
      if (currency === 'USD') continue;
      const rate = MARKET_RATES[currency];
      expect(rate, `test fixture missing for ${currency}`).toBeTruthy();
      const ladder = deriveDenominationLadder({ currency, quote: quote('USD', currency, rate) });
      expect(ladder.denominations, currency).toHaveLength(DEFAULT_USD_DENOMINATIONS.length);
      ladder.denominations.forEach((denomination, index) => {
        const expected = convertMinorUnits(
          toMinorUnits(String(DEFAULT_USD_DENOMINATIONS[index]), 'USD'),
          'USD',
          currency,
          parseRate(rate),
        );
        expect(denomination.faceValue, `${currency} tier ${index}`).toBe(fromMinorUnits(expected, currency));
        expect(denomination.tier).toBe(index);
      });
    }
  });

  it('keeps the USD ladder exactly as the specification defines it', () => {
    const ladder = deriveDenominationLadder({ currency: 'USD', quote: quote('USD', 'USD', '1') });
    expect(ladder.values).toEqual(['5.00', '10.00', '20.00', '50.00', '100.00', '500.00', '1000.00']);
    expect([...DEFAULT_USD_DENOMINATIONS]).toEqual([5, 10, 20, 50, 100, 500, 1000]);
  });

  it('rounds a zero-decimal ladder to whole units (JPY has no minor unit)', () => {
    const ladder = deriveDenominationLadder({ currency: 'JPY', quote: quote('USD', 'JPY', USD_JPY) });
    expect(ladder.values).toEqual(['747', '1493', '2987', '7466', '14933', '74664', '149327']);
    for (const value of ladder.values) expect(value).not.toContain('.');
  });

  it('moves with the rate: a different USD/NGN rate produces a different ladder', () => {
    const at1550 = deriveDenominationLadder({ currency: 'NGN', quote: quote('USD', 'NGN', '1550.00000000') });
    const at1600 = deriveDenominationLadder({ currency: 'NGN', quote: quote('USD', 'NGN', '1600.00000000') });
    expect(at1550.values[0]).toBe('7750.00');
    expect(at1600.values[0]).toBe('8000.00');
    expect(at1550.values).not.toEqual(at1600.values);
  });

  it('applies an admin retail step only when one is configured, and says so', () => {
    const exact = deriveDenominationLadder({ currency: 'NGN', quote: quote('USD', 'NGN', '1533.77000000') });
    expect(exact.values[0]).toBe('7668.85');
    expect(exact.retailStep).toBeNull();
    const stepped = deriveDenominationLadder({ currency: 'NGN', quote: quote('USD', 'NGN', '1533.77000000'), retailStep: '50' });
    expect(stepped.values[0]).toBe('7650.00');
    expect(stepped.retailStep).toBe('50');
  });

  it('refuses to derive a ladder from a rate for the wrong pair', () => {
    expect(() => deriveDenominationLadder({ currency: 'NGN', quote: quote('USD', 'GHS', USD_GHS) }))
      .toThrow(/expected USD→NGN/);
  });

  it('has no hardcoded per-currency ladder left in source', () => {
    const design = read('../src/services/giftCardDesign.ts');
    expect(design).not.toMatch(/(?:^|[^_A-Z])CURRENCY_DENOMINATIONS/);
    expect(design).not.toMatch(/NGN:\s*\[\s*5000/);
    expect(design).toContain('FIXED_CURRENCY_DENOMINATIONS');
    expect(Object.keys(FIXED_CURRENCY_DENOMINATIONS)).toEqual([]);
    // The canonical ladder is the ONLY value list in source.
    expect(denominationsForCurrency('USD')).toEqual(['5', '10', '20', '50', '100', '500', '1000']);
    expect(denominationsForCurrency('NGN')).toEqual([]);
    expect(denominationsForCurrency('XYZ')).toEqual([]);
  });

  it('maps each derived tier to its premium finish', () => {
    const ladder = deriveDenominationLadder({ currency: 'NGN', quote: quote('USD', 'NGN', USD_NGN) });
    ladder.denominations.forEach((denomination) => {
      expect(defaultThemeForDenomination(denomination.faceValue, 'NGN', ladder.values)).toBe(themeForTier(denomination.tier));
    });
  });
});

describe('2 — rates come from a provider, with provenance and a freshness policy', () => {
  it('resolves a direct pair and keeps provider + retrieval timestamp', () => {
    const now = new Date();
    const resolved = resolveGiftCardRateFromRows([row('USD', 'NGN', USD_NGN)], 'USD', 'NGN', now, 1440);
    expect(resolved?.rate).toBe(USD_NGN);
    expect(resolved?.provider).toBe('test-provider');
    expect(resolved?.source).toBe('api');
    expect(resolved?.identity).toBe(false);
    expect(rateScaledOf(resolved!)).toBe(parseRate(USD_NGN));
  });

  it('resolves the inverse pair exactly (no float division)', () => {
    const resolved = resolveGiftCardRateFromRows([row('NGN', 'USD', '0.00064516')], 'USD', 'NGN', new Date(), 1440);
    // 1 ÷ 0.00064516 = 1550.0031000062… → HALF_UP at 8 dp.
    expect(resolved?.rate).toBe('1550.00310001');
    expect(resolved?.via).toBeNull();
  });

  it('triangulates through a common currency when no direct pair exists', () => {
    const rows = [row('USD', 'NGN', USD_NGN), row('USD', 'GHS', USD_GHS)];
    const resolved = resolveGiftCardRateFromRows(rows, 'NGN', 'GHS', new Date(), 1440);
    // NGN → USD → GHS = 15.4 ÷ 1550 = 0.00993548… → HALF_UP at 8 dp.
    expect(resolved).not.toBeNull();
    expect(resolved!.rate).toBe('0.00993548');
    expect(resolved!.via).toBe('USD');
    expect(resolved!.provider).toBe('test-provider');
    // ₦7,750 (a $5 card) through the triangulated rate = GHS 77.00
    // (7750 × 15.4 ÷ 1550 = 76.99997 → HALF_UP at GHS's 2 minor digits).
    const converted = convertMinorUnits(
      toMinorUnits('7750', 'NGN'), 'NGN', 'GHS', parseRate(resolved!.rate),
    );
    expect(fromMinorUnits(converted, 'GHS')).toBe('77.00');
  });

  it('is identity for the same currency, without touching a provider', () => {
    const resolved = resolveGiftCardRateFromRows([], 'NGN', 'NGN', new Date(), 1440);
    expect(resolved?.rate).toBe('1.00000000');
    expect(resolved?.rateScaled).toBe('1.00000000');
    expect(resolved?.identity).toBe(true);
    expect(resolved?.provider).toBe('identity');
  });

  it('refuses a stale rate instead of silently reusing it', () => {
    const stale = [row('USD', 'NGN', USD_NGN, { minutesAgo: 60 * 48 })];
    expect(resolveGiftCardRateFromRows(stale, 'USD', 'NGN', new Date(), 1440)).toBeNull();
    expect(hasAnyRateRow(stale, 'USD', 'NGN')).toBe(true);
    expect(resolveGiftCardRateFromRows(stale, 'USD', 'NGN', new Date(), 60 * 72)).not.toBeNull();
  });

  it('refuses a malformed or non-positive rate row', () => {
    expect(resolveGiftCardRateFromRows([row('USD', 'NGN', '0')], 'USD', 'NGN', new Date(), 1440)).toBeNull();
    expect(resolveGiftCardRateFromRows([row('USD', 'NGN', '-1550')], 'USD', 'NGN', new Date(), 1440)).toBeNull();
    expect(resolveGiftCardRateFromRows([{ ...row('USD', 'NGN', '1550'), retrieved_at: null, updated_at: new Date(NaN) }], 'USD', 'NGN', new Date(), 1440)).toBeNull();
  });

  it('fails closed when no rate exists — there is no hardcoded fallback', async () => {
    clearGiftCardFxCache();
    await expect(
      getGiftCardRate('USD', 'NGN', { config: FIXED_CONFIG, rateRows: async () => [] }),
    ).rejects.toMatchObject({ code: 'FX_RATE_UNAVAILABLE' });
  });

  it('reports a stale rate as stale (not merely unavailable)', async () => {
    clearGiftCardFxCache();
    await expect(
      getGiftCardRate('USD', 'NGN', {
        config: { ...FIXED_CONFIG, autoRefresh: true },
        rateRows: async () => [row('USD', 'NGN', USD_NGN, { minutesAgo: 60 * 48 })],
        refresh: async () => ({ id: 1, provider: 'test', status: 'FAILED', baseCurrency: 'USD', ratesUpdated: 0, errors: ['down'], startedAt: '', finishedAt: '' }),
      }),
    ).rejects.toMatchObject({ code: 'FX_RATE_STALE' });
  });

  it('refreshes once through the provider and then resolves the rate', async () => {
    clearGiftCardFxCache();
    let calls = 0;
    let refreshed = 0;
    const resolved = await getGiftCardRate('USD', 'NGN', {
      config: { ...FIXED_CONFIG, autoRefresh: true },
      rateRows: async () => {
        calls += 1;
        return calls === 1 ? [] : [row('USD', 'NGN', USD_NGN, { provider: 'refreshed-provider' })];
      },
      refresh: async () => {
        refreshed += 1;
        return { id: 7, provider: 'refreshed-provider', status: 'SUCCESS', baseCurrency: 'USD', ratesUpdated: 2, errors: [], startedAt: '', finishedAt: '' };
      },
    });
    expect(refreshed).toBe(1);
    expect(resolved.rate).toBe(USD_NGN);
    expect(resolved.provider).toBe('refreshed-provider');
  });

  it('caches a resolved quote for the configured TTL and clears on demand', async () => {
    clearGiftCardFxCache();
    let reads = 0;
    const deps = { config: { ...FIXED_CONFIG, cacheTtlMinutes: 15 }, rateRows: async () => { reads += 1; return [row('USD', 'NGN', USD_NGN)]; } };
    const now = new Date('2026-10-26T09:00:00.000Z');
    const first = await getGiftCardRate('USD', 'NGN', { ...deps, now });
    const second = await getGiftCardRate('USD', 'NGN', { ...deps, now: new Date(now.getTime() + 5 * 60_000) });
    expect(reads).toBe(1);
    expect(second.rate).toBe(first.rate);
    // Past the TTL the row is read again.
    await getGiftCardRate('USD', 'NGN', { ...deps, now: new Date(now.getTime() + 16 * 60_000) });
    expect(reads).toBe(2);
    clearGiftCardFxCache();
    await getGiftCardRate('USD', 'NGN', { ...deps, now });
    expect(reads).toBe(3);
  });

  it('exposes the platform rate-sync + provider adapters as the refresh path', () => {
    expect(typeof refreshGiftCardFxRates).toBe('function');
    const sync = read('../src/services/fxRateSync.service.ts');
    expect(sync).toContain("'wmpc-reference'");
    expect(sync).toContain("'rest-api'");
    expect(sync).toContain('fx_rate_syncs');
    const sweeps = read('../src/jobs/sweeps.job.ts');
    expect(sweeps).toContain('refreshGiftCardFxRates');
    expect(sweeps).toContain('refreshGiftCardDenominationLadders');
  });
});

  it('defaults to a real market feed, never to the display-only reference table', () => {
    // A fresh deployment must derive ladders from published rates.
    expect(DEFAULT_GIFT_CARD_FX_PROVIDER).toBe('open-er-api');
    expect(DEFAULT_GIFT_CARD_FX_CONFIG.provider).toBe('open-er-api');
    expect(resolveGiftCardFxProvider({})).toBe('open-er-api');
    expect(resolveProviderAdapter(resolveGiftCardFxProvider({})).code).toBe('open-er-api');

    // The administrator's gift-card setting wins over everything.
    expect(resolveGiftCardFxProvider({ configured: 'rest-api', env: 'open-er-api', listing: 'wmpc-reference' })).toBe('rest-api');
    // Then the environment override.
    expect(resolveGiftCardFxProvider({ env: 'rest-api', listing: 'wmpc-reference' })).toBe('rest-api');
    // Then a real listing-pricing provider is inherited.
    expect(resolveGiftCardFxProvider({ listing: 'rest-api' })).toBe('rest-api');

    // The built-in reference table is display-only development data: it is never
    // inherited implicitly, and can only be selected on purpose.
    expect(resolveGiftCardFxProvider({ listing: 'wmpc-reference' })).toBe('open-er-api');
    expect(resolveGiftCardFxProvider({ configured: 'wmpc-reference' })).toBe('wmpc-reference');
  });

  it('reads real market rates from the keyless provider and stamps them with the provider’s own timestamp', async () => {
    const adapter = resolveProviderAdapter('open-er-api');
    expect(adapter.code).toBe('open-er-api');
    expect(FX_PROVIDERS['open-er-api']).toBe(adapter);

    const priorBase = process.env.OPEN_ER_API_BASE_URL;
    process.env.OPEN_ER_API_BASE_URL = 'https://fx.invalid.test/latest';
    const publishedAt = Math.floor(Date.UTC(2026, 9, 26, 6, 0, 0) / 1000);
    const fetchMock = vi.fn(async (url: string | URL) => {
      expect(String(url)).toBe('https://fx.invalid.test/latest/USD');
      return new Response(
        JSON.stringify({
          result: 'success',
          base_code: 'USD',
          time_last_update_unix: publishedAt,
          rates: { USD: 1, NGN: 1550.25, GBP: 0.76, JPY: 149.327 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);
    try {
      const payload = await adapter.fetchRates('USD', ['NGN', 'GBP', 'JPY'], { timeoutMs: 500, retries: 1 });
      expect(payload.provider).toBe('open-er-api');
      expect(payload.base).toBe('USD');
      expect(payload.rates.NGN).toBe(1550.25);
      // Freshness is judged against when the provider published the rate.
      expect(payload.retrievedAt.toISOString()).toBe('2026-10-26T06:00:00.000Z');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // A rejected or malformed payload fails closed — it never yields a rate.
      vi.stubGlobal('fetch', (async () => new Response(JSON.stringify({ result: 'error', error_type: 'unsupported-code' }), { status: 200 })) as unknown as typeof fetch);
      await expect(adapter.fetchRates('USD', ['NGN'], { timeoutMs: 500, retries: 1 })).rejects.toThrow(/invalid payload/);

      // A missing or non-positive rate for a requested symbol is refused too.
      vi.stubGlobal('fetch', (async () => new Response(JSON.stringify({ result: 'success', base_code: 'USD', rates: { NGN: 0 } }), { status: 200 })) as unknown as typeof fetch);
      await expect(adapter.fetchRates('USD', ['NGN'], { timeoutMs: 500, retries: 1 })).rejects.toThrow(/no usable rate/);
    } finally {
      vi.unstubAllGlobals();
      if (priorBase === undefined) delete process.env.OPEN_ER_API_BASE_URL;
      else process.env.OPEN_ER_API_BASE_URL = priorBase;
    }
  });

  it('takes a pre-provenance ladder off sale instead of selling a value no rate supports', () => {
    // The reported defect lived in a migration-seeded ladder: ₦5,000 for a $5
    // card, derived from a hardcoded ×1000 multiplier rather than a rate. With
    // no audited rate to replace it, that ladder must stop being sold.
    const legacy = [{ derivation: 'LEGACY_SEED' }, { derivation: 'LEGACY_SEED' }];
    const retire = legacyLadderDecision({ currency: 'NGN', baseCurrency: 'USD', activeRows: legacy, storedRateAvailable: false });
    expect(retire.retire).toBe(true);
    expect(retire.reason).toBe('LEGACY_VALUE_WITHOUT_RATE');

    // With a stored rate the read path never re-prices: the audited ladder
    // refresh supersedes the legacy values instead.
    expect(legacyLadderDecision({ currency: 'NGN', baseCurrency: 'USD', activeRows: legacy, storedRateAvailable: true }))
      .toEqual({ retire: false, reason: 'REFRESH_WILL_SUPERSEDE' });

    // A ladder that was already derived from a rate is never retired for want of
    // a fresh one — a provider outage must not empty a correct catalogue.
    expect(legacyLadderDecision({
      currency: 'NGN', baseCurrency: 'USD',
      activeRows: [{ derivation: 'FX_DERIVED' }, { derivation: 'FX_DERIVED' }],
      storedRateAvailable: false,
    })).toEqual({ retire: false, reason: 'ALREADY_DERIVED' });

    // An admin-pinned ladder is untouchable, and a mixed ladder keeps selling.
    expect(legacyLadderDecision({
      currency: 'NGN', baseCurrency: 'USD',
      activeRows: [{ derivation: 'LEGACY_SEED' }, { derivation: 'ADMIN_FIXED' }],
      storedRateAvailable: false,
    })).toEqual({ retire: false, reason: 'ALREADY_DERIVED' });

    // The base currency's ladder IS the canonical ladder — never retired.
    expect(legacyLadderDecision({ currency: 'USD', baseCurrency: 'USD', activeRows: legacy, storedRateAvailable: false }))
      .toEqual({ retire: false, reason: 'BASE_CURRENCY' });
    // Nothing on sale, nothing to retire.
    expect(legacyLadderDecision({ currency: 'NGN', baseCurrency: 'USD', activeRows: [], storedRateAvailable: false }))
      .toEqual({ retire: false, reason: 'NOTHING_ON_SALE' });
  });

describe('3 — a converted amount carries its rate, source and timestamp', () => {
  it('converts $5 to ₦7,750.00 and records how', async () => {
    clearGiftCardFxCache();
    const conversion = await convertGiftCardAmount({
      amount: '5',
      from: 'USD',
      to: 'NGN',
      deps: { config: FIXED_CONFIG, rateRows: async () => [row('USD', 'NGN', USD_NGN)] },
    });
    expect(conversion.status).toBe('CONVERTED');
    expect(conversion.inputAmount).toBe('5.00');
    expect(conversion.outputAmount).toBe('7750.00');
    expect(conversion.outputMinorUnits).toBe('775000');
    expect(conversion.rate).toBe(USD_NGN);
    expect(conversion.marketRate).toBe(USD_NGN);
    expect(conversion.markupBps).toBe(0);
    expect(conversion.provider).toBe('test-provider');
    expect(conversion.rateRetrievedAt).toBeTruthy();
    expect(conversion.rounding).toBe('HALF_UP');
    expect(conversion.precisionDigits).toBe(2);
  });

  it('applies a disclosed markup on top of the market rate, not inside it', async () => {
    clearGiftCardFxCache();
    const conversion = await convertGiftCardAmount({
      amount: '100',
      from: 'USD',
      to: 'NGN',
      markupBps: 150,
      deps: { config: FIXED_CONFIG, rateRows: async () => [row('USD', 'NGN', USD_NGN)] },
    });
    // Market: 100 × 1550 = ₦155,000.00. With 1.5% markup: ₦157,325.00.
    expect(conversion.marketRate).toBe(USD_NGN);
    expect(Number(conversion.rate)).toBeCloseTo(1573.25, 6);
    expect(conversion.outputAmount).toBe('157325.00');
  });

  it('is identity (and says so) when no conversion is needed', async () => {
    const conversion = await convertGiftCardAmount({ amount: '5000', from: 'NGN', to: 'NGN' });
    expect(conversion.status).toBe('IDENTITY');
    expect(conversion.outputAmount).toBe('5000.00');
    expect(conversion.rate).toBe('1.00000000');
  });

  it('reports UNAVAILABLE rather than inventing a number', async () => {
    clearGiftCardFxCache();
    const conversion = await convertGiftCardAmount({
      amount: '5',
      from: 'USD',
      to: 'NGN',
      deps: { config: FIXED_CONFIG, rateRows: async () => [] },
    });
    expect(conversion.status).toBe('UNAVAILABLE');
    expect(conversion.outputAmount).toBeNull();
    expect(conversion.rate).toBeNull();
    expect(conversion.provider).toBeNull();
    expect(conversion.reason).toMatch(/No fresh USD→NGN/);
    // The input side is still exact and reported.
    expect(conversion.inputAmount).toBe('5.00');
  });
});

describe('4 — card value, display value and purchase price are three different fields', () => {
  it('keeps a $5 card worth $5.00 whatever the buyer displays it in', async () => {
    clearGiftCardFxCache();
    const deps = { config: FIXED_CONFIG, rateRows: async () => [row('USD', 'NGN', USD_NGN)] };
    const face = moneyPayload(toMinorUnits('5', 'USD'), 'USD');
    const display = await resolveDisplayValue({
      faceValueMinor: toMinorUnits('5', 'USD'),
      currency: 'USD',
      displayCurrency: 'NGN',
      deps,
    });
    expect(face.amount).toBe('5.00');
    expect(face.currency).toBe('USD');
    expect(display.status).toBe('CONVERTED');
    expect(display.currency).toBe('NGN');
    expect(display.value?.amount).toBe('7750.00');
    expect(display.value?.formatted).toBe('₦7,750');
    expect(display.fx?.rate).toBe(USD_NGN);
    expect(display.notice).toContain('The card’s value stays $5');
    // The face value did not move.
    expect(face.amount).toBe('5.00');
  });

  it('is identity when the display currency is the issuing currency', async () => {
    const display = await resolveDisplayValue({
      faceValueMinor: toMinorUnits('5000', 'NGN'),
      currency: 'NGN',
      displayCurrency: 'NGN',
    });
    expect(display.status).toBe('IDENTITY');
    expect(display.value?.formatted).toBe('₦5,000');
    expect(display.fx).toBeNull();
  });

  it('says "conversion unavailable" instead of showing a wrong number', async () => {
    clearGiftCardFxCache();
    const display = await resolveDisplayValue({
      faceValueMinor: toMinorUnits('5', 'USD'),
      currency: 'USD',
      displayCurrency: 'NGN',
      deps: { config: FIXED_CONFIG, rateRows: async () => [] },
    });
    expect(display.status).toBe('UNAVAILABLE');
    expect(display.value).toBeNull();
    expect(display.notice).toMatch(/No fresh USD→NGN exchange rate/);
  });

  it('honours an administrator display kill-switch for a pair', async () => {
    const display = await resolveDisplayValue({
      faceValueMinor: toMinorUnits('5', 'USD'),
      currency: 'USD',
      displayCurrency: 'NGN',
      displayAllowed: false,
    });
    expect(display.status).toBe('UNAVAILABLE');
    expect(display.notice).toMatch(/disabled for USD cards/);
  });

  it('separates the price the buyer pays from the value the card holds', () => {
    const price = buildGiftCardPrice({
      currency: 'NGN',
      faceValueMinor: toMinorUnits('7750', 'NGN'),
      platformFeeBps: 100,
      taxMinor: toMinorUnits('581.25', 'NGN'),
    });
    expect(price.face_value.amount).toBe('7750.00');
    expect(price.platform_fee.amount).toBe('77.50');
    expect(price.tax.amount).toBe('581.25');
    expect(price.conversion_charge.amount).toBe('0.00');
    expect(price.total.amount).toBe('8408.75');
    expect(price.has_additional_charges).toBe(true);
    expect(price.tax_status).toBe('RESOLVED');
    expect(price.lines.map((line) => line.key)).toEqual(['FACE_VALUE', 'PLATFORM_FEE', 'TAX']);
  });

  it('flags tax as resolved-at-checkout when it has not been computed yet', () => {
    const price = buildGiftCardPrice({ currency: 'USD', faceValueMinor: 500n, taxMinor: null });
    expect(price.tax_status).toBe('RESOLVED_AT_CHECKOUT');
    expect(price.total.amount).toBe('5.00');
    expect(price.has_additional_charges).toBe(false);
  });
});

describe('5 — the quoted amount is the charged amount', () => {
  it('binds a quote token to the exact total, denomination and rate', () => {
    const expiresAt = Date.now() + 60_000;
    const token = signQuoteToken({
      denominationId: 42,
      currency: 'NGN',
      totalMinorUnits: '845622',
      faceValueMinorUnits: '775000',
      rate: USD_NGN,
      expiresAt,
    });
    const verified = verifyQuoteToken(token);
    expect(verified?.denominationId).toBe(42);
    expect(verified?.currency).toBe('NGN');
    expect(verified?.totalMinorUnits).toBe('845622');
    expect(verified?.faceValueMinorUnits).toBe('775000');
    expect(verified?.rate).toBe(USD_NGN);
  });

  it('rejects a tampered, expired or malformed token', () => {
    const token = signQuoteToken({
      denominationId: 42, currency: 'NGN', totalMinorUnits: '845622',
      faceValueMinorUnits: '775000', rate: USD_NGN, expiresAt: Date.now() + 60_000,
    });
    const [body, signature] = token.split('.');
    // Tamper with the total: re-encode a cheaper amount, keep the signature.
    const cheaper = Buffer.from('42|NGN|100|775000|1550.00000000|9999999999999', 'utf8').toString('base64url');
    expect(verifyQuoteToken(`${cheaper}.${signature}`)).toBeNull();
    expect(verifyQuoteToken(`${body}.AAAA`)).toBeNull();
    expect(verifyQuoteToken(token.slice(0, -2))).toBeNull();
    const expired = signQuoteToken({
      denominationId: 42, currency: 'NGN', totalMinorUnits: '845622',
      faceValueMinorUnits: '775000', rate: USD_NGN, expiresAt: Date.now() - 1000,
    });
    expect(verifyQuoteToken(expired)).toBeNull();
    expect(verifyQuoteToken(null)).toBeNull();
    expect(verifyQuoteToken('nonsense')).toBeNull();
  });

  it('produces the same total from the same inputs at any call site', () => {
    const inputs = { currency: 'NGN', faceValueMinor: 775000n, platformFeeBps: 100, taxMinor: 58125n };
    const a = buildGiftCardPrice(inputs);
    const b = buildGiftCardPrice({ ...inputs });
    expect(a.total.minor_units).toBe(b.total.minor_units);
    expect(a.total.amount).toBe('8408.75');
  });
});

describe('6 — redemption conversion is exact and policy-gated', () => {
  it('converts a card balance into a wallet currency with the audited rate', () => {
    const result = applyConversionPolicy({
      amount: '7750.00',
      fromCurrency: 'NGN',
      toCurrency: 'USD',
      rate: '0.00064516',
      markupBps: 0,
      policyEnabled: true,
    });
    expect(result.converted).toBe(true);
    expect(result.amountMinorUnits).toBe('500');
    expect(result.amountFormatted).toBe('5.00');
    expect(Number(result.rate)).toBeCloseTo(0.00064516, 8);
  });

  it('adds the policy markup on the rate, disclosed separately', () => {
    const result = applyConversionPolicy({
      amount: '100',
      fromCurrency: 'USD',
      toCurrency: 'NGN',
      rate: USD_NGN,
      markupBps: 200,
      policyEnabled: true,
    });
    expect(result.marketRateFormatted).toBe(USD_NGN);
    expect(Number(result.rateFormatted)).toBeCloseTo(1581, 4);
    expect(result.amountFormatted).toBe('158100.00');
    expect(result.markupBps).toBe(200);
  });

  it('never converts when the policy is disabled, and never invents a rate', () => {
    expect(() => applyConversionPolicy({
      amount: '100', fromCurrency: 'USD', toCurrency: 'NGN', rate: USD_NGN, policyEnabled: false,
    })).toThrow('CURRENCY_CONVERSION_NOT_PERMITTED');
    expect(() => applyConversionPolicy({
      amount: '100', fromCurrency: 'USD', toCurrency: 'NGN', rate: '0', policyEnabled: true,
    })).toThrow('FX_RATE_UNAVAILABLE');
  });

  it('is identity for a same-currency redemption', () => {
    const result = applyConversionPolicy({ amount: '5000', fromCurrency: 'NGN', toCurrency: 'NGN', rate: '1' });
    expect(result.converted).toBe(false);
    expect(result.amountFormatted).toBe('5000.00');
    expect(result.rate).toBe(1);
  });

  it('measures ladder drift in basis points for the refresh threshold', () => {
    expect(deviationBps(775000n, 775000n)).toBe(0);
    expect(deviationBps(800000n, 775000n)).toBe(322);   // 3.22%
    expect(deviationBps(775000n, 800000n)).toBe(312);
    expect(deviationBps(100n, 0n)).toBeNull();
  });
});

describe('7 — the whole platform uses one set of currency rules', () => {
  it('formats every supported currency with its own symbol and precision', () => {
    expect(formatGiftCardValue('5', 'USD')).toBe('$5');
    expect(formatGiftCardValue('7750', 'NGN')).toBe('₦7,750');
    expect(formatGiftCardValue('7668.85', 'NGN')).toBe('₦7,668.85');
    expect(formatGiftCardValue('747', 'JPY')).toBe('¥747');
    expect(formatGiftCardValue('5', 'GBP')).toBe('£5');
    expect(formatGiftCardValue('5', 'INR')).toBe('₹5');
    expect(formatGiftCardValue('1550000', 'NGN')).toBe('₦1,550,000');
  });

  it('quotes and purchases through the same charge resolver', () => {
    const store = read('../src/services/giftCardStore.service.ts');
    // One resolver, used by both the quote and the purchase revalidation.
    expect(store.match(/resolveGiftCardCharge\(/g)?.length).toBeGreaterThanOrEqual(3);
    expect(store).toContain('QUOTE_EXPIRED');
    expect(store).toContain('PRICE_CHANGED');
    // The order total is revalidated before payment, and payment uses the order's own total.
    expect(store).toContain('export function verifyQuotedCharge');
    expect(store).toContain('export function assertOrderTotalWithinQuote');
    expect(store).toContain('orderTotalMinor > input.charge.totalMinor');
    expect(store).toContain('payableMinor !== orderTotalMinor');
    // Redemption runs in exact minor units.
    expect(store).toContain('toMinorUnits(String(card.amount)');
    expect(store).not.toContain('Math.round((Number(card.amount) - used) * 100) / 100');
  });

  it('refunds the amount charged, never the face value', () => {
    const store = read('../src/services/giftCardStore.service.ts');
    // The refund path reads the recorded decomposition and reports it to finance.
    expect(store).toContain('purchasePricingPayload(purchase)');
    expect(store).toContain('charged_amount: pricing?.charge.amount ?? null');
    expect(store).toContain('redeemed_amount');
    expect(store).toContain("'gift_card.refund_webhook'");
    // A webhook records a refund; it can never apply one.
    expect(store).toMatch(/Refund is recorded, never applied by a webhook/);
  });

  it('records the rate, provider and timestamp on the purchase row', () => {
    const schema = readPrismaSchema();
    for (const column of ['fx_rate', 'fx_market_rate', 'fx_rate_provider', 'fx_rate_source', 'fx_rate_retrieved_at', 'fx_converted_at', 'charge_minor_units', 'platform_fee_amount', 'tax_amount', 'conversion_charge_amount', 'display_currency', 'display_amount', 'quote_token']) {
      expect(schema, column).toContain(column);
    }
    const migration = read('../prisma/migrations/20261026120000_gift_card_fx_pricing/migration.sql');
    expect(migration).toContain('gift_card_denominations');
    expect(migration).toContain('derivation');
    expect(migration).toContain('fx_retrieved_at');
    expect(migration).toContain('quote_token');
  });

  it('exposes the currency rules on the storefront API', () => {
    const routes = read('../src/routes/giftCardStore.routes.ts');
    expect(routes).toContain("router.get('/admin/fx'");
    expect(routes).toContain("router.put('/admin/fx'");
    expect(routes).toContain("router.post('/admin/fx/refresh'");
    expect(routes).toContain("router.post('/admin/denominations/refresh'");
    const controller = read('../src/controllers/giftCardStore.controller.ts');
    expect(controller).toContain('displayCurrency');
    expect(controller).toContain('quoteToken');
    expect(controller).toContain('expectedChargeAmount');
    const catalogue = read('../src/services/giftCardCatalog.service.ts');
    expect(catalogue).toContain('refreshGiftCardDenominationLadders');
    expect(catalogue).toContain('deriveLadderForCurrency');
    expect(catalogue).toContain("derivation: 'FX_DERIVED'");
  });

  it('shows the buyer the converted value and the amount they will pay', () => {
    const storefront = read('../../frontend/src/components/giftCardStore/GiftCardStore.tsx');
    expect(storefront).toContain('display');
    expect(storefront).toContain('price.total.formatted');
    expect(storefront).toContain('quoteToken');
    const theme = read('../../frontend/src/components/giftCardStore/storeTheme.ts');
    expect(theme).not.toMatch(/NGN:\s*\[\s*5000/);
    expect(theme).toContain('CURRENCY_MINOR_UNIT_DIGITS');
  });
});

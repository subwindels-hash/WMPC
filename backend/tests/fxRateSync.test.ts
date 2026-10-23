import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import {
  wmpcReferenceAdapter,
  restApiAdapter,
  resolveProviderAdapter,
  syncFxRates,
  getFxMonitoring,
  upsertManualRate,
  providerCredentialStatus,
  saveProviderApiKey,
  FxProviderError,
  type ProviderRatePayload,
} from '../src/services/fxRateSync.service.js';
import { updatePricingConfig } from '../src/services/listingPricing.service.js';
import {
  describeDb,
  itDb,
  tenantPrisma,
  TEST_SUPER_CONTEXT,
} from './dbGate.js';

// ---------------------------------------------------------------------------
// FX rate sync — provider failure handling, provenance, and the guarantee that
// provider outages never fabricate rates.
// ---------------------------------------------------------------------------

describe('resolveProviderAdapter', () => {
  it('resolves the built-in providers', () => {
    expect(resolveProviderAdapter('wmpc-reference').code).toBe('wmpc-reference');
    expect(resolveProviderAdapter('rest-api').code).toBe('rest-api');
  });

  it('rejects unknown providers (including manual mode)', () => {
    // 'manual' is a valid POLICY (admin-entered rates only) but not a sync
    // adapter — calling sync with it must fail loudly, not invent a provider.
    expect(() => resolveProviderAdapter('manual')).toThrowError(/Unknown FX provider/);
    expect(() => resolveProviderAdapter('acme-fx')).toThrowError(/Unknown FX provider/);
  });
});

describe('wmpcReferenceAdapter', () => {
  it('re-bases the NGN reference table onto the requested base', async () => {
    const payload = await wmpcReferenceAdapter.fetchRates('NGN', ['USD', 'GBP'], { apiKey: null });
    expect(payload.base).toBe('NGN');
    expect(payload.provider).toBe('wmpc-reference');
    expect(payload.retrievedAt).toBeInstanceOf(Date);
    expect(payload.rates.USD).toBeGreaterThan(0);
    expect(payload.rates.GBP).toBeGreaterThan(0);
  });

  it('re-bases onto a non-NGN base consistently (USD→GBP = perNgn ratios)', async () => {
    const [ngn, usd] = await Promise.all([
      wmpcReferenceAdapter.fetchRates('NGN', ['USD', 'GBP'], { apiKey: null }),
      wmpcReferenceAdapter.fetchRates('USD', ['GBP'], { apiKey: null }),
    ]);
    const expected = ngn.rates.GBP / ngn.rates.USD;
    expect(Math.abs(usd.rates.GBP - expected)).toBeLessThan(1e-9);
  });

  it('throws UNSUPPORTED for currencies missing from the table', async () => {
    await expect(wmpcReferenceAdapter.fetchRates('NGN', ['ZZZ'], { apiKey: null }))
      .rejects.toMatchObject({ name: 'FxProviderError', kind: 'UNSUPPORTED' });
  });
});

describe('restApiAdapter failure handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.FX_PROVIDER_BASE_URL;
  });

  it('fails closed when the endpoint is not configured', async () => {
    await expect(restApiAdapter.fetchRates('USD', ['NGN'], { apiKey: null }))
      .rejects.toMatchObject({ kind: 'UNSUPPORTED' });
  });

  it('returns validated rates from a healthy provider', async () => {
    process.env.FX_PROVIDER_BASE_URL = 'https://fx.example.test/latest';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ base: 'USD', rates: { NGN: 1550.25 } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )));
    const payload = await restApiAdapter.fetchRates('USD', ['NGN'], { apiKey: 'k', retries: 1 });
    expect(payload.rates.NGN).toBe(1550.25);
    expect(payload.provider).toBe('rest-api');
    expect(payload.retrievedAt).toBeInstanceOf(Date);
  });

  it('surfaces rate limits as RATE_LIMITED after bounded retries', async () => {
    process.env.FX_PROVIDER_BASE_URL = 'https://fx.example.test/latest';
    const fetchMock = vi.fn(async () => new Response('slow down', { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(restApiAdapter.fetchRates('USD', ['NGN'], { apiKey: null, retries: 2 }))
      .rejects.toMatchObject({ kind: 'RATE_LIMITED' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps timeouts to TIMEOUT', async () => {
    process.env.FX_PROVIDER_BASE_URL = 'https://fx.example.test/latest';
    vi.stubGlobal('fetch', vi.fn(async () => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    }));
    await expect(restApiAdapter.fetchRates('USD', ['NGN'], { apiKey: null, retries: 1 }))
      .rejects.toMatchObject({ kind: 'TIMEOUT' });
  });

  it('rejects invalid payloads instead of trusting them', async () => {
    process.env.FX_PROVIDER_BASE_URL = 'https://fx.example.test/latest';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ success: false, error: 'plan expired' }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )));
    await expect(restApiAdapter.fetchRates('USD', ['NGN'], { apiKey: null, retries: 1 }))
      .rejects.toMatchObject({ kind: 'INVALID_RESPONSE' });
  });

  it('rejects payloads missing usable rates for a requested symbol', async () => {
    process.env.FX_PROVIDER_BASE_URL = 'https://fx.example.test/latest';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ base: 'USD', rates: { NGN: -1 } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )));
    await expect(restApiAdapter.fetchRates('USD', ['NGN'], { apiKey: null, retries: 3 }))
      .rejects.toMatchObject({ kind: 'INVALID_RESPONSE' });
  });

  it('retries transient 5xx responses and recovers', async () => {
    process.env.FX_PROVIDER_BASE_URL = 'https://fx.example.test/latest';
    let calls = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      calls += 1;
      if (calls < 3) return new Response('boom', { status: 502 });
      return new Response(JSON.stringify({ base: 'USD', rates: { NGN: 1500 } }), { status: 200 });
    }));
    const payload = await restApiAdapter.fetchRates('USD', ['NGN'], { apiKey: null, retries: 3 });
    expect(payload.rates.NGN).toBe(1500);
  });
});

// ---------------------------------------------------------------------------
// DB suites — sync audit rows, manual rates, monitoring.
// ---------------------------------------------------------------------------

describeDb('fx rate sync (DB)', () => {
  beforeAll(async () => {
    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    await db.fxRateSync.deleteMany({ where: { triggered_by: 'test-suite' } });
    await db.fxRate.deleteMany({
      where: {
        OR: [
          { from_currency: 'EUR', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'EUR' },
          { from_currency: 'CHF', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'CHF' },
        ],
      },
    });
    await updatePricingConfig(
      { defaultCurrency: 'NGN', listingCurrencies: ['NGN', 'EUR', 'CHF'], provider: 'wmpc-reference', maxRateAgeMinutes: 1440 },
      1,
    );
  });

  afterAll(async () => {
    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    await db.fxRateSync.deleteMany({ where: { triggered_by: 'test-suite' } });
    await db.fxRate.deleteMany({
      where: {
        OR: [
          { from_currency: 'EUR', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'EUR' },
          { from_currency: 'CHF', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'CHF' },
        ],
      },
    });
  });

  itDb('syncFxRates with a test payload upserts both pair directions and audits', async () => {
    const payload: ProviderRatePayload = {
      base: 'NGN',
      rates: { EUR: 0.00061, CHF: 0.00058 },
      provider: 'rest-api',
      retrievedAt: new Date(),
    };
    const result = await syncFxRates({ triggeredBy: 'test-suite', providerCode: 'rest-api', testPayload: payload });
    expect(result.status).toBe('SUCCESS');
    expect(result.ratesUpdated).toBe(4); // two symbols × both directions
    expect(result.errors).toEqual([]);

    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    // Payload semantics: 1 NGN (base) = 0.00061 EUR. Stored pairs:
    // NGN→EUR keeps the provider value; EUR→NGN is its inverse.
    const forward = await db.fxRate.findUnique({ where: { from_currency_to_currency: { from_currency: 'NGN', to_currency: 'EUR' } } });
    const reverse = await db.fxRate.findUnique({ where: { from_currency_to_currency: { from_currency: 'EUR', to_currency: 'NGN' } } });
    expect(forward?.provider).toBe('rest-api');
    expect(forward?.source).toBe('api');
    expect(forward?.retrieved_at).toBeInstanceOf(Date);
    expect(Number(forward?.rate)).toBeCloseTo(0.00061, 8);
    expect(Number(reverse?.rate)).toBeCloseTo(1 / 0.00061, 3);

    const audit = await db.fxRateSync.findFirst({ where: { triggered_by: 'test-suite' }, orderBy: { id: 'desc' } });
    expect(audit?.status).toBe('SUCCESS');
    expect(audit?.provider).toBe('rest-api');
  });

  itDb('syncFxRates records a FAILED audit row when the provider is down — and invents nothing', async () => {
    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    const before = await db.fxRate.findUnique({ where: { from_currency_to_currency: { from_currency: 'CHF', to_currency: 'NGN' } } });
    const beforeRate = before?.rate ?? null;

    process.env.FX_PROVIDER_BASE_URL = 'https://fx.example.test/down';
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response('down', { status: 503 })) as typeof fetch;
    try {
      const result = await syncFxRates({ triggeredBy: 'test-suite', providerCode: 'rest-api' });
      expect(result.status).toBe('FAILED');
      expect(result.errors.length).toBeGreaterThan(0);
    } finally {
      globalThis.fetch = originalFetch;
      delete process.env.FX_PROVIDER_BASE_URL;
    }

    // No rate was written or altered by the failed sync.
    const after = await db.fxRate.findUnique({ where: { from_currency_to_currency: { from_currency: 'CHF', to_currency: 'NGN' } } });
    expect(after?.rate ?? null).toEqual(beforeRate);

    const audit = await db.fxRateSync.findFirst({ where: { triggered_by: 'test-suite', status: 'FAILED' }, orderBy: { id: 'desc' } });
    expect(audit?.errors?.length).toBeGreaterThan(0);
  });

  itDb('manual rates carry admin provenance and are immediately usable', async () => {
    const row = await upsertManualRate('CHF', 'NGN', 2000, 42);
    expect(row.provider).toBe('manual-admin:42');
    expect(row.source).toBe('manual');
    expect(Number(row.rate)).toBeCloseTo(2000, 8);
  });

  itDb('getFxMonitoring reports stale/missing pairs and sync history', async () => {
    const monitoring = await getFxMonitoring();
    expect(monitoring.provider).toBe('wmpc-reference');
    expect(monitoring.maxRateAgeMinutes).toBe(1440);
    expect(monitoring.lastSync).toBeTruthy();
    expect(Array.isArray(monitoring.recentFailures)).toBe(true);
    expect(Array.isArray(monitoring.staleOrMissingPairs)).toBe(true);
  });

  itDb('provider credential status never exposes the secret', async () => {
    const before = await providerCredentialStatus();
    expect(before).toHaveProperty('configured');
    expect(Object.keys(before).sort()).toEqual(['configured', 'maskedTail']);
    await saveProviderApiKey('super-secret-fx-key-123456');
    const after = await providerCredentialStatus();
    expect(after.configured).toBe(true);
    expect(after.maskedTail).toBeTruthy();
    expect(after.maskedTail).not.toContain('super-secret-fx-key');
    expect(JSON.stringify(after)).not.toContain('super-secret-fx-key');
  });
});

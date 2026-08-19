import { describe, it, expect } from 'vitest';
import {
  NIGERIAN_SERVICE_TYPES,
  NIGERIAN_STATES_AND_FCT,
  applyMarkup,
  defaultCatalog,
  maskServiceDestination,
  normalizeIdempotencyKey,
  normalizeAdminCatalogConfig,
  quoteServicePurchase,
  redactProviderPayload,
  sanitizeCatalogConfig,
  SMM_RETIRED_ACTIONS,
  SMM_SERVICE_ACTIONS,
} from '../src/services/nigerianService.service.js';
import { sandboxProvider } from '../src/services/nigeria-providers/sandbox.provider.js';
import { getProvider, providerCapabilities } from '../src/services/nigeria-providers/index.js';

describe('nigerian services: markup pricing', () => {
  it('adds a percentage markup and rounds to 2 decimals', () => {
    expect(applyMarkup(100, 0)).toBe(100);
    expect(applyMarkup(100, 5)).toBe(105);
    expect(applyMarkup(1000, 2.5)).toBe(1025);
    expect(applyMarkup(333, 1.5)).toBe(337.99);
  });

  it('ignores negative/non-finite markup and amounts', () => {
    expect(applyMarkup(100, -10)).toBe(100);
    expect(applyMarkup(0, 5)).toBe(0);
    expect(applyMarkup(-50, 5)).toBe(0);
    expect(applyMarkup(NaN, 5)).toBe(0);
  });
});

describe('nigerian services: complete default catalog', () => {
  it('contains every WMPC Nigerian service contract exactly once', () => {
    const catalog = defaultCatalog();
    const types = catalog.map((entry) => entry.service_type);
    expect(new Set(types).size).toBe(types.length);
    expect(types).toEqual(expect.arrayContaining([...NIGERIAN_SERVICE_TYPES]));
    expect(types).toHaveLength(NIGERIAN_SERVICE_TYPES.length);
  });

  it('covers all 36 Nigerian states plus the FCT for electricity and water', () => {
    expect(NIGERIAN_STATES_AND_FCT).toHaveLength(37);
    expect(NIGERIAN_STATES_AND_FCT).toContain('Anambra');
    expect(NIGERIAN_STATES_AND_FCT).toContain('FCT');
    const entries = defaultCatalog().filter((entry) => ['ELECTRICITY', 'WATER'].includes(entry.service_type));
    for (const entry of entries) {
      expect(entry.config.coverage?.states).toHaveLength(37);
    }
  });

  it('defaults to a deterministic sandbox without pretending production adapters are live', async () => {
    for (const entry of defaultCatalog()) {
      expect(entry.provider).toBe('SANDBOX');
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.category.length).toBeGreaterThan(0);
    }
    expect(providerCapabilities('VTPASS')).toContain('ELECTRICITY');
    expect(providerCapabilities('TWILIO')).toContain('WHATSAPP');
    expect(providerCapabilities('AIRALO')).toContain('ESIM');
    expect(await getProvider('SANDBOX').isConfigured()).toBe(true);
    // No credentials exist in unit-test context, so the real adapter fails closed.
    expect(await getProvider('VTPASS').isConfigured()).toBe(false);
  });
});

describe('nigerian services: authoritative quote', () => {
  it('separates provider face value from the customer charge', () => {
    expect(quoteServicePurchase({ serviceType: 'AIRTIME', productCode: 'MTN', amount: 1000, markupPct: 2.5, config: { productCodeRequired: true, products: [{ code: 'MTN' }] } })).toEqual({
      serviceType: 'AIRTIME', productCode: 'MTN', faceValue: 1000,
      markupPercent: 2.5, markupAmount: 25, chargeAmount: 1025, currency: 'NGN',
    });
  });

  it('uses a configured product price and rejects stale client prices', () => {
    const config = { productCodeRequired: true, products: [{ code: 'WAEC', amount: 4500 }] };
    expect(quoteServicePurchase({ serviceType: 'EDUCATION', productCode: 'waec', markupPct: 0, config }).faceValue).toBe(4500);
    expect(() => quoteServicePurchase({ serviceType: 'EDUCATION', productCode: 'WAEC', amount: 4000, markupPct: 0, config })).toThrow(/authoritative service price/i);
  });

  it('enforces required/allowed products and configured amount limits', () => {
    const config = { productCodeRequired: true, products: [{ code: 'IKEDC' }], minAmount: 100, maxAmount: 100_000 };
    expect(() => quoteServicePurchase({ serviceType: 'ELECTRICITY', amount: 1000, markupPct: 0, config })).toThrow(/required/i);
    expect(() => quoteServicePurchase({ serviceType: 'ELECTRICITY', productCode: 'FAKE', amount: 1000, markupPct: 0, config })).toThrow(/unknown product code/i);
    expect(() => quoteServicePurchase({ serviceType: 'ELECTRICITY', productCode: 'IKEDC', amount: 50, markupPct: 0, config })).toThrow(/between 100 and 100000/i);
  });
});

describe('nigerian services: SMM service management', () => {
  const smm = () => defaultCatalog().find((entry) => entry.service_type === 'SMM')!;

  it('offers only deliverable engagement actions — VERIFY is removed', () => {
    const codes = (smm().config.products ?? []).map((product) => product.code);
    expect(codes).not.toContain('VERIFY');
    expect(codes).toEqual(SMM_SERVICE_ACTIONS.map((action) => action.code));
    expect(codes).toEqual(expect.arrayContaining(['FOLLOW', 'LIKE', 'VIEW', 'COMMENT']));
    expect(smm().config.blockedProductCodes).toEqual([...SMM_RETIRED_ACTIONS]);
  });

  it('quotes a live SMM action but rejects every retired verification action', () => {
    const config = smm().config;
    expect(quoteServicePurchase({ serviceType: 'SMM', productCode: 'FOLLOW', amount: 2000, markupPct: 0, config }).productCode).toBe('FOLLOW');
    for (const retired of SMM_RETIRED_ACTIONS) {
      expect(() => quoteServicePurchase({ serviceType: 'SMM', productCode: retired, amount: 2000, markupPct: 0, config }))
        .toThrow(/no longer offered/i);
    }
  });

  it('fails closed for a legacy catalog row that still advertises VERIFY', () => {
    const legacy = { productCodeRequired: true, products: [{ code: 'VERIFY' }, { code: 'BOOST' }] };
    expect(() => quoteServicePurchase({ serviceType: 'SMM', productCode: 'verify', amount: 2000, markupPct: 0, config: legacy }))
      .toThrow(/no longer offered/i);
    expect(sanitizeCatalogConfig({ ...legacy, blockedProductCodes: [...SMM_RETIRED_ACTIONS] }).products)
      .toEqual([{ code: 'BOOST' }]);
  });

  it('never lets an admin re-introduce a retired action through the catalog console', () => {
    const normalized = normalizeAdminCatalogConfig('SMM', {
      productCodeRequired: true,
      products: [{ code: 'VERIFY' }, { code: 'LIKE' }],
    }) as { products: Array<{ code: string }>; blockedProductCodes: string[] };
    expect(normalized.products).toEqual([{ code: 'LIKE' }]);
    expect(normalized.blockedProductCodes).toEqual(expect.arrayContaining(['VERIFY']));
    // Other service types are untouched — NIN/BVN keeps its verification products.
    expect(normalizeAdminCatalogConfig('NIN_BVN', { products: [{ code: 'NIN' }] })).toEqual({ products: [{ code: 'NIN' }] });
  });
});

describe('nigerian services: idempotency and sensitive data', () => {
  it('accepts only bounded URL-safe idempotency keys', () => {
    expect(normalizeIdempotencyKey(' purchase:abc-123 ')).toBe('purchase:abc-123');
    expect(() => normalizeIdempotencyKey('short')).toThrow(/8–128/);
    expect(() => normalizeIdempotencyKey('bad key with spaces')).toThrow(/URL-safe/);
  });

  it('masks identity and bank destinations before persistence', () => {
    expect(maskServiceDestination('NIN_BVN', '12345678901')).toBe('*******8901');
    expect(maskServiceDestination('BANK_WITHDRAWAL', '0123456789')).toBe('******6789');
    expect(maskServiceDestination('ESIM', 'buyer@example.com')).toBe('b***@example.com');
    expect(maskServiceDestination('AIRTIME', '+2348012345678')).toBe('+2348012345678');
  });

  it('recursively redacts credentials and customer identifiers from provider responses', () => {
    expect(redactProviderPayload({ token: 'x', purchased_code: 'PIN-123', customerName: 'Ada', body: 'private message', to: '+234801', data: { destination: '0801', status: 'ok' }, items: [{ api_key: 'secret' }] })).toEqual({
      token: '[REDACTED]', purchased_code: '[REDACTED]', customerName: '[REDACTED]', body: '[REDACTED]', to: '[REDACTED]', data: { destination: '[REDACTED]', status: 'ok' }, items: [{ api_key: '[REDACTED]' }],
    });
  });
});

describe('nigerian services: provider idempotency contract', () => {
  it('returns the same sandbox reference for exact retries', async () => {
    const input = { orderId: 42, requestId: 'NGSVC-42', requestedAt: new Date('2026-08-11T10:00:00Z'), serviceType: 'AIRTIME', destination: '08012345678', productCode: 'MTN', amount: 1000, currency: 'NGN' };
    const first = await sandboxProvider.purchase(input);
    const retry = await sandboxProvider.purchase(input);
    expect(first.externalRef).toBe('SBX-NGSVC-42');
    expect(retry.externalRef).toBe(first.externalRef);
    expect(first.status).toBe('SUCCESS');
  });

  it('supports deterministic asynchronous fulfilment and polling', async () => {
    const result = await sandboxProvider.purchase({ orderId: 7, requestId: 'NGSVC-7', requestedAt: new Date('2026-08-11T10:00:00Z'), serviceType: 'ELECTRICITY', destination: 'meter', productCode: 'EEDC', amount: 5000, currency: 'NGN' });
    expect(result.status).toBe('PROCESSING');
    expect((await sandboxProvider.checkStatus(result.externalRef!)).status).toBe('SUCCESS');
  });
});

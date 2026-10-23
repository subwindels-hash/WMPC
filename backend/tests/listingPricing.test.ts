import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  normalizeCurrency,
  normalizeAmount,
  roundMoney,
  resolveRateFromRows,
  applyRate,
  conversionFor,
  getPricingConfig,
  updatePricingConfig,
  quoteListingConversion,
  testConversion,
  recordListingPrice,
  getListingPrice,
  getListingPriceHistory,
  getListingPrices,
  defaultCurrencyChangeImpact,
  migrateListingPricesToDefault,
  DEFAULT_PRICING_CONFIG,
  type FreshRateRow,
  type RateQuote,
} from '../src/services/listingPricing.service.js';
import { Decimal } from '@prisma/client/runtime/library';
import {
  describeDb,
  itDb,
  tenantPrisma,
  runInTenant,
  TEST_TENANT_CONTEXT,
  TEST_SUPER_CONTEXT,
} from './dbGate.js';
import { withTenantContext, getServiceContext } from '../src/config/database.js';

// ---------------------------------------------------------------------------
// Multi-currency listing pricing — accuracy, rounding, staleness, provenance.
//
// The pure core runs everywhere. The DB suites (WMPC_RUN_DB_TESTS=1) exercise
// the versioned audit trail and the strict "never invent a rate" behaviour
// against real fx_rates rows and real RLS.
// ---------------------------------------------------------------------------

const NOW = new Date('2026-10-23T12:00:00.000Z');
const MIN = 60_000;

function rateRow(over: Partial<FreshRateRow> & Pick<FreshRateRow, 'from_currency' | 'to_currency' | 'rate'>): FreshRateRow {
  return {
    source: 'api',
    provider: 'test-provider',
    retrieved_at: new Date(NOW.getTime() - 5 * MIN),
    updated_at: new Date(NOW.getTime() - 5 * MIN),
    ...over,
  };
}

describe('normalizeCurrency', () => {
  it('upper-cases and trims valid ISO codes', () => {
    expect(normalizeCurrency(' usd ')).toBe('USD');
    expect(normalizeCurrency('nGn')).toBe('NGN');
  });

  it('rejects malformed codes with INVALID_CURRENCY', () => {
    for (const bad of ['', 'US', 'USDX', '123', 'US$', null, undefined]) {
      expect(() => normalizeCurrency(bad)).toThrowError(/ISO currency code/);
    }
  });
});

describe('normalizeAmount', () => {
  it('accepts decimal strings and numbers', () => {
    expect(normalizeAmount('19.99').toString()).toBe('19.99');
    expect(normalizeAmount(0).toString()).toBe('0');
    expect(normalizeAmount('0.000001').toString()).toBe('0.000001');
  });

  it('rejects negatives, non-finite values and absurd precision', () => {
    for (const bad of ['-1', 'NaN', 'Infinity', '1.2345678', '', 'abc']) {
      expect(() => normalizeAmount(bad)).toThrowError(/INVALID_AMOUNT|Amount/);
    }
  });
});

describe('roundMoney', () => {
  it('rounds ROUND_HALF_UP at the currency precision', () => {
    expect(roundMoney(new Decimal('2.345'), 2).toString()).toBe('2.35');
    expect(roundMoney(new Decimal('2.344'), 2).toString()).toBe('2.34');
    expect(roundMoney(new Decimal('2.5'), 0).toString()).toBe('3');
    expect(roundMoney(new Decimal('-2.5'), 0).toString()).toBe('-3'); // HALF_UP away from zero
    expect(roundMoney(new Decimal('1000'), 2).toString()).toBe('1000');
  });
});

describe('resolveRateFromRows', () => {
  it('returns identity for same-currency pairs', () => {
    const quote = resolveRateFromRows([], 'NGN', 'NGN', NOW, 1440);
    expect(quote?.rate).toBe('1');
    expect(quote?.provider).toBe('identity');
  });

  it('uses a fresh direct pair', () => {
    const quote = resolveRateFromRows(
      [rateRow({ from_currency: 'USD', to_currency: 'NGN', rate: '1550.25' })],
      'USD', 'NGN', NOW, 1440,
    );
    expect(quote?.rate).toBe('1550.25');
    expect(quote?.provider).toBe('test-provider');
    expect(quote?.rateRetrievedAt).toBe(new Date(NOW.getTime() - 5 * MIN).toISOString());
  });

  it('inverts a fresh reverse pair', () => {
    const quote = resolveRateFromRows(
      [rateRow({ from_currency: 'NGN', to_currency: 'USD', rate: '0.0005' })],
      'USD', 'NGN', NOW, 1440,
    );
    expect(new Decimal(quote!.rate).toFixed(4)).toBe('2000.0000');
  });

  it('triangulates from→mid→to by multiplying', () => {
    const quote = resolveRateFromRows(
      [
        rateRow({ from_currency: 'USD', to_currency: 'NGN', rate: '1500' }),
        rateRow({ from_currency: 'NGN', to_currency: 'GBP', rate: '0.0005' }),
      ],
      'USD', 'GBP', NOW, 1440,
    );
    expect(new Decimal(quote!.rate).toString()).toBe('0.75');
  });

  it('triangulates from→mid←to by dividing', () => {
    const quote = resolveRateFromRows(
      [
        rateRow({ from_currency: 'USD', to_currency: 'NGN', rate: '1500' }),
        rateRow({ from_currency: 'GBP', to_currency: 'NGN', rate: '2000' }),
      ],
      'USD', 'GBP', NOW, 1440,
    );
    expect(new Decimal(quote!.rate).toString()).toBe('0.75');
  });

  it('prefers a direct pair over a triangulated path', () => {
    const quote = resolveRateFromRows(
      [
        rateRow({ from_currency: 'USD', to_currency: 'GBP', rate: '0.79' }),
        rateRow({ from_currency: 'USD', to_currency: 'NGN', rate: '1500' }),
        rateRow({ from_currency: 'NGN', to_currency: 'GBP', rate: '0.0005' }),
      ],
      'USD', 'GBP', NOW, 1440,
    );
    expect(quote?.rate).toBe('0.79');
  });

  it('ignores stale rows entirely (never converts on old rates)', () => {
    const stale = rateRow({
      from_currency: 'USD', to_currency: 'NGN', rate: '1500',
      retrieved_at: new Date(NOW.getTime() - 2000 * MIN), // > maxRateAgeMinutes
      updated_at: new Date(NOW.getTime() - 2000 * MIN),
    });
    expect(resolveRateFromRows([stale], 'USD', 'NGN', NOW, 1440)).toBeNull();
  });

  it('treats rows without retrieved_at as stale once updated_at ages out', () => {
    const old = rateRow({
      from_currency: 'USD', to_currency: 'NGN', rate: '1500',
      retrieved_at: null,
      updated_at: new Date(NOW.getTime() - 2000 * MIN),
    });
    expect(resolveRateFromRows([old], 'USD', 'NGN', NOW, 1440)).toBeNull();
  });

  it('ignores zero and negative rates', () => {
    expect(resolveRateFromRows(
      [rateRow({ from_currency: 'USD', to_currency: 'NGN', rate: '0' })],
      'USD', 'NGN', NOW, 1440,
    )).toBeNull();
    expect(resolveRateFromRows(
      [rateRow({ from_currency: 'USD', to_currency: 'NGN', rate: '-3' })],
      'USD', 'NGN', NOW, 1440,
    )).toBeNull();
  });

  it('returns null when no fresh path exists', () => {
    expect(resolveRateFromRows([], 'USD', 'JPY', NOW, 1440)).toBeNull();
    // Only unrelated pairs.
    expect(resolveRateFromRows(
      [rateRow({ from_currency: 'GBP', to_currency: 'EUR', rate: '1.2' })],
      'USD', 'JPY', NOW, 1440,
    )).toBeNull();
  });
});

describe('applyRate', () => {
  it('applies rounding exactly once to the converted amount', () => {
    // 10 * 1.2345 = 12.345 → 2dp HALF_UP → 12.35 (not 12.34 from double rounding).
    expect(applyRate(new Decimal('10'), '1.2345', 2).toString()).toBe('12.35');
    expect(applyRate(new Decimal('19.99'), '1550.25', 2).toString()).toBe('30989.5');
    expect(applyRate(new Decimal('1234.5'), '0.00064', 0).toString()).toBe('1');
  });
});

describe('conversionFor', () => {
  const precision = (c: string) => (c === 'JPY' ? 0 : 2);
  const input = (from: string, to: string, amount: string, precisionDigits = 2) => ({
    amount: new Decimal(amount), from, to, precisionDigits, now: NOW, maxRateAgeMinutes: 1440,
  });

  it('marks same-currency quotes with identity provenance', () => {
    const conv = conversionFor(input('NGN', 'NGN', '100'), { from: 'NGN', to: 'NGN', rate: '1', provider: 'identity', rateRetrievedAt: NOW.toISOString(), source: 'identity' }, precision);
    expect(conv.conversionStatus).toBe('SAME_CURRENCY');
    expect(conv.exchangeRate).toBe('1');
    expect(conv.convertedAmount).toBe('100');
    expect(conv.originalCurrency).toBe('NGN');
  });

  it('reports UNAVAILABLE with a null amount when no rate exists — never fabricates', () => {
    const conv = conversionFor(input('USD', 'NGN', '10'), null, precision);
    expect(conv.conversionStatus).toBe('UNAVAILABLE');
    expect(conv.convertedAmount).toBeNull();
    expect(conv.exchangeRate).toBeNull();
    expect(conv.rateProvider).toBeNull();
    expect(conv.rateRetrievedAt).toBeNull();
    // Original price is preserved regardless.
    expect(conv.originalAmount).toBe('10');
    expect(conv.originalCurrency).toBe('USD');
  });

  it('records rate, provider, timestamps, precision and rounding on success', () => {
    const quote: RateQuote = {
      from: 'USD', to: 'NGN', rate: '1550.25', provider: 'wmpc-reference',
      rateRetrievedAt: new Date(NOW.getTime() - 5 * MIN).toISOString(), source: 'api',
    };
    const conv = conversionFor(input('USD', 'NGN', '19.99'), quote, precision);
    expect(conv.conversionStatus).toBe('CONVERTED');
    expect(conv.convertedAmount).toBe('30989.5');
    expect(conv.exchangeRate).toBe('1550.25');
    expect(conv.rateProvider).toBe('wmpc-reference');
    expect(conv.rateRetrievedAt).toBe(new Date(NOW.getTime() - 5 * MIN).toISOString());
    expect(conv.convertedAt).toBe(NOW.toISOString());
    expect(conv.precisionDigits).toBe(2);
    expect(conv.rounding).toBe('HALF_UP');
    expect(conv.originalAmount).toBe('19.99');
  });

  it('rounds at the target currency precision (JPY has none)', () => {
    const quote: RateQuote = { from: 'USD', to: 'JPY', rate: '149.62', provider: 't', rateRetrievedAt: NOW.toISOString(), source: 'api' };
    const conv = conversionFor(input('USD', 'JPY', '10', 0), quote, precision);
    expect(conv.convertedAmount).toBe('1496');
    expect(conv.precisionDigits).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// DB suites — seeded settings/rates, versioned audit trail, migration.
// ---------------------------------------------------------------------------

const ENTITY = 'PRODUCT' as const;
const ENTITY_ID = 987_654_321; // fixture id — no product row is required (no FK)

describeDb('listing pricing (DB)', () => {
  let savedSettings: Array<{ key: string; value: unknown; category: string | null }> = [];
  const SETTING_KEYS = ['pricing.default_currency', 'pricing.listing_currencies', 'fx.policy'];

  beforeAll(async () => {
    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    const rows = await db.platformSetting.findMany({ where: { key: { in: SETTING_KEYS } } });
    savedSettings = rows.map((r: { key: string; value: unknown; category: string | null }) => ({ key: r.key, value: r.value, category: r.category }));
    await db.listingPrice.deleteMany({ where: { entity_id: ENTITY_ID } });
    await db.fxRate.deleteMany({
      where: {
        OR: [
          { from_currency: 'USD', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'USD' },
          { from_currency: 'GBP', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'GBP' },
          { from_currency: 'USD', to_currency: 'GBP' }, { from_currency: 'GBP', to_currency: 'USD' },
          { from_currency: 'EUR', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'EUR' },
        ],
      },
    });
    // Deterministic starting config: default NGN, the currency under test enabled.
    await updatePricingConfig(
      { defaultCurrency: 'NGN', listingCurrencies: ['NGN', 'USD', 'GBP', 'EUR'], provider: 'manual', maxRateAgeMinutes: 1440 },
      1,
    );
  });

  afterAll(async () => {
    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    await db.listingPrice.deleteMany({ where: { entity_id: ENTITY_ID } });
    await db.listingPrice.deleteMany({ where: { reason: { startsWith: 'test-migration:' } } });
    await db.fxRate.deleteMany({
      where: {
        OR: [
          { from_currency: 'USD', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'USD' },
          { from_currency: 'GBP', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'GBP' },
          { from_currency: 'USD', to_currency: 'GBP' }, { from_currency: 'GBP', to_currency: 'USD' },
          { from_currency: 'EUR', to_currency: 'NGN' }, { from_currency: 'NGN', to_currency: 'EUR' },
        ],
      },
    });
    await db.platformSetting.deleteMany({ where: { key: { in: SETTING_KEYS } } });
    for (const row of savedSettings) {
      await db.platformSetting.create({ data: { key: row.key, value: row.value as object, category: row.category ?? undefined } });
    }
  });

  itDb('updatePricingConfig persists and re-reads the policy', async () => {
    await updatePricingConfig({ provider: 'manual', refreshMinutes: 120, maxRateAgeMinutes: 720 }, 1);
    const config = await getPricingConfig();
    expect(config.defaultCurrency).toBe('NGN');
    expect(config.provider).toBe('manual');
    expect(config.refreshMinutes).toBe(120);
    expect(config.maxRateAgeMinutes).toBe(720);
    expect(config.listingCurrencies).toContain('USD');
  });

  itDb('quoteListingConversion converts with stored rates and full provenance', async () => {
    await updatePricingConfig({ provider: 'manual', maxRateAgeMinutes: 1440 }, 1);
    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    await db.fxRate.createMany({
      data: [
        { from_currency: 'USD', to_currency: 'NGN', rate: '1550.25', source: 'manual', provider: 'manual-admin:1', retrieved_at: new Date() },
        { from_currency: 'NGN', to_currency: 'USD', rate: '0.000645', source: 'manual', provider: 'manual-admin:1', retrieved_at: new Date() },
      ],
    });
    const conv = await quoteListingConversion('19.99', 'USD');
    expect(conv.conversionStatus).toBe('CONVERTED');
    expect(conv.originalAmount).toBe('19.99');
    expect(conv.originalCurrency).toBe('USD');
    expect(conv.convertedCurrency).toBe('NGN');
    expect(conv.convertedAmount).toBe('30989.5');
    expect(conv.rateProvider).toBe('manual-admin:1');
    expect(conv.precisionDigits).toBe(2);
    expect(conv.rounding).toBe('HALF_UP');
    expect(conv.rateRetrievedAt).toBeTruthy();
  });

  itDb('quoteListingConversion reports UNAVAILABLE for stale rates', async () => {
    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    await db.fxRate.upsert({
      where: { from_currency_to_currency: { from_currency: 'GBP', to_currency: 'NGN' } },
      create: { from_currency: 'GBP', to_currency: 'NGN', rate: '2000', source: 'manual', provider: 'stale', retrieved_at: new Date(Date.now() - 3 * 86_400_000) },
      update: { rate: '2000', source: 'manual', provider: 'stale', retrieved_at: new Date(Date.now() - 3 * 86_400_000) },
    });
    const conv = await quoteListingConversion('5', 'GBP');
    expect(conv.conversionStatus).toBe('UNAVAILABLE');
    expect(conv.convertedAmount).toBeNull();
    expect(conv.originalAmount).toBe('5');
  });

  itDb('quoteListingConversion rejects disabled currencies', async () => {
    await expect(quoteListingConversion('5', 'JPY')).rejects.toThrowError(/not enabled/);
  });

  itDb('testConversion works between any two currencies', async () => {
    const conv = await testConversion('100', 'USD', 'NGN');
    expect(conv.conversionStatus).toBe('CONVERTED');
    expect(conv.convertedAmount).toBe('155025');
  });

  itDb('recordListingPrice versions on change and skips no-op updates', async () => {
    await updatePricingConfig({ provider: 'manual', maxRateAgeMinutes: 1440 }, 1);
    const first = await runInTenant(async () =>
      withTenantContext(getServiceContext('listingPricing.test'), (tx) =>
        recordListingPrice(tx, { entityType: ENTITY, entityId: ENTITY_ID, amount: '19.99', currency: 'USD', actorId: 1, reason: 'product.created' }),
      ),
    );
    expect(first.version).toBe(1);
    expect(first.originalAmount).toBe('19.99');
    expect(first.originalCurrency).toBe('USD');
    expect(first.conversionStatus).toBe('CONVERTED');

    // Same input again → no new version.
    const again = await runInTenant(async () =>
      withTenantContext(getServiceContext('listingPricing.test'), (tx) =>
        recordListingPrice(tx, { entityType: ENTITY, entityId: ENTITY_ID, amount: '19.99', currency: 'USD', actorId: 1, reason: 'product.updated' }),
      ),
    );
    expect(again.version).toBe(1);

    // Price change → version 2, original preserved in history.
    const second = await runInTenant(async () =>
      withTenantContext(getServiceContext('listingPricing.test'), (tx) =>
        recordListingPrice(tx, { entityType: ENTITY, entityId: ENTITY_ID, amount: '29.99', currency: 'USD', actorId: 1, reason: 'product.updated' }),
      ),
    );
    expect(second.version).toBe(2);
    expect(second.originalAmount).toBe('29.99');

    const current = await getListingPrice(ENTITY, ENTITY_ID);
    expect(current?.version).toBe(2);
    const history = await getListingPriceHistory(ENTITY, ENTITY_ID);
    expect(history).toHaveLength(2);
    expect(history[0].version).toBe(2); // newest first
    expect(history[1].originalAmount).toBe('19.99'); // the original is never overwritten
  });

  itDb('records UNAVAILABLE conversions without blocking the listing write', async () => {
    const rec = await runInTenant(async () =>
      withTenantContext(getServiceContext('listingPricing.test'), (tx) =>
        recordListingPrice(tx, { entityType: 'BUNDLE', entityId: ENTITY_ID + 1, amount: '50', currency: 'GBP', actorId: 1, reason: 'bundle.created' }),
      ),
    );
    // GBP→NGN is stale here → recorded as UNAVAILABLE, original kept.
    expect(rec.conversionStatus).toBe('UNAVAILABLE');
    expect(rec.convertedAmount).toBeNull();
    expect(rec.originalAmount).toBe('50');
    expect(rec.originalCurrency).toBe('GBP');
    const db = tenantPrisma(TEST_SUPER_CONTEXT);
    await db.listingPrice.deleteMany({ where: { entity_id: ENTITY_ID + 1 } });
  });

  itDb('getListingPrices batch-maps current rows', async () => {
    const map = await getListingPrices(ENTITY, [ENTITY_ID, ENTITY_ID + 999]);
    expect(map.get(ENTITY_ID)?.version).toBe(2);
    expect(map.has(ENTITY_ID + 999)).toBe(false);
  });

  itDb('default-currency change shows impact and protects financial records', async () => {
    await updatePricingConfig({ defaultCurrency: 'NGN' }, 1);
    const impact = await defaultCurrencyChangeImpact('EUR');
    expect(impact.currentDefault).toBe('NGN');
    expect(impact.requestedDefault).toBe('EUR');
    expect(impact.currentListings).toBeGreaterThanOrEqual(1);
    expect(impact.protectedRecords).toEqual(
      expect.arrayContaining(['orders', 'order_items', 'payment_transactions', 'wallets', 'ledger_entries', 'payouts', 'refunds', 'settlements']),
    );
  });

  itDb('migrateListingPricesToDefault appends versions and never rewrites originals', async () => {
    await updatePricingConfig({ defaultCurrency: 'NGN', maxRateAgeMinutes: 1440 }, 1);
    const before = await getListingPrice(ENTITY, ENTITY_ID);
    expect(before?.convertedCurrency).toBe('NGN');

    const result = await migrateListingPricesToDefault('EUR', 1);
    expect(result.migrated + result.unavailable).toBeGreaterThanOrEqual(1);

    const after = await getListingPrice(ENTITY, ENTITY_ID);
    expect(after!.version).toBe((before!.version) + 1);
    expect(after!.convertedCurrency).toBe('EUR');
    expect(after!.reason).toContain('default-currency-change');
    // Original price untouched by the migration.
    expect(after!.originalAmount).toBe(before!.originalAmount);
    expect(after!.originalCurrency).toBe(before!.originalCurrency);

    const history = await getListingPriceHistory(ENTITY, ENTITY_ID);
    expect(history.some((h) => h.version === 1 && h.originalAmount === '19.99')).toBe(true);

    // Restore default for other suites.
    await updatePricingConfig({ defaultCurrency: 'NGN' }, 1);
    await migrateListingPricesToDefault('NGN', 1);
  });
});

describe('pricing defaults', () => {
  it('documents the built-in policy (referenced by tests above)', () => {
    expect(DEFAULT_PRICING_CONFIG.defaultCurrency).toBe('NGN');
    expect(DEFAULT_PRICING_CONFIG.maxRateAgeMinutes).toBeGreaterThan(0);
    expect(DEFAULT_PRICING_CONFIG.listingCurrencies.length).toBeGreaterThan(0);
    expect(DEFAULT_PRICING_CONFIG.listingCurrencies).toContain('NGN');
  });
});

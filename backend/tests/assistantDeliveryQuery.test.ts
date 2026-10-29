import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Runtime coverage for the delivery query layer.
 *
 * The pure ranking tests cannot catch a broken Prisma delegate or the wrong
 * tenant helper, so this file stubs the database module and asserts the reads
 * that actually go out. The fake rows mirror the real column names so a
 * rename in `schema.prisma` shows up here rather than at the checkout seam.
 */
const db = {
  country: { findFirst: vi.fn() },
  city: { findMany: vi.fn() },
  state: { findMany: vi.fn() },
  productShippingLocation: { findMany: vi.fn() },
};

vi.mock('../src/config/database.js', () => ({
  getServiceContext: () => ({ tenantId: null }),
  withFreshTenantContext: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => fn(db),
}));

const { resolveDestination, deliveryRulesFor } = await import('../src/services/assistantDeliveryQuery.js');

const row = (over: Record<string, unknown> = {}) => ({
  product_id: 1,
  country_id: 1,
  state_id: null,
  city_id: null,
  is_worldwide: false,
  rule_type: 'INCLUDE',
  shipping_rate: '1500.00',
  delivery_days_min: 3,
  delivery_days_max: 5,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  db.country.findFirst.mockResolvedValue({ id: 1, iso2: 'NG' });
  db.city.findMany.mockResolvedValue([]);
  db.state.findMany.mockResolvedValue([]);
  db.productShippingLocation.findMany.mockResolvedValue([]);
});

describe('destination resolution', () => {
  it('resolves a city to its ids and echoes the canonical name', async () => {
    db.city.findMany.mockResolvedValue([{ id: 10, name: 'Abuja', state_id: 2 }]);
    await expect(resolveDestination('abuja')).resolves.toEqual({ cityId: 10, stateId: 2, countryId: 1, label: 'Abuja' });
  });

  it('ignores a qualifier after the comma so "Abuja, FCT" still resolves', async () => {
    db.city.findMany.mockResolvedValue([{ id: 10, name: 'Abuja', state_id: 2 }]);
    const place = await resolveDestination('Abuja, FCT');
    expect(place?.cityId).toBe(10);
    expect(db.city.findMany.mock.calls[0][0]).toMatchObject({ where: { name: { equals: 'Abuja', mode: 'insensitive' } } });
  });

  it('falls back to a state name when no city matches', async () => {
    db.state.findMany.mockResolvedValue([{ id: 2, name: 'FCT' }]);
    await expect(resolveDestination('FCT')).resolves.toMatchObject({ cityId: null, stateId: 2, label: 'FCT' });
  });

  it('returns null for an unknown place instead of guessing', async () => {
    await expect(resolveDestination('Atlantis')).resolves.toBeNull();
  });

  it('returns null for an empty term and does not query', async () => {
    await expect(resolveDestination('   ')).resolves.toBeNull();
    expect(db.city.findMany).not.toHaveBeenCalled();
  });

  it('survives a failing location lookup by reporting unknown', async () => {
    db.city.findMany.mockRejectedValue(new Error('db down'));
    db.state.findMany.mockRejectedValue(new Error('db down'));
    await expect(resolveDestination('Abuja')).resolves.toBeNull();
  });
});

describe('delivery rules for the current candidates', () => {
  it('reads only the products in context', async () => {
    await deliveryRulesFor([{ id: 1, title: 'A' }, { id: 2, title: 'B' }], { cityId: 10, stateId: 2, countryId: 1 });
    expect(db.productShippingLocation.findMany).toHaveBeenCalledWith({ where: { product_id: { in: [1, 2] } } });
  });

  it('does not query at all when there are no candidates', async () => {
    await expect(deliveryRulesFor([], { cityId: 10, stateId: 2, countryId: 1 })).resolves.toEqual([]);
    expect(db.productShippingLocation.findMany).not.toHaveBeenCalled();
  });

  it('returns a real window and rate from the covering rule', async () => {
    db.productShippingLocation.findMany.mockResolvedValue([row()]);
    const rules = await deliveryRulesFor([{ id: 1, title: 'A' }], { cityId: 10, stateId: 2, countryId: 1 });
    expect(rules).toEqual([{ productId: 1, covered: true, minDays: 3, maxDays: 5, shippingRate: 1500 }]);
  });

  it('marks a product with no shipping rows as unconfigured, not undeliverable', async () => {
    db.productShippingLocation.findMany.mockResolvedValue([row({ product_id: 1 })]);
    const rules = await deliveryRulesFor([{ id: 1, title: 'A' }, { id: 2, title: 'B' }], { cityId: 10, stateId: 2, countryId: 1 });
    expect(rules.find(rule => rule.productId === 2)).toEqual({ productId: 2, covered: false, unconfigured: true });
  });

  it('marks a product whose rules do not cover the destination as uncovered', async () => {
    db.productShippingLocation.findMany.mockResolvedValue([row({ city_id: 99 })]);
    const rules = await deliveryRulesFor([{ id: 1, title: 'A' }], { cityId: 10, stateId: 2, countryId: 1 });
    // Uncovered is distinct from unconfigured: the vendor HAS rules, they
    // just do not include this destination.
    expect(rules[0]).toEqual({ productId: 1, covered: false });
  });

  it('drops a product excluded from the destination', async () => {
    db.productShippingLocation.findMany.mockResolvedValue([row({ city_id: 10, rule_type: 'EXCLUDE' })]);
    const rules = await deliveryRulesFor([{ id: 1, title: 'A' }], { cityId: 10, stateId: 2, countryId: 1 });
    expect(rules[0]).toEqual({ productId: 1, covered: false });
  });

  it('returns unknown rather than throwing when the shipping read fails', async () => {
    db.productShippingLocation.findMany.mockRejectedValue(new Error('db down'));
    await expect(deliveryRulesFor([{ id: 1, title: 'A' }], { cityId: 10, stateId: 2, countryId: 1 })).resolves.toEqual([
      { productId: 1, covered: false, unconfigured: true },
    ]);
  });

  it('ignores non-numeric ids instead of querying with them', async () => {
    await deliveryRulesFor([{ id: Number.NaN, title: 'x' }, { id: -1, title: 'y' }], { cityId: 10, stateId: 2, countryId: 1 });
    expect(db.productShippingLocation.findMany).not.toHaveBeenCalled();
  });
});

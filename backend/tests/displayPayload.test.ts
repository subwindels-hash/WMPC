import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';

const mocks = vi.hoisted(() => ({
  defaultCurrency: vi.fn(() => 'NGN'),
  resolveLocalizationContext: vi.fn(),
  convertPrices: vi.fn(),
}));

vi.mock('../src/localization/displayCurrency.service.js', () => ({
  defaultCurrency: mocks.defaultCurrency,
  resolveLocalizationContext: mocks.resolveLocalizationContext,
  convertPrices: mocks.convertPrices,
}));

import { localizePricedItems } from '../src/localization/displayPayload.js';

const PRODUCTS = [
  { id: 1, name: 'First product', price: '1000', currency: 'NGN' },
  { id: 2, name: 'Second product', price: '2500.50', currency: 'NGN' },
];

describe('localizePricedItems', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.defaultCurrency.mockReturnValue('NGN');
    mocks.resolveLocalizationContext.mockResolvedValue({ currency: 'NGN', locale: 'en-NG' });
    mocks.convertPrices.mockImplementation(async ({ items, currency, locale }) => ({
      symbol: '₦',
      locale,
      prices: items.map((item: { amount: string; currency: string }) => ({
        amount: item.amount,
        currency,
        originalAmount: item.amount,
        originalCurrency: item.currency,
        status: 'SAME_CURRENCY',
        rateProvider: 'identity',
        rateRetrievedAt: '2026-11-06T20:00:00.000Z',
        precision: 2,
      })),
    }));
  });

  it('runs every product through conversion and attaches deterministic identity prices in the default currency', async () => {
    const result = await localizePricedItems({} as Request, PRODUCTS);

    expect(mocks.convertPrices).toHaveBeenCalledExactlyOnceWith({
      items: [
        { amount: '1000', currency: 'NGN' },
        { amount: '2500.50', currency: 'NGN' },
      ],
      currency: 'NGN',
      locale: 'en-NG',
    });
    expect(result.perVisitor).toBe(false);
    expect(result.items.map(item => item.displayPrice)).toEqual([
      expect.objectContaining({
        amount: '1000', currency: 'NGN', status: 'SAME_CURRENCY', provider: 'identity', retrievedAt: null,
      }),
      expect.objectContaining({
        amount: '2500.50', currency: 'NGN', status: 'SAME_CURRENCY', provider: 'identity', retrievedAt: null,
      }),
    ]);
    // Localization is additive; the checkout-authoritative source amounts are
    // untouched and no input product is mutated.
    expect(result.items.map(item => item.price)).toEqual(['1000', '2500.50']);
    expect(PRODUCTS.every(item => !('displayPrice' in item))).toBe(true);
  });

  it('can ignore query overrides when country and currency belong to listing filters', async () => {
    const req = { query: { country: 'Nigeria', currency: 'XYZ' } } as unknown as Request;
    await localizePricedItems(req, PRODUCTS, { ignoreQueryOverrides: true });

    expect(mocks.resolveLocalizationContext).toHaveBeenCalledExactlyOnceWith(req, { ignoreQueryOverrides: true });
  });

  it('returns an empty collection without resolving a conversion batch', async () => {
    const result = await localizePricedItems({} as Request, []);
    expect(result.items).toEqual([]);
    expect(mocks.convertPrices).not.toHaveBeenCalled();
  });
});

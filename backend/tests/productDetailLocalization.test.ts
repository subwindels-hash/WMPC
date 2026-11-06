import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

const mocks = vi.hoisted(() => ({
  getProduct: vi.fn(),
  enrichProductReactions: vi.fn(),
  resolveLocalizationContext: vi.fn(),
  convertPrices: vi.fn(),
}));

vi.mock('../src/services/product.service.js', () => ({ getProduct: mocks.getProduct }));
vi.mock('../src/services/productReaction.service.js', () => ({
  enrichProductReactions: mocks.enrichProductReactions,
}));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: vi.fn() }));
vi.mock('../src/localization/displayCurrency.service.js', () => ({
  defaultCurrency: () => 'NGN',
  resolveLocalizationContext: mocks.resolveLocalizationContext,
  convertPrices: mocks.convertPrices,
}));

import { getProduct } from '../src/controllers/product.controller.js';

const PRODUCT = {
  id: 9,
  name: 'Boer goat (female)',
  price: '250000',
  currency: 'NGN',
  stock: 3,
};

function request(): Request {
  return {
    params: { id: '9' },
    query: { currency: 'GBP' },
    headers: {},
    cookies: {},
  } as unknown as Request;
}

function response() {
  const res = { setHeader: vi.fn(), status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}

describe('GET /products/:id visitor-currency localization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getProduct.mockResolvedValue(PRODUCT);
    mocks.enrichProductReactions.mockResolvedValue([{ ...PRODUCT, user_reaction: null }]);
    mocks.resolveLocalizationContext.mockResolvedValue({ currency: 'GBP', locale: 'en-GB' });
    mocks.convertPrices.mockResolvedValue({
      symbol: '£',
      locale: 'en-GB',
      prices: [{
        amount: '126.25',
        currency: 'GBP',
        originalAmount: '250000',
        originalCurrency: 'NGN',
        status: 'ESTIMATED',
        rateProvider: 'bundled-reference',
        rateRetrievedAt: '2026-10-01T00:00:00.000Z',
        precision: 2,
      }],
    });
  });

  it('localizes the enriched product as a one-item collection and returns one product', async () => {
    const req = request();
    const res = response();
    const next = vi.fn<NextFunction>();

    await getProduct(req, res as unknown as Response, next);

    expect(next).not.toHaveBeenCalled();
    expect(mocks.enrichProductReactions).toHaveBeenCalledExactlyOnceWith([PRODUCT], null);
    expect(mocks.convertPrices).toHaveBeenCalledExactlyOnceWith({
      items: [{ amount: '250000', currency: 'NGN' }],
      currency: 'GBP',
      locale: 'en-GB',
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: {
        ...PRODUCT,
        user_reaction: null,
        displayPrice: {
          amount: '126.25',
          currency: 'GBP',
          symbol: '£',
          locale: 'en-GB',
          sourceAmount: '250000',
          sourceCurrency: 'NGN',
          status: 'ESTIMATED',
          provider: 'bundled-reference',
          retrievedAt: '2026-10-01T00:00:00.000Z',
          precision: 2,
          estimated: true,
          displayOnly: true,
        },
      },
    });
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store, max-age=0');
  });

  it('keeps the identity display price in the default-currency response', async () => {
    const req = request();
    req.query = {};
    const res = response();
    const next = vi.fn<NextFunction>();
    mocks.resolveLocalizationContext.mockResolvedValue({ currency: 'NGN', locale: 'en-NG' });
    mocks.convertPrices.mockResolvedValue({
      symbol: '₦',
      locale: 'en-NG',
      prices: [{
        amount: '250000',
        currency: 'NGN',
        originalAmount: '250000',
        originalCurrency: 'NGN',
        status: 'SAME_CURRENCY',
        rateProvider: 'identity',
        rateRetrievedAt: '2026-11-06T20:00:00.000Z',
        precision: 2,
      }],
    });

    await getProduct(req, res as unknown as Response, next);

    expect(next).not.toHaveBeenCalled();
    expect(mocks.convertPrices).toHaveBeenCalledExactlyOnceWith({
      items: [{ amount: '250000', currency: 'NGN' }],
      currency: 'NGN',
      locale: 'en-NG',
    });
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({
        id: 9,
        price: '250000',
        displayPrice: expect.objectContaining({
          amount: '250000',
          currency: 'NGN',
          status: 'SAME_CURRENCY',
          retrievedAt: null,
        }),
      }),
    }));
  });
});

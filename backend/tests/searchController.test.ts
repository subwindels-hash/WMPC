import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

const {
  searchProductsMock,
  searchUnifiedMock,
  localizePricedItemsMock,
  markPerVisitorMock,
  trackEventMock,
  recordMeasurementMock,
} = vi.hoisted(() => ({
  searchProductsMock: vi.fn(),
  searchUnifiedMock: vi.fn(),
  localizePricedItemsMock: vi.fn(),
  markPerVisitorMock: vi.fn(),
  trackEventMock: vi.fn(),
  recordMeasurementMock: vi.fn(),
}));

vi.mock('../src/services/search.service.js', () => ({
  searchProducts: searchProductsMock,
  searchUnified: searchUnifiedMock,
}));
vi.mock('../src/localization/displayPayload.js', () => ({
  localizePricedItems: localizePricedItemsMock,
  markPerVisitor: markPerVisitorMock,
}));
vi.mock('../src/services/analytics.service.js', () => ({ trackEvent: trackEventMock }));
vi.mock('../src/services/searchMeasurement.service.js', () => ({ recordSearchMeasurement: recordMeasurementMock }));

import { search, unifiedSearch } from '../src/controllers/search.controller.js';

describe('search HTTP contracts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchProductsMock.mockResolvedValue({
      items: [],
      meta: { pagination: { page: 1, limit: 24, total: 0, totalPages: 0 } },
    });
    searchUnifiedMock.mockResolvedValue({
      query: 'plumber', products: [], food: [], services: [], vendors: [], catalogueOffers: [],
      meta: { products: { page: 1, limit: 24, total: 0, totalPages: 0 }, services: { page: 1, limit: 24, total: 0, totalPages: 0 }, total: 0 },
    });
    localizePricedItemsMock.mockImplementation(async (_req: unknown, items: unknown[]) => ({
      items,
      perVisitor: false,
      currency: 'NGN',
      locale: 'en-NG',
    }));
    trackEventMock.mockResolvedValue(undefined);
    recordMeasurementMock.mockResolvedValue(null);
  });

  it('validates and forwards shared marketplace filters and returns the unified envelope', async () => {
    const req = { query: { q: 'plumber', entityType: 'service', city: 'Abuja', minPrice: '2500', maxPrice: '80000', minRating: '4.2', vendorType: 'SERVICE', availableOnly: 'true', tags: 'urgent,verified' }, user: { userId: 23 }, ip: '127.0.0.1' } as unknown as Request;
    const json = vi.fn();
    const res = { status: vi.fn().mockReturnThis(), setHeader: vi.fn(), json } as unknown as Response;
    const next = vi.fn() as unknown as NextFunction;

    await unifiedSearch(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
    expect(searchUnifiedMock).toHaveBeenCalledWith(expect.objectContaining({
      q: 'plumber', entityType: 'service', city: 'Abuja', minPrice: 2500, maxPrice: 80000,
      minRating: 4.2, vendorType: 'SERVICE', availableOnly: true, tags: ['urgent', 'verified'],
    }));
    expect(localizePricedItemsMock).toHaveBeenCalledWith(req, expect.any(Array), { ignoreQueryOverrides: true });
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: expect.objectContaining({ services: [] }) }));
  });

  it('keeps country names and ISO-like currency filters out of visitor localization', async () => {
    const req = { query: { q: 'laptop', country: 'Nigeria', state: 'Kano', city: 'Kano', currency: 'XYZ' }, user: { userId: 23 }, ip: '127.0.0.1' } as unknown as Request;
    const res = { status: vi.fn().mockReturnThis(), setHeader: vi.fn(), json: vi.fn() } as unknown as Response;
    const next = vi.fn() as unknown as NextFunction;

    await unifiedSearch(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(searchUnifiedMock).toHaveBeenCalledWith(expect.objectContaining({ q: 'laptop', country: 'Nigeria', state: 'Kano', city: 'Kano', currency: 'XYZ' }));
    expect(localizePricedItemsMock).toHaveBeenCalledWith(req, expect.any(Array), { ignoreQueryOverrides: true });
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });

  it('applies the same filter/localization separation to the legacy text-search endpoint', async () => {
    const req = { query: { q: 'laptop', country: 'Nigeria', currency: 'XYZ' }, user: { userId: 23 }, ip: '127.0.0.1' } as unknown as Request;
    const res = { status: vi.fn().mockReturnThis(), setHeader: vi.fn(), json: vi.fn() } as unknown as Response;
    const next = vi.fn() as unknown as NextFunction;

    await search(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(searchProductsMock).toHaveBeenCalledWith(expect.objectContaining({ q: 'laptop', country: 'Nigeria', currency: 'XYZ' }));
    expect(localizePricedItemsMock).toHaveBeenCalledWith(req, [], { ignoreQueryOverrides: true });
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: [] }));
  });

  it('rejects invalid filter values before invoking the search service', async () => {
    const req = { query: { q: 'laptop', minRating: '7', entityType: 'private' }, ip: '127.0.0.1' } as unknown as Request;
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response;
    const next = vi.fn() as unknown as NextFunction;

    await unifiedSearch(req, res, next);

    expect(searchUnifiedMock).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

const { searchUnifiedMock, trackEventMock, recordMeasurementMock } = vi.hoisted(() => ({
  searchUnifiedMock: vi.fn(),
  trackEventMock: vi.fn(),
  recordMeasurementMock: vi.fn(),
}));

vi.mock('../src/services/search.service.js', () => ({ searchUnified: searchUnifiedMock }));
vi.mock('../src/services/analytics.service.js', () => ({ trackEvent: trackEventMock }));
vi.mock('../src/services/searchMeasurement.service.js', () => ({ recordSearchMeasurement: recordMeasurementMock }));

import { unifiedSearch } from '../src/controllers/search.controller.js';

describe('unified search HTTP contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchUnifiedMock.mockResolvedValue({
      query: 'plumber', products: [], services: [], vendors: [],
      meta: { products: { page: 1, limit: 24, total: 0, totalPages: 0 }, services: { page: 1, limit: 24, total: 0, totalPages: 0 }, total: 0 },
    });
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
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: expect.objectContaining({ services: [] }) }));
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

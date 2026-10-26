import { describe, expect, it } from 'vitest';
import {
  normalizeBrowsingHistoryIds,
  recommendableProductWhere,
  scoreBrowsingHistoryCandidate,
} from '../src/services/browsingHistoryRecommendation.service.js';

/**
 * Home rail contract:
 *  - only real catalogue/history signals may influence ranking, and
 *  - only live, in-stock listings from active, approved vendors are eligible.
 */

const baseProduct = {
  vendor_id: 10,
  category_id: 3,
  price: '18500',
  average_rating: '4.5',
  rating_count: 12,
  sales_count: 8,
};

describe('recommendableProductWhere', () => {
  it('requires a live listing with stock and an active, approved vendor', () => {
    expect(recommendableProductWhere()).toEqual({
      status: 'ACTIVE',
      stock: { gt: 0 },
      vendor: {
        is: {
          account_status: 'ACTIVE',
          vendor_profile: { isNot: null },
        },
      },
    });
  });
});

describe('normalizeBrowsingHistoryIds', () => {
  it('keeps positive, unique ids in recency order and drops invalid input', () => {
    expect(normalizeBrowsingHistoryIds([4, 4, -1, 0, '7', 2.5, 9])).toEqual([4, 7, 9]);
  });

  it('bounds the history to 24 ids by default and respects a smaller limit', () => {
    const ids = Array.from({ length: 40 }, (_, index) => index + 1);
    expect(normalizeBrowsingHistoryIds(ids)).toHaveLength(24);
    expect(normalizeBrowsingHistoryIds(ids, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('returns an empty list for non-array input', () => {
    expect(normalizeBrowsingHistoryIds(undefined)).toEqual([]);
    expect(normalizeBrowsingHistoryIds('12')).toEqual([]);
  });
});

describe('scoreBrowsingHistoryCandidate', () => {
  const popularityOnly = scoreBrowsingHistoryCandidate(baseProduct, {});

  it('ranks co-view evidence above category affinity, preferences and plain popularity', () => {
    const coView = scoreBrowsingHistoryCandidate(baseProduct, { coViewCount: 3 });
    const affinity = scoreBrowsingHistoryCandidate(baseProduct, { categoryAffinity: 2 });
    const preferred = scoreBrowsingHistoryCandidate(baseProduct, { preferences: { categoryIds: [3] } });

    expect(coView).toBeGreaterThan(affinity);
    expect(affinity).toBeGreaterThan(preferred);
    expect(preferred).toBeGreaterThan(popularityOnly);
  });

  it('prefers similar products from another vendor over the vendor already browsed', () => {
    const viewedVendors = new Set([10]);
    const sameVendor = scoreBrowsingHistoryCandidate(baseProduct, { categoryAffinity: 1, viewedVendorIds: viewedVendors });
    const otherVendor = scoreBrowsingHistoryCandidate({ ...baseProduct, vendor_id: 11 }, { categoryAffinity: 1, viewedVendorIds: viewedVendors });
    expect(otherVendor).toBeGreaterThan(sameVendor);
  });

  it('uses only the product\'s real signals — identical rows score identically', () => {
    expect(scoreBrowsingHistoryCandidate(baseProduct, { coViewCount: 2 })).toBe(
      scoreBrowsingHistoryCandidate({ ...baseProduct }, { coViewCount: 2 }),
    );
  });

  it('tolerates missing rating/price values without inventing popularity', () => {
    const empty = { vendor_id: 1, category_id: null, price: '0', average_rating: '0', rating_count: 0, sales_count: 0 };
    expect(scoreBrowsingHistoryCandidate(empty, {})).toBe(0);
  });
});

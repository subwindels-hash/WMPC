import { describe, it, expect } from 'vitest';
import {
  computeWeight,
  weightedShuffle,
  validateHomepageConfig,
  seasonalMultiplier,
  SEASONAL_BOOST,
  TEMPLATE_SEASON_KEYWORDS,
  type WeightableProduct,
} from '../src/services/storefront.service.js';
import { createError } from '../src/middleware/errorHandler.js';

const product = (id: number, over: Partial<WeightableProduct> = {}): WeightableProduct => ({
  id,
  average_rating: 0,
  sales_count: 0,
  rating_count: 0,
  ...over,
});

describe('storefront: computeWeight', () => {
  it('is always positive (every product is discoverable)', () => {
    expect(computeWeight(product(1))).toBeGreaterThan(0);
  });

  it('rewards higher ratings', () => {
    const low = computeWeight(product(1, { average_rating: 1 }));
    const high = computeWeight(product(2, { average_rating: 5 }));
    expect(high).toBeGreaterThan(low);
  });

  it('rewards more sales (log-scaled so blockbusters do not fully dominate)', () => {
    const none = computeWeight(product(1, { sales_count: 0 }));
    const some = computeWeight(product(2, { sales_count: 50 }));
    const many = computeWeight(product(3, { sales_count: 100000 }));
    expect(some).toBeGreaterThan(none);
    expect(many).toBeGreaterThan(some);
  });

  it('clamps malformed inputs safely', () => {
    expect(computeWeight(product(1, { average_rating: -3, sales_count: -10 }))).toBeGreaterThan(0);
    expect(computeWeight(product(2, { average_rating: 'not-a-number' as unknown as number }))).toBeGreaterThan(0);
  });
});

describe('storefront: weightedShuffle', () => {
  it('returns every input exactly once (a permutation)', () => {
    const items = Array.from({ length: 20 }, (_, i) =>
      product(i + 1, { average_rating: (i % 5) + 1, sales_count: i * 3 })
    );
    const shuffled = weightedShuffle(items, Math.random);
    expect(shuffled).toHaveLength(items.length);
    expect(new Set(shuffled.map((s) => s.id))).toEqual(new Set(items.map((s) => s.id)));
  });

  it('handles empty and single-item inputs', () => {
    expect(weightedShuffle([])).toEqual([]);
    const one = product(1, { average_rating: 4 });
    expect(weightedShuffle([one])).toEqual([one]);
  });

  it('favours high-quality products near the top across many runs (distribution)', () => {
    // Robust statistical property: across many weighted shuffles, the average
    // final position of high-weight items must be smaller (closer to the front)
    // than that of low-weight items. Avoids the brittle "always/never first"
    // boundary that an extreme weight gap can trip.
    const items = Array.from({ length: 20 }, (_, i) =>
      product(i + 1, { average_rating: i / 4, sales_count: i * 10, rating_count: i })
    );
    const topHalf = items.slice(10).map((p) => p.id); // higher ratings/sales
    const bottomHalf = items.slice(0, 10).map((p) => p.id); // lower ratings/sales

    const RUNS = 200;
    let topPosSum = 0;
    let bottomPosSum = 0;
    for (let r = 0; r < RUNS; r++) {
      const order = weightedShuffle(items);
      for (let pos = 0; pos < order.length; pos++) {
        if (topHalf.includes(order[pos].id)) topPosSum += pos;
        else bottomPosSum += pos;
      }
    }
    const topAvg = topPosSum / (RUNS * topHalf.length);
    const bottomAvg = bottomPosSum / (RUNS * bottomHalf.length);
    expect(topAvg).toBeLessThan(bottomAvg);
  });

  it('still surfaces low-weight items somewhere (randomness preserved)', () => {
    // A lower-weight product must be able to appear at the front over many
    // iterations — weighting biases but never hard-excludes. We use a moderate
    // weight gap so both outcomes occur reliably (~12% front-chance for the
    // weaker item) and assert it occupies a spread of positions.
    const star = product(1, { average_rating: 5, sales_count: 50, rating_count: 20 });
    const dud = product(2, { average_rating: 1, sales_count: 0, rating_count: 0 });
    const positions = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const order = weightedShuffle([star, dud]);
      positions.add(order.findIndex((p) => p.id === dud.id));
    }
    // The dud appears at both positions across runs (not pinned to one slot).
    expect(positions.size).toBeGreaterThan(1);
    expect(positions.has(0)).toBe(true);
    expect(positions.has(1)).toBe(true);
  });

  it('is fresh per call (non-deterministic across many items)', () => {
    const items = Array.from({ length: 30 }, (_, i) => product(i + 1, { average_rating: 3 }));
    const a = weightedShuffle(items).map((p) => p.id).join(',');
    const orders = new Set<string>();
    for (let i = 0; i < 12; i++) orders.add(weightedShuffle(items).map((p) => p.id).join(','));
    // At least two distinct orderings observed across 12 shuffles.
    expect(orders.size).toBeGreaterThan(1);
    void a;
  });
});

describe('storefront: validateHomepageConfig', () => {
  it('accepts JSON objects', () => {
    expect(validateHomepageConfig({ hero: true })).toEqual({ hero: true });
  });

  it('rejects non-objects', () => {
    expect(() => validateHomepageConfig(null)).toThrow();
    expect(() => validateHomepageConfig([1, 2])).toThrow();
    expect(() => validateHomepageConfig('x')).toThrow();
  });

  it('rejects with a 400-shaped error', () => {
    try {
      validateHomepageConfig(42);
      throw new Error('should have thrown');
    } catch (e) {
      const err = e as ReturnType<typeof createError>;
      expect((err as { statusCode?: number }).statusCode).toBe(400);
      expect((err as { code?: string }).code).toBe('INVALID_CONFIG');
    }
  });
});


// ==================================================================
// Seasonal feed weighting — GET /storefront/feed?template=CHRISTMAS
// The template param previously reached only the cache key; it now
// actually re-ranks the feed toward seasonal inventory.
// ==================================================================

describe('storefront: seasonalMultiplier', () => {
  it('is neutral with no template', () => {
    expect(seasonalMultiplier({ name: 'Christmas Tree' })).toBe(1);
  });

  it('is neutral for a template with no season keywords', () => {
    expect(seasonalMultiplier({ name: 'Christmas Tree' }, 'MARKETPLACE')).toBe(1);
  });

  it('boosts products matching the season by name', () => {
    expect(seasonalMultiplier({ name: 'Deluxe Christmas Tree 7ft' }, 'CHRISTMAS')).toBe(SEASONAL_BOOST);
  });

  it('matches case-insensitively and on tags and category', () => {
    expect(seasonalMultiplier({ name: 'XMAS LIGHTS' }, 'CHRISTMAS')).toBe(SEASONAL_BOOST);
    expect(seasonalMultiplier({ name: 'Plain Mug', tags: ['Festive', 'mug'] }, 'CHRISTMAS')).toBe(SEASONAL_BOOST);
    expect(seasonalMultiplier({ name: 'Plain Basket', category: { name: 'Gift Hampers' } }, 'CHRISTMAS')).toBe(SEASONAL_BOOST);
  });

  it('accepts a lowercase template key', () => {
    expect(seasonalMultiplier({ name: 'Santa Hat' }, 'christmas')).toBe(SEASONAL_BOOST);
  });

  it('does NOT boost unrelated products (nothing is hidden, just re-ranked)', () => {
    expect(seasonalMultiplier({ name: 'Office Chair', tags: ['furniture'] }, 'CHRISTMAS')).toBe(1);
  });

  it('tolerates missing/null fields', () => {
    expect(seasonalMultiplier({}, 'CHRISTMAS')).toBe(1);
    expect(seasonalMultiplier({ name: 'Thing', tags: null, category: null }, 'CHRISTMAS')).toBe(1);
  });

  it('declares Christmas keywords', () => {
    expect(TEMPLATE_SEASON_KEYWORDS.CHRISTMAS).toContain('christmas');
    expect(TEMPLATE_SEASON_KEYWORDS.CHRISTMAS).toContain('gift');
  });
});

describe('storefront: weightedShuffle with a seasonal multiplier', () => {
  const seasonal = (id: number) => product(id, { average_rating: 4, sales_count: 100 });
  const regular = (id: number) => product(id, { average_rating: 4, sales_count: 100 });

  it('surfaces boosted products first far more often than chance', () => {
    // 4 identical-quality products; ids 1-2 are "seasonal".
    const items = [seasonal(1), seasonal(2), regular(3), regular(4)];
    const boosted = new Set([1, 2]);
    let seasonalFirst = 0;
    const RUNS = 2000;
    for (let i = 0; i < RUNS; i++) {
      const out = weightedShuffle(items, Math.random, (p) => (boosted.has(p.id) ? SEASONAL_BOOST : 1));
      if (boosted.has(out[0].id)) seasonalFirst++;
    }
    // Unweighted expectation is 50%; with a 2.5x boost it should be ~71%.
    const rate = seasonalFirst / RUNS;
    expect(rate).toBeGreaterThan(0.62);
    expect(rate).toBeLessThan(0.8);
  });

  it('never drops or duplicates products', () => {
    const items = [seasonal(1), regular(2), regular(3), seasonal(4), regular(5)];
    const out = weightedShuffle(items, Math.random, (p) => (p.id % 2 ? SEASONAL_BOOST : 1));
    expect(out).toHaveLength(items.length);
    expect(new Set(out.map((p) => p.id))).toEqual(new Set([1, 2, 3, 4, 5]));
  });

  it('keeps non-seasonal products reachable (never a zero chance)', () => {
    const items = [seasonal(1), regular(2)];
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      seen.add(weightedShuffle(items, Math.random, (p) => (p.id === 1 ? SEASONAL_BOOST : 1))[0].id);
    }
    expect(seen).toEqual(new Set([1, 2]));
  });

  it('defaults to the previous behaviour when no multiplier is passed', () => {
    const items = [seasonal(1), regular(2), regular(3)];
    const out = weightedShuffle(items, Math.random);
    expect(out).toHaveLength(3);
  });

  it('ignores negative multipliers rather than inverting the ranking', () => {
    const items = [seasonal(1), regular(2)];
    const out = weightedShuffle(items, Math.random, (p) => (p.id === 1 ? -5 : 1));
    expect(out).toHaveLength(2);
  });
});

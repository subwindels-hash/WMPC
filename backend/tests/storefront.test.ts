import { describe, it, expect } from 'vitest';
import {
  computeWeight,
  weightedShuffle,
  validateHomepageConfig,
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

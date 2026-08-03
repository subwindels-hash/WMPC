import { describe, it, expect } from 'vitest';
import { scoreCoOccurrences } from '../src/services/storefront.service.js';

describe('recommendations: co-occurrence scoring', () => {
  it('counts frequencies and sorts descending', () => {
    const scored = scoreCoOccurrences([1, 2, 1, 3, 1, 2, 3, 3, 3]);
    expect(scored[0]).toEqual({ productId: 3, score: 4 });
    expect(scored[1]).toEqual({ productId: 1, score: 3 });
    expect(scored[2]).toEqual({ productId: 2, score: 2 });
  });

  it('handles empty input', () => {
    expect(scoreCoOccurrences([])).toEqual([]);
  });

  it('deduplicates ids correctly', () => {
    const scored = scoreCoOccurrences([5, 5, 5]);
    expect(scored).toHaveLength(1);
    expect(scored[0]).toEqual({ productId: 5, score: 3 });
  });

  it('preserves stable ordering for ties (insertion order)', () => {
    const scored = scoreCoOccurrences([7, 8, 7, 8]);
    // Both have score 2; 7 appeared first → sorts ahead in a stable sort.
    expect(scored.map((s) => s.productId)).toEqual([7, 8]);
  });
});

describe('recommendations: weighted shuffle (regression from Session 4)', () => {
  it('computeWeight is still exported and positive', async () => {
    const { computeWeight, weightedShuffle } = await import('../src/services/storefront.service.js');
    expect(computeWeight({ id: 1, average_rating: 5, sales_count: 10 })).toBeGreaterThan(0);
    const out = weightedShuffle([{ id: 1, average_rating: 3, sales_count: 0 }]);
    expect(out).toHaveLength(1);
  });
});

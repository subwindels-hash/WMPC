import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearCompareProducts,
  getCompareIds,
  removeCompareProduct,
  setCompareProducts,
  toggleCompareProduct,
} from '@/lib/compareStore';

describe('Side-by-Side Product Compare Store', () => {
  beforeEach(() => {
    clearCompareProducts();
  });

  it('adds, toggles, removes, and enforces a 4-product comparison cap', () => {
    expect(getCompareIds()).toEqual([]);

    for (let i = 1; i <= 4; i += 1) {
      const res = toggleCompareProduct(i);
      expect(res.added).toBe(true);
      expect(res.maxedOut).toBe(false);
      expect(getCompareIds()).toContain(i);
    }

    expect(getCompareIds()).toHaveLength(4);

    const fifth = toggleCompareProduct(99);
    expect(fifth.added).toBe(false);
    expect(fifth.maxedOut).toBe(true);
    expect(getCompareIds()).toHaveLength(4);

    const toggledOff = toggleCompareProduct(2);
    expect(toggledOff.added).toBe(false);
    expect(getCompareIds()).toEqual([1, 3, 4]);

    removeCompareProduct(1);
    expect(getCompareIds()).toEqual([3, 4]);

    clearCompareProducts();
    expect(getCompareIds()).toEqual([]);
  });

  it('hydrates shareable URL compare lists while deduplicating and clamping to 4 items', () => {
    const hydrated = setCompareProducts([10, 10, -5, 0, 22, 33, 44, 55]);
    expect(hydrated).toEqual([10, 22, 33, 44]);
    expect(getCompareIds()).toEqual([10, 22, 33, 44]);
  });
});

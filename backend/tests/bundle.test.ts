import { describe, it, expect } from 'vitest';
import { bundleSavings, itemsTotal } from '../src/services/bundle.service.js';

describe('bundles: savings math', () => {
  it('bundleSavings = itemsTotal - bundlePrice (floored, never negative)', () => {
    expect(bundleSavings(1500, 1200)).toBe(300);
    expect(bundleSavings(1000, 1000)).toBe(0);
    expect(bundleSavings(800, 1000)).toBe(0); // no negative savings
    expect(bundleSavings(999.99, 749.99)).toBe(250);
  });

  it('itemsTotal sums quantity * unit price', () => {
    expect(itemsTotal([
      { quantity: 2, product: { price: 500 } },
      { quantity: 1, product: { price: 1000 } },
    ])).toBe(2000);
  });

  it('itemsTotal handles empty + string prices', () => {
    expect(itemsTotal([])).toBe(0);
    expect(itemsTotal([{ quantity: 3, product: { price: '250' } }])).toBe(750);
  });
});

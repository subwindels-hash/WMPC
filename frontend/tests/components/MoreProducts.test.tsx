import { describe, expect, it } from 'vitest';
import { newestProducts } from '@/components/marketplace-home/MoreProducts';
import type { Product } from '@/types/product.types';

const base = (over: Partial<Product>): Product => ({ id: 1, name: 'P', created_at: '2025-01-01T00:00:00Z', ...over } as Product);

describe('newestProducts', () => {
  it('orders products newest first and caps the list', () => {
    const products = [
      base({ id: 1, created_at: '2025-01-01T00:00:00Z' }),
      base({ id: 2, created_at: '2026-10-10T00:00:00Z' }),
      base({ id: 3, created_at: '2026-01-01T00:00:00Z' }),
    ];
    expect(newestProducts(products).map(p => p.id)).toEqual([2, 3, 1]);
    expect(newestProducts(products, 2).map(p => p.id)).toEqual([2, 3]);
  });

  it('does not mutate the input and tolerates a missing date', () => {
    const products = [base({ id: 1, created_at: undefined as never }), base({ id: 2 })];
    expect(newestProducts(products).map(p => p.id)).toEqual([2, 1]);
    expect(products.map(p => p.id)).toEqual([1, 2]);
  });
});

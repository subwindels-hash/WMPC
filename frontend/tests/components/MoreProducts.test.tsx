import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { newestProducts } from '@/components/marketplace-home/MoreProducts';
import { pickProductsForYou } from '@/components/marketplace-home/ProductPickForYou';
import { shuffleProducts } from '@/lib/shuffleProducts';
import type { Product } from '@/types/product.types';

const base = (over: Partial<Product>): Product => ({
  id: 1,
  name: 'P',
  created_at: '2025-01-01T00:00:00Z',
  average_rating: '0',
  sales_count: 0,
  rating_count: 0,
  ...over,
} as Product);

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

describe('pickProductsForYou', () => {
  it('orders products by rating, then sales, then review count and caps the list', () => {
    const products = [
      base({ id: 1, average_rating: '4.2', sales_count: 50, rating_count: 10 }),
      base({ id: 2, average_rating: '4.9', sales_count: 12, rating_count: 5 }),
      base({ id: 3, average_rating: '4.9', sales_count: 40, rating_count: 8 }),
      base({ id: 4, average_rating: '4.2', sales_count: 50, rating_count: 25 }),
    ];
    expect(pickProductsForYou(products).map(p => p.id)).toEqual([3, 2, 4, 1]);
    expect(pickProductsForYou(products, 2).map(p => p.id)).toEqual([3, 2]);
  });

  it('does not mutate the input array', () => {
    const products = [
      base({ id: 1, average_rating: '3.5' }),
      base({ id: 2, average_rating: '4.8' }),
    ];
    expect(pickProductsForYou(products).map(p => p.id)).toEqual([2, 1]);
    expect(products.map(p => p.id)).toEqual([1, 2]);
  });

  it('places Product pick for you directly above More products to explore on MarketplaceHome', () => {
    const home = fs.readFileSync(
      path.resolve('src/components/marketplace-home/MarketplaceHome.tsx'),
      'utf8',
    );
    const featuredIdx = home.indexOf('<FeaturedProducts');
    const pickIdx = home.indexOf('<ProductPickForYou');
    const moreIdx = home.indexOf('<MoreProducts');
    expect(featuredIdx).toBeGreaterThan(-1);
    expect(pickIdx).toBeGreaterThan(featuredIdx);
    expect(moreIdx).toBeGreaterThan(pickIdx);
  });
});

describe('shuffleProducts', () => {
  it('returns a permutation without mutating the input and produces fresh orderings across refreshes', () => {
    const items = Array.from({ length: 12 }, (_, idx) => base({ id: idx + 1 }));
    const originalIds = items.map(item => item.id);
    const seenOrders = new Set<string>();
    for (let run = 0; run < 12; run++) {
      const shuffled = shuffleProducts(items);
      expect(shuffled).toHaveLength(items.length);
      expect(new Set(shuffled.map(item => item.id))).toEqual(new Set(originalIds));
      seenOrders.add(shuffled.map(item => item.id).join(','));
    }
    expect(items.map(item => item.id)).toEqual(originalIds);
    expect(seenOrders.size).toBeGreaterThan(1);
  });
});

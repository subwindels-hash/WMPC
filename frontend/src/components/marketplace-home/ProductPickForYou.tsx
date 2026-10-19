'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { shuffleProducts } from '@/lib/shuffleProducts';
import type { Product } from '@/types/product.types';
import { MarketplaceProductCard, ProductSkeletons } from './FeaturedMarketplace';

const MAX_PRODUCTS = 12;

/**
 * Ranks marketplace products for the "Product pick for you" rail using only
 * real catalog signals (average_rating, sales_count, rating_count). Never
 * mutates the input array or invents fields.
 */
export function pickProductsForYou(products: Product[], limit = MAX_PRODUCTS): Product[] {
  return [...products]
    .sort((a, b) => {
      const ratingDiff = (Number(b.average_rating) || 0) - (Number(a.average_rating) || 0);
      if (ratingDiff !== 0) return ratingDiff;
      const salesDiff = (Number(b.sales_count) || 0) - (Number(a.sales_count) || 0);
      if (salesDiff !== 0) return salesDiff;
      return (Number(b.rating_count) || 0) - (Number(a.rating_count) || 0);
    })
    .slice(0, limit);
}

export default function ProductPickForYou({ products, loading }: { products: Product[]; loading: boolean }) {
  const isAuthenticated = useIsAuthenticated();
  const [personalized, setPersonalized] = useState<Product[] | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });

  useEffect(() => {
    if (!isAuthenticated) {
      setPersonalized(null);
      return;
    }
    let cancelled = false;
    api
      .get('/storefront/recommendations/personalized', { params: { limit: MAX_PRODUCTS } })
      .then(res => {
        if (cancelled) return;
        const data = res.data?.data;
        setPersonalized(Array.isArray(data) && data.length > 0 ? (data as Product[]) : null);
      })
      .catch(() => {
        if (!cancelled) setPersonalized(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const items = useMemo(
    () => shuffleProducts(personalized && personalized.length > 0 ? personalized : pickProductsForYou(products, products.length)).slice(0, MAX_PRODUCTS),
    [personalized, products],
  );

  return (
    <section aria-labelledby="product-pick-for-you-heading" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 id="product-pick-for-you-heading" className="text-sm font-extrabold text-slate-900">Product pick for you</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {isAuthenticated && personalized ? 'Personal picks based on your marketplace activity.' : 'Top-rated and popular picks from the marketplace.'}
          </p>
        </div>
        <Link href="/products" className="text-[10px] font-bold text-primary-700">View all →</Link>
      </div>

      {loading ? (
        <ProductSkeletons />
      ) : items.length ? (
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Scroll product picks left" onClick={() => scroll(-1)} className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 hover:border-primary-300 sm:flex">‹</button>
          <div ref={railRef} className="flex min-w-0 flex-1 flex-nowrap snap-x gap-2 overflow-x-auto pb-2">
            {items.map(product => (
              <div key={product.id} className="w-[158px] shrink-0 snap-start">
                <MarketplaceProductCard product={product} />
              </div>
            ))}
          </div>
          <button type="button" aria-label="Scroll product picks right" onClick={() => scroll(1)} className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 hover:border-primary-300 sm:flex">›</button>
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 py-12 text-center">
          <p className="text-xs font-bold text-slate-700">No picks yet</p>
          <p className="mt-1 text-[10px] text-slate-500">Published marketplace products will appear here.</p>
        </div>
      )}
    </section>
  );
}

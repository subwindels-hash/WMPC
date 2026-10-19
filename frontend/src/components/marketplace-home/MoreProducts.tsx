'use client';

import { useMemo, useRef } from 'react';
import Link from 'next/link';
import { shuffleProducts } from '@/lib/shuffleProducts';
import type { Product } from '@/types/product.types';
import { MarketplaceProductCard, ProductSkeletons } from './FeaturedMarketplace';

const MAX_PRODUCTS = 12;

/** Newest published products first. Uses only real `created_at` values; nothing is invented. */
export function newestProducts(products: Product[], limit = MAX_PRODUCTS): Product[] {
  return [...products]
    .sort((a, b) => (Date.parse(b.created_at ?? '') || 0) - (Date.parse(a.created_at ?? '') || 0))
    .slice(0, limit);
}

export default function MoreProducts({ products, loading }: { products: Product[]; loading: boolean }) {
  const items = useMemo(() => shuffleProducts(newestProducts(products, products.length)).slice(0, MAX_PRODUCTS), [products]);
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });

  return (
    <section aria-labelledby="more-products-heading" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 id="more-products-heading" className="text-sm font-extrabold text-slate-900">More products to explore</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Newly added on the marketplace.</p>
        </div>
        <Link href="/products" className="text-[10px] font-bold text-primary-700">View all →</Link>
      </div>

      {loading ? (
        <ProductSkeletons />
      ) : items.length ? (
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Scroll more products left" onClick={() => scroll(-1)} className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 hover:border-primary-300 sm:flex">‹</button>
          <div ref={railRef} className="flex min-w-0 flex-1 flex-nowrap snap-x gap-2 overflow-x-auto pb-2">
            {items.map(product => (
              <div key={product.id} className="w-[158px] shrink-0 snap-start">
                <MarketplaceProductCard product={product} />
              </div>
            ))}
          </div>
          <button type="button" aria-label="Scroll more products right" onClick={() => scroll(1)} className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 hover:border-primary-300 sm:flex">›</button>
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 py-12 text-center">
          <p className="text-xs font-bold text-slate-700">No products yet</p>
          <p className="mt-1 text-[10px] text-slate-500">Published marketplace products will appear here.</p>
        </div>
      )}
    </section>
  );
}

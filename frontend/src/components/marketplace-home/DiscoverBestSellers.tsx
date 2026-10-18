'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { Product } from '@/types/product.types';
import { MarketplaceProductCard, ProductSkeletons } from './FeaturedMarketplace';

export type CatalogSelectionKey = 'business' | 'bestSellers' | 'newArrivals' | 'deals' | 'verified';

const SELECTIONS: { key: CatalogSelectionKey; label: string }[] = [
  { key: 'business', label: 'For your business' },
  { key: 'bestSellers', label: 'Best sellers' },
  { key: 'newArrivals', label: 'New arrivals' },
  { key: 'deals', label: 'Deals' },
  { key: 'verified', label: 'Verified vendors' },
];

const NEW_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const BUSINESS_TAGS = ['business', 'wholesale', 'bulk', 'b2b'];

/** Selections are derived only from real product fields; nothing is invented. */
export function selectCatalogProducts(products: Product[], selection: CatalogSelectionKey, now = Date.now()): Product[] {
  switch (selection) {
    case 'business':
      return products.filter(p => (p.tags ?? []).some(t => BUSINESS_TAGS.includes(String(t).toLowerCase())));
    case 'bestSellers':
      return products.filter(p => p.sales_count > 0).sort((a, b) => b.sales_count - a.sales_count);
    case 'newArrivals':
      return products
        .filter(p => p.created_at && now - new Date(p.created_at).getTime() <= NEW_WINDOW_MS)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    case 'deals':
      return products.filter(p => p.flash_sale != null || (p.display_price != null && Number(p.display_price) < Number(p.price)));
    case 'verified':
      return products.filter(p => p.vendor?.vendor_profile?.is_verified === true);
  }
}

export default function DiscoverBestSellers({ products, loading }: { products: Product[]; loading: boolean }) {
  const [selection, setSelection] = useState<CatalogSelectionKey>('bestSellers');
  const items = useMemo(() => selectCatalogProducts(products, selection), [products, selection]);

  return (
    <section aria-labelledby="discover-best-sellers-heading" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 id="discover-best-sellers-heading" className="text-sm font-extrabold text-slate-900">Discover your next best seller</h2>
        <Link href="/products" className="whitespace-nowrap text-[10px] font-bold text-primary-700">View all →</Link>
      </div>
      <p className="mb-3 text-[10px] text-slate-500">Explore this catalog selection.</p>

      <div role="tablist" aria-label="Catalog selections" className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
        {SELECTIONS.map(s => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={selection === s.key}
            onClick={() => setSelection(s.key)}
            className={`whitespace-nowrap rounded-full border px-3 py-1 text-[10px] font-bold transition ${
              selection === s.key ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-primary-300'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {loading ? (
        <ProductSkeletons />
      ) : items.length ? (
        <div className="flex snap-x gap-2 overflow-x-auto pb-2 sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-6">
          {items.slice(0, 6).map(product => <MarketplaceProductCard key={product.id} product={product} />)}
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 py-12 text-center">
          <p className="text-xs font-bold text-slate-700">No products in this selection yet</p>
          <p className="mt-1 text-[10px] text-slate-500">
            Try another filter or <Link href="/products" className="font-bold text-primary-700">explore the full catalog</Link>.
          </p>
        </div>
      )}
    </section>
  );
}

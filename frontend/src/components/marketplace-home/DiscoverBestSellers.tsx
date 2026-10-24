'use client';

import { useMemo, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { shuffleProducts } from '@/lib/shuffleProducts';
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
const MAX_PRODUCTS = 12;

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

function ScrollButton({ direction, label, onClick }: { direction: 'left' | 'right'; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 hover:border-primary-300 sm:flex"
    >
      {direction === 'left' ? '‹' : '›'}
    </button>
  );
}

export default function DiscoverBestSellers({ products, loading }: { products: Product[]; loading: boolean }) {
  const [selection, setSelection] = useState<CatalogSelectionKey>('bestSellers');
  const items = useMemo(() => shuffleProducts(selectCatalogProducts(products, selection)), [products, selection]);
  const tabsRef = useRef<HTMLDivElement>(null);
  const productsRef = useRef<HTMLDivElement>(null);

  const scroll = (ref: RefObject<HTMLDivElement | null>, direction: -1 | 1, step: number) => {
    ref.current?.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <section aria-labelledby="discover-best-sellers-heading" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between"><div><h2 id="discover-best-sellers-heading" className="text-sm font-extrabold text-slate-900">Discover your next best seller</h2><p className="mt-0.5 text-[10px] text-slate-500">Explore this catalog selection.</p></div><Link href="/products" className="text-[10px] font-bold text-primary-700">View all →</Link></div>

      <div className="mb-3 flex items-center gap-1">
        <ScrollButton direction="left" label="Scroll selections left" onClick={() => scroll(tabsRef, -1, 160)} />
        <div ref={tabsRef} role="tablist" aria-label="Catalog selections" className="flex min-w-0 flex-1 flex-nowrap gap-1.5 overflow-x-auto pb-1">
          {SELECTIONS.map(s => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={selection === s.key}
              onClick={() => setSelection(s.key)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-[10px] font-bold transition ${
                selection === s.key ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-primary-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <ScrollButton direction="right" label="Scroll selections right" onClick={() => scroll(tabsRef, 1, 160)} />
      </div>

      {loading ? (
        <ProductSkeletons />
      ) : items.length ? (
        <div className="flex items-center gap-1">
          <ScrollButton direction="left" label="Scroll products left" onClick={() => scroll(productsRef, -1, 320)} />
          <div ref={productsRef} className="flex min-w-0 flex-1 flex-nowrap snap-x gap-2 overflow-x-auto pb-2">
            {items.slice(0, MAX_PRODUCTS).map(product => (
              <div key={product.id} className="w-[158px] shrink-0 snap-start">
                <MarketplaceProductCard product={product} />
              </div>
            ))}
          </div>
          <ScrollButton direction="right" label="Scroll products right" onClick={() => scroll(productsRef, 1, 320)} />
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

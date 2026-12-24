'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import MarketplaceIcon from './MarketplaceIcon';
import { formatNaira } from '@/lib/constants';
import { shuffleProducts } from '@/lib/shuffleProducts';
import type { Product } from '@/types/product.types';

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
const SKELETON_COUNT = 6;

/** Card width drives the circle diameter (the tile image area is aspect-square). */
const CARD_WIDTH = 'w-[144px] sm:w-[168px] lg:w-[200px]';

/** Selections are derived only from real product fields; nothing is invented. */
export function selectCatalogProducts(products: Product[], selection: CatalogSelectionKey, now = Date.now()): Product[] {
  switch (selection) {
    case 'business':
      return products.filter(p => (p.tags ?? []).some(t => BUSINESS_TAGS.includes(String(t).toLowerCase())));
    case 'bestSellers': {
      // Rank by real sales first. Fresh catalogues have no sales yet, so fall
      // back through the catalogue's own best-seller flag, then featured picks
      // padded with the rest of the catalogue so the rail fills up to the
      // display cap — always real products from the feed, never samples.
      const ranked = products.filter(p => p.sales_count > 0).sort((a, b) => b.sales_count - a.sales_count);
      if (ranked.length) return ranked;
      const flagged = products.filter(p => p.is_best_seller === true);
      if (flagged.length) return flagged;
      const featured = products.filter(p => p.is_featured === true);
      if (featured.length) return [...featured, ...products.filter(p => p.is_featured !== true)];
      return products;
    }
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

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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

/**
 * One catalogue product inside a large light-grey circle, with the product
 * name, price (and discounted original price when applicable) and rating
 * underneath — the circular presentation from the "Shop deals by category"
 * reference, but carrying real products from the WMPC catalogue instead of
 * category tiles. The whole tile links to the product's details page.
 */
function CircularProductTile({ product, eager = false }: { product: Product; eager?: boolean }) {
  const image = (product.images as { images?: string[] } | null)?.images?.[0];
  const live = Number.isSafeInteger(product.id) && product.id > 0;
  const href = live ? `/products/${product.id}` : '/products';
  const price = product.display_price ?? Number(product.price);
  const originalPrice = Number(product.price);
  const discounted = Number.isFinite(price) && Number.isFinite(originalPrice) && price < originalPrice;
  const rating = Number(product.average_rating);
  const hasRating = Number.isFinite(rating) && rating > 0;

  return (
    <article className={`group shrink-0 snap-start ${CARD_WIDTH}`}>
      <Link
        href={href}
        aria-label={`View ${product.name}`}
        className="flex flex-col items-center rounded-xl text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <div className="relative aspect-square w-full overflow-hidden rounded-full bg-[#f4f4f5] ring-1 ring-black/5 transition duration-200 group-hover:shadow-md motion-reduce:transition-none">
          {image ? (
            <Image
              src={image}
              alt={product.name}
              fill
              loading={eager ? 'eager' : 'lazy'}
              sizes="(max-width: 640px) 40vw, (max-width: 1024px) 28vw, 200px"
              className="object-contain p-4 transition duration-300 group-hover:scale-105 motion-reduce:transition-none sm:p-5"
            />
          ) : (
            <span aria-hidden="true" className="flex h-full w-full items-center justify-center text-4xl">🛍️</span>
          )}
        </div>

        <h3 className="mt-3 line-clamp-2 min-h-[34px] px-1 text-[13px] font-bold leading-[1.3] text-slate-900 group-hover:text-primary-700">
          {product.name}
          {product.is_demo && (
            <span className="ml-1 align-middle rounded bg-amber-100 px-1 text-[8px] font-bold text-amber-800">DEMO</span>
          )}
        </h3>

        <p className="mt-1 flex flex-wrap items-baseline justify-center gap-x-1.5 px-1">
          <span className="text-[14px] font-black leading-none text-slate-900">{formatNaira(price)}</span>
          {discounted && (
            <span className="text-[11px] font-medium leading-none text-slate-400 line-through">
              {formatNaira(originalPrice)}
            </span>
          )}
        </p>

        {/* Rating row is always rendered (empty when a product has none) so
            every price sits on the same baseline across the rail. */}
        <p className="mt-1 flex min-h-[14px] items-center justify-center gap-1 text-[10px] text-slate-500" aria-label={hasRating ? `Rated ${rating.toFixed(1)} out of 5` : 'No ratings yet'}>
          {hasRating && (
            <>
              <MarketplaceIcon name="star" className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span className="font-bold text-slate-700">{rating.toFixed(1)}</span>
              <span className="text-slate-400">({product.rating_count})</span>
            </>
          )}
        </p>
      </Link>
    </article>
  );
}

function CircularProductSkeletons() {
  return (
    <div role="status" aria-label="Loading products" className="flex gap-3 overflow-hidden">
      {Array.from({ length: SKELETON_COUNT }).map((_, index) => (
        <div key={index} aria-hidden="true" className={`shrink-0 animate-pulse ${CARD_WIDTH}`}>
          <div className="aspect-square w-full rounded-full bg-slate-100" />
          <div className="mx-auto mt-3 h-3 w-4/5 rounded bg-slate-100" />
          <div className="mx-auto mt-2 h-3 w-1/2 rounded bg-slate-100" />
          <div className="mx-auto mt-2 h-3 w-2/5 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export default function DiscoverBestSellers({ products, loading }: { products: Product[]; loading: boolean }) {
  const [selection, setSelection] = useState<CatalogSelectionKey>('bestSellers');
  const items = useMemo(() => shuffleProducts(selectCatalogProducts(products, selection)), [products, selection]);
  const tabsRef = useRef<HTMLDivElement>(null);
  const productsRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const scroll = (ref: RefObject<HTMLDivElement | null>, direction: -1 | 1, step: number) => {
    ref.current?.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const visibleCount = Math.min(items.length, MAX_PRODUCTS);

  const updateScrollability = useCallback(() => {
    const rail = productsRef.current;
    if (!rail) return;
    setCanScrollLeft(rail.scrollLeft > 4);
    setCanScrollRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4);
  }, []);

  useEffect(() => {
    if (loading || !visibleCount) return;
    updateScrollability();
    const rail = productsRef.current;
    if (!rail) return;
    rail.addEventListener('scroll', updateScrollability, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollability) : null;
    observer?.observe(rail);
    window.addEventListener('resize', updateScrollability);
    return () => {
      rail.removeEventListener('scroll', updateScrollability);
      observer?.disconnect();
      window.removeEventListener('resize', updateScrollability);
    };
  }, [loading, visibleCount, updateScrollability]);

  /** One tile plus its gap = one page, so the arrows step exactly one circle. */
  const pageSize = useCallback(() => {
    const rail = productsRef.current;
    const first = rail?.firstElementChild as HTMLElement | null;
    if (!rail || !first) return 0;
    const gap = Number.parseFloat(getComputedStyle(rail).columnGap || '0') || 0;
    return first.getBoundingClientRect().width + gap;
  }, []);

  const scrollRail = useCallback(
    (direction: -1 | 1) => {
      const step = pageSize();
      if (!step) return;
      productsRef.current?.scrollBy({ left: direction * step, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    },
    [pageSize],
  );

  // The reference pins the circular arrows to the section edges, centred on
  // the circles (not on the tile, whose label block hangs below). The label
  // block height is fixed (min-h name + fixed price/rating rows ≈ 84px), so a
  // constant offset from the rail centre lands on the circle centres at every
  // breakpoint.
  const arrowClass =
    'absolute top-[calc(50%-42px)] z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-[0_2px_8px_rgba(15,23,42,0.14)] transition hover:border-primary-400 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-300 disabled:hover:text-slate-700 motion-reduce:transition-none sm:flex';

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
        <CircularProductSkeletons />
      ) : items.length ? (
        <div className="relative">
          {/* The rail is focusable territory for the labelled arrow buttons
              above; every tile is a Tab-reachable link and the browser scrolls
              the container with arrow keys while focus is inside it. */}
          <div
            id="best-seller-rail"
            ref={productsRef}
            role="region"
            aria-label="Best seller products"
            className="catalog-product-rail flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2"
          >
            {items.slice(0, MAX_PRODUCTS).map((product, index) => (
              <CircularProductTile key={product.id} product={product} eager={index < 6} />
            ))}
          </div>
          <button
            type="button"
            onClick={() => scrollRail(-1)}
            disabled={!canScrollLeft}
            aria-label="Scroll products left"
            aria-controls="best-seller-rail"
            className={`${arrowClass} left-0`}
          >
            <MarketplaceIcon name="chevronLeft" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollRail(1)}
            disabled={!canScrollRight}
            aria-label="Scroll products right"
            aria-controls="best-seller-rail"
            className={`${arrowClass} right-0`}
          >
            <MarketplaceIcon name="chevronRight" className="h-4 w-4" />
          </button>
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

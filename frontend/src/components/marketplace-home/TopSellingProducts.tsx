'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import { withoutHomepageHidden } from '@/lib/homeCatalog';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import type { Product } from '@/types/product.types';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';

// ---------------------------------------------------------------------------
// Top selling products — ranked by REAL sales, not by the never-incremented
// products.sales_count column. GET /storefront/top-selling aggregates
// OrderItem quantities across paid/fulfilled orders (PAID → COMPLETED;
// pending carts, cancelled and refunded orders never count) and returns
// ACTIVE products with `rank` + `units_sold` attached.
//
// The homepage rail sits between Popular categories and "Discover your next
// best seller"; "Show all" opens /products/top-selling. Items are compact
// horizontal rows (thumbnail left, details right) per the section design, so
// the rail shows more products per screen than the tall cards do.
// ---------------------------------------------------------------------------

export type TopSellingProduct = Product & { units_sold?: number; rank?: number };

const HOME_LIMIT = 12;

/** Shared fetcher for the homepage rail and the /products/top-selling page. */
export async function fetchTopSellingProducts(
  params: { limit?: number; offset?: number } = {},
): Promise<{ items: TopSellingProduct[]; total: number }> {
  const response = await api.get('/storefront/top-selling', { params });
  const items = Array.isArray(response.data?.data) ? (response.data.data as TopSellingProduct[]) : [];
  const metaTotal = Number(response.data?.meta?.total);
  return { items, total: Number.isFinite(metaTotal) && metaTotal >= items.length ? metaTotal : items.length };
}

function productImage(product: TopSellingProduct) {
  return (product.images as { images?: string[] } | null)?.images?.[0];
}

/** Effective selling price: live flash-sale price, then display price, then list price. */
function effectivePrice(product: TopSellingProduct): number {
  return Number(product.flash_sale?.price ?? product.display_price ?? product.price);
}

export function TopSellingProductItem({ product }: { product: TopSellingProduct }) {
  const original = Number(product.price);
  const effective = effectivePrice(product);
  const discountPercent = original > 0 && Number.isFinite(effective) && effective < original
    ? Math.round(((original - effective) / original) * 100)
    : 0;
  const inStock = Number(product.stock) > 0;
  const image = productImage(product);
  const unitsSold = Number(product.units_sold ?? 0);
  const label = `Top selling number ${product.rank ?? 0}: ${product.name}, ${formatNaira(effective)}${discountPercent > 0 ? `, ${discountPercent}% off` : ''}${inStock ? '' : ', out of stock'}`;
  return (
    <article className="group min-w-0 rounded-xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg">
    <Link
      href={`/products/${product.id}`}
      aria-label={label}
      className="flex min-w-0 items-center gap-3 rounded-xl p-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-700"
    >
      <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-slate-50 to-slate-100 sm:h-20 sm:w-20">
        {image ? (
          <Image src={image} alt="" fill sizes="80px" className="object-contain p-1.5 transition duration-300 group-hover:scale-105" />
        ) : (
          <span className="flex h-full items-center justify-center text-2xl" aria-hidden="true">🛍️</span>
        )}
        {product.rank != null && product.rank > 0 && (
          <span aria-hidden="true" className="absolute left-1 top-1 rounded bg-slate-900/85 px-1 py-0.5 text-[8px] font-black leading-none text-white">#{product.rank}</span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[11px] font-semibold leading-4 text-slate-900">{product.name}</span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-xs font-extrabold text-primary-700">{formatNaira(effective)}</span>
          {discountPercent > 0 && (
            <>
              <span className="text-[9px] text-slate-400 line-through">{formatNaira(original)}</span>
              <span className="rounded bg-rose-600 px-1 py-0.5 text-[8px] font-black leading-none text-white">-{discountPercent}%</span>
            </>
          )}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2">
          {unitsSold > 0 && <span className="text-[9px] font-semibold text-slate-500">{unitsSold.toLocaleString('en-US')} sold</span>}
          {!inStock && <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[8px] font-bold leading-none text-white">OUT OF STOCK</span>}
        </span>
      </span>
    </Link>
    <ProductReactionButtons product={product} className="mx-2 mb-2" />
    </article>
  );
}

function ScrollButton({ direction, label, onClick }: { direction: 'left' | 'right'; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 hover:border-primary-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-700 sm:flex"
    >
      {direction === 'left' ? '‹' : '›'}
    </button>
  );
}

export function TopSellingRowSkeletons({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="flex gap-2 overflow-hidden">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="flex w-[230px] shrink-0 items-center gap-3 rounded-xl border border-slate-200 p-2">
          <div className="h-16 w-16 shrink-0 animate-pulse rounded-lg bg-slate-100" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-2 w-1/2 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TopSellingProducts() {
  const [items, setItems] = useState<TopSellingProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);
  // One fetch on mount, then refresh in place when orders/inventory change —
  // no polling, no repeated queries (same revision pattern as the home hook).
  const salesRevision = useRealtimeRevision('order.', 'product.', 'inventory.');

  const load = useCallback(async () => {
    try {
      const { items: ranked } = await fetchTopSellingProducts({ limit: HOME_LIMIT });
      // Homepage rail only: software/etc. belongs on /software; books stay.
      setItems(withoutHomepageHidden(ranked));
      setFailed(false);
    } catch {
      // Keep whatever rendered last; surface the failure state instead.
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, salesRevision]);

  const scroll = (ref: RefObject<HTMLDivElement | null>, direction: -1 | 1, step: number) => {
    ref.current?.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <section aria-labelledby="top-selling-products-heading" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="top-selling-products-heading" className="text-sm font-extrabold text-slate-900">Top selling products</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Ranked by units sold across paid and delivered orders.</p>
        </div>
        <Link
          href="/products/top-selling"
          className="shrink-0 rounded text-[11px] font-bold text-primary-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-700"
        >
          Show all<span className="sr-only"> top selling products</span>
        </Link>
      </div>

      {loading ? (
        <>
          <p role="status" className="sr-only">Loading top selling products…</p>
          <TopSellingRowSkeletons />
        </>
      ) : failed ? (
        <div role="alert" className="rounded-xl bg-slate-50 py-10 text-center">
          <p className="text-xs font-bold text-slate-700">We could not load top selling products</p>
          <button
            type="button"
            onClick={() => { setLoading(true); void load(); }}
            className="mt-2 rounded-lg border border-primary-700 px-3 py-1.5 text-[10px] font-bold text-primary-700 hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-700"
          >
            Try again
          </button>
        </div>
      ) : items.length ? (
        <div className="flex items-center gap-1">
          <ScrollButton direction="left" label="Scroll top selling products left" onClick={() => scroll(railRef, -1, 320)} />
          <div ref={railRef} className="flex min-w-0 flex-1 flex-nowrap snap-x gap-2 overflow-x-auto pb-2">
            {items.map(product => (
              <div key={product.id} className="w-[230px] shrink-0 snap-start">
                <TopSellingProductItem product={product} />
              </div>
            ))}
          </div>
          <ScrollButton direction="right" label="Scroll top selling products right" onClick={() => scroll(railRef, 1, 320)} />
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 py-10 text-center">
          <p className="text-xs font-bold text-slate-700">No top sellers yet</p>
          <p className="mt-1 text-[10px] text-slate-500">
            Products rank here once paid orders start coming in.{' '}
            <Link href="/products" className="font-bold text-primary-700">Browse the full catalog</Link>.
          </p>
        </div>
      )}
    </section>
  );
}

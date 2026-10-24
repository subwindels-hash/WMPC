'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  fetchTopSellingProducts,
  TopSellingProductItem,
  type TopSellingProduct,
} from '@/components/marketplace-home/TopSellingProducts';

// ---------------------------------------------------------------------------
// /products/top-selling — the Show-all destination for the homepage
// "Top selling products" rail. Same ranked feed (GET /storefront/top-selling),
// paginated with load-more so the sales ranking order is preserved exactly as
// the API returns it. Row items are the shared TopSellingProductItem, so a
// product looks identical on the rail and on this page.
// ---------------------------------------------------------------------------

const PAGE_SIZE = 24;

export default function TopSellingCatalog() {
  const [items, setItems] = useState<TopSellingProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (offset: number) => {
    if (offset === 0) setLoading(true);
    else setLoadingMore(true);
    try {
      const page = await fetchTopSellingProducts({ limit: PAGE_SIZE, offset });
      setTotal(page.total);
      setFailed(false);
      setItems(previous => {
        if (offset === 0) return page.items;
        const seen = new Set(previous.map(item => item.id));
        return [...previous, ...page.items.filter(item => !seen.has(item.id))];
      });
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void load(0);
  }, [load]);

  if (loading) {
    return (
      <div aria-busy="true">
        <p role="status" className="mb-3 text-xs text-neutral-600">Loading top selling products…</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2">
              <div className="h-16 w-16 shrink-0 animate-pulse rounded-lg bg-slate-100" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (failed && items.length === 0) {
    return (
      <div role="alert" className="rounded-xl border border-slate-200 bg-white py-14 text-center">
        <p className="text-sm font-bold text-slate-800">We could not load top selling products</p>
        <p className="mt-1 text-xs text-slate-500">Check your connection and try again.</p>
        <button
          type="button"
          onClick={() => void load(0)}
          className="mt-4 rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-700"
        >
          Try again
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white py-14 text-center">
        <p className="text-sm font-bold text-slate-800">No top sellers yet</p>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
          Products rank here once paid orders start coming in. Meanwhile,{' '}
          <Link href="/products" className="font-bold text-primary-700">browse the full catalog</Link>.
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-3 text-xs text-neutral-600">
        Showing <strong>{items.length}</strong> of <strong>{total}</strong> ranked products — ordered by units sold.
      </p>
      <ol aria-label="Top selling products, ranked" className="grid list-none gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(product => (
          <li key={product.id} className="min-w-0">
            <TopSellingProductItem product={product} />
          </li>
        ))}
      </ol>
      {failed && (
        <p role="alert" className="mt-3 text-xs font-semibold text-rose-700">
          We could not load more products right now.
        </p>
      )}
      {items.length < total && (
        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={() => void load(items.length)}
            disabled={loadingMore}
            className="rounded-lg border border-primary-700 px-5 py-2 text-xs font-bold text-primary-700 hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingMore ? 'Loading more…' : 'Load more products'}
          </button>
        </div>
      )}
    </div>
  );
}

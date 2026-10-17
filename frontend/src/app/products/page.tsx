'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchProducts, fetchCategories } from '@/store/session3Slices';
import ProductGrid from '@/components/products/ProductGrid';
import LocationIndicator from '@/components/storefront/LocationIndicator';
import Button from '@/components/ui/Button';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';

type SortOption = 'relevance' | 'price_asc' | 'price_desc' | 'rating' | 'newest';

const SORT_LABELS: Record<SortOption, string> = {
  relevance: 'Relevance',
  price_asc: 'Price: Low to High',
  price_desc: 'Price: High to Low',
  rating: 'Top Rated',
  newest: 'Newest',
};

export default function ProductsPage() {
  const dispatch = useDispatch();
  const { items, categories, loading } = useSelector((state: RootState) => state.products);
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortOption>('relevance');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    dispatch(fetchCategories() as never);
  }, [dispatch]);

  useEffect(() => {
    setPage(1);
  }, [categoryId, q, minPrice, maxPrice]);

  useEffect(() => {
    const params: Record<string, unknown> = {
      categoryId,
      search: q || undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      page,
      limit: 12,
    };
    dispatch(fetchProducts(params) as never);
  }, [dispatch, categoryId, q, minPrice, maxPrice, page]);

  // Client-side sort applied to the (already-filtered) page of results.
  const sorted = [...items].sort((a, b) => {
    switch (sort) {
      case 'price_asc':
        return Number(a.price) - Number(b.price);
      case 'price_desc':
        return Number(b.price) - Number(a.price);
      case 'rating':
        return Number(b.average_rating) - Number(a.average_rating);
      case 'newest':
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      default:
        return 0; // relevance = server order
    }
  });

  return (
    <PublicFeaturePage
      path="/products"
      actions={
        <>
          <Link href="/sell" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-violet-100">Start selling</Link>
          <Link href="/deals" className="rounded-lg bg-rose-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500">See today&apos;s deals</Link>
        </>
      }
    >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <LocationIndicator />
              <span className="rounded-full bg-violet-50 px-3 py-1 text-[10px] font-bold text-violet-700 ring-1 ring-violet-100">
                {sorted.length} product{sorted.length === 1 ? '' : 's'} on this page
              </span>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              Search
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search products…"
                className="w-56 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-500"
              />
            </label>
          </div>

          {/* Category filter */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCategoryId(undefined)}
              className={`px-3 py-1.5 rounded-full text-sm ${!categoryId ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
            >
              All
            </button>
            {categories.map((c: any) => (
              <button
                key={c.id}
                onClick={() => setCategoryId(c.id)}
                className={`px-3 py-1.5 rounded-full text-sm ${categoryId === c.id ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {/* Filters & sort bar */}
          <div className="flex flex-wrap items-center gap-3 bg-white border border-gray-200 rounded-xl p-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Price</span>
              <input
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Min"
                className="w-20 rounded-md border border-gray-300 px-2 py-1 text-sm"
              />
              <span className="text-gray-400">–</span>
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max"
                className="w-20 rounded-md border border-gray-300 px-2 py-1 text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Sort</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="rounded-md border border-gray-300 px-2 py-1 text-sm"
              >
                {(Object.keys(SORT_LABELS) as SortOption[]).map((s) => (
                  <option key={s} value={s}>
                    {SORT_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading && items.length === 0 ? (
            <div className="text-center py-16 text-gray-500">Loading products…</div>
          ) : (
            <ProductGrid products={sorted} />
          )}

          {/* Pagination */}
          <div className="flex items-center justify-center gap-2 pt-4">
            <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              ← Prev
            </Button>
            <span className="text-sm text-gray-500">Page {page}</span>
            <Button
              variant="secondary"
              size="sm"
              disabled={items.length < 12}
              onClick={() => setPage((p) => p + 1)}
            >
              Next →
            </Button>
          </div>
        </div>
    </PublicFeaturePage>
  );
}

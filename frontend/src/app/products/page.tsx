'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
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

function ProductsContent() {
  const searchParams = useSearchParams();
  const dispatch = useDispatch();
  const { items, categories, loading } = useSelector((state: RootState) => state.products);
  const [categoryId, setCategoryId] = useState<number | undefined>(() => {
    const value = Number(searchParams.get('categoryId'));
    return Number.isInteger(value) && value > 0 ? value : undefined;
  });
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [sort, setSort] = useState<SortOption>('relevance');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    dispatch(fetchCategories() as never);
  }, [dispatch]);

  useEffect(() => { setQ(searchParams.get('q') || ''); }, [searchParams]);
  useEffect(() => {
    const category = searchParams.get('categoryId');
    const numericId = Number(category);
    setCategoryId(Number.isInteger(numericId) && numericId > 0 ? numericId : categories.find(item => item.slug === category)?.id);
  }, [searchParams, categories]);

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
          <Link href="/sell" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-primary-100">Start selling</Link>
          <Link href="/deals" className="rounded-lg bg-rose-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500">See today&apos;s deals</Link>
        </>
      }
    >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <LocationIndicator />
              <span className="rounded-full bg-primary-50 px-3 py-1 text-[10px] font-bold text-primary-700 ring-1 ring-primary-100">
                {sorted.length} product{sorted.length === 1 ? '' : 's'} on this page
              </span>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <span className="sr-only">Search products</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search products, brands, stores…"
                aria-label="Search products"
                className="w-64 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
              />
            </label>
          </div>

          {/* Category filter */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCategoryId(undefined)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${!categoryId ? 'bg-primary-700 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:border-primary-300 hover:text-primary-700'}`}
            >
              All
            </button>
            {categories.map((c: any) => (
              <button
                key={c.id}
                onClick={() => setCategoryId(c.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${categoryId === c.id ? 'bg-primary-700 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:border-primary-300 hover:text-primary-700'}`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {/* Filters & sort bar */}
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:gap-6">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Price</span>
              <input
                type="number"
                aria-label="Minimum price in NGN"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Min"
                className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 outline-none focus:border-primary-500"
              />
              <span className="text-slate-400">–</span>
              <input
                type="number"
                aria-label="Maximum price in NGN"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max"
                className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 outline-none focus:border-primary-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Sort this page</span>
              <select
                aria-label="Sort products on this page"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 outline-none focus:border-primary-500"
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
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Loading products">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white">
                  <div className="aspect-square rounded-t-2xl bg-slate-100" />
                  <div className="space-y-2 p-3"><div className="h-2 w-1/3 rounded bg-slate-100" /><div className="h-3 w-3/4 rounded bg-slate-100" /><div className="h-3 w-1/2 rounded bg-slate-100" /></div>
                </div>
              ))}
            </div>
          ) : (
            <ProductGrid products={sorted} />
          )}

          {/* Pagination */}
          <div className="flex items-center justify-center gap-2 pt-4">
            <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              ← Prev
            </Button>
            <span className="text-xs font-semibold text-slate-600">Page {page}</span>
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


export default function ProductsPage() {
  return (
    <Suspense fallback={<PublicFeaturePage path="/products"><p className="py-12 text-center text-sm text-slate-500" role="status">Loading products…</p></PublicFeaturePage>}>
      <ProductsContent />
    </Suspense>
  );
}

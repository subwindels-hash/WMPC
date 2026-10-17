'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { loadCustomerLocation } from '@/lib/cartStorage';
import type { Product, ProductCategory } from '@/types/product.types';
import ProductGrid from '@/components/products/ProductGrid';
import { catalogQuery } from './catalogQuery';
import styles from './marketplace.module.css';

const SORTS = { relevance: 'Recommended', price_asc: 'Price: low to high', price_desc: 'Price: high to low', rating: 'Top rated', newest: 'Newest listings' };

/** Server-filtered/paginated catalog shared by categories, search and supplier stores.
 * Only controls accepted by the existing /search contract are exposed. */
export default function ProductCatalog({ vendorId }: { vendorId?: number }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const queryKey = params.toString();
  const query = catalogQuery(new URLSearchParams(queryKey), vendorId);
  const [items, setItems] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [categoryDraft, setCategoryDraft] = useState(String(query.categoryId || ''));
  const [filterError, setFilterError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [token, setToken] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => { setFiltersOpen(window.innerWidth >= 768); }, []);
  const [text, setText] = useState(query.q);
  const imageMode = !vendorId && params.get('image') === '1';
  useEffect(() => { setText(new URLSearchParams(queryKey).get('q') || ''); }, [queryKey]);
  useEffect(() => { setCategoryDraft(String(catalogQuery(new URLSearchParams(queryKey), vendorId).categoryId || '')); setFilterError(''); }, [queryKey, vendorId]);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setCategoriesLoading(true); setCategoriesError(false);
    api.get('/products/categories', { signal: controller.signal }).then(res => {
      if (!Array.isArray(res.data?.data)) throw new Error('Invalid categories');
      if (!cancelled) setCategories(res.data.data);
    }).catch(() => { if (!cancelled) setCategoriesError(true); }).finally(() => { if (!cancelled) setCategoriesLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [categoryRevision]);
  const categoryOptions = useMemo(() => {
    const options: Array<{ id: number; name: string; label: string }> = [];
    const visited = new Set<number>();
    function visit(items: ProductCategory[], parent = '') {
      for (const item of items) {
        if (visited.has(item.id)) continue;
        visited.add(item.id);
        const label = parent ? `${parent} / ${item.name}` : item.name;
        options.push({ id: item.id, name: item.name, label });
        if (Array.isArray(item.children)) visit(item.children, label);
      }
    }
    visit(categories);
    return options;
  }, [categories]);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true); setError(null); setToken(null); setItems([]);
    if (imageMode) {
      try {
        const raw = JSON.parse(sessionStorage.getItem('wmpc:imageMatches') || '[]');
        const matches = Array.isArray(raw) ? raw.map(item => item.product).filter(Boolean) : [];
        setItems(matches); setPagination({ total: matches.length, totalPages: 1 });
      } catch { setItems([]); }
      setLoading(false);
      return () => controller.abort();
    }
    const request = catalogQuery(new URLSearchParams(queryKey), vendorId);
    const location = loadCustomerLocation();
    api.get('/search', { signal: controller.signal, params: { ...request, ...(location?.country ? { country: location.country } : {}), ...(location?.state ? { state: location.state } : {}), ...(location?.city ? { city: location.city } : {}) } }).then(res => {
      if (cancelled) return;
      if (!Array.isArray(res.data?.data)) throw new Error('Invalid catalog response');
      setItems(res.data.data);
      const meta = res.data.meta?.pagination;
      setPagination({ total: meta?.total ?? res.data.data.length, totalPages: meta?.totalPages ?? 1 });
      setToken(res.data.meta?.searchTrackingToken ?? null);
    }).catch(() => { if (!cancelled) setError('We couldn’t load the catalog. Your filters have been kept; please retry.'); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [queryKey, vendorId, revision, imageMode]);

  function update(values: Record<string, string>) {
    const next = new URLSearchParams(queryKey);
    Object.entries(values).forEach(([key, value]) => { if (value) next.set(key, value); else next.delete(key); });
    if ('q' in values) next.delete('image');
    if (!('page' in values)) next.delete('page');
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  }
  function track(product: Product, position: number) {
    if (!token) return;
    const payload = { trackingToken: token, productId: product.id, position };
    const base = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
    try {
      if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(`${base}/search/click`, new Blob([JSON.stringify(payload)], { type: 'application/json' }))) return;
    } catch { /* A refused/blocked beacon must not break product navigation. */ }
    void api.post('/search/click', payload).catch(() => undefined);
  }
  const category = categoryOptions.find(item => item.id === query.categoryId);
  function applyFilters(form: HTMLFormElement) {
    const values = new FormData(form);
    const minPrice = String(values.get('minPrice') || '').trim();
    const maxPrice = String(values.get('maxPrice') || '').trim();
    if ([minPrice, maxPrice].some(value => value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0))) {
      setFilterError('Enter valid, non-negative prices.'); return;
    }
    if (minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice)) {
      setFilterError('Maximum unit price must be greater than or equal to minimum unit price.'); return;
    }
    setFilterError('');
    update({ categoryId: categoryDraft, minPrice, maxPrice });
  }
  return <section aria-label={vendorId ? 'Supplier product catalog' : 'Product catalog'}>
    <form role="search" onSubmit={event => { event.preventDefault(); update({ q: text.trim() }); }} className="mb-5 flex gap-2"><label htmlFor="catalog-query" className="sr-only">Search products</label><input id="catalog-query" className={styles.searchInput} value={text} maxLength={200} onChange={event => setText(event.target.value)} placeholder={vendorId ? 'Search this supplier’s products' : 'Search products, brands and suppliers'} /><button className={styles.button}>Search</button></form>
    <div className={styles.catalog}>
      {!imageMode && <aside className={`${styles.panel} ${styles.filters}`}><details open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)}><summary className="cursor-pointer text-sm font-bold">Product filters</summary><form onSubmit={event => { event.preventDefault(); applyFilters(event.currentTarget); }} key={`${query.categoryId}-${query.minPrice}-${query.maxPrice}`}>
        <label htmlFor="catalog-category">Category</label><select id="catalog-category" name="categoryId" value={categoryDraft} onChange={event => setCategoryDraft(event.target.value)} disabled={categoriesLoading || categoriesError} aria-describedby="catalog-category-state"><option value="">All categories</option>{categoryDraft && !categoryOptions.some(item => String(item.id) === categoryDraft) && <option value={categoryDraft}>Current category filter (#{categoryDraft})</option>}{categoryOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
        <div id="catalog-category-state" className="mt-2 text-xs leading-5">{categoriesLoading ? <p role="status">Loading categories…</p> : categoriesError ? <div role="alert"><p>Category options could not be loaded. Your current category filter is unchanged.</p><button type="button" className="mt-1 underline" onClick={() => setCategoryRevision(value => value + 1)}>Retry categories</button></div> : !categoryOptions.length ? <p>No published categories are available.</p> : null}</div>
        <label htmlFor="catalog-min">Minimum unit price</label><input id="catalog-min" name="minPrice" type="number" min="0" step="0.01" defaultValue={query.minPrice ?? ''} aria-invalid={Boolean(filterError)} aria-describedby={filterError ? 'catalog-price-error' : undefined} onChange={() => setFilterError('')} />
        <label htmlFor="catalog-max">Maximum unit price</label><input id="catalog-max" name="maxPrice" type="number" min="0" step="0.01" defaultValue={query.maxPrice ?? ''} aria-invalid={Boolean(filterError)} aria-describedby={filterError ? 'catalog-price-error' : undefined} onChange={() => setFilterError('')} />
        {filterError && <p id="catalog-price-error" role="alert" className="mt-2 text-xs text-red-800">{filterError}</p>}
        <p className="my-3 text-[11px] leading-5 text-neutral-500">Price filters use the catalog’s base unit prices. Check each listing’s currency and final offer.</p>
        <button className={`${styles.button} w-full`}>Apply filters</button><Link href={pathname} className="mt-3 block text-center text-xs text-neutral-500 hover:underline">Clear filters</Link>
      </form></details></aside>}
      <div className={`min-w-0 ${imageMode ? 'md:col-span-2' : ''}`}>
        <div className={styles.toolbar}><div><h2 className="text-base font-bold">{imageMode ? 'Visual matches' : query.q ? `Results for “${query.q}”` : category?.name || 'Published products'}</h2><p className={styles.muted} aria-live="polite">{loading ? 'Searching the catalog…' : error ? 'Catalog unavailable' : `${pagination.total.toLocaleString()} results`}</p></div>
          {!imageMode && <label className="flex items-center gap-2 text-xs">Sort<select aria-label="Sort products" value={query.sort} onChange={event => update({ sort: event.target.value })} className="min-h-10 rounded-md border border-neutral-200 bg-white px-3">{Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
        </div>
        {error ? <div role="alert" className={styles.panel}><p>{error}</p><button className={`${styles.secondary} mt-4`} onClick={() => setRevision(value => value + 1)}>Retry catalog</button></div> : loading ? <div className={styles.grid} role="status" aria-label="Loading products">{Array.from({ length: 10 }, (_, index) => <div key={index} className="aspect-[3/4] animate-pulse rounded-lg border border-neutral-200 bg-white" />)}</div> : <ProductGrid products={items} onProductClick={track} emptyMessage={imageMode ? 'No similar products found. Try another photo.' : 'No products match these filters'} />}
        {!loading && !error && !imageMode && <nav aria-label="Catalog pagination" className="mt-6 flex items-center justify-center gap-3"><button className={styles.secondary} disabled={query.page <= 1} onClick={() => update({ page: String(query.page - 1) })}>← Previous</button><span className="text-xs">Page {query.page} of {Math.max(1, pagination.totalPages)}</span><button className={styles.secondary} disabled={query.page >= pagination.totalPages} onClick={() => update({ page: String(query.page + 1) })}>Next →</button></nav>}
      </div>
    </div>
  </section>;
}

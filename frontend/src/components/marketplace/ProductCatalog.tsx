'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { loadCustomerLocation } from '@/lib/cartStorage';
import { appendUniqueProducts, useInfiniteScroll } from '@/hooks/useInfiniteScroll';
import { shuffleProducts } from '@/lib/shuffleProducts';
import { matchSampleFoodVendors } from '@/components/food/demoFoodVendors';
import type { Product, ProductCategory } from '@/types/product.types';
import ProductGrid from '@/components/products/ProductGrid';
import { AVAILABILITY_OPTIONS, DELIVERY_OPTIONS, SERVICE_CATEGORY_OPTIONS, catalogQuery } from './catalogQuery';
import styles from './marketplace.module.css';

const SORTS = { relevance: 'Recommended', price_asc: 'Price: low to high', price_desc: 'Price: high to low', rating: 'Top rated', newest: 'Newest listings', distance: 'Nearest first', availability: 'Available soonest' };

/** A labelled professional-service or provider row returned by /search. */
interface DiscoveryRow {
  entityType: 'SERVICE' | 'PROVIDER';
  id: number;
  title: string;
  subtitle?: string | null;
  price?: number | null;
  priceUnit?: string | null;
  currency: string;
  provider?: string | null;
  vendorName?: string | null;
  location?: { city?: string | null; state?: string | null; country?: string | null } | null;
  rating: number;
  ratingCount: number;
  verified: boolean;
  url: string;
  skills?: string[];
  nextAvailable?: string | null;
  providerKind?: string | null;
  deliveryModes?: string[];
}

interface RelatedBookingRow {
  id: number;
  productId: number;
  serviceTitle: string;
  slotStart: string;
  status: string;
  bookingUrl: string;
}

function money(value: number | null | undefined, currency = 'NGN') {
  if (value == null) return 'Price on request';
  return `${currency === 'NGN' ? '₦' : `${currency} `}${Number(value).toLocaleString('en-NG')}`;
}

interface CatalogVendorMatch {
  id: number;
  name: string;
  what_are_you_selling?: string;
  description?: string | null;
  is_verified?: boolean;
  vendor_type?: string;
  product_count?: number;
  store_url?: string;
}

/** Server-filtered catalog with AliExpress-style automatic infinite scrolling,
 * shared by categories, search and supplier stores. */
export default function ProductCatalog({ vendorId }: { vendorId?: number }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const queryKey = params.toString();
  const query = catalogQuery(new URLSearchParams(queryKey), vendorId);
  const [items, setItems] = useState<Product[]>([]);
  const [matchedVendors, setMatchedVendors] = useState<CatalogVendorMatch[]>([]);
  const [serviceGroups, setServiceGroups] = useState<{ services: DiscoveryRow[]; providers: DiscoveryRow[]; servicesTotal: number; providersTotal: number }>({ services: [], providers: [], servicesTotal: 0, providersTotal: 0 });
  const [relatedBookings, setRelatedBookings] = useState<RelatedBookingRow[]>([]);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [categoryDraft, setCategoryDraft] = useState(String(query.categoryId || ''));
  const [filterError, setFilterError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [loadedPage, setLoadedPage] = useState(query.page);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [token, setToken] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDetailsElement>(null);
  const inFlightMoreRef = useRef(false);
  const moreControllerRef = useRef<AbortController | null>(null);

  useEffect(() => { setFiltersOpen(window.innerWidth >= 768); }, []);
  // Live results: when a product, price, stock level or service listing changes
  // anywhere (another tab, the mobile app, a vendor dashboard) the same query is
  // re-run against the API. Nothing is merged client-side — the server stays
  // authoritative — and the listener is a plain DOM event so this component keeps
  // working in tests and outside the redux provider.
  useEffect(() => {
    function onRealtime(event: Event) {
      const type = String((event as CustomEvent<{ type?: string }>).detail?.type ?? '');
      if (type.startsWith('product.') || type.startsWith('inventory.') || type.startsWith('service.') || type.startsWith('promotion.')) {
        setRevision((value) => value + 1);
      }
    }
    window.addEventListener('wmpc:realtime', onRealtime);
    return () => window.removeEventListener('wmpc:realtime', onRealtime);
  }, []);
  function closeFilters() {
    // Collapse the bar and return focus to the filter toggle so keyboard users are not stranded.
    setFiltersOpen(false);
    filtersRef.current?.querySelector('summary')?.focus();
  }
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
    function visit(list: ProductCategory[], parent = '') {
      for (const item of list) {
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
    moreControllerRef.current?.abort();
    moreControllerRef.current = null;
    inFlightMoreRef.current = false;
    setLoading(true); setLoadingMore(false); setError(null); setToken(null); setItems([]); setMatchedVendors([]); setServiceGroups({ services: [], providers: [], servicesTotal: 0, providersTotal: 0 }); setRelatedBookings([]); setCorrectedQuery(null);
    if (imageMode) {
      try {
        const raw = JSON.parse(sessionStorage.getItem('wmpc:imageMatches') || '[]');
        const matches = Array.isArray(raw) ? raw.map(item => item.product).filter(Boolean) : [];
        setItems(matches); setLoadedPage(1); setPagination({ total: matches.length, totalPages: 1 });
      } catch { setItems([]); }
      setLoading(false);
      return () => controller.abort();
    }
    const request = catalogQuery(new URLSearchParams(queryKey), vendorId);
    setLoadedPage(request.page);
    const location = loadCustomerLocation();
    api.get('/search', { signal: controller.signal, params: { ...request, ...(location?.country ? { country: location.country } : {}), ...(location?.state ? { state: location.state } : {}), ...(location?.city ? { city: location.city } : {}) } }).then(res => {
      if (cancelled) return;
      if (!Array.isArray(res.data?.data)) throw new Error('Invalid catalog response');
      const rows = request.sort === 'relevance' ? shuffleProducts(res.data.data as Product[]) : (res.data.data as Product[]);
      setItems(rows);
      const meta = res.data.meta?.pagination;
      setPagination({ total: meta?.total ?? res.data.data.length, totalPages: meta?.totalPages ?? 1 });
      setToken(res.data.meta?.searchTrackingToken ?? null);
      const apiVendors: CatalogVendorMatch[] = Array.isArray(res.data.meta?.vendors) ? res.data.meta.vendors : [];
      const sampleVendors = request.q ? matchSampleFoodVendors(request.q) : [];
      const seenVendorIds = new Set(apiVendors.map((v) => v.id));
      setMatchedVendors([...apiVendors, ...sampleVendors.filter((v) => !seenVendorIds.has(v.id))]);
      // Labelled mixed results from the SAME /search call (Session 40). The
      // product grid above stays exactly as before; services and providers are
      // additional groups, never a second search experience.
      const groups = res.data.meta?.groups;
      setServiceGroups({
        services: Array.isArray(groups?.services?.items) ? groups.services.items : [],
        providers: Array.isArray(groups?.providers?.items) ? groups.providers.items : [],
        servicesTotal: Number(groups?.services?.total ?? 0),
        providersTotal: Number(groups?.providers?.total ?? 0),
      });
      setRelatedBookings(Array.isArray(res.data.meta?.relatedBookings) ? res.data.meta.relatedBookings : []);
      setCorrectedQuery(typeof res.data.meta?.correctedQuery === 'string' ? res.data.meta.correctedQuery : null);
    }).catch(() => { if (!cancelled) setError('We couldn’t load the catalog. Your filters have been kept; please retry.'); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => {
      cancelled = true;
      controller.abort();
      moreControllerRef.current?.abort();
    };
  }, [queryKey, vendorId, revision, imageMode]);

  const hasMore = !imageMode && !loading && !error && loadedPage < pagination.totalPages;

  const loadMore = useCallback(() => {
    if (!hasMore || loadingMore || inFlightMoreRef.current) return;
    const nextPage = loadedPage + 1;
    inFlightMoreRef.current = true;
    setLoadingMore(true);
    const controller = new AbortController();
    moreControllerRef.current = controller;
    const request = catalogQuery(new URLSearchParams(queryKey), vendorId);
    const location = loadCustomerLocation();
    api.get('/search', {
      signal: controller.signal,
      params: {
        ...request,
        page: nextPage,
        ...(location?.country ? { country: location.country } : {}),
        ...(location?.state ? { state: location.state } : {}),
        ...(location?.city ? { city: location.city } : {}),
      },
    }).then(res => {
      if (controller.signal.aborted) return;
      const raw = Array.isArray(res.data?.data) ? (res.data.data as Product[]) : [];
      const incoming = request.sort === 'relevance' ? shuffleProducts(raw) : raw;
      setItems(prev => appendUniqueProducts(prev, incoming));
      setLoadedPage(nextPage);
      const meta = res.data?.meta?.pagination;
      if (!incoming.length) {
        setPagination(prev => ({ ...prev, totalPages: nextPage }));
      } else if (meta) {
        setPagination(prev => ({
          total: meta.total ?? prev.total,
          totalPages: meta.totalPages ?? prev.totalPages,
        }));
      }
    }).catch(() => {
      /* Preserve already-loaded products; next scroll intersection will retry. */
    }).finally(() => {
      if (moreControllerRef.current === controller) {
        inFlightMoreRef.current = false;
        setLoadingMore(false);
      }
    });
  }, [hasMore, loadingMore, loadedPage, queryKey, vendorId]);

  const sentinelRef = useInfiniteScroll({
    hasMore,
    busy: loading || loadingMore,
    onLoadMore: loadMore,
  });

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
    update({
      categoryId: categoryDraft,
      minPrice,
      maxPrice,
      serviceCategory: String(values.get('serviceCategory') || ''),
      availability: String(values.get('availability') || ''),
      deliveryMode: String(values.get('deliveryMode') || ''),
      minRating: String(values.get('minRating') || ''),
      verifiedOnly: values.get('verifiedOnly') ? '1' : '',
    });
  }
  return <section aria-label={vendorId ? 'Supplier product catalog' : 'Product catalog'}>
    <form role="search" onSubmit={event => { event.preventDefault(); update({ q: text.trim() }); }} className="mb-5 flex gap-2"><label htmlFor="catalog-query" className="sr-only">Search products</label><input id="catalog-query" className={styles.searchInput} value={text} maxLength={200} onChange={event => setText(event.target.value)} placeholder={vendorId ? 'Search this supplier’s products' : 'Search products, brands and suppliers'} /><button className={styles.button}>Search</button></form>
    <div className={styles.catalog}>
      {!imageMode && <div className={styles.filterBar}><details ref={filtersRef} className={styles.filterDetails} open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)}><summary className={styles.filterSummary}><span>Product filters</span><svg className={styles.filterChevron} viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" focusable="false"><path d="M5 7.5 10 12.5 15 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></summary><form className={styles.filterRow} onSubmit={event => { event.preventDefault(); applyFilters(event.currentTarget); }} key={`${query.categoryId}-${query.minPrice}-${query.maxPrice}-${query.serviceCategory ?? ''}-${query.availability ?? ''}-${query.deliveryMode ?? ''}-${query.minRating ?? ''}-${query.verifiedOnly ? 1 : 0}`}>
        <div className={`${styles.filterField} ${styles.filterFieldWide}`}><label htmlFor="catalog-category">Category</label><select id="catalog-category" name="categoryId" value={categoryDraft} onChange={event => setCategoryDraft(event.target.value)} disabled={categoriesLoading || categoriesError} aria-describedby="catalog-category-state"><option value="">All categories</option>{categoryDraft && !categoryOptions.some(item => String(item.id) === categoryDraft) && <option value={categoryDraft}>Current category filter (#{categoryDraft})</option>}{categoryOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div>
        <div className={styles.filterField}><label htmlFor="catalog-min">Minimum unit price</label><input id="catalog-min" name="minPrice" type="number" min="0" step="0.01" defaultValue={query.minPrice ?? ''} aria-invalid={Boolean(filterError)} aria-describedby={filterError ? 'catalog-price-error' : undefined} onChange={() => setFilterError('')} /></div>
        <div className={styles.filterField}><label htmlFor="catalog-max">Maximum unit price</label><input id="catalog-max" name="maxPrice" type="number" min="0" step="0.01" defaultValue={query.maxPrice ?? ''} aria-invalid={Boolean(filterError)} aria-describedby={filterError ? 'catalog-price-error' : undefined} onChange={() => setFilterError('')} /></div>
        <div className={styles.filterField}><label htmlFor="catalog-service-category">Service category</label><select id="catalog-service-category" name="serviceCategory" defaultValue={query.serviceCategory ?? ''}><option value="">All service categories</option>{SERVICE_CATEGORY_OPTIONS.map(option => <option key={option.slug} value={option.slug}>{option.label}</option>)}</select></div>
        <div className={styles.filterField}><label htmlFor="catalog-availability">Availability</label><select id="catalog-availability" name="availability" defaultValue={query.availability ?? ''}><option value="">Any time</option>{AVAILABILITY_OPTIONS.filter(option => option.value !== 'any').map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
        <div className={styles.filterField}><label htmlFor="catalog-delivery">Delivery method</label><select id="catalog-delivery" name="deliveryMode" defaultValue={query.deliveryMode ?? ''}><option value="">Any delivery method</option>{DELIVERY_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
        <div className={styles.filterField}><label htmlFor="catalog-rating">Minimum rating</label><select id="catalog-rating" name="minRating" defaultValue={query.minRating ? String(query.minRating) : ''}><option value="">Any rating</option><option value="3">3 stars &amp; up</option><option value="4">4 stars &amp; up</option><option value="4.5">4.5 stars &amp; up</option></select></div>
        <div className={`${styles.filterField} ${styles.filterFieldWide}`}><label htmlFor="catalog-verified" className="flex items-center gap-2"><input id="catalog-verified" name="verifiedOnly" type="checkbox" defaultChecked={Boolean(query.verifiedOnly)} className="h-4 w-4" /> Verified service providers only</label></div>
        <div className={styles.filterActions}><button className={styles.button}>Apply filters</button><Link href={pathname} className="text-xs text-neutral-500 hover:underline">Clear filters</Link></div>
      </form>
        <div id="catalog-category-state" className="mt-2 text-xs leading-5">{categoriesLoading ? <p role="status">Loading categories…</p> : categoriesError ? <div role="alert"><p>Category options could not be loaded. Your current category filter is unchanged.</p><button type="button" className="mt-1 underline" onClick={() => setCategoryRevision(value => value + 1)}>Retry categories</button></div> : !categoryOptions.length ? <p>No published categories are available.</p> : null}</div>
        {filterError && <p id="catalog-price-error" role="alert" className="mt-2 text-xs text-red-800">{filterError}</p>}
        <p className="mt-2 text-[11px] leading-5 text-neutral-500">Price filters use the catalog’s base unit prices. Check each listing’s currency and final offer.</p>
      </details>{filtersOpen && <button type="button" className={styles.filterClose} aria-label="Close product filters" title="Close product filters" onClick={closeFilters}><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><path d="M5 5l10 10M15 5 5 15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>}</div>}
      <div className="min-w-0">
        <div className={styles.toolbar}><div><h2 className="text-base font-bold">{imageMode ? 'Visual matches' : query.q ? `Results for “${query.q}”` : category?.name || 'Published products'}</h2><p className={styles.muted} aria-live="polite">{loading ? 'Searching the catalog…' : error ? 'Catalog unavailable' : `${pagination.total.toLocaleString()} results`}</p></div>
          {!imageMode && <label className="flex items-center gap-2 text-xs">Sort<select aria-label="Sort products" value={query.sort} onChange={event => update({ sort: event.target.value })} className="min-h-10 rounded-md border border-neutral-200 bg-white px-3">{Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
        </div>
        {!loading && !error && !vendorId && query.q && matchedVendors.length > 0 && (
          <section aria-label="Matching vendors and stores" className="mb-5 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Matching Vendors &amp; Stores ({matchedVendors.length})
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {matchedVendors.map(v => (
                <Link
                  key={v.id}
                  href={v.store_url || `/stores/${v.id}`}
                  className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-neutral-50/70 p-3 transition hover:border-orange-300 hover:bg-white hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-slate-900">🏪 {v.name}</span>
                      {v.is_verified && (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          ✓ Verified
                        </span>
                      )}
                    </div>
                    {v.what_are_you_selling && (
                      <p className="mt-1 line-clamp-1 text-xs text-slate-600">{v.what_are_you_selling}</p>
                    )}
                    <p className="mt-1 text-[11px] text-slate-500">
                      {v.vendor_type || 'GENERAL'}{v.product_count != null ? ` · ${v.product_count} products` : ''}
                    </p>
                  </div>
                  <span className="mt-2 inline-block text-xs font-bold text-orange-800">
                    Visit vendor store →
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {!loading && !error && correctedQuery && correctedQuery !== query.q && (
          <p className="mb-3 text-xs text-neutral-600" role="status">
            Showing results for <strong>{correctedQuery}</strong> instead of “{query.q}”.
          </p>
        )}
        {!loading && !error && !vendorId && (serviceGroups.services.length > 0 || serviceGroups.providers.length > 0) && (
          <section aria-label="Professional services and providers" className="mb-5 space-y-4">
            {serviceGroups.services.length > 0 && (
              <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                <h3 className="mb-3 flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  <span>Professional services ({serviceGroups.servicesTotal.toLocaleString()})</span>
                  <span className="text-[10px] font-semibold normal-case tracking-normal text-slate-500">Bookable · real prices from providers</span>
                </h3>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {serviceGroups.services.map((row) => (
                    <li key={`service-${row.id}`}>
                      <Link href={row.url} className="flex h-full flex-col justify-between rounded-lg border border-neutral-200 bg-neutral-50/70 p-3 transition hover:border-orange-300 hover:bg-white hover:shadow-sm">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-bold text-slate-900">{row.title}</span>
                            {row.verified && <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">✓ Verified</span>}
                          </div>
                          {row.subtitle && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{row.subtitle}</p>}
                          <p className="mt-1 text-xs font-semibold text-slate-900">{money(row.price, row.currency)}{row.priceUnit ? <span className="font-normal text-slate-500"> / {row.priceUnit.toLowerCase()}</span> : null}</p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {row.provider || row.vendorName || 'Service provider'}
                            {row.location?.city ? ` · ${row.location.city}` : ''}
                            {row.rating > 0 ? ` · ★ ${row.rating.toFixed(1)} (${row.ratingCount})` : ''}
                          </p>
                          {row.nextAvailable && <p className="mt-1 text-[11px] font-semibold text-emerald-800">Next available {new Date(row.nextAvailable).toLocaleDateString()}</p>}
                        </div>
                        <span className="mt-2 inline-block text-xs font-bold text-orange-800">View &amp; book →</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {serviceGroups.providers.length > 0 && (
              <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                <h3 className="mb-3 flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  <span>Service providers &amp; vendors ({serviceGroups.providersTotal.toLocaleString()})</span>
                  <span className="text-[10px] font-semibold normal-case tracking-normal text-slate-500">Freelancers, agencies and businesses</span>
                </h3>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {serviceGroups.providers.map((row) => (
                    <li key={`provider-${row.id}`}>
                      <Link href={row.url} className="flex h-full flex-col justify-between rounded-lg border border-neutral-200 bg-neutral-50/70 p-3 transition hover:border-orange-300 hover:bg-white hover:shadow-sm">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="truncate text-sm font-bold text-slate-900">🛠 {row.title}</span>
                            {row.verified && <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">✓ Verified</span>}
                          </div>
                          {row.subtitle && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{row.subtitle}</p>}
                          <p className="mt-1 text-[11px] text-slate-500">
                            {[row.providerKind?.replace(/_/g, ' '), row.location?.city, row.rating > 0 ? `★ ${row.rating.toFixed(1)}` : ''].filter(Boolean).join(' · ')}
                          </p>
                          {row.skills && row.skills.length > 0 && <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">{row.skills.slice(0, 4).join(', ')}</p>}
                        </div>
                        <span className="mt-2 inline-block text-xs font-bold text-orange-800">View profile →</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
        {!loading && !error && relatedBookings.length > 0 && (
          <section aria-label="Your related bookings" className="mb-5 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
            <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">Your related bookings</h3>
            <ul className="divide-y divide-neutral-200">
              {relatedBookings.map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                  <span className="font-semibold text-slate-900">{booking.serviceTitle}</span>
                  <span className="text-slate-600">{new Date(booking.slotStart).toLocaleString()} · {booking.status}</span>
                  <Link href={booking.bookingUrl} className="font-bold text-orange-800 hover:underline">Manage booking →</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {error ? <div role="alert" className={styles.panel}><p>{error}</p><button className={`${styles.secondary} mt-4`} onClick={() => setRevision(value => value + 1)}>Retry catalog</button></div> : loading ? <div className={styles.grid} role="status" aria-label="Loading products">{Array.from({ length: 10 }, (_, index) => <div key={index} className="aspect-[3/4] animate-pulse rounded-lg border border-neutral-200 bg-white" />)}</div> : <ProductGrid products={items} onProductClick={track} emptyMessage={imageMode ? 'No similar products found. Try another photo.' : 'No products match these filters'} />}
        {!loading && !error && !imageMode && (
          <>
            {loadingMore && (
              <div className="mt-4" role="status" aria-live="polite" aria-label="Loading more products">
                <div className={styles.grid}>
                  {Array.from({ length: 4 }, (_, index) => (
                    <div key={index} className="aspect-[3/4] animate-pulse rounded-lg border border-neutral-200 bg-white" />
                  ))}
                </div>
                <p className="mt-2 text-center text-xs text-neutral-500">Loading more products…</p>
              </div>
            )}
            <div ref={sentinelRef} data-testid="catalog-infinite-scroll-sentinel" className="h-4 w-full" aria-hidden="true" />
            {!hasMore && items.length > 0 && pagination.totalPages > 1 && (
              <p className="mt-4 text-center text-xs text-neutral-500">All matching products loaded</p>
            )}
          </>
        )}
      </div>
    </div>
  </section>;
}

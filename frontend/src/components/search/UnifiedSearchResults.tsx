'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import { formatMoney, formatMoneyDisplay } from '@/components/marketplace/formatMoney';
import Loading from '@/components/ui/Loading';
import type { Product, ProductCategory } from '@/types/product.types';

type EntityType = 'all' | 'product' | 'service' | 'vendor';
type Vendor = { id: number; name: string; what_are_you_selling?: string; description?: string | null; logo_url?: string | null; is_verified?: boolean; vendor_type?: string; product_count?: number; store_url?: string };
type DiscoveryResponse = { products: Product[]; services: Product[]; vendors: Vendor[]; meta: { products: { page: number; total: number; totalPages: number }; services: { page: number; total: number; totalPages: number }; total: number } };
const ENTITY_TYPES: Array<{ id: EntityType; label: string }> = [
  { id: 'all', label: 'Everything' }, { id: 'product', label: 'Products' }, { id: 'service', label: 'Services' }, { id: 'vendor', label: 'Vendors' },
];

function categoriesFromRows(rows: ProductCategory[]): Array<{ id: number; label: string }> {
  const out: Array<{ id: number; label: string }> = [];
  const visit = (items: ProductCategory[], parent = '') => items.forEach((item) => {
    const label = parent ? `${parent} / ${item.name}` : item.name;
    out.push({ id: item.id, label });
    if (Array.isArray(item.children)) visit(item.children, label);
  });
  visit(rows);
  return out;
}

function ResultCard({ product, service = false, position, onProductClick }: {
  product: Product;
  service?: boolean;
  position: number;
  onProductClick: (product: Product, position: number) => void;
}) {
  const image = product.images?.images?.[0];
  const vendor = product.vendor?.vendor_profile;
  const href = service ? `/services/${product.id}` : `/products/${product.id}`;
  const track = () => onProductClick(product, position);
  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <Link href={href} onClick={track} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600">
        {image ? <span className="relative block h-40 w-full bg-slate-100"><Image src={image} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" loading="lazy" /></span> : <div className="flex h-32 items-center justify-center bg-slate-50 text-3xl" aria-hidden="true">{service ? '🛠️' : '🛍️'}</div>}
        <div className="p-4">
          <span className="text-[10px] font-bold uppercase tracking-wide text-primary-700">{service ? (product.product_type === 'BOOKING' ? 'Bookable service' : 'Professional service') : (product.product_type || 'Marketplace listing')}</span>
          <h3 className="mt-1 line-clamp-2 text-sm font-extrabold text-slate-900">{product.name}</h3>
          <p className="mt-1 line-clamp-3 min-h-12 text-xs leading-5 text-slate-600">{product.description || (service ? 'See the published service details and contact the provider.' : 'View the published listing for full details.')}</p>
          <div className="mt-3 flex items-center justify-between gap-2"><span className="min-w-0 truncate text-xs text-slate-500">{vendor?.business_name || 'WMPC vendor'}{vendor?.is_verified ? ' · ✓ Verified' : ''}</span><strong className="shrink-0 text-sm text-slate-900">{formatMoneyDisplay(Number(product.price), product.currency)}</strong></div>
          {Number(product.rating_count) > 0 && <p className="mt-1 text-xs text-amber-800">★ {Number(product.average_rating).toFixed(1)} <span className="text-slate-500">({product.rating_count} reviews)</span></p>}
        </div>
      </Link>
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3"><Link href={href} onClick={track} className="text-xs font-bold text-primary-700">{service ? (product.product_type === 'BOOKING' ? 'View & request booking →' : 'View service →') : 'View listing →'}</Link>{product.vendor_id > 0 && <Link href={`/stores/${product.vendor_id}`} className="text-xs font-semibold text-slate-600 hover:underline">Provider profile</Link>}</div>
    </article>
  );
}

export default function UnifiedSearchResults() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.', 'user.account_status_changed');
  const queryString = params.toString();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [entityType, setEntityType] = useState<EntityType>((params.get('entityType') as EntityType) || 'all');
  const [sort, setSort] = useState(params.get('sort') || 'relevance');
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [data, setData] = useState<DiscoveryResponse | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<Product[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState('');
  // Each result page receives its own signed token. Keep the token per
  // product so infinite-scroll results remain attributable after later pages load.
  const [trackingTokens, setTrackingTokens] = useState<Record<number, string>>({});

  useEffect(() => {
    setQuery(params.get('q') ?? '');
    setEntityType((params.get('entityType') as EntityType) || 'all');
    setSort(params.get('sort') || 'relevance');
  }, [queryString, params]);
  useEffect(() => {
    let active = true;
    void cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories).then((response) => {
      if (active && Array.isArray(response.data?.data)) setCategories(response.data.data);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const categoryOptions = useMemo(() => categoriesFromRows(categories), [categories]);

  useEffect(() => {
    let active = true;
    const request = new URLSearchParams(queryString);
    const currentPage = Math.max(1, Number(request.get('page') || 1));
    setPage(currentPage);
    setLoading(currentPage === 1);
    setMoreLoading(currentPage > 1);
    setError('');
    api.get('/search/unified', { params: Object.fromEntries(request.entries()) }).then((response) => {
      if (!active) return;
      const result = response.data?.data as DiscoveryResponse;
      if (!result || !Array.isArray(result.products) || !Array.isArray(result.services)) throw new Error('Invalid unified search result');
      const trackingToken = response.data?.meta?.searchTrackingToken as string | undefined;
      const pageResults = [...result.products, ...result.services];
      setTrackingTokens((previous) => {
        const next: Record<number, string> = currentPage === 1 ? {} : { ...previous };
        if (trackingToken) {
          for (const item of pageResults) next[item.id] = trackingToken;
        }
        return next;
      });
      setData(result);
      if (currentPage === 1) {
        setProducts(result.products);
        setServices(result.services);
        setVendors(result.vendors ?? []);
      } else {
        setProducts((prior) => [...prior, ...result.products.filter((item) => !prior.some((old) => old.id === item.id))]);
        setServices((prior) => [...prior, ...result.services.filter((item) => !prior.some((old) => old.id === item.id))]);
        setVendors(result.vendors ?? []);
      }
    }).catch(() => { if (active) setError('Search is temporarily unavailable. Your query and filters are preserved.'); }).finally(() => { if (active) { setLoading(false); setMoreLoading(false); } });
    return () => { active = false; };
  }, [queryString, realtimeRevision]);

  function applySearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    const values: Record<string, string> = {
      q: String(form.get('q') ?? '').trim(),
      entityType,
      categoryId: String(form.get('categoryId') ?? ''),
      minPrice: String(form.get('minPrice') ?? ''),
      maxPrice: String(form.get('maxPrice') ?? ''),
      minRating: String(form.get('minRating') ?? ''),
      vendorType: String(form.get('vendorType') ?? ''),
      country: String(form.get('country') ?? '').trim(),
      state: String(form.get('state') ?? '').trim(),
      city: String(form.get('city') ?? '').trim(),
      availableOnly: form.get('availableOnly') ? 'true' : '',
      sort,
    };
    for (const [key, value] of Object.entries(values)) if (value) next.set(key, value);
    router.push(`${pathname}?${next.toString()}`);
  }

  function track(product: Product, position: number) {
    const trackingToken = trackingTokens[product.id];
    if (!trackingToken || position < 1 || position > 100) return;
    const payload = { trackingToken, productId: product.id, position };
    const base = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
    try {
      if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(`${base}/search/click`, new Blob([JSON.stringify(payload)], { type: 'application/json' }))) return;
    } catch { /* A refused beacon must never block result navigation. */ }
    void api.post('/search/click', payload).catch(() => undefined);
  }

  const canLoadMore = Boolean(data && ((data.meta.products.page < data.meta.products.totalPages) || (data.meta.services.page < data.meta.services.totalPages)) && entityType !== 'vendor');
  function loadMore() {
    const next = new URLSearchParams(queryString);
    next.set('page', String(page + 1));
    router.push(`${pathname}?${next.toString()}`);
  }

  function askAi() {
    window.dispatchEvent(new CustomEvent('wmpc:ai-assist', { detail: { query: params.get('q') ?? query } }));
  }

  return (
    <section aria-label="Marketplace search" className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
      <form role="search" onSubmit={applySearch} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="unified-search-query">Search products, services, providers or businesses</label><input id="unified-search-query" name="q" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, professional services, vendors and businesses" maxLength={200} className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"/><button className="min-h-11 rounded-lg bg-primary-700 px-5 text-sm font-bold text-white hover:bg-primary-900">Search all WMPC</button><button type="button" onClick={askAi} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-bold text-slate-800 hover:bg-slate-50">Ask WMPC AI</button></div>
        <div role="group" aria-label="Search result type" className="flex flex-wrap gap-2">{ENTITY_TYPES.map((item) => <button key={item.id} type="button" aria-pressed={entityType === item.id} onClick={() => setEntityType(item.id)} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${entityType === item.id ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{item.label}</button>)}</div>
        <details className="rounded-lg border border-slate-200 bg-slate-50 p-3"><summary className="cursor-pointer text-xs font-bold text-slate-800">Filters: category, location, price, rating and availability</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-slate-700">Category<select name="categoryId" defaultValue={params.get('categoryId') ?? ''} className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"><option value="">All categories</option>{categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
            <label className="text-xs font-semibold text-slate-700">Vendor type<select name="vendorType" defaultValue={params.get('vendorType') ?? ''} className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"><option value="">Any provider</option><option value="SERVICE">Service provider</option><option value="GENERAL">General business</option><option value="FOOD">Food vendor</option><option value="DIGITAL">Digital vendor</option></select></label>
            <label className="text-xs font-semibold text-slate-700">Minimum price<input name="minPrice" type="number" min="0" step="0.01" defaultValue={params.get('minPrice') ?? ''} className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"/></label>
            <label className="text-xs font-semibold text-slate-700">Maximum price<input name="maxPrice" type="number" min="0" step="0.01" defaultValue={params.get('maxPrice') ?? ''} className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"/></label>
            <label className="text-xs font-semibold text-slate-700">Minimum rating<input name="minRating" type="number" min="0" max="5" step="0.1" defaultValue={params.get('minRating') ?? ''} className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"/></label>
            <label className="text-xs font-semibold text-slate-700">Country<input name="country" maxLength={100} defaultValue={params.get('country') ?? ''} placeholder="Any country" className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"/></label>
            <label className="text-xs font-semibold text-slate-700">State / region<input name="state" maxLength={100} defaultValue={params.get('state') ?? ''} placeholder="Any state or region" className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"/></label>
            <label className="text-xs font-semibold text-slate-700">City<input name="city" maxLength={100} defaultValue={params.get('city') ?? ''} placeholder="Any city" className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"/></label>
            <label className="flex min-h-10 items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" name="availableOnly" defaultChecked={params.get('availableOnly') === 'true'} className="h-4 w-4"/>In stock</label>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-slate-500">Location uses published product display-area rules. Booking slot availability is confirmed by the booking workflow before checkout.</p>
          <button className="mt-3 min-h-10 rounded-md border border-slate-400 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-100">Apply filters</button>
        </details>
      </form>

      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-black text-slate-900">{params.get('q') ? `Results for “${params.get('q')}”` : 'Search WMPC'}</h1><p className="mt-1 text-xs text-slate-500">{loading ? 'Searching the shared WMPC catalog…' : error || `${data?.meta.total ?? 0} published results`}</p></div><label className="flex items-center gap-2 text-xs font-semibold text-slate-700">Sort by<select value={sort} onChange={(event) => { setSort(event.target.value); const next = new URLSearchParams(queryString); next.set('sort', event.target.value); next.delete('page'); router.push(`${pathname}?${next.toString()}`); }} className="min-h-10 rounded-md border border-slate-300 bg-white px-2"><option value="relevance">Relevance</option><option value="rating">Rating</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="newest">Newest</option></select></label></div>
      {error && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error} <button type="button" onClick={() => router.refresh()} className="font-bold underline">Retry</button></p>}
      {loading && <div className="flex justify-center rounded-lg bg-slate-50 p-6"><Loading text="Loading published products, services and vendors…" /></div>}
      {!loading && !error && vendors.length > 0 && (entityType === 'all' || entityType === 'vendor') && <section aria-label="Matching vendors and service providers"><h2 className="mb-3 text-sm font-extrabold text-slate-900">Vendors and service providers</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{vendors.map((vendor) => <Link key={vendor.id} href={vendor.store_url || `/stores/${vendor.id}`} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-primary-300 hover:shadow-sm"><div className="flex items-center gap-3">{vendor.logo_url ? <Image src={vendor.logo_url} alt="" width={44} height={44} className="h-11 w-11 rounded-full object-cover" loading="lazy"/> : <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100" aria-hidden="true">🏪</span>}<div className="min-w-0"><h3 className="truncate text-sm font-bold text-slate-900">{vendor.name}</h3><p className="text-[11px] text-slate-500">{vendor.vendor_type || 'GENERAL'}{vendor.is_verified ? ' · ✓ Verified' : ''}</p></div></div><p className="mt-2 line-clamp-2 text-xs text-slate-600">{vendor.what_are_you_selling || vendor.description || `${vendor.product_count ?? 0} published listings`}</p><span className="mt-3 inline-flex text-xs font-bold text-primary-700">View business profile →</span></Link>)}</div></section>}
      {!loading && !error && products.length > 0 && (entityType === 'all' || entityType === 'product') && <section aria-label="Product results"><h2 className="mb-3 text-sm font-extrabold text-slate-900">Products</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{products.map((product, index) => <ResultCard key={`product-${product.id}`} product={product} position={index + 1} onProductClick={track} />)}</div></section>}
      {!loading && !error && services.length > 0 && (entityType === 'all' || entityType === 'service') && <section aria-label="Professional service results"><h2 className="mb-3 text-sm font-extrabold text-slate-900">Professional services and bookings</h2><p className="mb-3 text-xs text-slate-500">Prices and provider details come from active marketplace listings. Booking availability is confirmed before checkout.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{services.map((service, index) => <ResultCard key={`service-${service.id}`} product={service} service position={products.length + index + 1} onProductClick={track} />)}</div></section>}
      {!loading && !error && data?.meta.total === 0 && <p role="status" className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-600">No published results match these terms. Try another phrase or broaden the filters.</p>}
      {!loading && canLoadMore && <button type="button" onClick={loadMore} disabled={moreLoading} className="mx-auto block min-h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 disabled:opacity-50">{moreLoading ? 'Loading…' : 'Load more results'}</button>}
    </section>
  );
}

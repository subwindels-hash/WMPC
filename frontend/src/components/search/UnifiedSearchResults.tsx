'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import Loading from '@/components/ui/Loading';
import SearchResultCard from '@/components/search/SearchResultCard';
import SearchModes from '@/components/search/SearchModes';
import type { SearchModeId } from '@/lib/searchCapabilities';
import type { Product, ProductCategory } from '@/types/product.types';
import { trackGoogleAdsEvent } from '@/lib/googleAds/tag';
import { safeInternalPath, safeStorePath } from '@/lib/safeInternalPath';

type EntityType = 'all' | 'product' | 'food' | 'service' | 'vendor';
type Vendor = { id: number; name: string; what_are_you_selling?: string; description?: string | null; logo_url?: string | null; is_verified?: boolean; vendor_type?: string; product_count?: number; store_url?: string };
type CatalogueOffer = { sourceKey: string; title: string; currency: string; denomination: number; image: string; url: string };
type DiscoveryResponse = { catalogueOffers?: CatalogueOffer[]; products: Product[]; food: Product[]; services: Product[]; vendors: Vendor[]; meta: { catalogueOffers?: { page: number; total: number; totalPages: number }; products: { page: number; total: number; totalPages: number }; food?: { page: number; total: number; totalPages: number }; services: { page: number; total: number; totalPages: number }; total: number } };
const ENTITY_TYPES: Array<{ id: EntityType; label: string }> = [
  { id: 'all', label: 'Everything' }, { id: 'product', label: 'Products' }, { id: 'food', label: 'Food & restaurants' }, { id: 'service', label: 'Services' }, { id: 'vendor', label: 'Vendors' },
];
const SEARCH_MODE_IDS: SearchModeId[] = ['text', 'voice', 'image', 'barcode', 'ai'];
function isSearchModeId(value: string | null): value is SearchModeId {
  return value !== null && SEARCH_MODE_IDS.includes(value as SearchModeId);
}

/**
 * Official records the shopper's term resolved to (category, page, store, post…).
 * Delivered by the API as `meta.recordMatches`, with names exactly as stored and
 * the URL the site really serves — the search box must never make a shopper type
 * an official name, and must never invent one either.
 */
type RecordMatch = { type: string; title: string; url: string | null; matchedAlias: string; confidence: 'high' | 'medium' | 'low' };
type RecordResolution = { status: 'resolved' | 'ambiguous' | 'none'; question: string | null; officialName: string | null };

const RECORD_TYPE_LABEL: Record<string, string> = {
  PRODUCT_CATEGORY: 'Category',
  PRODUCT: 'Product',
  VENDOR_STORE: 'Store',
  STATIC_PAGE: 'Page',
  WEBSITE_PAGE: 'Page',
  STATIC_HELP_ARTICLE: 'Help article',
  FAQ_ITEM: 'FAQ',
  BLOG_POST: 'Blog post',
  EVENT: 'Event',
  ANNOUNCEMENT: 'Announcement',
  PROMOTION: 'Promotion',
};

function giftCardOfferPath(value: unknown): string | null {
  const path = safeInternalPath(value);
  if (!path) return null;
  try {
    return new URL(path, 'https://wmpc.invalid').pathname === '/gift-cards' ? path : null;
  } catch {
    return null;
  }
}

function parseCatalogueOffers(value: unknown): CatalogueOffer[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((candidate): CatalogueOffer[] => {
    if (!candidate || typeof candidate !== 'object') return [];
    const row = candidate as Record<string, unknown>;
    const url = giftCardOfferPath(row.url);
    if (!url || typeof row.sourceKey !== 'string' || typeof row.title !== 'string'
      || typeof row.currency !== 'string' || typeof row.denomination !== 'number'
      || !Number.isFinite(row.denomination) || typeof row.image !== 'string') return [];
    return [{ sourceKey: row.sourceKey, title: row.title, currency: row.currency, denomination: row.denomination, image: row.image, url }];
  });
}

function parseRecordMatches(value: unknown): RecordMatch[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((candidate): RecordMatch[] => {
    if (!candidate || typeof candidate !== 'object') return [];
    const row = candidate as Record<string, unknown>;
    if (typeof row.type !== 'string' || typeof row.title !== 'string') return [];
    const confidence = row.confidence === 'high' || row.confidence === 'medium' || row.confidence === 'low'
      ? row.confidence
      : 'low';
    return [{
      type: row.type,
      title: row.title,
      url: safeInternalPath(row.url),
      matchedAlias: typeof row.matchedAlias === 'string' ? row.matchedAlias : '',
      confidence,
    }];
  });
}

function categoriesFromRows(rows: ProductCategory[]): Array<{ id: number; label: string }> {
  const out: Array<{ id: number; label: string }> = [];
  const visited = new Set<number>();
  const visit = (items: ProductCategory[], parent = '') => items.forEach((item) => {
    if (visited.has(item.id)) return;
    visited.add(item.id);
    const label = parent ? `${parent} / ${item.name}` : item.name;
    out.push({ id: item.id, label });
    if (Array.isArray(item.children)) visit(item.children, label);
  });
  visit(rows.filter(item => !item.parent_id));
  visit(rows);
  return out;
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
  const [catalogueOffers, setCatalogueOffers] = useState<CatalogueOffer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [food, setFood] = useState<Product[]>([]);
  const [services, setServices] = useState<Product[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [recordMatches, setRecordMatches] = useState<RecordMatch[]>([]);
  const [recordResolution, setRecordResolution] = useState<RecordResolution | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState('');
  // Each result page receives its own signed token. Keep the token per
  // product so infinite-scroll results remain attributable after later pages load.
  const [trackingTokens, setTrackingTokens] = useState<Record<number, string>>({});
  // Which unified-search mode the shopper is in (text/voice/image/barcode/ai).
  // Initialised from the URL so a refresh or a shared link keeps the same mode.
  const [mode, setMode] = useState<SearchModeId>(() => {
    const requestedMode = params.get('mode');
    return isSearchModeId(requestedMode) ? requestedMode : params.get('ai') === '1' ? 'ai' : 'text';
  });

  // Mirrors the URL into the form state. Keyed on the query STRING, not on the
  // `params` object: `useSearchParams()` may hand back a new instance on any
  // render, and re-running this on each render reset the input the shopper was
  // typing into (their text vanished mid-word).
  useEffect(() => {
    const current = new URLSearchParams(queryString);
    setQuery(current.get('q') ?? '');
    setEntityType((current.get('entityType') as EntityType) || 'all');
    setSort(current.get('sort') || 'relevance');
    // Keep the page heading in sync for deep links, back/forward, and when a
    // mode parameter is removed or invalidated.
    const requestedMode = current.get('mode');
    if (isSearchModeId(requestedMode)) setMode(requestedMode);
    else setMode(current.get('ai') === '1' ? 'ai' : 'text');
  }, [queryString]);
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
    const requestedMode = request.get('mode');
    const activeMode = isSearchModeId(requestedMode) ? requestedMode : request.get('ai') === '1' ? 'ai' : 'text';
    if (activeMode !== 'text') {
      // Mode panels own their real search results. Do not also run the URL's
      // transcript as a text search before the shopper confirms it (or show
      // stale text results underneath image/barcode/AI results).
      setData(null);
      setCatalogueOffers([]);
      setProducts([]);
      setFood([]);
      setServices([]);
      setVendors([]);
      setRecordMatches([]);
      setRecordResolution(null);
      setTrackingTokens({});
      setLoading(false);
      setMoreLoading(false);
      return () => { active = false; };
    }
    api.get('/search/unified', { params: Object.fromEntries(request.entries()) }).then((response) => {
      if (!active) return;
      const result = response.data?.data as DiscoveryResponse;
      if (!result || !Array.isArray(result.products) || !Array.isArray(result.services)) throw new Error('Invalid unified search result');
      const trackingToken = response.data?.meta?.searchTrackingToken as string | undefined;
      const searchTerm = request.get('q')?.trim();
      if (currentPage === 1 && searchTerm) trackGoogleAdsEvent('search', { search_term: searchTerm });
      const pageResults = [...result.products, ...(result.food ?? []), ...result.services];
      setTrackingTokens((previous) => {
        const next: Record<number, string> = currentPage === 1 ? {} : { ...previous };
        if (trackingToken) {
          for (const item of pageResults) next[item.id] = trackingToken;
        }
        return next;
      });
      setData(result);
      {
        // The API sends these on the response meta, not inside `data`.
        const responseMeta = (response.data?.meta ?? {}) as { recordMatches?: unknown; recordResolution?: unknown };
        const matches = parseRecordMatches(responseMeta.recordMatches);
        setRecordMatches(currentPage === 1 ? matches : (previous) => [...previous, ...matches.filter((match) => !previous.some((old) => old.title === match.title && old.type === match.type))]);
        const resolution = responseMeta.recordResolution as RecordResolution | undefined;
        if (resolution && typeof resolution.status === 'string') setRecordResolution(resolution);
        else if (matches.length) setRecordResolution({ status: 'resolved', question: null, officialName: matches[0].title });
        else setRecordResolution(null);
      }
      if (currentPage === 1) {
        setCatalogueOffers(parseCatalogueOffers(result.catalogueOffers));
        setProducts(result.products);
        setFood(result.food ?? []);
        setServices(result.services);
        setVendors(result.vendors ?? []);
      } else {
        const nextCatalogueOffers = parseCatalogueOffers(result.catalogueOffers);
        setCatalogueOffers(prior => [...prior, ...nextCatalogueOffers.filter(item => !prior.some(old => old.sourceKey === item.sourceKey))]);
        setProducts((prior) => [...prior, ...result.products.filter((item) => !prior.some((old) => old.id === item.id))]);
        setFood((prior) => [...prior, ...(result.food ?? []).filter((item) => !prior.some((old) => old.id === item.id))]);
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
      categoryId: form.get('categoryId') === 'gift-cards' ? '' : String(form.get('categoryId') ?? ''),
      productType: form.get('categoryId') === 'gift-cards' ? 'GIFT_CARD' : '',
      currency: String(form.get('currency') ?? '').trim().toUpperCase(),
      denomination: String(form.get('denomination') ?? ''),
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

  const canLoadMore = Boolean(data && ((data.meta.products.page < data.meta.products.totalPages) || ((data.meta.food?.page ?? 1) < (data.meta.food?.totalPages ?? 1)) || (data.meta.services.page < data.meta.services.totalPages) || ((data.meta.catalogueOffers?.page ?? 1) < (data.meta.catalogueOffers?.totalPages ?? 1))) && entityType !== 'vendor');
  function loadMore() {
    const next = new URLSearchParams(queryString);
    next.set('page', String(page + 1));
    router.push(`${pathname}?${next.toString()}`);
  }

  /**
   * "Ask WMPC AI" switches the unified surface to its AI mode — the grounded
   * assistant that answers from the same catalogue services this list uses.
   * The global assistant chat is still available from the site chrome and
   * listens for `wmpc:ai-assist`; it is not opened here so the page shows one
   * assistant, not two.
   *
   * `ask=1` carries the shopper's intent one step further: whatever they typed
   * is sent to the assistant immediately, instead of opening an empty composer
   * that made the button look like it did nothing.
   */
  function askAi() {
    const text = query.trim();
    const next = new URLSearchParams(queryString);
    next.set('mode', 'ai');
    next.delete('page');
    next.delete('ai');
    if (text) {
      next.set('q', text);
      next.set('ask', '1');
    } else {
      next.delete('ask');
    }
    setMode('ai');
    router.push(`${pathname}?${next.toString()}`);
    // The assistant panel sits ABOVE the results form, so on a phone (and
    // anywhere the shopper has scrolled past it) the change would otherwise
    // happen off-screen. Only nudge when it is actually out of view.
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const panel = document.getElementById('search-assistant');
        const top = panel?.getBoundingClientRect().top ?? 0;
        if (panel && top < 0) panel.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      });
    }
  }

  return (
    <section aria-label="Marketplace search" className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
      <SearchModes initialQuery={params.get('q') ?? ''} onModeChange={setMode} />

      <form role="search" onSubmit={applySearch} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="unified-search-query">Search products, services, providers or businesses</label><input id="unified-search-query" name="q" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, professional services, vendors and businesses" maxLength={200} className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"/><button className="min-h-11 rounded-lg bg-primary-700 px-5 text-sm font-bold text-white hover:bg-primary-900">Search all WMPC</button><button type="button" onClick={askAi} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-bold text-slate-800 hover:bg-slate-50">Ask WMPC AI</button></div>
        <div role="group" aria-label="Search result type" className="flex flex-wrap gap-2">{ENTITY_TYPES.map((item) => <button key={item.id} type="button" aria-pressed={entityType === item.id} onClick={() => setEntityType(item.id)} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${entityType === item.id ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{item.label}</button>)}</div>
        <details className="rounded-lg border border-slate-200 bg-slate-50 p-3"><summary className="cursor-pointer text-xs font-bold text-slate-800">Filters: category, location, price, rating and availability</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-slate-700">Category<select name="categoryId" defaultValue={params.get('productType') === 'GIFT_CARD' ? 'gift-cards' : params.get('categoryId') ?? ''} className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"><option value="">All categories</option><option value="gift-cards">Gift cards</option>{categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
            <label className="text-xs font-semibold text-slate-700">Vendor type<select name="vendorType" defaultValue={params.get('vendorType') ?? ''} className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2"><option value="">Any provider</option><option value="SERVICE">Service provider</option><option value="GENERAL">General business</option><option value="FOOD">Food vendor</option><option value="DIGITAL">Digital vendor</option></select></label>
            <label className="text-xs font-semibold text-slate-700">Currency<input name="currency" maxLength={3} pattern="[A-Za-z]{3}" defaultValue={params.get('currency') ?? ''} placeholder="ISO code, e.g. USD" className="mt-1 min-h-10 w-full rounded-md border border-slate-300 px-2"/></label>
            <label className="text-xs font-semibold text-slate-700">Gift card denomination<input name="denomination" type="number" min="0.01" step="0.01" defaultValue={params.get('denomination') ?? ''} className="mt-1 min-h-10 w-full rounded-md border border-slate-300 px-2"/></label>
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

      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-black text-slate-900">{params.get('q') && mode === 'text' ? `Results for “${params.get('q')}”` : 'Search WMPC'}</h1><p className="mt-1 text-xs text-slate-500">{loading ? 'Searching the shared WMPC catalog…' : error || (mode === 'text' ? `${data?.meta.total ?? 0} published results` : mode === 'voice' ? 'Voice results appear above after you confirm the transcript.' : mode === 'image' ? 'Upload a photo above to see visual matches.' : mode === 'barcode' ? 'Scan or enter a code above to look up listings.' : 'Ask WMPC AI above for grounded catalogue results.')}</p></div><label className="flex items-center gap-2 text-xs font-semibold text-slate-700">Sort by<select value={sort} onChange={(event) => { setSort(event.target.value); const next = new URLSearchParams(queryString); next.set('sort', event.target.value); next.delete('page'); router.push(`${pathname}?${next.toString()}`); }} className="min-h-10 rounded-md border border-slate-300 bg-white px-2"><option value="relevance">Relevance</option><option value="rating">Rating</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="newest">Newest</option></select></label></div>
      {error && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error} <button type="button" onClick={() => router.refresh()} className="font-bold underline">Retry</button></p>}
      {loading && <div className="flex justify-center rounded-lg bg-slate-50 p-6"><Loading text="Loading published products, services and vendors…" /></div>}
      {!loading && !error && vendors.length > 0 && (entityType === 'all' || entityType === 'vendor') && <section aria-label="Matching vendors and service providers"><h2 className="mb-3 text-sm font-extrabold text-slate-900">Vendors and service providers</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{vendors.map((vendor) => {
        const href = safeStorePath(vendor.store_url, vendor.id);
        const card = <><div className="flex items-center gap-3">{vendor.logo_url ? <Image src={vendor.logo_url} alt="" width={44} height={44} className="h-11 w-11 rounded-full object-cover" loading="lazy"/> : <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100" aria-hidden="true">🏪</span>}<div className="min-w-0"><h3 className="truncate text-sm font-bold text-slate-900">{vendor.name}</h3><p className="text-[11px] text-slate-500">{vendor.vendor_type || 'GENERAL'}{vendor.is_verified ? ' · ✓ Verified' : ''}</p></div></div><p className="mt-2 line-clamp-2 text-xs text-slate-600">{vendor.what_are_you_selling || vendor.description || `${vendor.product_count ?? 0} published listings`}</p><span className="mt-3 inline-flex text-xs font-bold text-primary-700">{href ? 'View business profile →' : 'Store link unavailable'}</span></>;
        const className = 'rounded-xl border border-slate-200 bg-white p-4 hover:border-primary-300 hover:shadow-sm';
        return href ? <Link key={vendor.id} href={href} className={className}>{card}</Link> : <article key={vendor.id} className={className}>{card}</article>;
      })}</div></section>}
      {!loading && !error && !!catalogueOffers.length && <section aria-label="Specialized catalogue results"><h2 className="mb-3 text-sm font-extrabold">Gift card catalogue</h2><p className="mb-3 text-xs">Face values shown; eligibility, fees and tax are confirmed in the purchase workflow.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{catalogueOffers.map(offer => <Link key={offer.sourceKey} href={giftCardOfferPath(offer.url) ?? '/gift-cards'} className="rounded-xl border bg-white p-4"><img src={offer.image} alt="" className="mb-2 h-24 w-full object-contain"/><h3 className="text-sm font-bold">{offer.title}</h3><p className="text-xs">{offer.currency} {offer.denomination.toLocaleString()} face value</p><span className="text-xs underline">Review gift card →</span></Link>)}</div></section>}
      {!loading && !error && products.length > 0 && (entityType === 'all' || entityType === 'product') && <section aria-label="Product results"><h2 className="mb-3 text-sm font-extrabold text-slate-900">Products</h2><p className="mb-3 text-xs text-slate-500">General marketplace listings — food and professional services live in their own departments below.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{products.map((product, index) => <SearchResultCard key={`product-${product.id}`} product={product} position={index + 1} onProductClick={track} />)}</div></section>}
      {!loading && !error && food.length > 0 && (entityType === 'all' || entityType === 'food') && <section aria-label="Food and restaurant results"><h2 className="mb-3 text-sm font-extrabold text-slate-900">Food, restaurants & groceries</h2><p className="mb-3 text-xs text-slate-500">Prepared meals, bakeries, catering and grocery from WMPC food vendors — order from the <Link href="/food-vendors" className="font-bold text-primary-700 underline">Food Vendors</Link> page.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{food.map((item, index) => <SearchResultCard key={`food-${item.id}`} product={item} position={products.length + index + 1} onProductClick={track} />)}</div></section>}
      {!loading && !error && services.length > 0 && (entityType === 'all' || entityType === 'service') && <section aria-label="Professional service results"><h2 className="mb-3 text-sm font-extrabold text-slate-900">Professional services and bookings</h2><p className="mb-3 text-xs text-slate-500">Prices and provider details come from active marketplace listings. Booking availability is confirmed before checkout.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{services.map((service, index) => <SearchResultCard key={`service-${service.id}`} product={service} service position={products.length + index + 1} onProductClick={track} />)}</div></section>}
      {!loading && !error && recordMatches.length > 0 && (
        <section aria-label="Matching records on WMPC" className="rounded-xl border border-primary-200 bg-primary-50/60 p-4">
          <h2 className="text-sm font-extrabold text-slate-900">
            {recordResolution?.status === 'ambiguous' ? 'More than one record on WMPC matches — which did you mean?' : 'WMPC recognises this term'}
          </h2>
          {recordResolution?.question && <p className="mt-1 text-xs text-slate-600">{recordResolution.question}</p>}
          <ul className="mt-3 flex flex-wrap gap-2">
            {recordMatches.map((match) => (
              <li key={`${match.type}-${match.title}`}>
                {match.url ? (
                  <Link href={match.url} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-primary-300 bg-white px-3 text-sm font-bold text-primary-800 hover:border-primary-500">
                    <span>{match.title}</span>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{RECORD_TYPE_LABEL[match.type] ?? match.type}</span>
                  </Link>
                ) : (
                  <span className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700">{match.title}</span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500">Names and links are taken from our records; nothing here is generated.</p>
        </section>
      )}
      {!loading && !error && data?.meta.total === 0 && recordMatches.length === 0 && <p role="status" className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-600">No published results match these terms. Try another phrase or broaden the filters.</p>}
      {!loading && canLoadMore && <button type="button" onClick={loadMore} disabled={moreLoading} className="mx-auto block min-h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 disabled:opacity-50">{moreLoading ? 'Loading…' : 'Load more results'}</button>}
    </section>
  );
}

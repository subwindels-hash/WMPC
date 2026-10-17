'use client';

import { useEffect, useState, Suspense, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchProducts } from '@/store/session3Slices';
import api from '@/lib/api';
import { loadCustomerLocation } from '@/lib/cartStorage';
import ProductGrid from '@/components/products/ProductGrid';
import AiSearchAssistant from '@/components/search/AiSearchAssistant';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';

interface ImageMatch {
  product: any;
  similarity?: number;
}

function SearchResults() {
  const params = useSearchParams();
  const q = params.get('q') || '';
  const router = useRouter();
  const [query, setQuery] = useState(q);
  useEffect(() => { setQuery(q); }, [q]);
  const voice = params.get('voice') === '1';
  const imageMode = params.get('image') === '1';
  const dispatch = useDispatch();
  const { items, loading } = useSelector((state: RootState) => state.products);
  const [imageMatches, setImageMatches] = useState<ImageMatch[] | null>(null);
  // Session 6 Deep Batch 2 (Step 55) — location-aware search: the query runs
  // through the /search endpoint with the customer's stored location IDs, so
  // results respect vendor location rules (same engine as the storefront
  // feed). Falls back to the redux product list on any failure.
  const [geoItems, setGeoItems] = useState<any[] | null>(null);
  const [geoFiltered, setGeoFiltered] = useState(false);
  const [searching, setSearching] = useState(false);
  const [trackingToken, setTrackingToken] = useState<string | null>(null);

  useEffect(() => {
    if (!q) return;
    const loc = loadCustomerLocation();
    let cancelled = false;
    setSearching(true);
    setGeoItems(null);
    setTrackingToken(null);
    // Every text search uses the measurable search endpoint. The generic
    // product list remains a resilience fallback only, never the primary path.
    api
      .get('/search', {
        params: {
          q,
          limit: 48,
          ...(loc?.country ? { country: loc.country } : {}),
          ...(loc?.state ? { state: loc.state } : {}),
          ...(loc?.city ? { city: loc.city } : {}),
        },
      })
      .then((res) => {
        if (cancelled) return;
        setGeoItems(res.data.data ?? []);
        setGeoFiltered(Boolean(res.data.meta?.geoFiltered));
        setTrackingToken(res.data.meta?.searchTrackingToken ?? null);
      })
      .catch(() => {
        if (cancelled) return;
        setGeoItems(null);
        setGeoFiltered(false);
        dispatch(fetchProducts({ search: q }) as never);
      })
      .finally(() => { if (!cancelled) setSearching(false); });
    return () => { cancelled = true; };
  }, [dispatch, q]);

  function trackClick(product: any, position: number) {
    if (!trackingToken) return;
    const payload = { trackingToken, productId: product.id, position };
    const base = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
    if (typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(`${base}/search/click`, new Blob([JSON.stringify(payload)], { type: 'application/json' }));
      return;
    }
    void api.post('/search/click', payload).catch(() => undefined);
  }

  // AI image search (Step 25): matches handed over from the SearchBar upload
  useEffect(() => {
    if (!imageMode) return;
    try {
      const raw = sessionStorage.getItem('wmpc:imageMatches');
      const parsed = raw ? JSON.parse(raw) as ImageMatch[] : [];
      setImageMatches(Array.isArray(parsed) ? parsed : []);
    } catch {
      setImageMatches([]);
    }
  }, [imageMode]);

  if (imageMode) {
    const products = (imageMatches ?? []).map((m) => m.product).filter(Boolean);
    return (
      <div className="space-y-6">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Image search</p>
          <h2 className="mt-1 text-2xl font-black text-slate-900">Visual matches</h2>
          <p className="text-sm text-slate-600">
            {imageMatches === null
              ? 'Reading visual matches…'
              : products.length > 0
                ? `${products.length} visually similar product${products.length === 1 ? '' : 's'} to your photo`
                : 'No similar products found — try another photo'}
          </p>
        </div>
        {imageMatches === null ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500" aria-busy="true">Finding similar products…</div>
        ) : (
          <ProductGrid
            products={products}
            emptyMessage="No similar products found. Try another photo."
          />
        )}

      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form
        role="search"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (query.trim()) router.push(`/search?q=${encodeURIComponent(query.trim())}`);
        }}
        className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
      >
        <label htmlFor="marketplace-search-query" className="sr-only">Search the marketplace</label>
        <input id="marketplace-search-query" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search products, brands or keywords…" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100" />
        <button type="submit" className="rounded-xl bg-primary-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700">Search</button>
      </form>
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">{voice ? 'Voice search' : 'Marketplace search'}</p>
        <h2 className="mt-1 text-2xl font-black text-slate-900">{voice ? 'Voice results' : 'Search results'}</h2>
        <p className="text-sm text-slate-600">
          {q ? `Showing results for “${q}”` : 'Enter a search term to find products'}
          {geoFiltered && ' · filtered to your location'}
        </p>
      </div>
      {!q ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <h3 className="text-base font-extrabold text-slate-900">Find your next favourite</h3>
          <p className="mt-2 text-sm text-slate-600">Search by product name, brand or keyword, or explore the marketplace.</p>
          <div className="mt-4 flex justify-center gap-3"><Link href="/categories" className="text-xs font-bold text-primary-700 hover:underline">Browse categories</Link><Link href="/deals" className="text-xs font-bold text-primary-700 hover:underline">Explore deals</Link></div>
        </div>
      ) : (searching || loading) && geoItems === null ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500" aria-busy="true">Searching the marketplace…</div>
      ) : (
        <ProductGrid products={geoItems ?? items} emptyMessage={`No products found for “${q}”`} onProductClick={trackClick} />
      )}

      {/* Session 36 Module 3 (§18) — AI product assistant: natural-language
          discovery over REAL catalog products (same engine as /search). */}
      <div className="mt-8">
        <AiSearchAssistant />
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <PublicFeaturePage path="/search">
      <Suspense fallback={<div className="text-center py-16 text-slate-500">Loading…</div>}>
        <SearchResults />
      </Suspense>
    </PublicFeaturePage>
  );
}
